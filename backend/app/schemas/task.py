import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class TaskCreate(BaseModel):
    project_id: uuid.UUID
    title: str = Field(min_length=2, max_length=200)
    description: str | None = None
    status: str = Field(default="todo", pattern="^(todo|in_progress|in_review|done)$")
    priority: str = Field(default="medium", pattern="^(low|medium|high|urgent)$")
    assignee_id: uuid.UUID | None = None
    due_date: datetime | None = None
    estimated_hours: float | None = Field(default=None, ge=0, le=1000)
    position: int = 0


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = None
    status: str | None = Field(default=None, pattern="^(todo|in_progress|in_review|done)$")
    priority: str | None = Field(default=None, pattern="^(low|medium|high|urgent)$")
    assignee_id: uuid.UUID | None = None
    due_date: datetime | None = None
    estimated_hours: float | None = Field(default=None, ge=0, le=1000)
    position: int | None = Field(default=None, ge=0)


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
    old_value: str | None = None
    new_value: str | None = None
    created_at: datetime


class TaskOut(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    project_id: uuid.UUID
    project_name: str | None = None
    project_key: str | None = None
    title: str
    description: str | None = None
    status: str
    priority: str
    assignee_id: uuid.UUID | None = None
    assignee_name: str | None = None
    reporter_id: uuid.UUID
    reporter_name: str | None = None
    due_date: datetime | None = None
    estimated_hours: float | None = None
    position: int
    completed_at: datetime | None = None
    comment_count: int = 0
    attachment_count: int = 0
    created_at: datetime
    updated_at: datetime


class TaskDetailOut(TaskOut):
    comments: list[TaskCommentOut] = Field(default_factory=list)
    attachments: list[TaskAttachmentOut] = Field(default_factory=list)
    history: list[TaskHistoryOut] = Field(default_factory=list)
