from datetime import datetime
from typing import Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy import update
from sqlalchemy.orm import Session

import models


LESSON_COINS = 10
QUIZ_PER_CORRECT_COINS = 5
QUIZ_PASS_BONUS_COINS = 15
QUIZ_PERFECT_BONUS_COINS = 25

STARTER_MARKET_ITEMS = [
    {
        "title": "QEC-School Brendli Ruchka",
        "description": "Darslar va konspektlar uchun qulay QEC-School logotipli ruchka.",
        "price_coins": 30,
        "category": "kantselyariya",
        "icon": "fa-pen-nib",
        "stock": 50,
    },
    {
        "title": "QEC-School Stikerlar To'plami",
        "description": "Noutbuk va daftar uchun yorqin IT va o'quv stikerlari to'plami.",
        "price_coins": 50,
        "category": "aksessuar",
        "icon": "fa-icons",
        "stock": 40,
    },
    {
        "title": "QEC-School Bloknot (A5)",
        "description": "Qattiq muqovali sifatli daftar va eslatmalar kitobchasi.",
        "price_coins": 80,
        "category": "kantselyariya",
        "icon": "fa-book",
        "stock": 30,
    },
    {
        "title": "QEC-School Termos Krujka",
        "description": "Issiq va sovuq ichimliklarni uzoq saqlaydigan maxsus krujka.",
        "price_coins": 180,
        "category": "sovg'a",
        "icon": "fa-mug-hot",
        "stock": 20,
    },
    {
        "title": "1 oylik Mentorlik Maslahati",
        "description": "O'qituvchi bilan qo'shimcha individual mashg'ulot va yo'nalish sertifikati.",
        "price_coins": 250,
        "category": "bonus",
        "icon": "fa-award",
        "stock": None,
    },
    {
        "title": "QEC-School Futbolka (T-Shirt)",
        "description": "100% paxta matodan tayyorlangan rasmiy QEC-School futbolkasi.",
        "price_coins": 300,
        "category": "kiyim",
        "icon": "fa-shirt",
        "stock": 15,
    },
    {
        "title": "Simsiz Sichqoncha",
        "description": "Dasturlash va dizayn ishlari uchun qulay simsiz sichqoncha.",
        "price_coins": 450,
        "category": "texnika",
        "icon": "fa-computer-mouse",
        "stock": 10,
    },
    {
        "title": "Simsiz Quloqchin (TWS)",
        "description": "Video darslarni tiniq tinglash uchun zamonaviy simsiz quloqchin.",
        "price_coins": 650,
        "category": "texnika",
        "icon": "fa-headphones",
        "stock": 8,
    },
]


def compute_quiz_coins(correct_count: int, total_questions: int, is_passed: bool) -> Dict[str, int]:
    base_coins = max(0, correct_count) * QUIZ_PER_CORRECT_COINS
    pass_bonus = QUIZ_PASS_BONUS_COINS if is_passed else 0
    is_perfect = total_questions > 0 and correct_count == total_questions
    perfect_bonus = QUIZ_PERFECT_BONUS_COINS if is_perfect else 0
    total_earned = base_coins + pass_bonus + perfect_bonus
    return {
        "base_coins": base_coins,
        "pass_bonus": pass_bonus,
        "perfect_bonus": perfect_bonus,
        "total_earned": total_earned,
    }


def award_student_coins(
    db: Session,
    student_id: int,
    amount: int,
    reason: str,
    source_type: str,
    source_id: Optional[int] = None,
) -> int:
    """Award coins idempotently for lessons/quizzes and log transaction."""
    if amount <= 0:
        return 0

    if source_type in {"lesson", "quiz"} and source_id is not None:
        existing = (
            db.query(models.CoinTransaction)
            .filter(
                models.CoinTransaction.student_id == student_id,
                models.CoinTransaction.source_type == source_type,
                models.CoinTransaction.source_id == source_id,
            )
            .first()
        )
        if existing is not None:
            return 0

    student = db.query(models.Student).filter(models.Student.id == student_id).first()
    if not student:
        return 0

    student.coins = (student.coins or 0) + amount
    db.add(
        models.CoinTransaction(
            student_id=student_id,
            amount=amount,
            reason=reason,
            source_type=source_type,
            source_id=source_id,
            created_at=datetime.utcnow(),
        )
    )
    db.commit()
    db.refresh(student)
    return amount


def adjust_quiz_attempt_coins_on_reset(db: Session, student_id: int, topic_id: int) -> None:
    """Remove previously granted quiz coins when a teacher resets an attempt to prevent infinite farming."""
    prev_txs = (
        db.query(models.CoinTransaction)
        .filter(
            models.CoinTransaction.student_id == student_id,
            models.CoinTransaction.source_type == "quiz",
            models.CoinTransaction.source_id == topic_id,
        )
        .all()
    )
    if not prev_txs:
        return
    prev_amount = sum(max(0, tx.amount) for tx in prev_txs)
    for tx in prev_txs:
        db.delete(tx)

    student = db.query(models.Student).filter(models.Student.id == student_id).first()
    if student and prev_amount > 0:
        student.coins = max(0, (student.coins or 0) - prev_amount)
    db.commit()


def seed_market_items_if_empty(db: Session) -> None:
    try:
        if db.query(models.MarketItem).first() is not None:
            return
        for item in STARTER_MARKET_ITEMS:
            db.add(models.MarketItem(**item, is_active=True, created_at=datetime.utcnow()))
        db.commit()
    except Exception as exc:
        db.rollback()
        print("seed_market_items_if_empty notice:", exc)


def migrate_student_coins(db: Session) -> None:
    """One-time backfill of earned coins for existing students who completed lessons/quizzes prior to Market launch."""
    try:
        students = db.query(models.Student).all()
        for student in students:
            has_tx = (
                db.query(models.CoinTransaction)
                .filter(models.CoinTransaction.student_id == student.id)
                .first()
            )
            if has_tx is not None or (student.coins or 0) > 0:
                continue

            completions = (
                db.query(models.LessonCompletion)
                .filter(models.LessonCompletion.student_id == student.id)
                .all()
            )
            attempts = (
                db.query(models.QuizAttempt)
                .filter(models.QuizAttempt.student_id == student.id)
                .all()
            )
            if not completions and not attempts:
                continue

            total_earned = 0
            for comp in completions:
                topic_title = comp.topic.title.strip() if comp.topic and comp.topic.title else "Dars"
                db.add(
                    models.CoinTransaction(
                        student_id=student.id,
                        amount=LESSON_COINS,
                        reason=f"Dars yakunlandi: {topic_title}",
                        source_type="lesson",
                        source_id=comp.topic_id,
                        created_at=comp.completed_at or datetime.utcnow(),
                    )
                )
                total_earned += LESSON_COINS

            for att in attempts:
                topic = att.topic
                total_q = att.total_questions or 0
                best_c = att.best_score or 0
                pass_req = topic.passing_score if (topic and topic.passing_score is not None) else 70
                pct = round((best_c / (total_q or 1)) * 100) if total_q > 0 else 0
                breakdown = compute_quiz_coins(best_c, total_q, pct >= pass_req)
                earned = breakdown["total_earned"]
                if earned > 0:
                    topic_title = topic.title.strip() if topic and topic.title else "Test"
                    db.add(
                        models.CoinTransaction(
                            student_id=student.id,
                            amount=earned,
                            reason=f"Test natijasi ({pct}%): {topic_title}",
                            source_type="quiz",
                            source_id=att.topic_id,
                            created_at=att.created_at or att.updated_at or datetime.utcnow(),
                        )
                    )
                    total_earned += earned

            student.coins = (student.coins or 0) + total_earned
            db.commit()
    except Exception as exc:
        db.rollback()
        print("migrate_student_coins notice:", exc)


def serialize_market_item(item: models.MarketItem) -> dict:
    return {
        "id": item.id,
        "title": item.title,
        "description": item.description or "",
        "price_coins": item.price_coins,
        "category": item.category or "sovg'a",
        "icon": item.icon or "fa-gift",
        "image_url": item.image_url,
        "stock": item.stock,
        "is_active": bool(item.is_active),
        "created_at": item.created_at.isoformat() if item.created_at else None,
    }


def serialize_purchase(purchase: models.MarketPurchase, include_student: bool = False) -> dict:
    payload = {
        "id": purchase.id,
        "student_id": purchase.student_id,
        "item_id": purchase.item_id,
        "item_title": purchase.item_title,
        "item_icon": purchase.item_icon or "fa-gift",
        "price_coins": purchase.price_coins,
        "status": purchase.status,
        "note": purchase.note or "",
        "created_at": purchase.created_at.isoformat() if purchase.created_at else None,
        "updated_at": purchase.updated_at.isoformat() if purchase.updated_at else None,
    }
    if include_student:
        student = purchase.student
        group = student.group if student else None
        payload["student_name"] = student.name if student else "Noma'lum"
        payload["student_initials"] = student.initials if student else ""
        payload["student_color"] = student.color if student else "bg-indigo-100 text-indigo-600"
        payload["group_name"] = group.name if group else "Guruhsiz"
    return payload


def serialize_transaction(tx: models.CoinTransaction) -> dict:
    return {
        "id": tx.id,
        "amount": tx.amount,
        "reason": tx.reason,
        "source_type": tx.source_type,
        "source_id": tx.source_id,
        "created_at": tx.created_at.isoformat() if tx.created_at else None,
    }


def purchase_market_item(
    db: Session, student_id: int, item_id: int, note: Optional[str] = None
) -> dict:
    item = db.query(models.MarketItem).filter(models.MarketItem.id == item_id).first()
    if not item or not item.is_active:
        raise HTTPException(status_code=404, detail="Ushbu mahsulot marketda topilmadi")

    if item.stock is not None and item.stock <= 0:
        raise HTTPException(status_code=400, detail="Ushbu mahsulot omborda tugagan")

    price = item.price_coins

    # Atomic coin balance deduction
    coin_res = db.execute(
        update(models.Student)
        .where(models.Student.id == student_id, models.Student.coins >= price)
        .values(coins=models.Student.coins - price)
    )
    if coin_res.rowcount == 0:
        db.rollback()
        student = db.query(models.Student).filter(models.Student.id == student_id).first()
        current_coins = student.coins if student else 0
        raise HTTPException(
            status_code=400,
            detail=f"Coin yetarli emas! Kerak: {price} Coin, sizda: {current_coins} Coin.",
        )

    # Atomic stock decrement if limited stock
    if item.stock is not None:
        stock_res = db.execute(
            update(models.MarketItem)
            .where(models.MarketItem.id == item.id, models.MarketItem.stock > 0)
            .values(stock=models.MarketItem.stock - 1)
        )
        if stock_res.rowcount == 0:
            db.rollback()
            raise HTTPException(status_code=400, detail="Ushbu mahsulot omborda tugagan")

    now = datetime.utcnow()
    clean_note = (note or "").strip()[:250] or None
    purchase = models.MarketPurchase(
        student_id=student_id,
        item_id=item.id,
        item_title=item.title,
        item_icon=item.icon or "fa-gift",
        price_coins=price,
        status="pending",
        note=clean_note,
        created_at=now,
        updated_at=now,
    )
    db.add(purchase)
    db.add(
        models.CoinTransaction(
            student_id=student_id,
            amount=-price,
            reason=f"Marketdan xarid: {item.title}",
            source_type="purchase",
            source_id=item.id,
            created_at=now,
        )
    )
    db.commit()
    db.refresh(purchase)
    db.refresh(item)
    student = db.query(models.Student).filter(models.Student.id == student_id).first()

    return {
        "message": f"«{item.title}» muvaffaqiyatli sotib olindi!",
        "coins": student.coins if student else 0,
        "purchase": serialize_purchase(purchase),
        "item": serialize_market_item(item),
    }


def get_student_market_overview(db: Session, student_id: int) -> dict:
    student = db.query(models.Student).filter(models.Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    items = (
        db.query(models.MarketItem)
        .filter(models.MarketItem.is_active.is_(True))
        .order_by(models.MarketItem.price_coins.asc(), models.MarketItem.id.asc())
        .all()
    )
    purchases = (
        db.query(models.MarketPurchase)
        .filter(models.MarketPurchase.student_id == student_id)
        .order_by(models.MarketPurchase.created_at.desc(), models.MarketPurchase.id.desc())
        .all()
    )
    transactions = (
        db.query(models.CoinTransaction)
        .filter(models.CoinTransaction.student_id == student_id)
        .order_by(models.CoinTransaction.created_at.desc(), models.CoinTransaction.id.desc())
        .limit(50)
        .all()
    )

    all_txs = (
        db.query(models.CoinTransaction)
        .filter(models.CoinTransaction.student_id == student_id)
        .all()
    )
    total_earned = sum(tx.amount for tx in all_txs if tx.amount > 0)
    total_spent = sum(-tx.amount for tx in all_txs if tx.amount < 0)

    return {
        "coins": student.coins or 0,
        "total_earned": total_earned,
        "total_spent": total_spent,
        "items": [serialize_market_item(i) for i in items],
        "purchases": [serialize_purchase(p) for p in purchases],
        "transactions": [serialize_transaction(t) for t in transactions],
    }
