from pydantic import BaseModel, Field
from typing import Any, Dict, List, Optional

class SettingsBase(BaseModel):
    name: str
    email: str
    avatar_url: str
    logo_url: str
    theme: str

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
    coins: Optional[int] = 0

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

class Student(StudentBase):
    id: int
    group_id: int
    class Config:
        from_attributes = True

class StudentDetail(StudentBase):
    id: int
    group_id: int
    group_name: Optional[str] = None
    class Config:
        from_attributes = True

# --- Group ---
class GroupBase(BaseModel):
    name: str
    desc: str

class GroupCreate(GroupBase):
    pass

class GroupUpdate(BaseModel):
    name: Optional[str] = None
    desc: Optional[str] = None

class Group(GroupBase):
    id: int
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

class Block(BlockBase):
    id: int
    groups: List[Group] = []
    topics_list: List[Topic] = []
    class Config:
        from_attributes = True


# --- Market & Coins ---
class MarketItemBase(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=600)
    price_coins: int = Field(ge=1, le=100_000)
    category: str = Field(default="sovg'a", max_length=50)
    icon: str = Field(default="fa-gift", max_length=60)
    image_url: Optional[str] = Field(default=None, max_length=500)
    stock: Optional[int] = Field(default=None, ge=0, le=100_000)
    is_active: bool = True


class MarketItemCreate(MarketItemBase):
    pass


class MarketItemUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=600)
    price_coins: Optional[int] = Field(default=None, ge=1, le=100_000)
    category: Optional[str] = Field(default=None, max_length=50)
    icon: Optional[str] = Field(default=None, max_length=60)
    image_url: Optional[str] = Field(default=None, max_length=500)
    stock: Optional[int] = Field(default=None, ge=0, le=100_000)
    clear_stock: Optional[bool] = False
    is_active: Optional[bool] = None


class MarketBuyRequest(BaseModel):
    note: Optional[str] = Field(default=None, max_length=250)


class MarketOrderStatusUpdate(BaseModel):
    status: str = Field(pattern="^(delivered|cancelled)$")
    note: Optional[str] = Field(default=None, max_length=250)


class TeacherCoinGrantRequest(BaseModel):
    amount: int = Field(ge=1, le=10_000)
    reason: str = Field(default="O'qituvchi bonusi", min_length=1, max_length=200)


# --- Super Admin ---
class AdminTeacherUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=120)
    avatar_url: Optional[str] = None
    logo_url: Optional[str] = None
    theme: Optional[str] = None
    new_password: Optional[str] = Field(default=None, min_length=4, max_length=128)


class AdminCoinAdjustRequest(BaseModel):
    delta: int = Field(ge=-100_000, le=100_000)
    reason: str = Field(default="Super Admin tuzatishi", min_length=1, max_length=200)


class AdminPasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=4, max_length=128)
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)

