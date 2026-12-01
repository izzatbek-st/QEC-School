from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, String, ForeignKey, Table, UniqueConstraint
from sqlalchemy.orm import relationship
from database import Base

block_group_association = Table(
    'block_group',
    Base.metadata,
    Column('block_id', Integer, ForeignKey('blocks.id')),
    Column('group_id', Integer, ForeignKey('groups.id'))
)

class Branch(Base):
    __tablename__ = "branches"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, index=True, nullable=False)
    address = Column(String, nullable=True)
    phone = Column(String, nullable=True)
    desc = Column(String, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class Settings(Base):
    __tablename__ = "settings"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, default="Jasur O'qituvchi")
    email = Column(String, default="jasur@qecschool.uz")
    password = Column(String, nullable=False, default="")
    avatar_url = Column(String, default="https://placehold.co/100x100/6366f1/ffffff?text=Teacher")
    logo_url = Column(String, default="/uploads/logo_qec_school.webp")
    theme = Column(String, default="light")
    default_card_number = Column(String, nullable=True)
    default_card_holder = Column(String, nullable=True)
    admin_contact = Column(String, nullable=True)

class Block(Base):
    __tablename__ = "blocks"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, index=True)
    category = Column(String)
    desc = Column(String)
    topics = Column(Integer, default=0)
    badge = Column(String)
    badge_class = Column(String)
    access_mode = Column(String, nullable=False, default="groups")  # groups | free_all | premium
    price_uzs = Column(Integer, nullable=False, default=0)
    payment_card_number = Column(String, nullable=True)
    payment_card_holder = Column(String, nullable=True)
    auto_unlock = Column(Boolean, nullable=False, default=False)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)

    branch = relationship("Branch")
    topics_list = relationship("Topic", back_populates="block", cascade="all, delete-orphan")
    groups = relationship("Group", secondary=block_group_association, back_populates="blocks")

    @property
    def branch_name(self):
        return self.branch.name if self.branch else None

class Topic(Base):
    __tablename__ = "topics"
    id = Column(Integer, primary_key=True, index=True)
    block_id = Column(Integer, ForeignKey("blocks.id"))
    title = Column(String, index=True)
    video_url = Column(String, nullable=True)
    content = Column(String)
    order_index = Column(Integer, default=0)
    
    item_type = Column(String, default="lesson")
    quiz_data = Column(String, nullable=True)
    passing_score = Column(Integer, default=70)

    block = relationship("Block", back_populates="topics_list")

class Group(Base):
    __tablename__ = "groups"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    desc = Column(String)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)

    branch = relationship("Branch")
    students = relationship("Student", back_populates="group")
    blocks = relationship("Block", secondary=block_group_association, back_populates="groups")

    @property
    def branch_name(self):
        return self.branch.name if self.branch else None

class Student(Base):
    __tablename__ = "students"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    initials = Column(String)
    username = Column(String, unique=True, index=True)
    password = Column(String, nullable=False)
    color = Column(String, default="bg-indigo-100 text-indigo-600")
    group_id = Column(Integer, ForeignKey("groups.id"))
    score = Column(Integer, default=0)
    balance_uzs = Column(Integer, nullable=False, default=0)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)

    branch = relationship("Branch")
    group = relationship("Group", back_populates="students")

    @property
    def branch_name(self):
        return self.branch.name if self.branch else None


class QuizAttempt(Base):
    __tablename__ = "quiz_attempts"
    __table_args__ = (
        UniqueConstraint("student_id", "topic_id", name="uq_student_quiz_attempt"),
    )

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    topic_id = Column(Integer, ForeignKey("topics.id"), nullable=False, index=True)
    best_score = Column(Integer, nullable=False, default=0)
    last_score = Column(Integer, nullable=False, default=0)
    total_questions = Column(Integer, nullable=False, default=0)
    attempt_count = Column(Integer, nullable=False, default=0)
    answers_data = Column(String, nullable=True)
    results_data = Column(String, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    student = relationship("Student", backref="quiz_attempts")
    topic = relationship("Topic", backref="quiz_attempts")


class LessonCompletion(Base):
    __tablename__ = "lesson_completions"
    __table_args__ = (
        UniqueConstraint("student_id", "topic_id", name="uq_student_lesson_completion"),
    )

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    topic_id = Column(Integer, ForeignKey("topics.id"), nullable=False, index=True)
    completed_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    student = relationship("Student", backref="lesson_completions")
    topic = relationship("Topic", backref="lesson_completions")


class CourseEnrollment(Base):
    __tablename__ = "course_enrollments"
    __table_args__ = (
        UniqueConstraint("student_id", "block_id", name="uq_student_block_enrollment"),
    )

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    block_id = Column(Integer, ForeignKey("blocks.id"), nullable=False, index=True)
    price_paid = Column(Integer, nullable=False, default=0)
    target_card_number = Column(String, nullable=True)
    payer_card_last4 = Column(String, nullable=True)
    payer_name = Column(String, nullable=True)
    receipt_url = Column(String, nullable=True)
    note = Column(String, nullable=True)
    status = Column(String, nullable=False, default="active")  # active | pending | rejected
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    student = relationship("Student", backref="course_enrollments")
    block = relationship("Block", backref="course_enrollments")


class BalanceTransaction(Base):
    __tablename__ = "balance_transactions"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    amount_uzs = Column(Integer, nullable=False)  # positive for top-up, negative for purchase/deduct
    balance_after = Column(Integer, nullable=False, default=0)
    tx_type = Column(String, nullable=False, default="admin_topup")  # admin_topup | admin_deduct | course_purchase
    block_id = Column(Integer, ForeignKey("blocks.id"), nullable=True, index=True)
    note = Column(String, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    student = relationship("Student", backref="balance_transactions")
    block = relationship("Block")


class TeacherAccount(Base):
    __tablename__ = "teachers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    username = Column(String, unique=True, index=True, nullable=False)
    email = Column(String, nullable=True)
    password = Column(String, nullable=False)
    specialty = Column(String, nullable=False, default="O'qituvchi")
    avatar_url = Column(
        String,
        nullable=False,
        default="https://placehold.co/100x100/6366f1/ffffff?text=Teacher",
    )
    is_active = Column(Boolean, nullable=False, default=True)
    is_primary = Column(Boolean, nullable=False, default=False)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    branch = relationship("Branch")

    @property
    def branch_name(self):
        return self.branch.name if self.branch else None


class AdminAccount(Base):
    __tablename__ = "admin_accounts"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True, nullable=False)
    password = Column(String, nullable=False)
    name = Column(String, nullable=False, default="Izzatbek (Super Admin)")
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

