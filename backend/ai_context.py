import html
import re
from typing import Dict, List, Optional, Set

from sqlalchemy.orm import Session

import models
from quizzes import parse_quiz_data


MAX_TOTAL_CONTEXT_CHARS = 5500
MAX_CATALOG_CHARS = 1800
MAX_PRIMARY_TOPIC_CHARS = 1800
MAX_SECONDARY_TOPIC_CHARS = 700


def strip_html_to_text(raw_html: Optional[str], max_chars: int = 1800) -> str:
    """Convert Quill/Markdown HTML into compact plain text, dropping embedded media/base64 blobs."""
    if not raw_html or not isinstance(raw_html, str):
        return ""

    text = re.sub(r"<(script|style)[^>]*>[\s\S]*?</\1>", " ", raw_html, flags=re.IGNORECASE)
    text = re.sub(r"<(?:br|hr)\s*/?>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"</(?:p|div|li|h[1-6]|tr|blockquote|pre)>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"data:[^\s\"'>]+", " ", text, flags=re.IGNORECASE)
    text = html.unescape(text)
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    cleaned = "\n".join(line for line in lines if line)
    if len(cleaned) > max_chars:
        return cleaned[: max_chars - 3].rstrip() + "..."
    return cleaned


def _summarize_quiz_questions(quiz_data: Optional[str], max_questions: int = 8) -> str:
    """Extract question prompts safely without exposing answer keys."""
    if not quiz_data:
        return ""
    try:
        questions = parse_quiz_data(quiz_data)
    except ValueError:
        return ""

    lines: List[str] = []
    for idx, question in enumerate(questions[:max_questions], start=1):
        raw_prompt = question.get("question") or question.get("text") or ""
        # Mask any bracketed answers like [answer] in fill-in-the-blanks
        masked = re.sub(r"\[[^\]]+\]", "[...]", str(raw_prompt))
        prompt_text = strip_html_to_text(masked, max_chars=220)
        if prompt_text:
            lines.append(f"{idx}. {prompt_text}")
    if len(questions) > max_questions:
        lines.append(f"... yana {len(questions) - max_questions} ta savol")
    return "\n".join(lines)


def _compute_student_unlocked_ids(
    topics: List[models.Topic], student_id: int, db: Session
) -> Set[int]:
    """Mirror sequential lesson/quiz gating so AI never leaks locked topic contents to students."""
    if not topics:
        return set()

    topic_ids = [t.id for t in topics]
    attempts = (
        db.query(models.QuizAttempt)
        .filter(
            models.QuizAttempt.student_id == student_id,
            models.QuizAttempt.topic_id.in_(topic_ids),
        )
        .all()
    )
    attempts_by_topic = {a.topic_id: a for a in attempts}

    completions = (
        db.query(models.LessonCompletion)
        .filter(
            models.LessonCompletion.student_id == student_id,
            models.LessonCompletion.topic_id.in_(topic_ids),
        )
        .all()
    )
    completed_ids = {c.topic_id for c in completions}

    unlocked: Set[int] = set()
    blocked = False
    for topic in topics:
        if blocked:
            continue
        unlocked.add(topic.id)

        if topic.item_type == "quiz":
            req_pct = topic.passing_score if topic.passing_score is not None else 70
            att = attempts_by_topic.get(topic.id)
            passed = False
            if att and att.total_questions > 0:
                score_pct = round((att.best_score / att.total_questions) * 100)
                passed = score_pct >= req_pct
            if not passed:
                blocked = True
        else:
            if topic.id not in completed_ids:
                blocked = True

    return unlocked


def _extract_keywords(text: str) -> Set[str]:
    return {
        word
        for word in re.findall(r"[a-zA-Z0-9\u0400-\u04FF']{3,}", (text or "").lower())
        if word not in {"nima", "haqida", "uchun", "qanday", "qaysi", "mavzu", "blok", "dars", "tushuntir"}
    }


def _score_block_relevance(
    block: models.Block,
    topics: List[models.Topic],
    keywords: Set[str],
    active_block_id: Optional[int],
) -> int:
    if active_block_id is not None and block.id == active_block_id:
        return 10_000
    if not keywords:
        return 0
    haystack = " ".join(
        [
            block.title or "",
            block.category or "",
            block.desc or "",
            *(t.title or "" for t in topics),
        ]
    ).lower()
    return sum(2 for kw in keywords if kw in haystack)


def _score_topic_relevance(
    topic: models.Topic, keywords: Set[str], page_context: Optional[str]
) -> int:
    title_lower = (topic.title or "").strip().lower()
    page_lower = (page_context or "").strip().lower()
    score = 0
    if title_lower and page_lower and title_lower in page_lower:
        score += 1000
    if keywords and title_lower:
        score += sum(5 for kw in keywords if kw in title_lower)
    return score


def build_platform_knowledge_context(
    db: Session,
    current_user: dict,
    block_id: Optional[int] = None,
    page_context: Optional[str] = None,
    user_query: str = "",
    branch_id: Optional[int] = None,
) -> str:
    """
    Build a concise, role-authorized summary of QEC-School topic blocks and unlocked lesson content.
    Strictly isolated per branch for teachers and students.
    """
    role = current_user.get("role")
    user_id = current_user.get("sub")

    if role == "admin":
        q = db.query(models.Block)
        if branch_id is not None:
            q = q.filter(models.Block.branch_id == branch_id)
        blocks = q.order_by(models.Block.id.asc()).all()
    elif role == "teacher":
        teacher = db.query(models.TeacherAccount).filter(models.TeacherAccount.id == user_id).first()
        t_branch_id = teacher.branch_id if teacher else branch_id
        q = db.query(models.Block)
        if t_branch_id is not None:
            q = q.filter(models.Block.branch_id == t_branch_id)
        blocks = q.order_by(models.Block.id.asc()).all()
    else:
        student = db.query(models.Student).filter(models.Student.id == user_id).first()
        group_ids = {b.id for b in student.group.blocks} if (student and student.group) else set()
        enrolled_ids = {
            e.block_id
            for e in db.query(models.CourseEnrollment)
            .filter(
                models.CourseEnrollment.student_id == user_id,
                models.CourseEnrollment.status == "active",
            )
            .all()
        }
        q = db.query(models.Block)
        if student and student.branch_id is not None:
            q = q.filter(models.Block.branch_id == student.branch_id)
        all_blocks = q.order_by(models.Block.id.asc()).all()
        blocks = [
            b
            for b in all_blocks
            if (b.access_mode == "free_all" or b.id in group_ids or b.id in enrolled_ids)
        ]

    if not blocks:
        return "Platformada hozircha sizga ruxsat etilgan mavzu bloklari mavjud emas."

    topics_by_block: Dict[int, List[models.Topic]] = {}
    unlocked_by_block: Dict[int, Set[int]] = {}
    for block in blocks:
        ordered_topics = sorted(block.topics_list, key=lambda t: (t.order_index or 0, t.id))
        topics_by_block[block.id] = ordered_topics
        if role in {"teacher", "admin"}:
            unlocked_by_block[block.id] = {t.id for t in ordered_topics}
        else:
            unlocked_by_block[block.id] = _compute_student_unlocked_ids(ordered_topics, user_id, db)

    # 1. Catalog of all authorized blocks and their topic lists
    catalog_lines = ["PLATFORMA MAVZU BLOKLARI RO'YXATI:"]
    for block in blocks:
        b_topics = topics_by_block[block.id]
        unlocked_ids = unlocked_by_block[block.id]
        topic_labels = []
        for idx, t in enumerate(b_topics, start=1):
            kind = "Test" if t.item_type == "quiz" else "Dars"
            lock_tag = "" if t.id in unlocked_ids else " [qulflangan]"
            topic_labels.append(f"{idx}. {t.title} ({kind}{lock_tag})")
        topics_joined = "; ".join(topic_labels) if topic_labels else "Mavzular hali qo'shilmagan"
        desc_short = strip_html_to_text(block.desc, max_chars=160)
        catalog_lines.append(
            f"- Blok #{block.id}: «{block.title}» | Bo'lim: {block.category or block.badge} | "
            f"Tavsif: {desc_short} | Mavzular ({len(b_topics)} ta): {topics_joined}"
        )

    catalog_text = "\n".join(catalog_lines)
    if len(catalog_text) > MAX_CATALOG_CHARS:
        catalog_text = catalog_text[: MAX_CATALOG_CHARS - 3].rstrip() + "..."

    # 2. Detailed content for active block and/or keyword-matched blocks
    keywords = _extract_keywords(f"{user_query} {page_context or ''}")
    ranked_blocks = sorted(
        blocks,
        key=lambda b: _score_block_relevance(b, topics_by_block[b.id], keywords, block_id),
        reverse=True,
    )

    detail_sections: List[str] = []
    remaining_budget = MAX_TOTAL_CONTEXT_CHARS - len(catalog_text) - 40

    # Include top up to 3 blocks (or active + matched blocks) within budget
    for block in ranked_blocks[:3]:
        if remaining_budget < 250:
            break
        b_topics = topics_by_block[block.id]
        unlocked_ids = unlocked_by_block[block.id]
        if not b_topics:
            continue

        # Sort topics so the open/queried topic gets priority budget, while keeping order label
        numbered_topics = list(enumerate(b_topics, start=1))
        numbered_topics.sort(
            key=lambda pair: _score_topic_relevance(pair[1], keywords, page_context),
            reverse=True,
        )

        block_lines = [f"\nBLOK TAFSILOTLARI — «{block.title}» (#{block.id}):"]
        for order_num, topic in numbered_topics:
            if remaining_budget < 180:
                break
            if topic.id not in unlocked_ids:
                entry = f"  [{order_num}] {topic.title}: (Qulflangan — oldingi mavzularni yakunlagandan keyin ochiladi)"
            elif topic.item_type == "quiz":
                quiz_summary = _summarize_quiz_questions(topic.quiz_data)
                pass_pct = topic.passing_score if topic.passing_score is not None else 70
                entry = f"  [{order_num}] Test: {topic.title} (O'tish bali: {pass_pct}%)"
                if quiz_summary:
                    entry += "\n    Savollar:\n    " + quiz_summary.replace("\n", "\n    ")
            else:
                is_primary = _score_topic_relevance(topic, keywords, page_context) > 0
                per_topic_cap = min(
                    MAX_PRIMARY_TOPIC_CHARS if is_primary else MAX_SECONDARY_TOPIC_CHARS,
                    max(180, remaining_budget - 80),
                )
                plain_content = strip_html_to_text(topic.content, max_chars=per_topic_cap)
                entry = f"  [{order_num}] Dars: {topic.title}\n    Matn: {plain_content or '(Matn mavjud emas)'}"

            if len(entry) > remaining_budget:
                entry = entry[: remaining_budget - 3].rstrip() + "..."
            block_lines.append(entry)
            remaining_budget -= len(entry) + 1

        detail_sections.append("\n".join(block_lines))

    return "\n".join([catalog_text, *detail_sections]).strip()
