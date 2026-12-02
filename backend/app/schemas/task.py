import uuid
from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class TaskCreate(BaseModel):
    project_id: uuid.UUID
    title: str = Field(min_length=2, max_length=200)
    description: Optional[str] = None
    status: str = Field(default="todo", pattern="^(todo|in_progress|in_review|done)$")
    priority: str = Field(default="medium", pattern="^(low|medium|high|urgent)$")
    assignee_id: Optional[uuid.UUID] = None
    due_date: Optional[datetime] = None
    estimated_hours: Optional[float] = Field(default=None, ge=0, le=1000)
    position: int = 0


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    description: Optional[str] = None
    status: Optional[str] = Field(default=None, pattern="^(todo|in_progress|in_review|done)$")
    priority: Optional[str] = Field(default=None, pattern="^(low|medium|high|urgent)$")
    assignee_id: Optional[uuid.UUID] = None
    due_date: Optional[datetime] = None
    estimated_hours: Optional[float] = Field(default=None, ge=0, le=1000)
    position: Optional[int] = Field(default=None, ge=0)


class TaskCommentCreate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)


class TaskCommentOut(BaseModel):
    id: uuid.UUID
    task_id: uuid.UUID
    author_id: uuid.UUID
    author_name: str
    content: str
    created_at: datetime


class TaskAttachmentOut(BaseModel):
    id: uuid.UUID
    task_id: uuid.UUID
    uploaded_by: uuid.UUID
    uploader_name: str
    filename: str
    content_type: str
    file_size: int
    created_at: datetime


class TaskHistoryOut(BaseModel):
    id: uuid.UUID
    task_id: uuid.UUID
    changed_by: uuid.UUID
    actor_name: str
    field_name: str
    old_value: Optional[str] = None
    new_value: Optional[str] = None
    created_at: datetime


class TaskOut(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    project_id: uuid.UUID
    project_name: Optional[str] = None
    project_key: Optional[str] = None
    title: str
    description: Optional[str] = None
    status: str
    priority: str
    assignee_id: Optional[uuid.UUID] = None
    assignee_name: Optional[str] = None
    reporter_id: uuid.UUID
    reporter_name: Optional[str] = None
    due_date: Optional[datetime] = None
    estimated_hours: Optional[float] = None
    position: int
    completed_at: Optional[datetime] = None
    comment_count: int = 0
    attachment_count: int = 0
    created_at: datetime
    updated_at: datetime


class TaskDetailOut(TaskOut):
    comments: List[TaskCommentOut] = Field(default_factory=list)
    attachments: List[TaskAttachmentOut] = Field(default_factory=list)
    history: List[TaskHistoryOut] = Field(default_factory=list)
