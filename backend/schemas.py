from pydantic import BaseModel, Field
from typing import Any, Dict, List, Optional

class SettingsBase(BaseModel):
    name: str
    email: str
    avatar_url: str
    logo_url: str
    theme: str
    default_card_number: Optional[str] = None
    default_card_holder: Optional[str] = None
    admin_contact: Optional[str] = None

class SettingsCreate(SettingsBase):
    pass

class Settings(SettingsBase):
    id: int
    class Config:
        from_attributes = True

# --- Auth ---
class LoginRequest(BaseModel):
    username: str
    password: str

class TeacherPasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)

class StudentPasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=6, max_length=128)

class QuizSubmission(BaseModel):
    answers: Dict[str, Any] = Field(default_factory=dict)


# --- AI Assistant ---
class AIChatMessage(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=2000)


class AIChatRequest(BaseModel):
    messages: List[AIChatMessage] = Field(min_length=1, max_length=20)
    page_context: Optional[str] = Field(default=None, max_length=250)
    block_id: Optional[int] = None


class AIChatResponse(BaseModel):
    reply: str
    provider: str

# --- Student ---
class StudentBase(BaseModel):
    name: str
    initials: str
    username: str
    color: Optional[str] = "bg-indigo-100 text-indigo-600"
    score: Optional[int] = 0

class StudentCreate(StudentBase):
    password: str = Field(min_length=8, max_length=128)

class StudentCreateWithGroup(StudentBase):
    password: str = Field(min_length=8, max_length=128)
    group_id: int

class StudentUpdate(BaseModel):
    name: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None
    group_id: Optional[int] = None
    branch_id: Optional[int] = None

class Student(StudentBase):
    id: int
    group_id: int
    balance_uzs: int = 0
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None
    class Config:
        from_attributes = True

class StudentDetail(StudentBase):
    id: int
    group_id: int
    pisa_level: Optional[int] = None
    pisa_weakest: Optional[str] = None
    group_name: Optional[str] = None
    balance_uzs: int = 0
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None
    class Config:
        from_attributes = True

# --- Branch ---
class BranchBase(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    address: Optional[str] = Field(default=None, max_length=250)
    phone: Optional[str] = Field(default=None, max_length=60)
    desc: Optional[str] = Field(default=None, max_length=500)
    is_active: bool = True

class BranchCreate(BranchBase):
    pass

class BranchUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    address: Optional[str] = Field(default=None, max_length=250)
    phone: Optional[str] = Field(default=None, max_length=60)
    desc: Optional[str] = Field(default=None, max_length=500)
    is_active: Optional[bool] = None

# --- Group ---
class GroupBase(BaseModel):
    name: str
    desc: str

class GroupCreate(GroupBase):
    branch_id: Optional[int] = None

class GroupUpdate(BaseModel):
    name: Optional[str] = None
    desc: Optional[str] = None
    branch_id: Optional[int] = None

class Group(GroupBase):
    id: int
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None
    students: List[Student] = []
    class Config:
        from_attributes = True

# --- Block ---
class BlockBase(BaseModel):
    title: str
    category: str
    desc: str
    topics: int = 0
    badge: str
    badge_class: str
    access_mode: Optional[str] = Field(default="groups", pattern="^(groups|free_all|premium)$")
    price_uzs: Optional[int] = Field(default=0, ge=0, le=100_000_000)
    payment_card_number: Optional[str] = Field(default=None, max_length=60)
    payment_card_holder: Optional[str] = Field(default=None, max_length=120)
    auto_unlock: Optional[bool] = False
    branch_id: Optional[int] = None

class TopicBase(BaseModel):
    title: str
    video_url: Optional[str] = None
    content: Optional[str] = ""
    order_index: int = 0
    item_type: Optional[str] = "lesson"
    quiz_data: Optional[str] = None
    passing_score: Optional[int] = 70

class TopicCreate(TopicBase):
    pass

class TopicReorderItem(BaseModel):
    id: int
    order_index: int

class BlockTopicsReorder(BaseModel):
    topics: List[TopicReorderItem]

class Topic(TopicBase):
    id: int
    block_id: int
    completed: Optional[bool] = False
    is_locked: Optional[bool] = False
    locked_reason: Optional[str] = None
    attempt: Optional[Dict[str, Any]] = None
    class Config:
        from_attributes = True

class BlockCreate(BlockBase):
    group_ids: List[int] = []

class BlockUpdate(BaseModel):
    title: Optional[str] = None
    category: Optional[str] = None
    desc: Optional[str] = None
    badge: Optional[str] = None
    badge_class: Optional[str] = None
    group_ids: Optional[List[int]] = None
    access_mode: Optional[str] = Field(default=None, pattern="^(groups|free_all|premium)$")
    price_uzs: Optional[int] = Field(default=None, ge=0, le=100_000_000)
    payment_card_number: Optional[str] = Field(default=None, max_length=60)
    payment_card_holder: Optional[str] = Field(default=None, max_length=120)
    auto_unlock: Optional[bool] = None
    branch_id: Optional[int] = None

class Block(BlockBase):
    id: int
    branch_name: Optional[str] = None
    groups: List[Group] = []
    topics_list: List[Topic] = []
    class Config:
        from_attributes = True


# --- Premium Courses ---
class PremiumCheckoutRequest(BaseModel):
    payment_method: str = Field(default="card_transfer", pattern="^(card_transfer|card_form)$")
    payer_card_last4: Optional[str] = Field(default=None, max_length=8)
    payer_name: Optional[str] = Field(default=None, max_length=120)
    receipt_url: Optional[str] = Field(default=None, max_length=500)
    note: Optional[str] = Field(default=None, max_length=300)


class PremiumEnrollmentStatusUpdate(BaseModel):
    status: str = Field(pattern="^(active|rejected)$")
    note: Optional[str] = Field(default=None, max_length=300)


class ManualEnrollmentCreate(BaseModel):
    student_id: int
    block_id: int
    note: Optional[str] = Field(default=None, max_length=300)


class PremiumCardConfigUpdate(BaseModel):
    default_card_number: Optional[str] = Field(default=None, max_length=60)
    default_card_holder: Optional[str] = Field(default=None, max_length=120)
    admin_contact: Optional[str] = Field(default=None, max_length=180)


class AdminBalanceUpdate(BaseModel):
    amount_uzs: int = Field(ge=1, le=100_000_000)
    action: str = Field(default="topup", pattern="^(topup|deduct)$")
    note: Optional[str] = Field(default=None, max_length=300)


class CourseCardUpdate(BaseModel):
    access_mode: Optional[str] = Field(default=None, pattern="^(groups|free_all|premium)$")
    price_uzs: Optional[int] = Field(default=None, ge=0, le=100_000_000)
    payment_card_number: Optional[str] = Field(default=None, max_length=60)
    payment_card_holder: Optional[str] = Field(default=None, max_length=120)
    auto_unlock: Optional[bool] = None


# --- Super Admin ---
class AdminTeacherUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=120)
    avatar_url: Optional[str] = None
    logo_url: Optional[str] = None
    theme: Optional[str] = None
    new_password: Optional[str] = Field(default=None, min_length=4, max_length=128)


class AdminPasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=4, max_length=128)
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)


class AdminTeacherCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    username: str = Field(min_length=2, max_length=80)
    email: Optional[str] = Field(default=None, max_length=120)
    password: str = Field(min_length=4, max_length=128)
    specialty: str = Field(default="O'qituvchi", max_length=120)
    avatar_url: Optional[str] = Field(default=None, max_length=500)
    is_active: bool = True
    branch_id: Optional[int] = None


class AdminTeacherPatch(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    username: Optional[str] = Field(default=None, min_length=2, max_length=80)
    email: Optional[str] = Field(default=None, max_length=120)
    specialty: Optional[str] = Field(default=None, max_length=120)
    avatar_url: Optional[str] = Field(default=None, max_length=500)
    new_password: Optional[str] = Field(default=None, min_length=4, max_length=128)
    is_active: Optional[bool] = None
    branch_id: Optional[int] = None


