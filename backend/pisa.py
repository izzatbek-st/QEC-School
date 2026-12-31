"""O'quvchining PISA darajasini (1-6) taxminiy hisoblash.

Savolda "level" (1-6) va "domain" bo'lsa, u hisobga olinadi. Hisob Rasch modeli asosida: qiyin savolga
to'g'ri javob darajani ko'proq ko'taradi. Chegaralar PISA matematika shkalasidan olingan. Savollar qiyinligi
haqiqiy o'quvchilarda o'lchanmagan, shuning uchun natija rasmiy PISA bali emas, taxmin.
"""

import json
import math
from typing import Any, Iterable, Optional

DOMAINS = {
    "miqdor": "Miqdor",
    "boglanish": "O'zgarish va bog'lanish",
    "shakl": "Fazo va shakl",
    "malumot": "Ma'lumot va ehtimollik",
}
LEVEL_NOTES = {
    0: "Asosiy ko'nikmalar hali shakllanmoqda",
    1: "Tanish, sharti aniq masalalarni yechadi",
    2: "Oddiy hayotiy vaziyatlarda matematikani qo'llaydi (PISA'dagi tayanch daraja)",
    3: "Bir necha qadamli masalalarni ketma-ket yechadi",
    4: "Murakkab vaziyat uchun tayyor modeldan foydalanadi",
    5: "Murakkab vaziyat uchun o'zi model tuzadi va taqqoslaydi",
    6: "Notanish masalani mustaqil tahlil qilib, umumlashtiradi",
}
LEVEL_CUTS = [295.5, 420.1, 482.4, 544.7, 607.0, 669.3]  # 1-6-darajalarning quyi chegarasi (1-daraja: 1b va 1a)
MIN_QUESTIONS = 6  # bundan kam savol bilan daraja aytilmaydi
MIN_DOMAIN_QUESTIONS = 3
WEAK_SHORTFALL = 0.07  # kutilganidan shuncha ulush kam yechilsa, "zaif joy" deyiladi
_SCALE = 78.0  # 1 logit taxminan shuncha PISA bali
_PRIOR_MEAN, _PRIOR_SD = 420.0, 160.0


def question_level(question: dict) -> Optional[int]:
    try:
        level = int(question.get("level"))
    except (TypeError, ValueError):
        return None
    return level if 1 <= level <= 6 else None


def _difficulty(level: int) -> float:
    # Daraja o'rtasidagi o'quvchi shu darajadagi savolni 62% ehtimol bilan yechadi (PISA'dagi kabi).
    low = LEVEL_CUTS[level - 1]
    high = LEVEL_CUTS[level] if level < 6 else low + 62.3
    return (low + high) / 2 - _SCALE * math.log(0.62 / 0.38)


def _estimate_score(answers: list[tuple[int, bool]]) -> float:
    def log_posterior(theta: float) -> float:
        total = -((theta - _PRIOR_MEAN) ** 2) / (2 * _PRIOR_SD**2)
        for level, is_correct in answers:
            x = (theta - _difficulty(level)) / _SCALE
            total -= math.log1p(math.exp(-x if is_correct else x))
        return total

    return max(range(150, 901, 2), key=log_posterior)


def estimate_level(answers: Iterable[tuple[int, bool]]) -> int:
    score = _estimate_score(list(answers))
    return sum(score >= cut for cut in LEVEL_CUTS)


def summarize(attempts: Iterable[Any]) -> dict:
    """attempts: results_data va topic maydonlari bor QuizAttempt yozuvlari."""
    answers: list[tuple[int, bool]] = []
    domains: dict[str, dict] = {}
    for attempt in attempts:
        try:
            questions = json.loads(attempt.results_data or "[]")
        except (TypeError, json.JSONDecodeError):
            continue
        for question in questions if isinstance(questions, list) else []:
            level = question_level(question) if isinstance(question, dict) else None
            if level is None:
                continue
            is_correct = bool(question.get("is_correct"))
            answers.append((level, is_correct))
            key = question.get("domain")
            if key not in DOMAINS:
                continue
            domain = domains.setdefault(key, {"correct": 0, "total": 0, "levels": [], "wrong": {}})
            domain["total"] += 1
            domain["levels"].append(level)
            domain["correct"] += int(is_correct)
            topic = attempt.topic
            if not is_correct and topic is not None:
                # Quyi darajadagi xato muhimroq: avval o'shani takrorlash kerak
                item = domain["wrong"].setdefault(
                    topic.id, {"block_id": topic.block_id, "title": topic.title, "weight": 0}
                )
                item["weight"] += 7 - level

    domain_list = [
        {
            "key": key,
            "title": title,
            "correct": domains[key]["correct"],
            "total": domains[key]["total"],
            "percentage": round(domains[key]["correct"] / domains[key]["total"] * 100),
        }
        for key, title in DOMAINS.items()
        if key in domains
    ]
    # Zaif joy: o'quvchi o'z darajasidan kutilganidan sezilarli kam yechgan yo'nalish. Oddiy foiz
    # aldaydi, chunki yo'nalishlarda savollar qiyinligi har xil.
    weakest = None
    if len(answers) >= MIN_QUESTIONS:
        score = _estimate_score(answers)

        def shortfall(domain: dict) -> float:
            expected = sum(1 / (1 + math.exp(-(score - _difficulty(level)) / _SCALE)) for level in domain["levels"])
            return (expected - domain["correct"]) / domain["total"]

        candidates = [d for d in domain_list if d["total"] >= MIN_DOMAIN_QUESTIONS]
        if candidates:
            worst = max(candidates, key=lambda d: shortfall(domains[d["key"]]))
            if shortfall(domains[worst["key"]]) >= WEAK_SHORTFALL:
                weakest = worst
    review = []
    if weakest:
        wrong = sorted(domains[weakest["key"]]["wrong"].values(), key=lambda t: -t["weight"])
        review = [{"block_id": t["block_id"], "title": t["title"]} for t in wrong[:2]]

    enough = len(answers) >= MIN_QUESTIONS
    level = estimate_level(answers) if enough else None
    return {
        "level": level,
        "note": LEVEL_NOTES[level] if level is not None else None,
        "answered": len(answers),
        "needed": max(0, MIN_QUESTIONS - len(answers)),
        "domains": domain_list,
        "weakest": weakest["key"] if weakest else None,
        "weakest_title": weakest["title"] if weakest else None,
        "review": review,
    }
