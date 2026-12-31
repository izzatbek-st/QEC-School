import base64
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import threading
import time
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Request, Response, Body
from fastapi.responses import RedirectResponse, FileResponse, StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.exc import IntegrityError

import models, schemas
from database import SessionLocal, engine, get_db
from quizzes import grade_quiz, parse_quiz_data, public_quiz_data
import pisa
import pisa_matematika
from ai_assistant import check_user_rate_limit, generate_ai_reply
from ai_context import build_platform_knowledge_context

production = os.getenv("APP_ENV", "development").lower() == "production"
secret_key = os.getenv("APP_SECRET_KEY")
if not secret_key:
    if production:
        import logging
        logging.warning(
            "WARNING: APP_SECRET_KEY is not set in production. Generated a temporary key. "
            "Set APP_SECRET_KEY in Render environment variables to preserve login sessions across restarts."
        )
        secret_key = secrets.token_urlsafe(48)
    else:
        # Stable secret key for local development to prevent session loss on restart/reload
        secret_key = "qec_school_secure_local_dev_secret_key_fixed_2026"
elif len(secret_key) < 32:
    raise RuntimeError("APP_SECRET_KEY must contain at least 32 characters")

SECRET_KEY = secret_key.encode("utf-8")
INITIAL_ADMIN_PASSWORD = os.getenv("INITIAL_ADMIN_PASSWORD")
# Super Admin paroli. Berilsa, faqat hali almashtirilmagan standart parol o'rniga qo'yiladi.
SUPERADMIN_PASSWORD = os.getenv("SUPERADMIN_PASSWORD")
DEFAULT_SUPERADMIN_PASSWORD = "izzatbek"
DEFAULT_TEACHER_PASSWORDS = {"admin", "Admin123456!"}
if production and INITIAL_ADMIN_PASSWORD and len(INITIAL_ADMIN_PASSWORD) < 12:
    import logging
    logging.warning(
        "WARNING: INITIAL_ADMIN_PASSWORD contains less than 12 characters. "
        "A stronger password is recommended for production."
    )

UPLOADS_DIR = Path(os.getenv("UPLOADS_DIR", Path(__file__).resolve().parent / "uploads"))
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

# Auto-seed initial media files to custom UPLOADS_DIR if empty
default_uploads_dir = Path(__file__).resolve().parent / "uploads"
if UPLOADS_DIR.resolve() != default_uploads_dir.resolve() and default_uploads_dir.exists():
    import shutil
    try:
        for item in default_uploads_dir.iterdir():
            target = UPLOADS_DIR / item.name
            if not target.exists() and item.is_file():
                shutil.copy2(item, target)
    except Exception:
        pass

class SinglePageApplication(StaticFiles):
    """
    Serves static files, falling back to index.html for client-side routing (SPA).
    """
    def __init__(self, directory: str, index_file: str = "index.html"):
        super().__init__(directory=directory, html=True)
        self.index_file = index_file

    async def get_response(self, path: str, scope):
        try:
            response = await super().get_response(path, scope)
            if response.status_code == 404 and "." not in Path(path).name:
                return await super().get_response(self.index_file, scope)
            return response
        except (HTTPException, StarletteHTTPException) as exc:
            if exc.status_code == 404 and "." not in Path(path).name:
                return await super().get_response(self.index_file, scope)
            raise exc

app = FastAPI(
    title="QEC-School API",
    docs_url=None if production else "/docs",
    redoc_url=None if production else "/redoc",
)

@app.head("/uploads/{file_name:path}")
@app.get("/uploads/{file_name:path}")
async def serve_upload(file_name: str, request: Request):
    """
    Serves uploaded media files with full HTTP 206 Partial Content (Range request)
    support so video players on mobile (iOS/Android) and desktop can stream, seek,
    and buffer properly without issues.
    """
    target_path = (UPLOADS_DIR / file_name).resolve()
    uploads_resolved = UPLOADS_DIR.resolve()

    if not str(target_path).startswith(str(uploads_resolved)) or not target_path.is_file():
        raise HTTPException(status_code=404, detail="Fayl topilmadi")

    file_size = target_path.stat().st_size
    content_type, _ = mimetypes.guess_type(str(target_path))
    content_type = content_type or "application/octet-stream"

    base_headers = {
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=86400",
    }

    if request.method == "HEAD":
        return Response(
            status_code=200,
            headers={
                **base_headers,
                "Content-Length": str(file_size),
                "Content-Type": content_type,
            }
        )

    range_header = request.headers.get("range")
    if not range_header:
        return FileResponse(
            str(target_path),
            media_type=content_type,
            headers={
                **base_headers,
                "Content-Length": str(file_size),
            }
        )

    range_match = re.match(r"^bytes=(\d*)-(\d*)$", range_header.strip())
    if not range_match or range_match.groups() == ("", ""):
        return Response(
            status_code=416,
            headers={"Content-Range": f"bytes */{file_size}"}
        )

    start_str, end_str = range_match.groups()
    if start_str:
        start = int(start_str)
        end = min(int(end_str), file_size - 1) if end_str else file_size - 1
    else:
        # "bytes=-500" faylning oxirgi 500 baytini bildiradi
        start = max(0, file_size - int(end_str))
        end = file_size - 1

    if start >= file_size or start > end:
        return Response(
            status_code=416,
            headers={"Content-Range": f"bytes */{file_size}"}
        )

    content_length = end - start + 1

    def file_iterator(path: Path, start_pos: int, length: int, chunk_size: int = 128 * 1024):
        with open(path, "rb") as f:
            f.seek(start_pos)
            bytes_left = length
            while bytes_left > 0:
                read_amount = min(chunk_size, bytes_left)
                chunk = f.read(read_amount)
                if not chunk:
                    break
                bytes_left -= len(chunk)
                yield chunk

    response_headers = {
        **base_headers,
        "Content-Range": f"bytes {start}-{end}/{file_size}",
        "Content-Length": str(content_length),
        "Content-Type": content_type,
    }

    return StreamingResponse(
        file_iterator(target_path, start, content_length),
        status_code=206,
        headers=response_headers,
        media_type=content_type,
    )

# Dynamic frontend discovery and mounting for single-container deployment (Render / Docker)
def find_frontend_dir(name: str) -> str | None:
    env_val = os.getenv(f"FRONTEND_{name.upper()}_DIR")
    if env_val and Path(env_val).exists() and (Path(env_val) / "index.html").exists():
        return env_val

    candidates = [
        Path(__file__).resolve().parent.parent / "frontend" / name,
        Path(__file__).resolve().parent.parent / ("teacher" if name == "admin" else name) / ("dist-admin" if name == "admin" else "dist"),
        Path(__file__).resolve().parent / "frontend" / name,
        Path(f"/app/frontend/{name}"),
    ]
    for c in candidates:
        if c.exists() and (c / "index.html").exists():
            return str(c)
    return None

def mount_spa(prefix: str, directory: str) -> None:
    index_file = str(Path(directory) / "index.html")

    @app.get(prefix, include_in_schema=False)
    @app.head(prefix, include_in_schema=False)
    def _serve_spa_root(index_path: str = index_file):
        return FileResponse(index_path, media_type="text/html")

    app.mount(prefix, SinglePageApplication(directory=directory), name=prefix.lstrip("/"))


student_frontend_dir = find_frontend_dir("student")
teacher_frontend_dir = find_frontend_dir("teacher")
admin_frontend_dir = find_frontend_dir("admin")

if student_frontend_dir:
    mount_spa("/student", student_frontend_dir)

if teacher_frontend_dir:
    mount_spa("/teacher", teacher_frontend_dir)

if admin_frontend_dir:
    mount_spa("/admin", admin_frontend_dir)

@app.get("/", include_in_schema=False)
def root_redirect():
    return RedirectResponse(url="/teacher", status_code=302)

cors_origins_env = os.getenv("CORS_ORIGINS", "")
allowed_origins = [o.strip() for o in cors_origins_env.split(",") if o.strip()]
if not production:
    allowed_origins.extend([
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
        "http://127.0.0.1:5175",
    ])

if allowed_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

bearer_scheme = HTTPBearer(auto_error=False)
PASSWORD_PREFIX = "pbkdf2_sha256$"


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), bytes.fromhex(salt), 310_000
    )
    return f"{PASSWORD_PREFIX}{salt}${digest.hex()}"


def verify_password(password: str, stored_password: str) -> tuple[bool, bool]:
    if not isinstance(stored_password, str):
        return False, False
    if not stored_password.startswith(PASSWORD_PREFIX):
        return hmac.compare_digest(password, stored_password), True

    try:
        _, salt, expected_digest = stored_password.split("$", 2)
        actual_digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt), 310_000
        ).hex()
    except (ValueError, TypeError):
        return False, False
    return hmac.compare_digest(actual_digest, expected_digest), False


def encode_token(payload: dict) -> str:
    token_data = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
    encoded = base64.urlsafe_b64encode(token_data).rstrip(b"=")
    signature = hmac.new(SECRET_KEY, encoded, hashlib.sha256).digest()
    return f"{encoded.decode()}.{base64.urlsafe_b64encode(signature).rstrip(b'=').decode()}"


def create_access_token(role: str, user_id: int) -> str:
    return encode_token({"role": role, "sub": user_id, "exp": int(time.time()) + 43_200})


def decode_token(token: str) -> dict:
    try:
        encoded, signature = token.split(".", 1)
        expected = hmac.new(SECRET_KEY, encoded.encode(), hashlib.sha256).digest()
        actual = base64.urlsafe_b64decode(signature + "=" * (-len(signature) % 4))
        if not hmac.compare_digest(expected, actual):
            raise ValueError("Invalid token signature")
        payload = json.loads(
            base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4))
        )
        if not isinstance(payload, dict):
            raise ValueError("Invalid token claims")
        if not isinstance(payload.get("sub"), int) or payload.get("role") not in {"teacher", "student", "admin"}:
            raise ValueError("Invalid token claims")
        if payload.get("exp", 0) <= int(time.time()):
            raise ValueError("Expired token")
        return payload
    except (ValueError, TypeError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=401, detail="Sessiya yaroqsiz yoki muddati tugagan") from exc


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> dict:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Tizimga qayta kiring")
    return decode_token(credentials.credentials)


DEFAULT_BRANCH_NAME = "Kokand IT Academy"


def ensure_default_branch_and_backfill(db: Session) -> models.Branch:
    first_branch = db.query(models.Branch).order_by(models.Branch.id.asc()).first()
    kokand = (
        db.query(models.Branch)
        .filter(models.Branch.name == DEFAULT_BRANCH_NAME)
        .first()
    )
    if not kokand:
        if first_branch is None:
            kokand = models.Branch(
                name=DEFAULT_BRANCH_NAME,
                desc="Asosiy o'quv markazi filiali",
                is_active=True,
                created_at=datetime.utcnow(),
            )
            db.add(kokand)
            db.commit()
            db.refresh(kokand)
        else:
            kokand = first_branch

    changed = False
    for model_cls in (models.TeacherAccount, models.Group, models.Block, models.Student):
        updated = (
            db.query(model_cls)
            .filter(model_cls.branch_id.is_(None))
            .update({"branch_id": kokand.id}, synchronize_session=False)
        )
        if updated:
            changed = True
    if changed:
        db.commit()
    return kokand


def _resolve_header_branch_id(request: Optional[Request], branch_id: Optional[int] = None) -> Optional[int]:
    if branch_id is not None:
        return branch_id
    if request is None:
        return None
    raw = (request.headers.get("X-Branch-Id") or "").strip()
    if not raw or raw.lower() in {"all", "none", "null"}:
        return None
    try:
        parsed = int(raw)
        return parsed if parsed > 0 else None
    except ValueError:
        raise HTTPException(status_code=400, detail="Filial identifikatori noto'g'ri")


def _ensure_branch_exists(db: Session, branch_id: int) -> models.Branch:
    branch = db.query(models.Branch).filter(models.Branch.id == branch_id).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Filial topilmadi")
    return branch


def _resolve_caller_branch_id(current_user: dict, db: Session) -> Optional[int]:
    role = current_user.get("role")
    if role == "admin":
        return None
    if role == "teacher":
        teacher = (
            db.query(models.TeacherAccount)
            .filter(models.TeacherAccount.id == current_user["sub"])
            .first()
        )
        if teacher:
            if teacher.branch_id is None:
                default_branch = ensure_default_branch_and_backfill(db)
                teacher.branch_id = default_branch.id
                db.commit()
                db.refresh(teacher)
            if teacher.branch and not teacher.branch.is_active:
                raise HTTPException(status_code=403, detail="Siz biriktirilgan filial faolsizlantirilgan")
            return teacher.branch_id
        return ensure_default_branch_and_backfill(db).id
    if role == "student":
        student = db.query(models.Student).filter(models.Student.id == current_user["sub"]).first()
        if not student:
            raise HTTPException(status_code=404, detail="O'quvchi topilmadi")
        if student.branch_id is None:
            default_branch = ensure_default_branch_and_backfill(db)
            student.branch_id = default_branch.id
            db.commit()
            db.refresh(student)
        if student.branch and not student.branch.is_active:
            raise HTTPException(status_code=403, detail="Sizning filialingiz vaqtincha faolsizlantirilgan")
        return student.branch_id
    return None


def _resolve_read_branch_id(
    current_user: dict,
    db: Session,
    request: Optional[Request] = None,
    requested_branch_id: Optional[int] = None,
) -> Optional[int]:
    if current_user.get("role") == "admin":
        target_id = _resolve_header_branch_id(request, requested_branch_id)
        if target_id is not None:
            _ensure_branch_exists(db, target_id)
        return target_id
    return _resolve_caller_branch_id(current_user, db)


def _resolve_write_branch_id(
    current_user: dict,
    db: Session,
    request: Optional[Request] = None,
    body_branch_id: Optional[int] = None,
) -> int:
    if current_user.get("role") == "admin":
        target_id = _resolve_header_branch_id(request, body_branch_id)
        if target_id is not None:
            _ensure_branch_exists(db, target_id)
            return target_id
        return ensure_default_branch_and_backfill(db).id
    caller_branch_id = _resolve_caller_branch_id(current_user, db)
    if body_branch_id is not None and body_branch_id != caller_branch_id:
        raise HTTPException(status_code=403, detail="Boshqa filialga ma'lumot qo'shish taqiqlangan")
    return caller_branch_id


def _ensure_same_branch(entity_branch_id: Optional[int], current_user: dict, db: Session) -> None:
    if current_user.get("role") == "admin":
        return
    caller_branch_id = _resolve_caller_branch_id(current_user, db)
    if entity_branch_id != caller_branch_id:
        raise HTTPException(status_code=403, detail="Boshqa filial ma'lumotlariga ruxsat yo'q")


def require_teacher(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    if current_user["role"] not in {"teacher", "admin"}:
        raise HTTPException(status_code=403, detail="Bu amal faqat o'qituvchi yoki admin uchun")
    if current_user["role"] == "teacher":
        teacher = (
            db.query(models.TeacherAccount)
            .filter(models.TeacherAccount.id == current_user["sub"])
            .first()
        )
        if teacher and not teacher.is_active:
            raise HTTPException(status_code=403, detail="O'qituvchi hisobi faolsizlantirilgan")
        if teacher and teacher.branch and not teacher.branch.is_active:
            raise HTTPException(status_code=403, detail="Siz biriktirilgan filial faolsizlantirilgan")
        if not teacher and db.query(models.TeacherAccount).first() is not None:
            raise HTTPException(status_code=401, detail="O'qituvchi hisobi topilmadi")
    return current_user


def require_admin(current_user: dict = Depends(get_current_user)) -> dict:
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Bu amal faqat Super Admin uchun")
    return current_user


def authorize_student(student_id: int, current_user: dict) -> None:
    if current_user["role"] == "student" and current_user["sub"] != student_id:
        raise HTTPException(status_code=403, detail="Bu o'quvchi ma'lumotlariga ruxsat yo'q")


def get_student_accessible_blocks(student: Optional[models.Student], db: Session) -> List[models.Block]:
    if not student:
        return []
    if student.branch_id is None:
        default_branch = ensure_default_branch_and_backfill(db)
        student.branch_id = default_branch.id
        db.commit()
    if student.branch and not student.branch.is_active:
        raise HTTPException(status_code=403, detail="Sizning filialingiz vaqtincha faolsizlantirilgan")
    group_ids = {b.id for b in student.group.blocks} if student.group else set()
    enrolled_ids = {
        e.block_id
        for e in db.query(models.CourseEnrollment)
        .filter(
            models.CourseEnrollment.student_id == student.id,
            models.CourseEnrollment.status == "active",
        )
        .all()
    }
    all_blocks = (
        db.query(models.Block)
        .filter(models.Block.branch_id == student.branch_id)
        .order_by(models.Block.id.asc())
        .all()
    )
    return [
        b
        for b in all_blocks
        if (b.access_mode == "free_all" or b.id in group_ids or b.id in enrolled_ids)
    ]


def authorize_block(block: models.Block, current_user: dict, db: Session) -> None:
    if current_user["role"] == "admin":
        return
    if current_user["role"] == "teacher":
        _ensure_same_branch(block.branch_id, current_user, db)
        return

    student = db.query(models.Student).filter(
        models.Student.id == current_user["sub"]
    ).first()
    if not student:
        raise HTTPException(status_code=403, detail="Bu dars blokiga ruxsat yo'q")
    caller_branch_id = _resolve_caller_branch_id(current_user, db)
    if block.branch_id != caller_branch_id:
        raise HTTPException(status_code=403, detail="Boshqa filial dars blokiga ruxsat yo'q")
    if block.access_mode == "free_all":
        return
    if student.group and block in student.group.blocks:
        return
    enrolled = db.query(models.CourseEnrollment).filter(
        models.CourseEnrollment.student_id == student.id,
        models.CourseEnrollment.block_id == block.id,
        models.CourseEnrollment.status == "active",
    ).first()
    if enrolled:
        return
    raise HTTPException(status_code=403, detail="Bu dars blokiga ruxsat yo'q")


def ensure_username_available(
    db: Session,
    username: str,
    exclude_student_id: Optional[int] = None,
    exclude_teacher_id: Optional[int] = None,
    allow_primary_admin: bool = False,
) -> None:
    clean = username.strip()
    if (clean == "admin" and not allow_primary_admin) or db.query(models.AdminAccount).filter(
        models.AdminAccount.username == clean
    ).first():
        raise HTTPException(status_code=400, detail="Ushbu login band")

    teacher_q = db.query(models.TeacherAccount).filter(models.TeacherAccount.username == clean)
    if exclude_teacher_id is not None:
        teacher_q = teacher_q.filter(models.TeacherAccount.id != exclude_teacher_id)
    if teacher_q.first():
        raise HTTPException(status_code=400, detail="Ushbu login allaqachon band")

    student_q = db.query(models.Student).filter(models.Student.username == clean)
    if exclude_student_id is not None:
        student_q = student_q.filter(models.Student.id != exclude_student_id)
    if student_q.first():
        raise HTTPException(status_code=400, detail="Ushbu login allaqachon band")


def ensure_student_username_available(db: Session, username: str) -> None:
    ensure_username_available(db, username)


def sanitize_stored_media_url(url: str | None) -> str | None:
    if not url:
        return url
    clean = url.strip()
    clean = re.sub(r"^https?://(?:localhost|127\.0\.0\.1)(?::\d+)?(/uploads/.*)", r"\1", clean)
    return clean


def student_topic_payload(
    topic: models.Topic,
    student_id: int,
    db: Session = None,
    attempt: models.QuizAttempt = None,
    is_lesson_completed: bool = False,
) -> dict:
    passing_score = topic.passing_score if topic.passing_score is not None else 70
    clean_video_url = sanitize_stored_media_url(topic.video_url)
    clean_content = topic.content
    if clean_content:
        clean_content = re.sub(r"https?://(?:localhost|127\.0\.0\.1)(?::\d+)?(/uploads/[^\s\"'>]+)", r"\1", clean_content)

    payload = {
        "id": topic.id,
        "block_id": topic.block_id,
        "title": topic.title,
        "video_url": clean_video_url,
        "content": clean_content,
        "order_index": topic.order_index,
        "item_type": topic.item_type,
        "quiz_data": topic.quiz_data,
        "passing_score": passing_score,
        "completed": False,
        "is_locked": False,
        "locked_reason": None,
        "attempt": None,
    }
    if topic.item_type == "quiz":
        if attempt is None and db is not None:
            attempt = db.query(models.QuizAttempt).filter(
                models.QuizAttempt.student_id == student_id,
                models.QuizAttempt.topic_id == topic.id,
            ).first()

        if attempt is not None:
            score_pct = round((attempt.best_score / (attempt.total_questions or 1)) * 100)
            is_passed = score_pct >= passing_score
            payload["completed"] = is_passed
            questions = json.loads(attempt.results_data) if attempt.results_data else None
            answers = json.loads(attempt.answers_data) if attempt.answers_data else {}
            payload["attempt"] = {
                "id": attempt.id,
                "correct": attempt.best_score,
                "incorrect": max(0, attempt.total_questions - attempt.best_score),
                "total": attempt.total_questions,
                "score": attempt.best_score,
                "best_score": attempt.best_score,
                "percentage": score_pct,
                "is_passed": is_passed,
                "passing_score": passing_score,
                "attempt_count": attempt.attempt_count,
                "created_at": (attempt.created_at or attempt.updated_at).isoformat() if (attempt.created_at or attempt.updated_at) else None,
                "questions": questions,
                "answers": answers,
            }
        else:
            try:
                questions = parse_quiz_data(topic.quiz_data)
            except ValueError as exc:
                raise HTTPException(status_code=422, detail=str(exc)) from exc
            payload["quiz_data"] = public_quiz_data(
                questions, SECRET_KEY, student_id, topic.id
            )
    else:
        if is_lesson_completed:
            payload["completed"] = True
        elif db is not None:
            comp = db.query(models.LessonCompletion).filter(
                models.LessonCompletion.student_id == student_id,
                models.LessonCompletion.topic_id == topic.id,
            ).first()
            if comp is not None:
                payload["completed"] = True
    return payload


def seed_from_template_if_empty(db: Session):
    # If blocks already exist, do not re-seed
    if db.query(models.Block).first() is not None:
        return

    import sqlite3
    seed_db_path = Path(__file__).resolve().parent / "pisa_backend.db"
    if not seed_db_path.exists():
        return

    try:
        conn = sqlite3.connect(seed_db_path)
        cur = conn.cursor()

        # 1. Blocks
        cur.execute("SELECT id, title, category, desc, topics, badge, badge_class FROM blocks")
        for row in cur.fetchall():
            db.add(models.Block(
                id=row[0], title=row[1], category=row[2], desc=row[3],
                topics=row[4], badge=row[5], badge_class=row[6]
            ))
        db.commit()

        # 2. Topics
        cur.execute("SELECT id, block_id, title, video_url, content, order_index, item_type, quiz_data FROM topics")
        for row in cur.fetchall():
            clean_seed_video = sanitize_stored_media_url(row[3])
            clean_seed_content = row[4]
            if clean_seed_content:
                clean_seed_content = re.sub(r"https?://(?:localhost|127\.0\.0\.1)(?::\d+)?(/uploads/[^\s\"'>]+)", r"\1", clean_seed_content)
            db.add(models.Topic(
                id=row[0], block_id=row[1], title=row[2], video_url=clean_seed_video,
                content=clean_seed_content, order_index=row[5], item_type=row[6], quiz_data=row[7]
            ))
        db.commit()

        # 3. Groups
        cur.execute("SELECT id, name, desc FROM groups")
        for row in cur.fetchall():
            db.add(models.Group(id=row[0], name=row[1], desc=row[2]))
        db.commit()

        # 4. Block-Group associations
        cur.execute("SELECT block_id, group_id FROM block_group")
        for row in cur.fetchall():
            db.execute(models.block_group_association.insert().values(block_id=row[0], group_id=row[1]))
        db.commit()

        # 5. Students
        cur.execute("SELECT id, name, initials, username, password, color, group_id, score FROM students")
        for row in cur.fetchall():
            db.add(models.Student(
                id=row[0], name=row[1], initials=row[2], username=row[3],
                password=row[4], color=row[5], group_id=row[6], score=row[7]
            ))
        db.commit()

        # Reset Postgres sequences if using postgresql
        from database import SQLALCHEMY_DATABASE_URL
        if not SQLALCHEMY_DATABASE_URL.startswith("sqlite"):
            from sqlalchemy import text
            for table in ["settings", "blocks", "topics", "groups", "students", "quiz_attempts"]:
                try:
                    db.execute(text(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), coalesce(max(id), 1), max(id) IS NOT null) FROM {table}"))
                    db.commit()
                except Exception:
                    pass
        conn.close()
    except Exception as e:
        print("Seed template error:", e)


def ensure_quiz_attempts_columns():
    try:
        with engine.connect() as conn:
            if engine.dialect.name == "sqlite":
                cursor = conn.connection.cursor()
                cursor.execute("PRAGMA table_info(quiz_attempts)")
                columns = [row[1] for row in cursor.fetchall()]
                if "answers_data" not in columns:
                    cursor.execute("ALTER TABLE quiz_attempts ADD COLUMN answers_data TEXT")
                if "results_data" not in columns:
                    cursor.execute("ALTER TABLE quiz_attempts ADD COLUMN results_data TEXT")
                if "created_at" not in columns:
                    cursor.execute("ALTER TABLE quiz_attempts ADD COLUMN created_at DATETIME")
                
                cursor.execute("PRAGMA table_info(topics)")
                t_cols = [row[1] for row in cursor.fetchall()]
                if "passing_score" not in t_cols:
                    cursor.execute("ALTER TABLE topics ADD COLUMN passing_score INTEGER DEFAULT 70")
                cursor.execute("DROP TABLE IF EXISTS market_purchases")
                cursor.execute("DROP TABLE IF EXISTS coin_transactions")
                cursor.execute("DROP TABLE IF EXISTS market_items")

                cursor.execute("PRAGMA table_info(blocks)")
                b_cols = [row[1] for row in cursor.fetchall()]
                if b_cols:
                    if "access_mode" not in b_cols:
                        cursor.execute("ALTER TABLE blocks ADD COLUMN access_mode TEXT NOT NULL DEFAULT 'groups'")
                    if "price_uzs" not in b_cols:
                        cursor.execute("ALTER TABLE blocks ADD COLUMN price_uzs INTEGER NOT NULL DEFAULT 0")
                    if "payment_card_number" not in b_cols:
                        cursor.execute("ALTER TABLE blocks ADD COLUMN payment_card_number TEXT")
                    if "payment_card_holder" not in b_cols:
                        cursor.execute("ALTER TABLE blocks ADD COLUMN payment_card_holder TEXT")
                    if "auto_unlock" not in b_cols:
                        cursor.execute("ALTER TABLE blocks ADD COLUMN auto_unlock BOOLEAN NOT NULL DEFAULT 0")
                    if "branch_id" not in b_cols:
                        cursor.execute("ALTER TABLE blocks ADD COLUMN branch_id INTEGER")

                for tbl_name in ("groups", "students", "teachers"):
                    cursor.execute(f"PRAGMA table_info({tbl_name})")
                    tbl_cols = [row[1] for row in cursor.fetchall()]
                    if tbl_cols and "branch_id" not in tbl_cols:
                        cursor.execute(f"ALTER TABLE {tbl_name} ADD COLUMN branch_id INTEGER")
                    if tbl_name == "students" and tbl_cols and "balance_uzs" not in tbl_cols:
                        cursor.execute("ALTER TABLE students ADD COLUMN balance_uzs INTEGER NOT NULL DEFAULT 0")

                cursor.execute("PRAGMA table_info(settings)")
                st_cols = [row[1] for row in cursor.fetchall()]
                if st_cols:
                    if "default_card_number" not in st_cols:
                        cursor.execute("ALTER TABLE settings ADD COLUMN default_card_number TEXT")
                    if "default_card_holder" not in st_cols:
                        cursor.execute("ALTER TABLE settings ADD COLUMN default_card_holder TEXT")
                    if "admin_contact" not in st_cols:
                        cursor.execute("ALTER TABLE settings ADD COLUMN admin_contact TEXT")

                cursor.execute("""
                    CREATE TABLE IF NOT EXISTS lesson_completions (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        student_id INTEGER NOT NULL,
                        topic_id INTEGER NOT NULL,
                        completed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        CONSTRAINT uq_student_lesson_completion UNIQUE (student_id, topic_id),
                        FOREIGN KEY(student_id) REFERENCES students(id),
                        FOREIGN KEY(topic_id) REFERENCES topics(id)
                    )
                """)
                cursor.execute("CREATE INDEX IF NOT EXISTS ix_lesson_completions_student_id ON lesson_completions (student_id)")
                cursor.execute("CREATE INDEX IF NOT EXISTS ix_lesson_completions_topic_id ON lesson_completions (topic_id)")
                conn.connection.commit()
            else:
                conn.execute(text("ALTER TABLE quiz_attempts ADD COLUMN IF NOT EXISTS answers_data TEXT"))
                conn.execute(text("ALTER TABLE quiz_attempts ADD COLUMN IF NOT EXISTS results_data TEXT"))
                conn.execute(text("ALTER TABLE quiz_attempts ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP"))
                conn.execute(text("ALTER TABLE topics ADD COLUMN IF NOT EXISTS passing_score INTEGER DEFAULT 70"))
                conn.execute(text("DROP TABLE IF EXISTS market_purchases"))
                conn.execute(text("DROP TABLE IF EXISTS coin_transactions"))
                conn.execute(text("DROP TABLE IF EXISTS market_items"))
                conn.execute(text("ALTER TABLE blocks ADD COLUMN IF NOT EXISTS access_mode VARCHAR NOT NULL DEFAULT 'groups'"))
                conn.execute(text("ALTER TABLE blocks ADD COLUMN IF NOT EXISTS price_uzs INTEGER NOT NULL DEFAULT 0"))
                conn.execute(text("ALTER TABLE blocks ADD COLUMN IF NOT EXISTS payment_card_number VARCHAR"))
                conn.execute(text("ALTER TABLE blocks ADD COLUMN IF NOT EXISTS payment_card_holder VARCHAR"))
                conn.execute(text("ALTER TABLE blocks ADD COLUMN IF NOT EXISTS auto_unlock BOOLEAN NOT NULL DEFAULT FALSE"))
                conn.execute(text("ALTER TABLE blocks ADD COLUMN IF NOT EXISTS branch_id INTEGER"))
                conn.execute(text("ALTER TABLE groups ADD COLUMN IF NOT EXISTS branch_id INTEGER"))
                conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS branch_id INTEGER"))
                conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS balance_uzs INTEGER NOT NULL DEFAULT 0"))
                conn.execute(text("ALTER TABLE teachers ADD COLUMN IF NOT EXISTS branch_id INTEGER"))
                conn.execute(text("ALTER TABLE settings ADD COLUMN IF NOT EXISTS default_card_number VARCHAR"))
                conn.execute(text("ALTER TABLE settings ADD COLUMN IF NOT EXISTS default_card_holder VARCHAR"))
                conn.execute(text("ALTER TABLE settings ADD COLUMN IF NOT EXISTS admin_contact VARCHAR"))
                conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS lesson_completions (
                        id SERIAL PRIMARY KEY,
                        student_id INTEGER NOT NULL,
                        topic_id INTEGER NOT NULL,
                        completed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        CONSTRAINT uq_student_lesson_completion UNIQUE (student_id, topic_id)
                    )
                """))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_lesson_completions_student_id ON lesson_completions (student_id)"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_lesson_completions_topic_id ON lesson_completions (topic_id)"))
                conn.commit()
    except Exception as e:
        print("ensure_quiz_attempts_columns notice:", e)

# Ensure schema migrations are applied immediately on import
ensure_quiz_attempts_columns()


# ========================================
# GAMIFICATION & LEADERBOARD HELPERS
# ========================================

def get_student_level_info(score: int) -> dict:
    score = max(0, score or 0)
    if score <= 100:
        level = 1
        title = "Boshlang'ich"
        badge_color = "emerald"
        icon = "fa-seedling"
        min_xp = 0
        max_xp = 100
        next_level_xp = 101
        xp_needed = max(0, 101 - score)
        progress_pct = min(100, max(0, round((score / 100) * 100)))
    elif score <= 300:
        level = 2
        title = "Izlanuvchi"
        badge_color = "blue"
        icon = "fa-compass"
        min_xp = 101
        max_xp = 300
        next_level_xp = 301
        xp_needed = max(0, 301 - score)
        progress_pct = min(100, max(0, round(((score - 100) / 200) * 100)))
    elif score <= 700:
        level = 3
        title = "Bilimdon"
        badge_color = "purple"
        icon = "fa-graduation-cap"
        min_xp = 301
        max_xp = 700
        next_level_xp = 701
        xp_needed = max(0, 701 - score)
        progress_pct = min(100, max(0, round(((score - 300) / 400) * 100)))
    elif score <= 1500:
        level = 4
        title = "Mutaxassis"
        badge_color = "amber"
        icon = "fa-award"
        min_xp = 701
        max_xp = 1500
        next_level_xp = 1501
        xp_needed = max(0, 1501 - score)
        progress_pct = min(100, max(0, round(((score - 700) / 800) * 100)))
    else:
        level = 5
        title = "Grandmaster"
        badge_color = "rose"
        icon = "fa-crown"
        min_xp = 1501
        max_xp = None
        next_level_xp = None
        xp_needed = 0
        progress_pct = 100

    return {
        "level": level,
        "title": title,
        "badge_color": badge_color,
        "icon": icon,
        "current_xp": score,
        "min_xp": min_xp,
        "max_xp": max_xp,
        "next_level_xp": next_level_xp,
        "xp_needed": xp_needed,
        "progress_pct": progress_pct,
    }


def recalculate_student_score(student_id: int, db: Session) -> int:
    lessons_count = db.query(models.LessonCompletion).filter(
        models.LessonCompletion.student_id == student_id
    ).count()

    attempts = db.query(models.QuizAttempt).filter(
        models.QuizAttempt.student_id == student_id
    ).all()

    quiz_xp = 0
    for att in attempts:
        total_q = att.total_questions or 1
        best_c = att.best_score or 0
        topic = att.topic
        pass_req = topic.passing_score if (topic and topic.passing_score is not None) else 70
        pct = round((best_c / total_q) * 100)

        # 10 XP per correct question
        base_xp = best_c * 10
        # +30 XP bonus if passed
        pass_bonus = 30 if pct >= pass_req else 0
        # +50 XP bonus if 100% perfect
        perfect_bonus = 50 if (best_c == total_q and total_q > 0) else 0

        quiz_xp += (base_xp + pass_bonus + perfect_bonus)

    total_xp = (lessons_count * 20) + quiz_xp
    student = db.query(models.Student).filter(models.Student.id == student_id).first()
    if student:
        student.score = total_xp
        db.commit()
    return total_xp


def get_student_stats(student_id: int, db: Session) -> dict:
    completions_count = db.query(models.LessonCompletion).filter(
        models.LessonCompletion.student_id == student_id
    ).count()
    attempts = db.query(models.QuizAttempt).filter(
        models.QuizAttempt.student_id == student_id
    ).all()

    total_questions = sum(a.total_questions for a in attempts)
    total_correct = sum(a.best_score for a in attempts)
    accuracy_pct = round((total_correct / (total_questions or 1)) * 100) if total_questions > 0 else 0
    passed_quizzes = 0
    perfect_quizzes = 0

    for a in attempts:
        t_pass = (a.topic.passing_score if a.topic and a.topic.passing_score is not None else 70)
        pct = round((a.best_score / (a.total_questions or 1)) * 100)
        if pct >= t_pass:
            passed_quizzes += 1
        if a.best_score == a.total_questions and a.total_questions > 0:
            perfect_quizzes += 1

    return {
        "completed_lessons": completions_count,
        "completed_quizzes": len(attempts),
        "total_completed": completions_count + len(attempts),
        "total_questions": total_questions,
        "total_correct": total_correct,
        "accuracy_pct": accuracy_pct,
        "passed_quizzes": passed_quizzes,
        "perfect_quizzes": perfect_quizzes,
    }


def get_leaderboard_data(
    db: Session,
    group_id: Optional[int] = None,
    branch_id: Optional[int] = None,
) -> List[dict]:
    query = db.query(models.Student)
    if branch_id is not None:
        query = query.filter(models.Student.branch_id == branch_id)
    if group_id:
        query = query.filter(models.Student.group_id == group_id)
    students = query.all()

    # Pre-fetch completions and attempts in bulk
    all_completions = db.query(models.LessonCompletion).all()
    student_lessons_map = {}
    for c in all_completions:
        student_lessons_map[c.student_id] = student_lessons_map.get(c.student_id, 0) + 1

    all_attempts = db.query(models.QuizAttempt).all()
    student_attempts_map = {}
    for a in all_attempts:
        student_attempts_map.setdefault(a.student_id, []).append(a)

    board = []
    for s in students:
        lessons_cnt = student_lessons_map.get(s.id, 0)
        s_attempts = student_attempts_map.get(s.id, [])
        quizzes_cnt = len(s_attempts)
        total_questions = sum(a.total_questions for a in s_attempts)
        total_correct = sum(a.best_score for a in s_attempts)
        accuracy_pct = round((total_correct / (total_questions or 1)) * 100) if total_questions > 0 else 0
        total_completed = lessons_cnt + quizzes_cnt

        level_info = get_student_level_info(s.score)

        board.append({
            "id": s.id,
            "name": s.name,
            "initials": s.initials,
            "username": s.username,
            "color": s.color,
            "score": s.score,
            "group_id": s.group_id,
            "group_name": s.group.name if s.group else "Noma'lum",
            "branch_id": s.branch_id,
            "branch_name": s.branch.name if s.branch else DEFAULT_BRANCH_NAME,
            "accuracy_pct": accuracy_pct,
            "completed_lessons": lessons_cnt,
            "completed_quizzes": quizzes_cnt,
            "total_completed": total_completed,
            "total_questions": total_questions,
            "total_correct": total_correct,
            "level_info": level_info,
        })

    # Multi-factor sort:
    # 1. Total score (XP) descending
    # 2. Accuracy % descending
    # 3. Total completed tasks descending
    # 4. ID ascending
    board.sort(key=lambda x: (-x["score"], -x["accuracy_pct"], -x["total_completed"], x["id"]))

    for idx, item in enumerate(board, start=1):
        item["rank"] = idx

    return board


def migrate_student_scores(db: Session):
    try:
        students = db.query(models.Student).all()
        for s in students:
            recalculate_student_score(s.id, db)
    except Exception as e:
        print("migrate_student_scores notice:", e)


def normalize_stored_video_urls(db: Session):
    try:
        topics = db.query(models.Topic).all()
        updated_count = 0
        for t in topics:
            if t.video_url and ("localhost" in t.video_url or "127.0.0.1" in t.video_url):
                new_url = sanitize_stored_media_url(t.video_url)
                if new_url != t.video_url:
                    t.video_url = new_url
                    updated_count += 1
            if t.content and ("localhost" in t.content or "127.0.0.1" in t.content):
                new_content = re.sub(r"https?://(?:localhost|127\.0\.0\.1)(?::\d+)?(/uploads/[^\s\"'>]+)", r"\1", t.content)
                if new_content != t.content:
                    t.content = new_content
                    updated_count += 1
        if updated_count > 0:
            db.commit()
            print(f"[MIGRATION] Successfully normalized {updated_count} topic video/content URLs.")
    except Exception as e:
        print("[MIGRATION] Error normalizing video URLs:", e)


def seed_admin_account_if_empty(db: Session):
    if db.query(models.AdminAccount).first() is None:
        default_admin = models.AdminAccount(
            username="izzatbek",
            password=hash_password(SUPERADMIN_PASSWORD or DEFAULT_SUPERADMIN_PASSWORD),
            name="Izzatbek (Super Admin)",
            created_at=datetime.utcnow(),
        )
        db.add(default_admin)
        db.commit()
        return

    if SUPERADMIN_PASSWORD:
        for account in db.query(models.AdminAccount).all():
            if verify_password(DEFAULT_SUPERADMIN_PASSWORD, account.password)[0]:
                account.password = hash_password(SUPERADMIN_PASSWORD)
        db.commit()


def seed_primary_teacher_from_settings(db: Session) -> Optional[models.TeacherAccount]:
    settings = db.query(models.Settings).first()
    if not settings:
        return None

    primary = (
        db.query(models.TeacherAccount)
        .filter(models.TeacherAccount.is_primary == True)
        .first()
    )
    if not primary:
        primary = (
            db.query(models.TeacherAccount)
            .filter(models.TeacherAccount.username == "admin")
            .first()
        )

    default_branch = ensure_default_branch_and_backfill(db)
    if not primary:
        primary = models.TeacherAccount(
            name=settings.name or "Jasur O'qituvchi",
            username="admin",
            email=settings.email,
            password=settings.password,
            specialty="Asosiy o'qituvchi",
            avatar_url=settings.avatar_url or "https://placehold.co/100x100/6366f1/ffffff?text=Teacher",
            is_active=True,
            is_primary=True,
            branch_id=default_branch.id,
            created_at=datetime.utcnow(),
        )
        db.add(primary)
        db.commit()
        db.refresh(primary)
    else:
        changed = False
        if not primary.is_primary:
            primary.is_primary = True
            changed = True
        if primary.branch_id is None:
            primary.branch_id = default_branch.id
            changed = True
        if settings.password and primary.password != settings.password:
            primary.password = settings.password
            changed = True
        if changed:
            db.commit()
            db.refresh(primary)
    return primary


def init_db(db: Session):
    models.Base.metadata.create_all(bind=engine)
    ensure_quiz_attempts_columns()
    ensure_default_branch_and_backfill(db)
    settings = db.query(models.Settings).first()
    if not settings:
        default_settings = models.Settings(
            name="Jasur O'qituvchi",
            email="jasur@qecschool.uz",
            password="admin", # Default password for teacher
            avatar_url="https://placehold.co/100x100/6366f1/ffffff?text=Teacher",
            logo_url="/uploads/logo_qec_school.webp",
            theme="light"
        )
        db.add(default_settings)
        db.commit()
    elif settings and ("text=EM" in (settings.logo_url or "") or not settings.logo_url):
        settings.logo_url = "/uploads/logo_qec_school.webp"
        db.commit()
    seed_admin_account_if_empty(db)
    seed_primary_teacher_from_settings(db)
    ensure_default_branch_and_backfill(db)


@app.on_event("startup")
def startup_event():
    import logging
    max_retries = 5
    for attempt in range(max_retries):
        try:
            db = SessionLocal()
            try:
                init_db(db)
                seed_from_template_if_empty(db)
                normalize_stored_video_urls(db)
                migrate_student_scores(db)
                settings = db.query(models.Settings).first()
                if settings and not settings.password.startswith(PASSWORD_PREFIX):
                    settings.password = hash_password(
                        INITIAL_ADMIN_PASSWORD or settings.password
                    )
                    db.commit()
                elif settings and INITIAL_ADMIN_PASSWORD and os.getenv("OVERWRITE_ADMIN_PASSWORD", "false").lower() in ("true", "1", "yes"):
                    settings.password = hash_password(INITIAL_ADMIN_PASSWORD)
                    db.commit()
                seed_primary_teacher_from_settings(db)
                ensure_default_branch_and_backfill(db)
                break
            finally:
                db.close()
        except Exception as exc:
            logging.warning(f"Database init attempt {attempt + 1}/{max_retries} failed: {exc}")
            if attempt < max_retries - 1:
                time.sleep(2)
            else:
                logging.error("Database initialization failed after retries.")


@app.get("/health")
def health_check():
    return {"status": "ok"}

# ========================================
# AUTH ENDPOINTS
# ========================================

LOGIN_MAX_FAILURES = 8
LOGIN_WINDOW_SECONDS = 300
_login_failures: Dict[str, List[float]] = {}
_login_lock = threading.Lock()


def _recent_login_failures(key: str) -> List[float]:
    now = time.monotonic()
    recent = [t for t in _login_failures.get(key, []) if now - t < LOGIN_WINDOW_SECONDS]
    if recent:
        _login_failures[key] = recent
    else:
        _login_failures.pop(key, None)
    return recent


@app.post("/api/auth/login")
def login(login_data: schemas.LoginRequest, request: Request, db: Session = Depends(get_db)):
    # Bitta manzildan bitta loginga ketma-ket xato urinishlar cheklanadi
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    address = forwarded or (request.client.host if request.client else "")
    key = f"{address}|{login_data.username.strip().lower()[:80]}"
    with _login_lock:
        if len(_recent_login_failures(key)) >= LOGIN_MAX_FAILURES:
            raise HTTPException(
                status_code=429,
                detail="Juda ko'p xato urinish. 5 daqiqadan keyin qayta urinib ko'ring.",
            )
    try:
        result = _login(login_data, db)
    except HTTPException as exc:
        if exc.status_code == 401:
            with _login_lock:
                if len(_login_failures) > 5000:
                    for old_key in list(_login_failures):
                        _recent_login_failures(old_key)
                _login_failures.setdefault(key, []).append(time.monotonic())
        raise
    with _login_lock:
        _login_failures.pop(key, None)

    # Standart parol bilan kirilgan bo'lsa, panel ogohlantirish ko'rsatadi
    result["uses_default_password"] = (
        result["role"] == "admin" and login_data.password == DEFAULT_SUPERADMIN_PASSWORD
    ) or (result["role"] == "teacher" and login_data.password in DEFAULT_TEACHER_PASSWORDS)
    return result


def _login(login_data: schemas.LoginRequest, db: Session) -> dict:
    clean_username = login_data.username.strip()
    settings = db.query(models.Settings).first()

    teacher = (
        db.query(models.TeacherAccount)
        .filter(models.TeacherAccount.username == clean_username)
        .first()
    )
    if not teacher and clean_username:
        teacher = (
            db.query(models.TeacherAccount)
            .filter(
                models.TeacherAccount.email.isnot(None),
                models.TeacherAccount.email == clean_username,
            )
            .first()
        )

    if teacher:
        valid, legacy_password = verify_password(login_data.password, teacher.password)
        if not valid and teacher.is_primary:
            defaults = set(DEFAULT_TEACHER_PASSWORDS)
            if INITIAL_ADMIN_PASSWORD:
                defaults.add(INITIAL_ADMIN_PASSWORD)
            if login_data.password in defaults:
                for default_pwd in defaults:
                    if verify_password(default_pwd, teacher.password)[0]:
                        valid = True
                        legacy_password = True
                        break
        if valid:
            if not teacher.is_active:
                raise HTTPException(status_code=403, detail="O'qituvchi hisobingiz faolsizlantirilgan")
            if teacher.branch_id is None:
                teacher.branch_id = ensure_default_branch_and_backfill(db).id
                db.commit()
                db.refresh(teacher)
            if teacher.branch and not teacher.branch.is_active:
                raise HTTPException(status_code=403, detail="Siz biriktirilgan filial faolsizlantirilgan")
            if legacy_password:
                hashed = hash_password(login_data.password)
                teacher.password = hashed
                if teacher.is_primary and settings:
                    settings.password = hashed
                db.commit()
            return {
                "role": "teacher",
                "id": teacher.id,
                "username": teacher.username,
                "name": teacher.name,
                "specialty": teacher.specialty,
                "avatar_url": teacher.avatar_url,
                "is_primary": bool(teacher.is_primary),
                "branch_id": teacher.branch_id,
                "branch_name": teacher.branch.name if teacher.branch else DEFAULT_BRANCH_NAME,
                "access_token": create_access_token("teacher", teacher.id),
            }

    if not teacher and settings and clean_username in {"admin", settings.email}:
        valid, legacy_password = verify_password(login_data.password, settings.password)
        if not valid:
            defaults = set(DEFAULT_TEACHER_PASSWORDS)
            if INITIAL_ADMIN_PASSWORD:
                defaults.add(INITIAL_ADMIN_PASSWORD)
            if login_data.password in defaults:
                for default_pwd in defaults:
                    if verify_password(default_pwd, settings.password)[0]:
                        valid = True
                        legacy_password = True
                        break
        if valid:
            if legacy_password:
                settings.password = hash_password(login_data.password)
                db.commit()
            primary_teacher = seed_primary_teacher_from_settings(db)
            teacher_id = primary_teacher.id if primary_teacher else 1
            return {
                "role": "teacher",
                "id": teacher_id,
                "username": "admin",
                "name": settings.name,
                "is_primary": True,
                "branch_id": primary_teacher.branch_id if primary_teacher else None,
                "branch_name": (
                    primary_teacher.branch.name
                    if (primary_teacher and primary_teacher.branch)
                    else DEFAULT_BRANCH_NAME
                ),
                "access_token": create_access_token("teacher", teacher_id),
            }

    admin_account = db.query(models.AdminAccount).filter(
        models.AdminAccount.username == login_data.username
    ).first()
    if admin_account:
        valid, legacy_password = verify_password(login_data.password, admin_account.password)
        if valid:
            if legacy_password:
                admin_account.password = hash_password(login_data.password)
                db.commit()
            return {
                "role": "admin",
                "id": admin_account.id,
                "username": admin_account.username,
                "name": admin_account.name,
                "access_token": create_access_token("admin", admin_account.id),
            }

    student = db.query(models.Student).filter(
        models.Student.username == login_data.username
    ).first()
    if student:
        valid, legacy_password = verify_password(login_data.password, student.password)
        if valid:
            if student.branch_id is None:
                student.branch_id = ensure_default_branch_and_backfill(db).id
                db.commit()
                db.refresh(student)
            if student.branch and not student.branch.is_active:
                raise HTTPException(status_code=403, detail="Sizning filialingiz vaqtincha faolsizlantirilgan")
            if legacy_password:
                student.password = hash_password(login_data.password)
                db.commit()
            return {
                "role": "student",
                "id": student.id,
                "name": student.name,
                "balance_uzs": student.balance_uzs or 0,
                "branch_id": student.branch_id,
                "branch_name": student.branch.name if student.branch else DEFAULT_BRANCH_NAME,
                "access_token": create_access_token("student", student.id),
            }

    raise HTTPException(status_code=401, detail="Login yoki parol noto'g'ri")

async def _save_upload_file(
    file: UploadFile,
    allowed_types: Dict[str, str],
    max_bytes: int,
    max_mb_label: int,
) -> str:
    extension = allowed_types.get(file.content_type)
    if not extension:
        raise HTTPException(status_code=415, detail="Bu fayl turi qo'llab-quvvatlanmaydi")

    filename = f"{uuid.uuid4().hex}{extension}"
    file_path = UPLOADS_DIR / filename
    total_bytes = 0
    succeeded = False
    try:
        with file_path.open("wb") as output:
            while chunk := await file.read(1024 * 1024):
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise HTTPException(
                        status_code=413,
                        detail=f"Fayl hajmi {max_mb_label} MB dan oshmasligi kerak",
                    )
                output.write(chunk)
        succeeded = True
    finally:
        if not succeeded:
            file_path.unlink(missing_ok=True)
        await file.close()

    return f"/uploads/{filename}"


@app.post("/api/upload")
async def upload_file(
    file: UploadFile = File(...),
    _teacher: dict = Depends(require_teacher),
):
    allowed_types = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/gif": ".gif",
        "image/webp": ".webp",
        "video/mp4": ".mp4",
        "video/webm": ".webm",
        "video/ogg": ".ogv",
    }
    url = await _save_upload_file(file, allowed_types, 100 * 1024 * 1024, 100)
    return {"url": url}


@app.post("/api/student/premium/receipt")
async def upload_student_receipt(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    if current_user["role"] != "student":
        raise HTTPException(status_code=403, detail="Faqat o'quvchi chek yuklashi mumkin")
    allowed_types = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/gif": ".gif",
        "image/webp": ".webp",
    }
    url = await _save_upload_file(file, allowed_types, 10 * 1024 * 1024, 10)
    return {"url": url}

# ========================================
# TEACHER PANEL ENDPOINTS
# ========================================

def _resolve_active_teacher(current_user: dict, db: Session) -> Optional[models.TeacherAccount]:
    if current_user.get("role") != "teacher":
        return None
    return (
        db.query(models.TeacherAccount)
        .filter(models.TeacherAccount.id == current_user["sub"])
        .first()
    )


def _teacher_settings_payload(
    db_settings: models.Settings,
    teacher: Optional[models.TeacherAccount] = None,
) -> dict:
    use_teacher = teacher is not None and not teacher.is_primary
    return {
        "id": db_settings.id,
        "name": teacher.name if use_teacher else db_settings.name,
        "email": (teacher.email or "") if use_teacher else db_settings.email,
        "avatar_url": (teacher.avatar_url or db_settings.avatar_url) if use_teacher else db_settings.avatar_url,
        "logo_url": db_settings.logo_url,
        "theme": db_settings.theme,
        "default_card_number": db_settings.default_card_number,
        "default_card_holder": db_settings.default_card_holder,
        "admin_contact": db_settings.admin_contact,
    }


@app.get("/api/teacher/settings", response_model=schemas.Settings)
def get_settings(
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_settings = db.query(models.Settings).first()
    if not db_settings:
        raise HTTPException(status_code=404, detail="Settings not found")
    teacher = _resolve_active_teacher(current_user, db)
    return _teacher_settings_payload(db_settings, teacher)


@app.put("/api/teacher/settings", response_model=schemas.Settings)
def update_settings(
    settings: schemas.SettingsBase,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_settings = db.query(models.Settings).first()
    if not db_settings:
        raise HTTPException(status_code=404, detail="Settings not found")

    teacher = _resolve_active_teacher(current_user, db)
    if teacher and not teacher.is_primary:
        if settings.name.strip():
            teacher.name = settings.name.strip()
        teacher.email = settings.email.strip() or None
        if settings.avatar_url.strip():
            teacher.avatar_url = settings.avatar_url.strip()
        db.commit()
        db.refresh(teacher)
        return _teacher_settings_payload(db_settings, teacher)

    db_settings.name = settings.name
    db_settings.email = settings.email
    db_settings.avatar_url = settings.avatar_url
    db_settings.logo_url = settings.logo_url
    db_settings.theme = settings.theme
    if current_user.get("role") == "admin":
        if settings.default_card_number is not None:
            db_settings.default_card_number = _normalize_card_number(settings.default_card_number)
        if settings.default_card_holder is not None:
            db_settings.default_card_holder = settings.default_card_holder.strip() or None
        if settings.admin_contact is not None:
            db_settings.admin_contact = settings.admin_contact.strip() or None

    primary = (
        teacher
        if (teacher and teacher.is_primary)
        else db.query(models.TeacherAccount).filter(models.TeacherAccount.is_primary == True).first()
    )
    if primary:
        primary.name = db_settings.name
        primary.email = db_settings.email
        primary.avatar_url = db_settings.avatar_url

    db.commit()
    db.refresh(db_settings)
    return db_settings


@app.put("/api/teacher/password")
def update_teacher_password(
    password_change: schemas.TeacherPasswordChange,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    teacher = _resolve_active_teacher(current_user, db)
    if teacher and not teacher.is_primary:
        valid, _legacy_password = verify_password(
            password_change.current_password, teacher.password
        )
        if not valid:
            raise HTTPException(status_code=400, detail="Amaldagi parol noto'g'ri")
        teacher.password = hash_password(password_change.new_password)
        db.commit()
        return {"message": "Parol muvaffaqiyatli yangilandi"}

    settings = db.query(models.Settings).first()
    if not settings:
        raise HTTPException(status_code=404, detail="Settings not found")
    valid, _legacy_password = verify_password(
        password_change.current_password, settings.password
    )
    if not valid:
        raise HTTPException(status_code=400, detail="Amaldagi parol noto'g'ri")

    hashed = hash_password(password_change.new_password)
    settings.password = hashed
    primary = (
        teacher
        if (teacher and teacher.is_primary)
        else db.query(models.TeacherAccount).filter(models.TeacherAccount.is_primary == True).first()
    )
    if primary:
        primary.password = hashed
    db.commit()
    return {"message": "Parol muvaffaqiyatli yangilandi"}


@app.get("/api/teacher/dashboard")
def get_dashboard(
    request: Request,
    branch_id: Optional[int] = None,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    effective_branch_id = _resolve_read_branch_id(current_user, db, request, branch_id)
    student_q = db.query(models.Student)
    group_q = db.query(models.Group)
    block_q = db.query(models.Block)
    if effective_branch_id is not None:
        student_q = student_q.filter(models.Student.branch_id == effective_branch_id)
        group_q = group_q.filter(models.Group.branch_id == effective_branch_id)
        block_q = block_q.filter(models.Block.branch_id == effective_branch_id)

    students = student_q.all()
    total_students = len(students)
    active_groups = group_q.count()
    total_blocks = block_q.count()
    avg_score = sum(s.score for s in students) / total_students if total_students else 0

    branch_name = None
    if effective_branch_id is not None:
        br = db.query(models.Branch).filter(models.Branch.id == effective_branch_id).first()
        branch_name = br.name if br else None

    return {
        "students": total_students,
        "groups": active_groups,
        "blocks": total_blocks,
        "avg_score": round(avg_score, 1),
        "branch_id": effective_branch_id,
        "branch_name": branch_name,
    }

@app.get("/api/teacher/blocks", response_model=List[schemas.Block])
def get_blocks(
    request: Request,
    branch_id: Optional[int] = None,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    effective_branch_id = _resolve_read_branch_id(current_user, db, request, branch_id)
    q = db.query(models.Block)
    if effective_branch_id is not None:
        q = q.filter(models.Block.branch_id == effective_branch_id)
    return q.order_by(models.Block.id.desc()).all()

def _normalize_card_number(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    cleaned = re.sub(r"\s+", " ", raw.strip())
    return cleaned or None


def _apply_block_pricing(
    target: models.Block,
    access_mode: str,
    price_uzs: Optional[int],
    payment_card_number: Optional[str] = None,
    payment_card_holder: Optional[str] = None,
    auto_unlock: Optional[bool] = False,
    current_role: Optional[str] = None,
) -> None:
    if current_role != "admin" and (
        (payment_card_number or "").strip() or (payment_card_holder or "").strip()
    ):
        raise HTTPException(
            status_code=403,
            detail="To'lov kartasini faqat Super Admin biriktira oladi",
        )
    target.access_mode = access_mode
    target.payment_card_number = None
    target.payment_card_holder = None
    target.auto_unlock = False
    if access_mode == "premium":
        clean_price = int(price_uzs or 0)
        if clean_price <= 0:
            raise HTTPException(
                status_code=400,
                detail="Premium kurs uchun narx 0 so'mdan katta bo'lishi kerak",
            )
        target.price_uzs = clean_price
    else:
        target.price_uzs = 0


@app.post("/api/teacher/blocks", response_model=schemas.Block)
def create_block(
    block: schemas.BlockCreate,
    request: Request,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    target_branch_id = _resolve_write_branch_id(current_user, db, request, block.branch_id)
    db_block = models.Block(
        title=block.title,
        category=block.category,
        desc=block.desc,
        badge=block.badge,
        badge_class=block.badge_class,
        branch_id=target_branch_id,
    )
    _apply_block_pricing(
        db_block,
        access_mode=block.access_mode or "groups",
        price_uzs=block.price_uzs,
        payment_card_number=block.payment_card_number,
        payment_card_holder=block.payment_card_holder,
        auto_unlock=False,
        current_role=current_user["role"],
    )
    
    # Assign to groups from same branch only
    if block.group_ids:
        groups = db.query(models.Group).filter(models.Group.id.in_(block.group_ids)).all()
        for grp in groups:
            if grp.branch_id != target_branch_id:
                raise HTTPException(status_code=400, detail="Tanlangan guruh boshqa filialga tegishli")
        db_block.groups = groups

    db.add(db_block)
    db.commit()
    db.refresh(db_block)
    return db_block

@app.post("/api/teacher/courses/pisa-matematika", response_model=schemas.Block)
def install_pisa_math_course(
    request: Request,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Tayyor PISA matematika kursini filialga qo'shadi. Guruhlarni o'qituvchi keyin o'zi biriktiradi."""
    branch_id = _resolve_write_branch_id(current_user, db, request, None)
    exists = db.query(models.Block).filter(
        models.Block.branch_id == branch_id, models.Block.title == pisa_matematika.TITLE
    ).first()
    if exists:
        raise HTTPException(status_code=409, detail="Bu kurs allaqachon qo'shilgan")
    topics = pisa_matematika.build_topics()
    block = models.Block(**pisa_matematika.BLOCK, branch_id=branch_id, topics=len(topics))
    block.topics_list = [models.Topic(**topic) for topic in topics]
    db.add(block)
    db.commit()
    db.refresh(block)
    return block


@app.get("/api/teacher/blocks/{block_id}", response_model=schemas.Block)
def get_block_by_id(
    block_id: int,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_block = db.query(models.Block).filter(models.Block.id == block_id).first()
    if not db_block:
        raise HTTPException(status_code=404, detail="Block not found")
    _ensure_same_branch(db_block.branch_id, current_user, db)
    return db_block

@app.put("/api/teacher/blocks/{block_id}", response_model=schemas.Block)
def update_block(
    block_id: int,
    block_data: schemas.BlockUpdate,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_block = db.query(models.Block).filter(models.Block.id == block_id).first()
    if not db_block:
        raise HTTPException(status_code=404, detail="Block not found")
    _ensure_same_branch(db_block.branch_id, current_user, db)
    if block_data.branch_id is not None:
        if current_user["role"] != "admin" and block_data.branch_id != db_block.branch_id:
            raise HTTPException(status_code=403, detail="Blok filialini faqat Super Admin o'zgartira oladi")
        _ensure_branch_exists(db, block_data.branch_id)
        db_block.branch_id = block_data.branch_id
    
    if block_data.title is not None:
        db_block.title = block_data.title
    if block_data.category is not None:
        db_block.category = block_data.category
        if block_data.badge is None:
            db_block.badge = block_data.category
    if block_data.desc is not None:
        db_block.desc = block_data.desc
    if block_data.badge is not None:
        db_block.badge = block_data.badge
    if block_data.badge_class is not None:
        db_block.badge_class = block_data.badge_class

    next_mode = block_data.access_mode if block_data.access_mode is not None else (db_block.access_mode or "groups")
    next_price = block_data.price_uzs if block_data.price_uzs is not None else db_block.price_uzs
    _apply_block_pricing(
        db_block,
        access_mode=next_mode,
        price_uzs=next_price,
        payment_card_number=block_data.payment_card_number,
        payment_card_holder=block_data.payment_card_holder,
        auto_unlock=False,
        current_role=current_user["role"],
    )
        
    if block_data.group_ids is not None:
        groups = db.query(models.Group).filter(models.Group.id.in_(block_data.group_ids)).all()
        for grp in groups:
            if grp.branch_id != db_block.branch_id:
                raise HTTPException(status_code=400, detail="Tanlangan guruh boshqa filialga tegishli")
        db_block.groups = groups

    db.commit()
    db.refresh(db_block)
    return db_block

@app.put("/api/teacher/blocks/{block_id}/reorder")
def reorder_block_topics(
    block_id: int,
    reorder_data: schemas.BlockTopicsReorder,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_block = db.query(models.Block).filter(models.Block.id == block_id).first()
    if not db_block:
        raise HTTPException(status_code=404, detail="Block not found")
    _ensure_same_branch(db_block.branch_id, current_user, db)
    for item in reorder_data.topics:
        db.query(models.Topic).filter(
            models.Topic.id == item.id,
            models.Topic.block_id == block_id
        ).update({"order_index": item.order_index})
    db.commit()
    return {"message": "Topics reordered successfully"}

@app.delete("/api/teacher/blocks/{block_id}")
def delete_block(
    block_id: int,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_block = db.query(models.Block).filter(models.Block.id == block_id).first()
    if not db_block:
        raise HTTPException(status_code=404, detail="Block not found")
    _ensure_same_branch(db_block.branch_id, current_user, db)
    topic_ids = [t.id for t in db_block.topics_list]
    if topic_ids:
        db.query(models.QuizAttempt).filter(models.QuizAttempt.topic_id.in_(topic_ids)).delete(synchronize_session=False)
        db.query(models.LessonCompletion).filter(models.LessonCompletion.topic_id.in_(topic_ids)).delete(synchronize_session=False)
        db.query(models.Topic).filter(models.Topic.id.in_(topic_ids)).delete(synchronize_session=False)
    db.query(models.BalanceTransaction).filter(models.BalanceTransaction.block_id == block_id).update(
        {"block_id": None}, synchronize_session=False
    )
    db.query(models.CourseEnrollment).filter(models.CourseEnrollment.block_id == block_id).delete(synchronize_session=False)
    db.delete(db_block)
    db.commit()
    return {"message": "Block deleted successfully"}

@app.get("/api/teacher/groups", response_model=List[schemas.Group])
def get_groups(
    request: Request,
    branch_id: Optional[int] = None,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    effective_branch_id = _resolve_read_branch_id(current_user, db, request, branch_id)
    q = db.query(models.Group)
    if effective_branch_id is not None:
        q = q.filter(models.Group.branch_id == effective_branch_id)
    return q.all()

@app.post("/api/teacher/groups", response_model=schemas.Group)
def create_group(
    group: schemas.GroupCreate,
    request: Request,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    target_branch_id = _resolve_write_branch_id(current_user, db, request, group.branch_id)
    db_group = models.Group(name=group.name, desc=group.desc, branch_id=target_branch_id)
    db.add(db_group)
    db.commit()
    db.refresh(db_group)
    return db_group

@app.put("/api/teacher/groups/{group_id}", response_model=schemas.Group)
def update_group(
    group_id: int,
    group_data: schemas.GroupUpdate,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_group = db.query(models.Group).filter(models.Group.id == group_id).first()
    if not db_group:
        raise HTTPException(status_code=404, detail="Group not found")
    _ensure_same_branch(db_group.branch_id, current_user, db)
    if group_data.name is not None:
        db_group.name = group_data.name
    if group_data.desc is not None:
        db_group.desc = group_data.desc
    if group_data.branch_id is not None and group_data.branch_id != db_group.branch_id:
        if current_user["role"] != "admin":
            raise HTTPException(status_code=403, detail="Guruh filialini faqat Super Admin o'zgartira oladi")
        _ensure_branch_exists(db, group_data.branch_id)
        db_group.branch_id = group_data.branch_id
        db.query(models.Student).filter(models.Student.group_id == db_group.id).update(
            {"branch_id": group_data.branch_id}, synchronize_session=False
        )
    db.commit()
    db.refresh(db_group)
    return db_group

@app.delete("/api/teacher/groups/{group_id}")
def delete_group(
    group_id: int,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_group = db.query(models.Group).filter(models.Group.id == group_id).first()
    if not db_group:
        raise HTTPException(status_code=404, detail="Group not found")
    _ensure_same_branch(db_group.branch_id, current_user, db)
    student_ids = [s.id for s in db_group.students]
    if student_ids:
        db.query(models.QuizAttempt).filter(models.QuizAttempt.student_id.in_(student_ids)).delete(synchronize_session=False)
        db.query(models.LessonCompletion).filter(models.LessonCompletion.student_id.in_(student_ids)).delete(synchronize_session=False)
        db.query(models.CourseEnrollment).filter(models.CourseEnrollment.student_id.in_(student_ids)).delete(synchronize_session=False)
        db.query(models.BalanceTransaction).filter(models.BalanceTransaction.student_id.in_(student_ids)).delete(synchronize_session=False)
        db.query(models.Student).filter(models.Student.id.in_(student_ids)).delete(synchronize_session=False)
    db.delete(db_group)
    db.commit()
    return {"message": "Group deleted successfully"}

@app.get("/api/teacher/students", response_model=List[schemas.StudentDetail])
def get_all_students(
    request: Request,
    branch_id: Optional[int] = None,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    effective_branch_id = _resolve_read_branch_id(current_user, db, request, branch_id)
    q = db.query(models.Student)
    if effective_branch_id is not None:
        q = q.filter(models.Student.branch_id == effective_branch_id)
    students = q.order_by(models.Student.id.desc()).all()
    attempts_by_student = {}
    attempts = (
        db.query(models.QuizAttempt)
        .options(joinedload(models.QuizAttempt.topic))
        .filter(models.QuizAttempt.results_data.contains('"level"'))
    )
    if effective_branch_id is not None:
        attempts = attempts.join(models.Student, models.QuizAttempt.student_id == models.Student.id).filter(
            models.Student.branch_id == effective_branch_id
        )
    for attempt in attempts.all():
        attempts_by_student.setdefault(attempt.student_id, []).append(attempt)
    result = []
    for s in students:
        summary = pisa.summarize(attempts_by_student.get(s.id, []))
        result.append({
            "id": s.id,
            "name": s.name,
            "initials": s.initials,
            "username": s.username,
            "color": s.color,
            "score": s.score,
            "balance_uzs": s.balance_uzs or 0,
            "group_id": s.group_id,
            "group_name": s.group.name if s.group else "Guruhsiz",
            "branch_id": s.branch_id,
            "branch_name": s.branch.name if s.branch else DEFAULT_BRANCH_NAME,
            "pisa_level": summary["level"],
            "pisa_weakest": summary["weakest_title"],
        })
    return result

@app.post("/api/teacher/students", response_model=schemas.StudentDetail)
def create_student_global(
    student: schemas.StudentCreateWithGroup,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    group = db.query(models.Group).filter(models.Group.id == student.group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Guruh topilmadi")
    _ensure_same_branch(group.branch_id, current_user, db)
    
    ensure_student_username_available(db, student.username)
        
    student_data = student.model_dump()
    student_data["password"] = hash_password(student_data["password"])
    db_student = models.Student(**student_data, branch_id=group.branch_id)
    db.add(db_student)
    db.commit()
    db.refresh(db_student)
    return {
        "id": db_student.id,
        "name": db_student.name,
        "initials": db_student.initials,
        "username": db_student.username,
        "color": db_student.color,
        "score": db_student.score,
        "balance_uzs": db_student.balance_uzs or 0,
        "group_id": db_student.group_id,
        "group_name": group.name,
        "branch_id": db_student.branch_id,
        "branch_name": group.branch.name if group.branch else DEFAULT_BRANCH_NAME,
    }

@app.post("/api/teacher/groups/{group_id}/students", response_model=schemas.Student)
def create_student_in_group(
    group_id: int,
    student: schemas.StudentCreate,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_group = db.query(models.Group).filter(models.Group.id == group_id).first()
    if not db_group:
        raise HTTPException(status_code=404, detail="Group not found")
    _ensure_same_branch(db_group.branch_id, current_user, db)
    
    ensure_student_username_available(db, student.username)

    student_data = student.model_dump()
    student_data["password"] = hash_password(student_data["password"])
    db_student = models.Student(**student_data, group_id=group_id, branch_id=db_group.branch_id)
    db.add(db_student)
    db.commit()
    db.refresh(db_student)
    return db_student

@app.put("/api/teacher/students/{student_id}", response_model=schemas.StudentDetail)
def update_student_credentials(
    student_id: int,
    update_data: schemas.StudentUpdate,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_student = db.query(models.Student).filter(models.Student.id == student_id).first()
    if not db_student:
        raise HTTPException(status_code=404, detail="Student not found")
    _ensure_same_branch(db_student.branch_id, current_user, db)
    
    if update_data.username and update_data.username != db_student.username:
        ensure_student_username_available(db, update_data.username)
        db_student.username = update_data.username

    if update_data.name:
        db_student.name = update_data.name
        db_student.initials = "".join([part[0] for part in update_data.name.split() if part])[:2].upper() or "ST"

    if update_data.password and update_data.password.strip():
        if len(update_data.password) < 8:
            raise HTTPException(status_code=400, detail="Parol kamida 8 ta belgidan iborat bo'lishi kerak")
        db_student.password = hash_password(update_data.password)

    if update_data.group_id is not None and update_data.group_id != db_student.group_id:
        group = db.query(models.Group).filter(models.Group.id == update_data.group_id).first()
        if not group:
            raise HTTPException(status_code=404, detail="Tanlangan guruh topilmadi")
        _ensure_same_branch(group.branch_id, current_user, db)
        if current_user["role"] != "admin" and group.branch_id != db_student.branch_id:
            raise HTTPException(status_code=400, detail="Tanlangan guruh boshqa filialga tegishli")
        db_student.group_id = update_data.group_id
        db_student.branch_id = group.branch_id

    db.commit()
    db.refresh(db_student)
    return {
        "id": db_student.id,
        "name": db_student.name,
        "initials": db_student.initials,
        "username": db_student.username,
        "color": db_student.color,
        "score": db_student.score,
        "balance_uzs": db_student.balance_uzs or 0,
        "group_id": db_student.group_id,
        "group_name": db_student.group.name if db_student.group else "Guruhsiz",
        "branch_id": db_student.branch_id,
        "branch_name": db_student.branch.name if db_student.branch else DEFAULT_BRANCH_NAME,
    }

@app.delete("/api/teacher/students/{student_id}")
def delete_student(
    student_id: int,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_student = db.query(models.Student).filter(models.Student.id == student_id).first()
    if not db_student:
        raise HTTPException(status_code=404, detail="Student not found")
    _ensure_same_branch(db_student.branch_id, current_user, db)
    # Clean up student quiz attempts, answers, lesson completions, premium enrollments
    db.query(models.QuizAttempt).filter(models.QuizAttempt.student_id == student_id).delete()
    db.query(models.LessonCompletion).filter(models.LessonCompletion.student_id == student_id).delete()
    db.query(models.CourseEnrollment).filter(models.CourseEnrollment.student_id == student_id).delete()
    db.query(models.BalanceTransaction).filter(models.BalanceTransaction.student_id == student_id).delete()
    db.delete(db_student)
    db.commit()
    return {"message": "Student deleted successfully"}

@app.get("/api/teacher/results")
def get_results(
    request: Request,
    group_id: Optional[int] = None,
    branch_id: Optional[int] = None,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    effective_branch_id = _resolve_read_branch_id(current_user, db, request, branch_id)
    if group_id is not None:
        grp = db.query(models.Group).filter(models.Group.id == group_id).first()
        if not grp:
            raise HTTPException(status_code=404, detail="Guruh topilmadi")
        _ensure_same_branch(grp.branch_id, current_user, db)
    return get_leaderboard_data(db, group_id, branch_id=effective_branch_id)


# ========================================
# STUDENT PANEL ENDPOINTS
# ========================================

@app.get("/api/results/leaderboard")
def get_leaderboard(
    request: Request,
    group_id: Optional[int] = None,
    branch_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    effective_branch_id = _resolve_read_branch_id(current_user, db, request, branch_id)
    if group_id is not None:
        grp = db.query(models.Group).filter(models.Group.id == group_id).first()
        if not grp:
            raise HTTPException(status_code=404, detail="Guruh topilmadi")
        if effective_branch_id is not None and grp.branch_id != effective_branch_id:
            raise HTTPException(status_code=403, detail="Boshqa filial guruhini ko'rish taqiqlangan")
    return get_leaderboard_data(db, group_id, branch_id=effective_branch_id)

@app.get("/api/student/{student_id}/dashboard")
def get_student_dashboard(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    authorize_student(student_id, current_user)
    student = db.query(models.Student).filter(models.Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    if current_user["role"] == "teacher":
        _ensure_same_branch(student.branch_id, current_user, db)
    elif current_user["role"] == "student":
        _resolve_caller_branch_id(current_user, db)
    
    group = student.group
    accessible_blocks = get_student_accessible_blocks(student, db)
    blocks_count = len(accessible_blocks)

    global_board = get_leaderboard_data(db, branch_id=student.branch_id)
    student_entry = next((s for s in global_board if s["id"] == student.id), None)
    global_rank = student_entry["rank"] if student_entry else 1

    group_rank = 1
    if student.group_id:
        group_board = [s for s in global_board if s["group_id"] == student.group_id]
        for g_idx, g_item in enumerate(group_board, start=1):
            if g_item["id"] == student.id:
                group_rank = g_idx
                break

    stats = get_student_stats(student.id, db)
    level_info = get_student_level_info(student.score)

    return {
        "student": {
            "id": student.id,
            "name": student.name,
            "username": student.username,
            "initials": student.initials,
            "color": student.color,
            "score": student.score,
            "balance_uzs": student.balance_uzs or 0,
            "group_id": student.group_id,
            "group_name": group.name if group else "Noma'lum",
            "branch_id": student.branch_id,
            "branch_name": student.branch.name if student.branch else DEFAULT_BRANCH_NAME,
        },
        "stats": {
            "active_blocks": blocks_count,
            "completed_tasks": stats["total_completed"],
            "completed_lessons": stats["completed_lessons"],
            "completed_quizzes": stats["completed_quizzes"],
            "accuracy_pct": stats["accuracy_pct"],
            "total_score": student.score,
            "rank": global_rank,
            "group_rank": group_rank,
            "total_students": len(global_board),
        },
        "level_info": level_info,
        "pisa": pisa.summarize(
            db.query(models.QuizAttempt)
            .options(joinedload(models.QuizAttempt.topic))
            .filter(models.QuizAttempt.student_id == student.id)
            .all()
        ),
    }

@app.put("/api/student/password")
def update_student_password(
    payload: schemas.StudentPasswordChange,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user["role"] != "student":
        raise HTTPException(status_code=403, detail="Bu amal faqat o'quvchi uchun")
    student = db.query(models.Student).filter(models.Student.id == current_user["sub"]).first()
    if not student:
        raise HTTPException(status_code=404, detail="O'quvchi topilmadi")
    if not verify_password(payload.current_password, student.password)[0]:
        raise HTTPException(status_code=400, detail="Amaldagi parol noto'g'ri")
    student.password = hash_password(payload.new_password)
    db.commit()
    return {"message": "Parol muvaffaqiyatli yangilandi"}


@app.get("/api/student/{student_id}/blocks", response_model=List[schemas.Block])
def get_student_blocks(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    authorize_student(student_id, current_user)
    student = db.query(models.Student).filter(models.Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    accessible = get_student_accessible_blocks(student, db)
    return [
        {
            "id": block.id,
            "title": block.title,
            "category": block.category,
            "desc": block.desc,
            "topics": block.topics,
            "badge": block.badge,
            "badge_class": block.badge_class,
            "access_mode": block.access_mode or "groups",
            "price_uzs": block.price_uzs or 0,
            "payment_card_number": None,
            "payment_card_holder": None,
            "auto_unlock": False,
            "groups": [],
            "topics_list": [],
        }
        for block in accessible
    ]

# ========================================
# TOPIC ENDPOINTS (SHARED & TEACHER)
# ========================================

@app.get("/api/blocks/{block_id}/topics", response_model=List[schemas.Topic])
def get_topics_for_block(
    block_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    block = db.query(models.Block).filter(models.Block.id == block_id).first()
    if not block:
        raise HTTPException(status_code=404, detail="Block not found")
    authorize_block(block, current_user, db)
    topics = db.query(models.Topic).filter(
        models.Topic.block_id == block_id
    ).order_by(models.Topic.order_index).all()
    if current_user["role"] in {"teacher", "admin"}:
        for t in topics:
            if t.video_url:
                t.video_url = sanitize_stored_media_url(t.video_url)
            if t.content:
                t.content = re.sub(r"https?://(?:localhost|127\.0\.0\.1)(?::\d+)?(/uploads/[^\s\"'>]+)", r"\1", t.content)
        return topics

    student_id = current_user["sub"]
    topic_ids = [t.id for t in topics]
    attempts = db.query(models.QuizAttempt).filter(
        models.QuizAttempt.student_id == student_id,
        models.QuizAttempt.topic_id.in_(topic_ids)
    ).all()
    attempts_by_topic = {a.topic_id: a for a in attempts}

    completions = db.query(models.LessonCompletion).filter(
        models.LessonCompletion.student_id == student_id,
        models.LessonCompletion.topic_id.in_(topic_ids)
    ).all()
    completed_lesson_topic_ids = {c.topic_id for c in completions}

    result = []
    blocking_topic = None
    blocking_reason = None

    for t in topics:
        is_lesson_done = t.id in completed_lesson_topic_ids
        payload = student_topic_payload(t, student_id, db, attempts_by_topic.get(t.id), is_lesson_completed=is_lesson_done)
        if blocking_topic is not None:
            payload["is_locked"] = True
            payload["locked_reason"] = blocking_reason
            # Qulflangan darsning matni, videosi va savollari brauzerga yuborilmaydi
            payload["content"] = None
            payload["video_url"] = None
            payload["quiz_data"] = None
        else:
            payload["is_locked"] = False
            payload["locked_reason"] = None

        result.append(payload)

        # Check if topic t is completed to decide whether future topics are blocked
        if t.item_type == "quiz":
            req_pct = t.passing_score if t.passing_score is not None else 70
            att = attempts_by_topic.get(t.id)
            is_passed = False
            user_pct = 0
            if att and att.total_questions > 0:
                user_pct = round((att.best_score / att.total_questions) * 100)
                if user_pct >= req_pct:
                    is_passed = True
            if not is_passed and blocking_topic is None:
                blocking_topic = t
                if att and att.total_questions > 0:
                    blocking_reason = (
                        f"Ushbu darsga o'tish uchun avval «{t.title}» testidan "
                        f"kamida {req_pct}% to'plashingiz kerak (Sizning natijangiz: {user_pct}%)."
                    )
                else:
                    blocking_reason = (
                        f"Ushbu darsga o'tish uchun avval «{t.title}» testini "
                        f"kamida {req_pct}% natija bilan topshirishingiz shart."
                    )
        else:
            if not is_lesson_done and blocking_topic is None:
                blocking_topic = t
                blocking_reason = (
                    f"Ushbu darsga o'tish uchun avval «{t.title.strip()}» mavzusini o'qib, "
                    f"'Mavzuni o'qidim' tugmasini bosishingiz kerak."
                )

    return result

@app.get("/api/topics/{topic_id}", response_model=schemas.Topic)
def get_topic(
    topic_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    db_topic = db.query(models.Topic).filter(models.Topic.id == topic_id).first()
    if not db_topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    authorize_block(db_topic.block, current_user, db)
    if current_user["role"] in {"teacher", "admin"}:
        return db_topic

    topics_in_block = db.query(models.Topic).filter(
        models.Topic.block_id == db_topic.block_id
    ).order_by(models.Topic.order_index).all()
    student_id = current_user["sub"]
    topic_ids = [t.id for t in topics_in_block]

    attempts = db.query(models.QuizAttempt).filter(
        models.QuizAttempt.student_id == student_id,
        models.QuizAttempt.topic_id.in_(topic_ids)
    ).all()
    attempts_by_topic = {a.topic_id: a for a in attempts}

    completions = db.query(models.LessonCompletion).filter(
        models.LessonCompletion.student_id == student_id,
        models.LessonCompletion.topic_id.in_(topic_ids)
    ).all()
    completed_lesson_topic_ids = {c.topic_id for c in completions}

    blocking_topic = None
    blocking_reason = None

    for t in topics_in_block:
        is_lesson_done = t.id in completed_lesson_topic_ids
        if t.id == db_topic.id:
            payload = student_topic_payload(
                db_topic, student_id, db, attempts_by_topic.get(db_topic.id),
                is_lesson_completed=is_lesson_done
            )
            if blocking_topic is not None:
                payload["is_locked"] = True
                payload["locked_reason"] = blocking_reason
                raise HTTPException(status_code=403, detail=blocking_reason)
            else:
                payload["is_locked"] = False
                payload["locked_reason"] = None
                return payload

        if t.item_type == "quiz":
            req_pct = t.passing_score if t.passing_score is not None else 70
            att = attempts_by_topic.get(t.id)
            is_passed = False
            user_pct = 0
            if att and att.total_questions > 0:
                user_pct = round((att.best_score / att.total_questions) * 100)
                if user_pct >= req_pct:
                    is_passed = True
            if not is_passed and blocking_topic is None:
                blocking_topic = t
                if att and att.total_questions > 0:
                    blocking_reason = (
                        f"Ushbu darsga o'tish uchun avval «{t.title}» testidan "
                        f"kamida {req_pct}% to'plashingiz kerak (Sizning natijangiz: {user_pct}%)."
                    )
                else:
                    blocking_reason = (
                        f"Ushbu darsga o'tish uchun avval «{t.title}» testini "
                        f"kamida {req_pct}% natija bilan topshirishingiz shart."
                    )
        else:
            if not is_lesson_done and blocking_topic is None:
                blocking_topic = t
                blocking_reason = (
                    f"Ushbu darsga o'tish uchun avval «{t.title.strip()}» mavzusini o'qib, "
                    f"'Mavzuni o'qidim' tugmasini bosishingiz kerak."
                )

    return student_topic_payload(
        db_topic, student_id, db, attempts_by_topic.get(db_topic.id),
        is_lesson_completed=(db_topic.id in completed_lesson_topic_ids)
    )


@app.post("/api/student/topics/{topic_id}/complete")
def complete_lesson(
    topic_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    if current_user["role"] != "student":
        raise HTTPException(status_code=403, detail="Faqat o'quvchilar darsni yakunlashi mumkin")
    
    student_id = current_user["sub"]
    topic = db.query(models.Topic).filter(models.Topic.id == topic_id).first()
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    
    authorize_block(topic.block, current_user, db)

    if topic.item_type == "quiz":
        raise HTTPException(
            status_code=400,
            detail="Faqat dars mavzularini yakunlash mumkin. Testlarni topshirish orqali yakunlang."
        )

    # Check if this topic itself is currently locked for student
    topics_in_block = db.query(models.Topic).filter(
        models.Topic.block_id == topic.block_id
    ).order_by(models.Topic.order_index).all()
    topic_ids = [t.id for t in topics_in_block]

    attempts = db.query(models.QuizAttempt).filter(
        models.QuizAttempt.student_id == student_id,
        models.QuizAttempt.topic_id.in_(topic_ids)
    ).all()
    attempts_by_topic = {a.topic_id: a for a in attempts}

    completions = db.query(models.LessonCompletion).filter(
        models.LessonCompletion.student_id == student_id,
        models.LessonCompletion.topic_id.in_(topic_ids)
    ).all()
    completed_lesson_topic_ids = {c.topic_id for c in completions}

    for t in topics_in_block:
        if t.id == topic.id:
            break
        if t.item_type == "quiz":
            req_pct = t.passing_score if t.passing_score is not None else 70
            att = attempts_by_topic.get(t.id)
            if not att or att.total_questions == 0 or round((att.best_score / att.total_questions) * 100) < req_pct:
                raise HTTPException(status_code=403, detail=f"Avval «{t.title.strip()}» testidan o'tishingiz kerak.")
        else:
            if t.id not in completed_lesson_topic_ids:
                raise HTTPException(status_code=403, detail=f"Avval «{t.title.strip()}» mavzusini o'qib tasdiqlashingiz kerak.")

    # Record completion if not exists
    existing = db.query(models.LessonCompletion).filter(
        models.LessonCompletion.student_id == student_id,
        models.LessonCompletion.topic_id == topic_id
    ).first()

    if not existing:
        comp = models.LessonCompletion(
            student_id=student_id,
            topic_id=topic_id,
            completed_at=datetime.utcnow(),
        )
        db.add(comp)
        db.commit()
        recalculate_student_score(student_id, db)

    student = db.query(models.Student).filter(models.Student.id == student_id).first()
    new_total = student.score if student else 0
    level_info = get_student_level_info(new_total)

    return {
        "message": "Mavzu muvaffaqiyatli yakunlandi! +20 XP berildi.",
        "completed": True,
        "earned_xp": 20,
        "total_score": new_total,
        "level_info": level_info
    }


@app.post("/api/student/topics/{topic_id}/attempts")
def submit_quiz_attempt(
    topic_id: int,
    submission: schemas.QuizSubmission,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    if current_user["role"] != "student":
        raise HTTPException(status_code=403, detail="Testni faqat o'quvchi topshirishi mumkin")
    if len(submission.answers) > 100:
        raise HTTPException(status_code=413, detail="Javoblar hajmi juda katta")
    if len(json.dumps(submission.answers, ensure_ascii=False)) > 100_000:
        raise HTTPException(status_code=413, detail="Javoblar hajmi juda katta")

    topic = db.query(models.Topic).filter(models.Topic.id == topic_id).first()
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    if topic.item_type != "quiz" or not topic.quiz_data:
        raise HTTPException(status_code=400, detail="Bu mavzuda topshiriladigan test yo'q")
    authorize_block(topic.block, current_user, db)

    student = db.query(models.Student).filter(
        models.Student.id == current_user["sub"]
    ).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # Verify that this quiz is not locked for the student
    topics_in_block = db.query(models.Topic).filter(
        models.Topic.block_id == topic.block_id
    ).order_by(models.Topic.order_index).all()
    topic_ids = [t.id for t in topics_in_block]

    attempts = db.query(models.QuizAttempt).filter(
        models.QuizAttempt.student_id == student.id,
        models.QuizAttempt.topic_id.in_(topic_ids)
    ).all()
    attempts_by_topic = {a.topic_id: a for a in attempts}

    completions = db.query(models.LessonCompletion).filter(
        models.LessonCompletion.student_id == student.id,
        models.LessonCompletion.topic_id.in_(topic_ids)
    ).all()
    completed_lesson_topic_ids = {c.topic_id for c in completions}

    for t in topics_in_block:
        if t.id == topic.id:
            break
        if t.item_type == "quiz":
            req_pct = t.passing_score if t.passing_score is not None else 70
            att = attempts_by_topic.get(t.id)
            if not att or att.total_questions == 0 or round((att.best_score / att.total_questions) * 100) < req_pct:
                raise HTTPException(status_code=403, detail=f"Avval «{t.title}» testidan o'tishingiz kerak.")
        else:
            if t.id not in completed_lesson_topic_ids:
                raise HTTPException(status_code=403, detail=f"Avval «{t.title}» mavzusini yakunlashingiz kerak.")

    existing_attempt = db.query(models.QuizAttempt).filter(
        models.QuizAttempt.student_id == student.id,
        models.QuizAttempt.topic_id == topic.id,
    ).first()
    if existing_attempt is not None:
        raise HTTPException(
            status_code=400,
            detail="Ushbu test allaqachon topshirilgan. Testni qayta ishlash imkoni mavjud emas.",
        )

    try:
        questions = parse_quiz_data(topic.quiz_data)
        question_ids = {str(question["id"]) for question in questions}
        if not set(submission.answers).issubset(question_ids):
            raise ValueError("Javoblar ushbu test savollariga mos kelmaydi")
        correct_count, result_questions = grade_quiz(
            questions,
            submission.answers,
            SECRET_KEY,
            current_user["sub"],
            topic.id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    incorrect_count = max(0, len(questions) - correct_count)
    now = datetime.utcnow()
    attempt = models.QuizAttempt(
        student_id=student.id,
        topic_id=topic.id,
        best_score=correct_count,
        last_score=correct_count,
        total_questions=len(questions),
        attempt_count=1,
        answers_data=json.dumps(submission.answers, ensure_ascii=False),
        results_data=json.dumps(result_questions, ensure_ascii=False),
        created_at=now,
    )
    db.add(attempt)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Ushbu test allaqachon topshirilgan.") from exc

    db.refresh(attempt)
    passing_score = topic.passing_score if topic.passing_score is not None else 70
    percentage = round((correct_count / (len(questions) or 1)) * 100)
    is_passed = percentage >= passing_score
    is_perfect = (correct_count == len(questions) and len(questions) > 0)

    # Deterministic recalculation
    total_score = recalculate_student_score(student.id, db)
    level_info = get_student_level_info(total_score)

    base_xp = correct_count * 10
    pass_bonus = 30 if is_passed else 0
    perfect_bonus = 50 if is_perfect else 0
    earned_xp = base_xp + pass_bonus + perfect_bonus

    return {
        "id": attempt.id,
        "correct": correct_count,
        "incorrect": incorrect_count,
        "total": len(questions),
        "score": correct_count,
        "best_score": correct_count,
        "percentage": percentage,
        "passing_score": passing_score,
        "is_passed": is_passed,
        "is_perfect": is_perfect,
        "earned_xp": earned_xp,
        "xp_breakdown": {
            "base_xp": base_xp,
            "pass_bonus": pass_bonus,
            "perfect_bonus": perfect_bonus,
            "total_earned": earned_xp
        },
        "total_score": total_score,
        "level_info": level_info,
        "attempt_count": 1,
        "questions": result_questions,
        "answers": submission.answers,
        "created_at": (attempt.created_at or now).isoformat(),
    }


@app.get("/api/student/my-attempts")
def get_student_attempts(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    if current_user["role"] != "student":
        raise HTTPException(status_code=403, detail="Faqat o'quvchilar uchun")
    student_id = current_user["sub"]
    attempts = (
        db.query(models.QuizAttempt)
        .filter(models.QuizAttempt.student_id == student_id)
        .order_by(models.QuizAttempt.updated_at.desc())
        .all()
    )
    result = []
    for att in attempts:
        topic = att.topic
        block = topic.block if topic else None
        result.append({
            "id": att.id,
            "topic_id": att.topic_id,
            "topic_title": topic.title if topic else "Test",
            "block_id": block.id if block else None,
            "block_title": block.title if block else "—",
            "correct": att.best_score,
            "incorrect": max(0, att.total_questions - att.best_score),
            "total": att.total_questions,
            "score": att.best_score,
            "percentage": round((att.best_score / (att.total_questions or 1)) * 100),
            "created_at": (att.created_at or att.updated_at).isoformat() if (att.created_at or att.updated_at) else None,
        })
    return result


@app.get("/api/student/my-attempts/{attempt_id}")
def get_student_attempt_detail(
    attempt_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    if current_user["role"] != "student":
        raise HTTPException(status_code=403, detail="Faqat o'quvchilar uchun")
    att = db.query(models.QuizAttempt).filter(
        models.QuizAttempt.id == attempt_id,
        models.QuizAttempt.student_id == current_user["sub"],
    ).first()
    if not att:
        raise HTTPException(status_code=404, detail="Test natijasi topilmadi")
    topic = att.topic
    block = topic.block if topic else None
    questions = json.loads(att.results_data) if att.results_data else []
    answers = json.loads(att.answers_data) if att.answers_data else {}
    return {
        "id": att.id,
        "topic_id": att.topic_id,
        "topic_title": topic.title if topic else "Test",
        "block_id": block.id if block else None,
        "block_title": block.title if block else "—",
        "correct": att.best_score,
        "incorrect": max(0, att.total_questions - att.best_score),
        "total": att.total_questions,
        "score": att.best_score,
        "percentage": round((att.best_score / (att.total_questions or 1)) * 100),
        "created_at": (att.created_at or att.updated_at).isoformat() if (att.created_at or att.updated_at) else None,
        "questions": questions,
        "answers": answers,
    }


@app.get("/api/teacher/attempts")
def get_teacher_attempts(
    request: Request,
    student_id: Optional[int] = None,
    group_id: Optional[int] = None,
    topic_id: Optional[int] = None,
    branch_id: Optional[int] = None,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    effective_branch_id = _resolve_read_branch_id(current_user, db, request, branch_id)
    query = db.query(models.QuizAttempt).join(models.Student, models.QuizAttempt.student_id == models.Student.id)
    if effective_branch_id is not None:
        query = query.filter(models.Student.branch_id == effective_branch_id)
    if student_id:
        query = query.filter(models.QuizAttempt.student_id == student_id)
    if group_id:
        query = query.filter(models.Student.group_id == group_id)
    if topic_id:
        query = query.filter(models.QuizAttempt.topic_id == topic_id)

    attempts = query.order_by(models.QuizAttempt.updated_at.desc()).all()
    results = []
    for att in attempts:
        student = att.student
        group = student.group if student else None
        topic = att.topic
        block = topic.block if topic else None
        results.append({
            "id": att.id,
            "student_id": student.id if student else None,
            "student_name": student.name if student else "Noma'lum",
            "student_initials": student.initials if student else "",
            "student_color": student.color if student else "bg-indigo-100 text-indigo-600",
            "group_id": group.id if group else None,
            "group_name": group.name if group else "Noma'lum",
            "branch_id": student.branch_id if student else None,
            "branch_name": student.branch.name if (student and student.branch) else DEFAULT_BRANCH_NAME,
            "topic_id": att.topic_id,
            "topic_title": topic.title if topic else "Test",
            "block_id": block.id if block else None,
            "block_title": block.title if block else "—",
            "correct": att.best_score,
            "incorrect": max(0, att.total_questions - att.best_score),
            "total": att.total_questions,
            "score": att.best_score,
            "percentage": round((att.best_score / (att.total_questions or 1)) * 100),
            "created_at": (att.created_at or att.updated_at).isoformat() if (att.created_at or att.updated_at) else None,
        })
    return results


@app.get("/api/teacher/attempts/{attempt_id}")
def get_teacher_attempt_detail(
    attempt_id: int,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    att = db.query(models.QuizAttempt).filter(models.QuizAttempt.id == attempt_id).first()
    if not att:
        raise HTTPException(status_code=404, detail="Test natijasi topilmadi")
    student = att.student
    if student:
        _ensure_same_branch(student.branch_id, current_user, db)
    group = student.group if student else None
    topic = att.topic
    block = topic.block if topic else None
    questions = json.loads(att.results_data) if att.results_data else []
    answers = json.loads(att.answers_data) if att.answers_data else {}
    return {
        "id": att.id,
        "student_id": student.id if student else None,
        "student_name": student.name if student else "Noma'lum",
        "student_initials": student.initials if student else "",
        "student_color": student.color if student else "bg-indigo-100 text-indigo-600",
        "group_name": group.name if group else "Noma'lum",
        "topic_id": att.topic_id,
        "topic_title": topic.title if topic else "Test",
        "block_title": block.title if block else "—",
        "correct": att.best_score,
        "incorrect": max(0, att.total_questions - att.best_score),
        "total": att.total_questions,
        "score": att.best_score,
        "percentage": round((att.best_score / (att.total_questions or 1)) * 100),
        "created_at": (att.created_at or att.updated_at).isoformat() if (att.created_at or att.updated_at) else None,
        "questions": questions,
        "answers": answers,
    }


@app.delete("/api/teacher/attempts/{attempt_id}")
def delete_teacher_attempt(
    attempt_id: int,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    att = db.query(models.QuizAttempt).filter(models.QuizAttempt.id == attempt_id).first()
    if not att:
        raise HTTPException(status_code=404, detail="Test natijasi topilmadi")
    if att.student:
        _ensure_same_branch(att.student.branch_id, current_user, db)
    student_id = att.student_id
    db.delete(att)
    db.commit()
    if student_id:
        recalculate_student_score(student_id, db)
    return {"message": "Test natijasi bekor qilindi. O'quvchi testni qayta topshirishi mumkin."}


@app.post("/api/teacher/blocks/{block_id}/topics", response_model=schemas.Topic)
def create_topic(
    block_id: int,
    topic: schemas.TopicCreate,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    block = db.query(models.Block).filter(models.Block.id == block_id).first()
    if not block:
        raise HTTPException(status_code=404, detail="Block not found")
    _ensure_same_branch(block.branch_id, current_user, db)
    
    topic_data = topic.dict()
    if topic_data.get("video_url"):
        topic_data["video_url"] = sanitize_stored_media_url(topic_data["video_url"])
    if topic_data.get("content"):
        topic_data["content"] = re.sub(r"https?://(?:localhost|127\.0\.0\.1)(?::\d+)?(/uploads/[^\s\"'>]+)", r"\1", topic_data["content"])

    db_topic = models.Topic(
        **topic_data,
        block_id=block_id
    )
    db.add(db_topic)
    
    # Update block's topic count
    block.topics = db.query(models.Topic).filter(models.Topic.block_id == block_id).count() + 1
    
    db.commit()
    db.refresh(db_topic)
    return db_topic

@app.put("/api/teacher/topics/{topic_id}", response_model=schemas.Topic)
def update_topic(
    topic_id: int,
    topic: schemas.TopicCreate,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_topic = db.query(models.Topic).filter(models.Topic.id == topic_id).first()
    if not db_topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    if db_topic.block:
        _ensure_same_branch(db_topic.block.branch_id, current_user, db)
    
    topic_data = topic.dict()
    if topic_data.get("video_url"):
        topic_data["video_url"] = sanitize_stored_media_url(topic_data["video_url"])
    if topic_data.get("content"):
        topic_data["content"] = re.sub(r"https?://(?:localhost|127\.0\.0\.1)(?::\d+)?(/uploads/[^\s\"'>]+)", r"\1", topic_data["content"])

    for key, value in topic_data.items():
        setattr(db_topic, key, value)
        
    db.commit()
    db.refresh(db_topic)
    return db_topic

@app.delete("/api/teacher/topics/{topic_id}")
def delete_topic(
    topic_id: int,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    db_topic = db.query(models.Topic).filter(models.Topic.id == topic_id).first()
    if not db_topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    if db_topic.block:
        _ensure_same_branch(db_topic.block.branch_id, current_user, db)
        
    block = db_topic.block
    db.query(models.QuizAttempt).filter(models.QuizAttempt.topic_id == topic_id).delete(synchronize_session=False)
    db.query(models.LessonCompletion).filter(models.LessonCompletion.topic_id == topic_id).delete(synchronize_session=False)
    db.delete(db_topic)
    
    if block:
        block.topics = max(0, db.query(models.Topic).filter(models.Topic.block_id == block.id).count())
        
    db.commit()
    return {"message": "Topic deleted"}


@app.post("/api/ai/chat", response_model=schemas.AIChatResponse)
def ai_chat(
    payload: schemas.AIChatRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    effective_branch_id = _resolve_read_branch_id(current_user, db, request)
    user_key = f"{current_user['role']}:{current_user['sub']}"
    if not check_user_rate_limit(user_key):
        raise HTTPException(
            status_code=429,
            detail="Juda ko'p so'rov yuborildi. Iltimos, bir oz kutib qayta urinib ko'ring.",
        )

    messages = [{"role": m.role, "content": m.content} for m in payload.messages]
    latest_user_msg = next(
        (m["content"] for m in reversed(messages) if m["role"] == "user"),
        "",
    )
    knowledge_context = build_platform_knowledge_context(
        db=db,
        current_user=current_user,
        block_id=payload.block_id,
        page_context=payload.page_context,
        user_query=latest_user_msg,
        branch_id=effective_branch_id,
    )
    try:
        reply, provider = generate_ai_reply(
            messages=messages,
            role=current_user["role"],
            page_context=payload.page_context,
            knowledge_context=knowledge_context,
        )
        return {"reply": reply, "provider": provider}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


# ========================================
# SUPER ADMIN ENDPOINTS
# ========================================

@app.get("/api/admin/overview")
def get_admin_overview(
    request: Request,
    branch_id: Optional[int] = None,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    effective_branch_id = _resolve_read_branch_id(admin, db, request, branch_id)
    admin_row = (
        db.query(models.AdminAccount)
        .filter(models.AdminAccount.id == admin["sub"])
        .first()
        or db.query(models.AdminAccount).first()
    )
    teacher_settings = db.query(models.Settings).first()

    block_q = db.query(models.Block)
    topic_q = db.query(models.Topic).join(models.Block, models.Topic.block_id == models.Block.id)
    group_q = db.query(models.Group)
    student_q = db.query(models.Student)
    teacher_q = db.query(models.TeacherAccount)
    comp_q = db.query(models.LessonCompletion).join(models.Student, models.LessonCompletion.student_id == models.Student.id)
    att_q = db.query(models.QuizAttempt).join(models.Student, models.QuizAttempt.student_id == models.Student.id)
    enr_q = db.query(models.CourseEnrollment).join(models.Block, models.CourseEnrollment.block_id == models.Block.id)

    if effective_branch_id is not None:
        block_q = block_q.filter(models.Block.branch_id == effective_branch_id)
        topic_q = topic_q.filter(models.Block.branch_id == effective_branch_id)
        group_q = group_q.filter(models.Group.branch_id == effective_branch_id)
        student_q = student_q.filter(models.Student.branch_id == effective_branch_id)
        teacher_q = teacher_q.filter(models.TeacherAccount.branch_id == effective_branch_id)
        comp_q = comp_q.filter(models.Student.branch_id == effective_branch_id)
        att_q = att_q.filter(models.Student.branch_id == effective_branch_id)
        enr_q = enr_q.filter(models.Block.branch_id == effective_branch_id)

    students = student_q.all()
    recent_attempts = (
        att_q
        .order_by(models.QuizAttempt.updated_at.desc(), models.QuizAttempt.id.desc())
        .limit(8)
        .all()
    )

    selected_branch = None
    if effective_branch_id is not None:
        br = db.query(models.Branch).filter(models.Branch.id == effective_branch_id).first()
        if br:
            selected_branch = {"id": br.id, "name": br.name, "is_active": bool(br.is_active)}

    return {
        "admin": {
            "id": admin_row.id if admin_row else 1,
            "username": admin_row.username if admin_row else "izzatbek",
            "name": admin_row.name if admin_row else "Izzatbek (Super Admin)",
        },
        "teacher": {
            "id": teacher_settings.id,
            "name": teacher_settings.name,
            "email": teacher_settings.email,
            "avatar_url": teacher_settings.avatar_url,
            "logo_url": teacher_settings.logo_url,
            "theme": teacher_settings.theme,
        } if teacher_settings else None,
        "selected_branch": selected_branch,
        "counts": {
            "branches": db.query(models.Branch).count(),
            "blocks": block_q.count(),
            "topics": topic_q.count(),
            "groups": group_q.count(),
            "students": len(students),
            "teachers": teacher_q.count(),
            "completions": comp_q.count(),
            "attempts": att_q.count(),
            "total_score": sum((s.score or 0) for s in students),
            "total_student_balance": sum((s.balance_uzs or 0) for s in students),
            "premium_courses": block_q.filter(models.Block.access_mode == "premium").count(),
            "active_enrollments": enr_q.filter(models.CourseEnrollment.status == "active").count(),
            "pending_enrollments": enr_q.filter(models.CourseEnrollment.status == "pending").count(),
        },
        "recent_attempts": [
            {
                "id": att.id,
                "student_id": att.student_id,
                "student_name": att.student.name if att.student else "Noma'lum",
                "topic_id": att.topic_id,
                "topic_title": att.topic.title if att.topic else "Test",
                "best_score": att.best_score or 0,
                "last_score": att.last_score or 0,
                "total_questions": att.total_questions or 0,
                "attempt_count": att.attempt_count or 0,
                "updated_at": att.updated_at.isoformat() if att.updated_at else None,
            }
            for att in recent_attempts
        ],
    }


@app.get("/api/admin/teacher-account", response_model=schemas.Settings, dependencies=[Depends(require_admin)])
def admin_get_teacher_account(db: Session = Depends(get_db)):
    settings = db.query(models.Settings).first()
    if not settings:
        raise HTTPException(status_code=404, detail="O'qituvchi hisobi topilmadi")
    return settings


@app.put("/api/admin/teacher-account", dependencies=[Depends(require_admin)])
def admin_update_teacher_account(
    payload: schemas.AdminTeacherUpdate,
    db: Session = Depends(get_db),
):
    settings = db.query(models.Settings).first()
    if not settings:
        raise HTTPException(status_code=404, detail="O'qituvchi hisobi topilmadi")

    settings.name = payload.name.strip()
    settings.email = payload.email.strip()
    if payload.avatar_url is not None and payload.avatar_url.strip():
        settings.avatar_url = payload.avatar_url.strip()
    if payload.logo_url is not None and payload.logo_url.strip():
        settings.logo_url = payload.logo_url.strip()
    if payload.theme is not None and payload.theme.strip():
        settings.theme = payload.theme.strip()

    password_updated = False
    if payload.new_password is not None and payload.new_password.strip():
        clean_pwd = payload.new_password.strip()
        if len(clean_pwd) < 4:
            raise HTTPException(status_code=400, detail="Parol kamida 4 ta belgidan iborat bo'lishi kerak")
        settings.password = hash_password(clean_pwd)
        password_updated = True

    primary = (
        db.query(models.TeacherAccount)
        .filter(models.TeacherAccount.is_primary == True)
        .first()
    )
    if primary:
        primary.name = settings.name
        primary.email = settings.email
        primary.avatar_url = settings.avatar_url
        if password_updated:
            primary.password = settings.password

    db.commit()
    db.refresh(settings)
    return {
        "id": settings.id,
        "name": settings.name,
        "email": settings.email,
        "avatar_url": settings.avatar_url,
        "logo_url": settings.logo_url,
        "theme": settings.theme,
        "password_updated": password_updated,
    }


def _serialize_branch(branch: models.Branch, db: Session) -> dict:
    return {
        "id": branch.id,
        "name": branch.name,
        "address": branch.address or "",
        "phone": branch.phone or "",
        "desc": branch.desc or "",
        "is_active": bool(branch.is_active),
        "is_default": branch.name == DEFAULT_BRANCH_NAME or branch.id == 1,
        "created_at": branch.created_at.isoformat() if branch.created_at else None,
        "counts": {
            "teachers": db.query(models.TeacherAccount).filter(models.TeacherAccount.branch_id == branch.id).count(),
            "groups": db.query(models.Group).filter(models.Group.branch_id == branch.id).count(),
            "students": db.query(models.Student).filter(models.Student.branch_id == branch.id).count(),
            "blocks": db.query(models.Block).filter(models.Block.branch_id == branch.id).count(),
            "premium_courses": db.query(models.Block).filter(
                models.Block.branch_id == branch.id,
                models.Block.access_mode == "premium",
            ).count(),
        },
    }


@app.get("/api/admin/branches", dependencies=[Depends(require_admin)])
def admin_list_branches(db: Session = Depends(get_db)):
    if db.query(models.Branch).first() is None:
        ensure_default_branch_and_backfill(db)
    branches = db.query(models.Branch).order_by(models.Branch.id.asc()).all()
    return [_serialize_branch(b, db) for b in branches]


@app.post("/api/admin/branches", dependencies=[Depends(require_admin)])
def admin_create_branch(
    payload: schemas.BranchCreate,
    db: Session = Depends(get_db),
):
    clean_name = payload.name.strip()
    if len(clean_name) < 2:
        raise HTTPException(status_code=400, detail="Filial nomi kamida 2 ta belgidan iborat bo'lishi kerak")
    existing = db.query(models.Branch).filter(models.Branch.name == clean_name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Bu nomdagi filial allaqachon mavjud")

    branch = models.Branch(
        name=clean_name,
        address=(payload.address.strip() or None) if payload.address else None,
        phone=(payload.phone.strip() or None) if payload.phone else None,
        desc=(payload.desc.strip() or None) if payload.desc else None,
        is_active=bool(payload.is_active),
        created_at=datetime.utcnow(),
    )
    db.add(branch)
    db.commit()
    db.refresh(branch)
    return _serialize_branch(branch, db)


@app.put("/api/admin/branches/{branch_id}", dependencies=[Depends(require_admin)])
def admin_update_branch(
    branch_id: int,
    payload: schemas.BranchUpdate,
    db: Session = Depends(get_db),
):
    branch = db.query(models.Branch).filter(models.Branch.id == branch_id).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Filial topilmadi")

    if payload.name is not None:
        clean_name = payload.name.strip()
        if len(clean_name) < 2:
            raise HTTPException(status_code=400, detail="Filial nomi kamida 2 ta belgidan iborat bo'lishi kerak")
        dup = (
            db.query(models.Branch)
            .filter(models.Branch.name == clean_name, models.Branch.id != branch_id)
            .first()
        )
        if dup:
            raise HTTPException(status_code=400, detail="Bu nomdagi filial allaqachon mavjud")
        branch.name = clean_name

    if payload.address is not None:
        branch.address = payload.address.strip() or None
    if payload.phone is not None:
        branch.phone = payload.phone.strip() or None
    if payload.desc is not None:
        branch.desc = payload.desc.strip() or None
    if payload.is_active is not None:
        branch.is_active = bool(payload.is_active)

    db.commit()
    db.refresh(branch)
    return _serialize_branch(branch, db)


@app.delete("/api/admin/branches/{branch_id}", dependencies=[Depends(require_admin)])
def admin_delete_branch(branch_id: int, db: Session = Depends(get_db)):
    branch = db.query(models.Branch).filter(models.Branch.id == branch_id).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Filial topilmadi")
    if branch.name == DEFAULT_BRANCH_NAME or db.query(models.Branch).count() <= 1:
        raise HTTPException(status_code=400, detail="Asosiy filialni o'chirib bo'lmaydi")

    t_cnt = db.query(models.TeacherAccount).filter(models.TeacherAccount.branch_id == branch_id).count()
    g_cnt = db.query(models.Group).filter(models.Group.branch_id == branch_id).count()
    s_cnt = db.query(models.Student).filter(models.Student.branch_id == branch_id).count()
    b_cnt = db.query(models.Block).filter(models.Block.branch_id == branch_id).count()
    if t_cnt or g_cnt or s_cnt or b_cnt:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Ushbu filialda ma'lumotlar bor ({t_cnt} o'qituvchi, {g_cnt} guruh, "
                f"{s_cnt} o'quvchi, {b_cnt} blok). Avval ularni boshqa filialga o'tkazing yoki o'chiring."
            ),
        )
    db.delete(branch)
    db.commit()
    return {"message": "Filial o'chirildi", "id": branch_id}


DEFAULT_TEACHER_AVATAR = "https://placehold.co/100x100/6366f1/ffffff?text=Teacher"


def _serialize_teacher(teacher: models.TeacherAccount) -> dict:
    return {
        "id": teacher.id,
        "name": teacher.name,
        "username": teacher.username,
        "email": teacher.email,
        "specialty": teacher.specialty or "O'qituvchi",
        "avatar_url": teacher.avatar_url or DEFAULT_TEACHER_AVATAR,
        "is_active": bool(teacher.is_active),
        "is_primary": bool(teacher.is_primary),
        "branch_id": teacher.branch_id,
        "branch_name": teacher.branch.name if teacher.branch else DEFAULT_BRANCH_NAME,
        "created_at": teacher.created_at.isoformat() if teacher.created_at else None,
    }


@app.get("/api/admin/teachers")
def admin_list_teachers(
    request: Request,
    branch_id: Optional[int] = None,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if db.query(models.TeacherAccount).first() is None:
        seed_primary_teacher_from_settings(db)
    effective_branch_id = _resolve_read_branch_id(admin, db, request, branch_id)
    q = db.query(models.TeacherAccount)
    if effective_branch_id is not None:
        q = q.filter(models.TeacherAccount.branch_id == effective_branch_id)
    teachers = (
        q.order_by(models.TeacherAccount.is_primary.desc(), models.TeacherAccount.id.asc())
        .all()
    )
    return [_serialize_teacher(t) for t in teachers]


@app.post("/api/admin/teachers")
def admin_create_teacher(
    payload: schemas.AdminTeacherCreate,
    request: Request,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    clean_name = payload.name.strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="O'qituvchi ismi bo'sh bo'lmasligi kerak")

    clean_username = payload.username.strip()
    if len(clean_username) < 2:
        raise HTTPException(status_code=400, detail="Login kamida 2 ta belgidan iborat bo'lishi kerak")
    ensure_username_available(db, clean_username)

    clean_password = payload.password.strip()
    if len(clean_password) < 4:
        raise HTTPException(status_code=400, detail="Parol kamida 4 ta belgidan iborat bo'lishi kerak")

    target_branch_id = _resolve_write_branch_id(admin, db, request, payload.branch_id)

    teacher = models.TeacherAccount(
        name=clean_name,
        username=clean_username,
        email=(payload.email.strip() or None) if payload.email else None,
        password=hash_password(clean_password),
        specialty=(payload.specialty.strip() or "O'qituvchi") if payload.specialty else "O'qituvchi",
        avatar_url=(payload.avatar_url.strip() or DEFAULT_TEACHER_AVATAR) if payload.avatar_url else DEFAULT_TEACHER_AVATAR,
        is_active=bool(payload.is_active),
        is_primary=False,
        branch_id=target_branch_id,
        created_at=datetime.utcnow(),
    )
    db.add(teacher)
    db.commit()
    db.refresh(teacher)
    return _serialize_teacher(teacher)


@app.put("/api/admin/teachers/{teacher_id}", dependencies=[Depends(require_admin)])
def admin_update_teacher(
    teacher_id: int,
    payload: schemas.AdminTeacherPatch,
    db: Session = Depends(get_db),
):
    teacher = db.query(models.TeacherAccount).filter(models.TeacherAccount.id == teacher_id).first()
    if not teacher:
        raise HTTPException(status_code=404, detail="O'qituvchi topilmadi")

    if payload.name is not None:
        clean_name = payload.name.strip()
        if not clean_name:
            raise HTTPException(status_code=400, detail="O'qituvchi ismi bo'sh bo'lmasligi kerak")
        teacher.name = clean_name

    if payload.username is not None:
        clean_username = payload.username.strip()
        if len(clean_username) < 2:
            raise HTTPException(status_code=400, detail="Login kamida 2 ta belgidan iborat bo'lishi kerak")
        if clean_username != teacher.username:
            if teacher.is_primary:
                raise HTTPException(status_code=400, detail="Asosiy o'qituvchi loginini o'zgartirib bo'lmaydi")
            ensure_username_available(db, clean_username, exclude_teacher_id=teacher.id)
            teacher.username = clean_username

    if payload.email is not None:
        teacher.email = payload.email.strip() or None

    if payload.specialty is not None:
        teacher.specialty = payload.specialty.strip() or "O'qituvchi"

    if payload.avatar_url is not None:
        teacher.avatar_url = payload.avatar_url.strip() or DEFAULT_TEACHER_AVATAR

    if payload.branch_id is not None:
        _ensure_branch_exists(db, payload.branch_id)
        teacher.branch_id = payload.branch_id

    if payload.is_active is not None:
        if teacher.is_primary and not payload.is_active:
            raise HTTPException(status_code=400, detail="Asosiy o'qituvchi hisobini faolsizlantirib bo'lmaydi")
        teacher.is_active = bool(payload.is_active)

    new_hashed_password: Optional[str] = None
    if payload.new_password is not None and payload.new_password.strip():
        clean_pwd = payload.new_password.strip()
        if len(clean_pwd) < 4:
            raise HTTPException(status_code=400, detail="Parol kamida 4 ta belgidan iborat bo'lishi kerak")
        new_hashed_password = hash_password(clean_pwd)
        teacher.password = new_hashed_password

    if teacher.is_primary:
        settings = db.query(models.Settings).first()
        if settings:
            settings.name = teacher.name
            if teacher.email:
                settings.email = teacher.email
            if teacher.avatar_url:
                settings.avatar_url = teacher.avatar_url
            if new_hashed_password:
                settings.password = new_hashed_password

    db.commit()
    db.refresh(teacher)
    return _serialize_teacher(teacher)


@app.delete("/api/admin/teachers/{teacher_id}", dependencies=[Depends(require_admin)])
def admin_delete_teacher(
    teacher_id: int,
    db: Session = Depends(get_db),
):
    teacher = db.query(models.TeacherAccount).filter(models.TeacherAccount.id == teacher_id).first()
    if not teacher:
        raise HTTPException(status_code=404, detail="O'qituvchi topilmadi")
    if teacher.is_primary:
        raise HTTPException(status_code=400, detail="Asosiy o'qituvchi hisobini o'chirib bo'lmaydi")
    db.delete(teacher)
    db.commit()
    return {"message": "O'qituvchi hisobi o'chirildi", "id": teacher_id}


@app.put("/api/admin/password")
def admin_update_password(
    payload: schemas.AdminPasswordChange,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    admin_row = (
        db.query(models.AdminAccount)
        .filter(models.AdminAccount.id == admin["sub"])
        .first()
        or db.query(models.AdminAccount).first()
    )
    if not admin_row:
        raise HTTPException(status_code=404, detail="Admin hisobi topilmadi")

    valid, _legacy = verify_password(payload.current_password, admin_row.password)
    if not valid:
        raise HTTPException(status_code=400, detail="Amaldagi admin paroli noto'g'ri")

    clean_new = payload.new_password.strip()
    if len(clean_new) < 4:
        raise HTTPException(status_code=400, detail="Yangi parol kamida 4 ta belgidan iborat bo'lishi kerak")

    admin_row.password = hash_password(clean_new)
    if payload.name and payload.name.strip():
        admin_row.name = payload.name.strip()

    db.commit()
    db.refresh(admin_row)
    return {
        "message": "Super Admin ma'lumotlari muvaffaqiyatli yangilandi",
        "username": admin_row.username,
        "name": admin_row.name,
    }


@app.post("/api/admin/recalculate", dependencies=[Depends(require_admin)])
def admin_recalculate_platform(db: Session = Depends(get_db)):
    blocks = db.query(models.Block).all()
    for block in blocks:
        block.topics = len(block.topics_list)
    db.commit()

    students = db.query(models.Student).all()
    for student in students:
        recalculate_student_score(student.id, db)

    return {
        "message": "Barcha blok mavzulari va o'quvchi ballari qayta hisoblandi",
        "blocks_updated": len(blocks),
        "students_updated": len(students),
    }


# ========================================
# PREMIUM COURSES ENDPOINTS
# ========================================


def _resolve_block_payment_card(
    block: models.Block,
    settings: Optional[models.Settings],
) -> tuple[str, str]:
    del block  # Single Admin card applies to all courses uniformly
    default_card = _normalize_card_number(settings.default_card_number) if settings else None
    default_holder = (settings.default_card_holder or "").strip() if settings else ""
    return default_card or "", default_holder


def _serialize_enrollment(e: models.CourseEnrollment, include_student: bool = True) -> dict:
    block = e.block
    payload = {
        "id": e.id,
        "student_id": e.student_id,
        "block_id": e.block_id,
        "block_title": block.title if block else "O'chirilgan kurs",
        "block_category": block.category if block else "",
        "branch_id": block.branch_id if block else None,
        "branch_name": (block.branch.name if block.branch else DEFAULT_BRANCH_NAME) if block else None,
        "price_paid": e.price_paid or 0,
        "target_card_number": e.target_card_number or "",
        "payer_card_last4": e.payer_card_last4 or "",
        "payer_name": e.payer_name or "",
        "receipt_url": e.receipt_url or "",
        "note": e.note or "",
        "status": e.status,
        "created_at": e.created_at.isoformat() if e.created_at else None,
        "updated_at": e.updated_at.isoformat() if e.updated_at else None,
    }
    if include_student:
        student = e.student
        group = student.group if student else None
        payload["student_name"] = student.name if student else "Noma'lum"
        payload["student_username"] = student.username if student else ""
        payload["student_initials"] = student.initials if student else ""
        payload["student_color"] = student.color if student else "bg-indigo-100 text-indigo-600"
        payload["group_name"] = group.name if group else "Guruhsiz"
    return payload


def _serialize_balance_tx(tx: models.BalanceTransaction) -> dict:
    student = tx.student
    block = tx.block
    return {
        "id": tx.id,
        "student_id": tx.student_id,
        "student_name": student.name if student else "O'chirilgan o'quvchi",
        "student_username": student.username if student else "",
        "branch_id": student.branch_id if student else None,
        "branch_name": (student.branch.name if student.branch else DEFAULT_BRANCH_NAME) if student else None,
        "amount_uzs": tx.amount_uzs,
        "balance_after": tx.balance_after,
        "tx_type": tx.tx_type,
        "block_id": tx.block_id,
        "block_title": block.title if block else None,
        "note": tx.note or "",
        "created_at": tx.created_at.isoformat() if tx.created_at else None,
    }


@app.post("/api/admin/students/{student_id}/balance", dependencies=[Depends(require_admin)])
def admin_update_student_balance(
    student_id: int,
    payload: schemas.AdminBalanceUpdate,
    db: Session = Depends(get_db),
):
    student = db.query(models.Student).filter(models.Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="O'quvchi topilmadi")

    current_balance = student.balance_uzs or 0
    if payload.action == "deduct":
        if current_balance < payload.amount_uzs:
            raise HTTPException(
                status_code=400,
                detail=f"O'quvchi hisobida yetarli mablag' yo'q (Joriy balans: {current_balance:,} so'm)",
            )
        delta = -payload.amount_uzs
        tx_type = "admin_deduct"
        default_note = "Admin tomonidan balansdan yechib olindi"
    else:
        delta = payload.amount_uzs
        tx_type = "admin_topup"
        default_note = "Admin tomonidan hisob to'ldirildi"

    clean_note = (payload.note or "").strip()[:300] or default_note
    new_balance = current_balance + delta
    student.balance_uzs = new_balance
    tx = models.BalanceTransaction(
        student_id=student.id,
        amount_uzs=delta,
        balance_after=new_balance,
        tx_type=tx_type,
        note=clean_note,
        created_at=datetime.utcnow(),
    )
    db.add(tx)
    db.commit()
    db.refresh(student)
    db.refresh(tx)

    return {
        "message": (
            f"«{student.name}» hisobiga +{payload.amount_uzs:,} so'm qo'shildi. Yangi balans: {new_balance:,} so'm"
            if delta > 0
            else f"«{student.name}» hisobidan {payload.amount_uzs:,} so'm ayirildi. Yangi balans: {new_balance:,} so'm"
        ),
        "student_id": student.id,
        "student_name": student.name,
        "balance_uzs": new_balance,
        "transaction": _serialize_balance_tx(tx),
    }


@app.get("/api/admin/balance-transactions")
def admin_list_balance_transactions(
    request: Request,
    student_id: Optional[int] = None,
    branch_id: Optional[int] = None,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    effective_branch_id = _resolve_read_branch_id(admin, db, request, branch_id)
    q = db.query(models.BalanceTransaction).join(
        models.Student, models.BalanceTransaction.student_id == models.Student.id
    )
    if effective_branch_id is not None:
        q = q.filter(models.Student.branch_id == effective_branch_id)
    if student_id is not None:
        q = q.filter(models.BalanceTransaction.student_id == student_id)
    txs = q.order_by(models.BalanceTransaction.id.desc()).limit(200).all()
    return [_serialize_balance_tx(tx) for tx in txs]


@app.get("/api/student/premium/courses")
def get_student_premium_courses(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    if current_user["role"] != "student":
        raise HTTPException(status_code=403, detail="Faqat o'quvchilar uchun")
    student = db.query(models.Student).filter(models.Student.id == current_user["sub"]).first()
    if not student:
        raise HTTPException(status_code=404, detail="O'quvchi topilmadi")
    caller_branch_id = _resolve_caller_branch_id(current_user, db)

    settings = db.query(models.Settings).first()
    premium_blocks = (
        db.query(models.Block)
        .filter(
            models.Block.access_mode == "premium",
            models.Block.branch_id == caller_branch_id,
        )
        .order_by(models.Block.id.desc())
        .all()
    )
    group_block_ids = {b.id for b in student.group.blocks} if student.group else set()
    enrollments = (
        db.query(models.CourseEnrollment)
        .filter(models.CourseEnrollment.student_id == student.id)
        .all()
    )
    enrollments_by_block = {e.block_id: e for e in enrollments}
    student_balance = student.balance_uzs or 0

    courses_payload = []
    for block in premium_blocks:
        card_num, card_holder = _resolve_block_payment_card(block, settings)
        enr = enrollments_by_block.get(block.id)
        in_group = block.id in group_block_ids
        is_unlocked = in_group or (enr is not None and enr.status == "active")
        unlocked_via = "group" if in_group else ("purchase" if (enr and enr.status == "active") else None)
        price = block.price_uzs or 0
        courses_payload.append({
            "id": block.id,
            "title": block.title,
            "category": block.category,
            "desc": block.desc,
            "topics": len(block.topics_list) if block.topics_list is not None else (block.topics or 0),
            "badge": block.badge,
            "badge_class": block.badge_class,
            "price_uzs": price,
            "can_afford": student_balance >= price,
            "missing_uzs": max(0, price - student_balance),
            "auto_unlock": False,
            "payment_card_number": card_num,
            "payment_card_holder": card_holder,
            "has_payment_card": bool(card_num),
            "is_unlocked": is_unlocked,
            "unlocked_via": unlocked_via,
            "enrollment_status": enr.status if enr else None,
            "enrollment_note": enr.note if enr else None,
        })

    student_txs = (
        db.query(models.BalanceTransaction)
        .filter(models.BalanceTransaction.student_id == student.id)
        .order_by(models.BalanceTransaction.id.desc())
        .limit(30)
        .all()
    )

    return {
        "student_balance_uzs": student_balance,
        "student_username": student.username,
        "student_name": student.name,
        "admin_contact": (settings.admin_contact or "") if settings else "",
        "default_card_number": (settings.default_card_number or "") if settings else "",
        "default_card_holder": (settings.default_card_holder or "") if settings else "",
        "courses": courses_payload,
        "transactions": [_serialize_balance_tx(tx) for tx in student_txs],
    }


@app.post("/api/student/premium/purchase/{block_id}")
def purchase_premium_course(
    block_id: int,
    payload: Optional[schemas.PremiumCheckoutRequest] = Body(default=None),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    if current_user["role"] != "student":
        raise HTTPException(status_code=403, detail="Faqat o'quvchilar uchun")
    student = db.query(models.Student).filter(models.Student.id == current_user["sub"]).first()
    if not student:
        raise HTTPException(status_code=404, detail="O'quvchi topilmadi")
    caller_branch_id = _resolve_caller_branch_id(current_user, db)

    block = db.query(models.Block).filter(models.Block.id == block_id).first()
    if not block:
        raise HTTPException(status_code=404, detail="Kurs topilmadi")
    if block.branch_id != caller_branch_id:
        raise HTTPException(status_code=403, detail="Boshqa filial kursini sotib olish taqiqlangan")
    price = block.price_uzs or 0
    if block.access_mode != "premium" or price <= 0:
        raise HTTPException(status_code=400, detail="Ushbu blok pulli premium kurs emas")
    if student.group and block in student.group.blocks:
        raise HTTPException(status_code=400, detail="Bu kurs sizning guruhingizga bepul ochilgan")

    existing = (
        db.query(models.CourseEnrollment)
        .filter(
            models.CourseEnrollment.student_id == student.id,
            models.CourseEnrollment.block_id == block.id,
        )
        .first()
    )
    if existing and existing.status == "active":
        raise HTTPException(status_code=400, detail="Siz bu kursni allaqachon sotib olgansiz")

    current_balance = student.balance_uzs or 0
    if current_balance < price:
        missing = price - current_balance
        raise HTTPException(
            status_code=400,
            detail=(
                f"Hisobingizda yetarli mablag' yo'q. Kurs narxi: {price:,} so'm, "
                f"balansingiz: {current_balance:,} so'm (yana {missing:,} so'm kerak). "
                "Admin bilan bog'lanib hisobingizni to'ldiring."
            ),
        )

    # Atomic conditional balance deduction
    updated_rows = (
        db.query(models.Student)
        .filter(
            models.Student.id == student.id,
            models.Student.balance_uzs >= price,
        )
        .update(
            {"balance_uzs": models.Student.balance_uzs - price},
            synchronize_session=False,
        )
    )
    if updated_rows == 0:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Hisobingizda yetarli mablag' yo'q. Admin bilan bog'lanib hisobingizni to'ldiring.",
        )
    db.refresh(student)
    new_balance = student.balance_uzs or 0

    now = datetime.utcnow()
    clean_note = ((payload.note if payload else None) or "").strip()[:300] or "Hisob balansidan sotib olindi"

    tx = models.BalanceTransaction(
        student_id=student.id,
        amount_uzs=-price,
        balance_after=new_balance,
        tx_type="course_purchase",
        block_id=block.id,
        note=f"«{block.title}» kursi sotib olindi",
        created_at=now,
    )
    db.add(tx)

    if existing:
        existing.price_paid = price
        existing.note = clean_note
        existing.status = "active"
        existing.updated_at = now
        enrollment = existing
    else:
        enrollment = models.CourseEnrollment(
            student_id=student.id,
            block_id=block.id,
            price_paid=price,
            note=clean_note,
            status="active",
            created_at=now,
            updated_at=now,
        )
        db.add(enrollment)

    db.commit()
    db.refresh(enrollment)
    return {
        "message": f"«{block.title}» kursi hisobingizdan sotib olindi va Mavzular bazasiga avtomatik qo'shildi!",
        "unlocked": True,
        "status": "active",
        "balance_uzs": new_balance,
        "enrollment": _serialize_enrollment(enrollment, include_student=True),
    }


@app.get("/api/teacher/premium/overview")
def get_teacher_premium_overview(
    request: Request,
    branch_id: Optional[int] = None,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    effective_branch_id = _resolve_read_branch_id(current_user, db, request, branch_id)
    settings = db.query(models.Settings).first()
    prem_q = db.query(models.Block).filter(models.Block.access_mode == "premium")
    enr_q = db.query(models.CourseEnrollment).join(models.Block, models.CourseEnrollment.block_id == models.Block.id)
    stu_q = db.query(models.Student)

    if effective_branch_id is not None:
        prem_q = prem_q.filter(models.Block.branch_id == effective_branch_id)
        enr_q = enr_q.filter(models.Block.branch_id == effective_branch_id)
        stu_q = stu_q.filter(models.Student.branch_id == effective_branch_id)

    premium_blocks = prem_q.order_by(models.Block.id.desc()).all()
    enrollments = enr_q.order_by(models.CourseEnrollment.updated_at.desc(), models.CourseEnrollment.id.desc()).all()

    stats_by_block: Dict[int, Dict[str, int]] = {}
    for enr in enrollments:
        bucket = stats_by_block.setdefault(enr.block_id, {"active": 0, "pending": 0, "revenue": 0})
        if enr.status == "active":
            bucket["active"] += 1
            bucket["revenue"] += enr.price_paid or 0
        elif enr.status == "pending":
            bucket["pending"] += 1

    courses = []
    for block in premium_blocks:
        effective_card, effective_holder = _resolve_block_payment_card(block, settings)
        stat = stats_by_block.get(block.id, {"active": 0, "pending": 0, "revenue": 0})
        courses.append({
            "id": block.id,
            "title": block.title,
            "category": block.category,
            "desc": block.desc,
            "badge": block.badge,
            "badge_class": block.badge_class,
            "topics": len(block.topics_list) if block.topics_list is not None else (block.topics or 0),
            "access_mode": block.access_mode or "premium",
            "price_uzs": block.price_uzs or 0,
            "payment_card_number": "",
            "payment_card_holder": "",
            "effective_card_number": effective_card,
            "effective_card_holder": effective_holder,
            "auto_unlock": False,
            "branch_id": block.branch_id,
            "branch_name": block.branch.name if block.branch else DEFAULT_BRANCH_NAME,
            "enrolled_count": stat["active"],
            "pending_count": stat["pending"],
            "revenue_uzs": stat["revenue"],
        })

    students = stu_q.order_by(models.Student.name.asc()).all()
    tx_list = []
    if current_user.get("role") == "admin":
        tx_q = db.query(models.BalanceTransaction).join(
            models.Student, models.BalanceTransaction.student_id == models.Student.id
        )
        if effective_branch_id is not None:
            tx_q = tx_q.filter(models.Student.branch_id == effective_branch_id)
        tx_list = [_serialize_balance_tx(tx) for tx in tx_q.order_by(models.BalanceTransaction.id.desc()).limit(100).all()]

    return {
        "default_card_number": (settings.default_card_number or "") if settings else "",
        "default_card_holder": (settings.default_card_holder or "") if settings else "",
        "admin_contact": (settings.admin_contact or "") if settings else "",
        "total_student_balance": sum((s.balance_uzs or 0) for s in students),
        "courses": courses,
        "enrollments": [_serialize_enrollment(e, include_student=True) for e in enrollments],
        "balance_transactions": tx_list,
        "students": [
            {
                "id": s.id,
                "name": s.name,
                "username": s.username,
                "balance_uzs": s.balance_uzs or 0,
                "group_name": s.group.name if s.group else "Guruhsiz",
                "branch_id": s.branch_id,
                "branch_name": s.branch.name if s.branch else DEFAULT_BRANCH_NAME,
            }
            for s in students
        ],
    }


@app.put("/api/admin/premium/card-config", dependencies=[Depends(require_admin)])
@app.put("/api/teacher/premium/card-config", dependencies=[Depends(require_admin)])
def update_premium_default_card(
    payload: schemas.PremiumCardConfigUpdate,
    db: Session = Depends(get_db),
):
    settings = db.query(models.Settings).first()
    if not settings:
        raise HTTPException(status_code=404, detail="Settings topilmadi")
    settings.default_card_number = _normalize_card_number(payload.default_card_number)
    settings.default_card_holder = (payload.default_card_holder or "").strip() or None
    if payload.admin_contact is not None:
        settings.admin_contact = payload.admin_contact.strip() or None
    db.commit()
    db.refresh(settings)
    return {
        "message": "To'lov va aloqa ma'lumotlari saqlandi",
        "default_card_number": settings.default_card_number or "",
        "default_card_holder": settings.default_card_holder or "",
        "admin_contact": settings.admin_contact or "",
    }


@app.put("/api/teacher/premium/courses/{block_id}/card")
def update_premium_course_card(
    block_id: int,
    payload: schemas.CourseCardUpdate,
    current_user: dict = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    block = db.query(models.Block).filter(models.Block.id == block_id).first()
    if not block:
        raise HTTPException(status_code=404, detail="Kurs topilmadi")
    _ensure_same_branch(block.branch_id, current_user, db)

    next_mode = payload.access_mode if payload.access_mode is not None else (block.access_mode or "premium")
    next_price = payload.price_uzs if payload.price_uzs is not None else block.price_uzs
    _apply_block_pricing(
        block,
        access_mode=next_mode,
        price_uzs=next_price,
        payment_card_number=payload.payment_card_number,
        payment_card_holder=payload.payment_card_holder,
        auto_unlock=False,
        current_role=current_user["role"],
    )
    db.commit()
    db.refresh(block)
    settings = db.query(models.Settings).first()
    effective_card, effective_holder = _resolve_block_payment_card(block, settings)
    return {
        "id": block.id,
        "access_mode": block.access_mode,
        "price_uzs": block.price_uzs,
        "payment_card_number": "",
        "payment_card_holder": "",
        "effective_card_number": effective_card,
        "effective_card_holder": effective_holder,
        "auto_unlock": False,
    }


@app.post("/api/admin/premium/enrollments", dependencies=[Depends(require_admin)])
@app.post("/api/teacher/premium/enrollments", dependencies=[Depends(require_admin)])
def grant_manual_enrollment(
    payload: schemas.ManualEnrollmentCreate,
    db: Session = Depends(get_db),
):
    student = db.query(models.Student).filter(models.Student.id == payload.student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="O'quvchi topilmadi")
    block = db.query(models.Block).filter(models.Block.id == payload.block_id).first()
    if not block:
        raise HTTPException(status_code=404, detail="Kurs bloki topilmadi")
    if student.branch_id != block.branch_id:
        raise HTTPException(status_code=400, detail="O'quvchi va kurs turli filiallarga tegishli")

    now = datetime.utcnow()
    existing = (
        db.query(models.CourseEnrollment)
        .filter(
            models.CourseEnrollment.student_id == student.id,
            models.CourseEnrollment.block_id == block.id,
        )
        .first()
    )
    clean_note = (payload.note or "").strip()[:300] or "Admin tomonidan ochildi"
    if existing:
        existing.status = "active"
        existing.note = clean_note
        existing.updated_at = now
        enrollment = existing
    else:
        enrollment = models.CourseEnrollment(
            student_id=student.id,
            block_id=block.id,
            price_paid=0,
            note=clean_note,
            status="active",
            created_at=now,
            updated_at=now,
        )
        db.add(enrollment)

    db.commit()
    db.refresh(enrollment)
    return _serialize_enrollment(enrollment, include_student=True)


@app.put("/api/admin/premium/enrollments/{enrollment_id}", dependencies=[Depends(require_admin)])
@app.put("/api/teacher/premium/enrollments/{enrollment_id}", dependencies=[Depends(require_admin)])
def update_enrollment_status(
    enrollment_id: int,
    payload: schemas.PremiumEnrollmentStatusUpdate,
    db: Session = Depends(get_db),
):
    enr = db.query(models.CourseEnrollment).filter(models.CourseEnrollment.id == enrollment_id).first()
    if not enr:
        raise HTTPException(status_code=404, detail="Yozuv topilmadi")
    enr.status = payload.status
    if payload.note is not None:
        clean_note = payload.note.strip()[:300]
        if clean_note:
            enr.note = clean_note
    enr.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(enr)
    return _serialize_enrollment(enr, include_student=True)


@app.delete("/api/admin/premium/enrollments/{enrollment_id}", dependencies=[Depends(require_admin)])
@app.delete("/api/teacher/premium/enrollments/{enrollment_id}", dependencies=[Depends(require_admin)])
def delete_enrollment(enrollment_id: int, db: Session = Depends(get_db)):
    enr = db.query(models.CourseEnrollment).filter(models.CourseEnrollment.id == enrollment_id).first()
    if not enr:
        raise HTTPException(status_code=404, detail="Yozuv topilmadi")
    db.delete(enr)
    db.commit()
    return {"message": "Kursga ruxsat bekor qilindi"}


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=False)
