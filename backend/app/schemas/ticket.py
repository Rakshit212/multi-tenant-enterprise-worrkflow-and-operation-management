import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class TicketCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str | None = None
    category: str = Field(default="it", pattern="^(it|hr|facilities|access|billing|other)$")
    priority: str = Field(default="medium", pattern="^(low|medium|high|critical)$")
    assignee_id: uuid.UUID | None = None


class TicketUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = None
    category: str | None = Field(default=None, pattern="^(it|hr|facilities|access|billing|other)$")
    priority: str | None = Field(default=None, pattern="^(low|medium|high|critical)$")
    status: str | None = Field(default=None, pattern="^(open|in_progress|waiting|resolved|closed)$")
    assignee_id: uuid.UUID | None = None
    resolution_notes: str | None = None


class TicketCommentCreate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)
    is_internal: bool = False


class TicketCommentOut(BaseModel):
    id: uuid.UUID
    ticket_id: uuid.UUID
    author_id: uuid.UUID
    author_name: str
    content: str
    is_internal: bool
    created_at: datetime


class TicketHistoryOut(BaseModel):
    id: uuid.UUID
    ticket_id: uuid.UUID
    changed_by: uuid.UUID
    actor_name: str
    field_name: str
    old_value: str | None = None
    new_value: str | None = None
    created_at: datetime


class TicketOut(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    ticket_number: str
    title: str
    description: str | None = None
    category: str
    priority: str
    status: str
    requester_id: uuid.UUID
    requester_name: str | None = None
    assignee_id: uuid.UUID | None = None
    assignee_name: str | None = None
    resolution_notes: str | None = None
    resolved_at: datetime | None = None
    comment_count: int = 0
    created_at: datetime
    updated_at: datetime


class TicketDetailOut(TicketOut):
    comments: list[TicketCommentOut] = Field(default_factory=list)
    history: list[TicketHistoryOut] = Field(default_factory=list)
