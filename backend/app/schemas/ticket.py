import uuid
from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class TicketCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: Optional[str] = None
    category: str = Field(
        default="it", pattern="^(it|hr|facilities|access|billing|other)$"
    )
    priority: str = Field(default="medium", pattern="^(low|medium|high|critical)$")
    assignee_id: Optional[uuid.UUID] = None


class TicketUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=200)
    description: Optional[str] = None
    category: Optional[str] = Field(
        default=None, pattern="^(it|hr|facilities|access|billing|other)$"
    )
    priority: Optional[str] = Field(
        default=None, pattern="^(low|medium|high|critical)$"
    )
    status: Optional[str] = Field(
        default=None, pattern="^(open|in_progress|waiting|resolved|closed)$"
    )
    assignee_id: Optional[uuid.UUID] = None
    resolution_notes: Optional[str] = None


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
    old_value: Optional[str] = None
    new_value: Optional[str] = None
    created_at: datetime


class TicketOut(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    ticket_number: str
    title: str
    description: Optional[str] = None
    category: str
    priority: str
    status: str
    requester_id: uuid.UUID
    requester_name: Optional[str] = None
    assignee_id: Optional[uuid.UUID] = None
    assignee_name: Optional[str] = None
    resolution_notes: Optional[str] = None
    resolved_at: Optional[datetime] = None
    comment_count: int = 0
    created_at: datetime
    updated_at: datetime


class TicketDetailOut(TicketOut):
    comments: List[TicketCommentOut] = Field(default_factory=list)
    history: List[TicketHistoryOut] = Field(default_factory=list)
