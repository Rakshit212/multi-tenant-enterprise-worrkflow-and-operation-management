import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field


class ProjectCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    key: str = Field(min_length=2, max_length=16, pattern="^[A-Za-z0-9_-]+$")
    description: str | None = None
    status: str = Field(default="active", pattern="^(planning|active|on_hold|completed|archived)$")
    priority: str = Field(default="medium", pattern="^(low|medium|high|critical)$")
    manager_id: uuid.UUID | None = None
    start_date: date | None = None
    deadline: date | None = None
    member_ids: list[uuid.UUID] = Field(default_factory=list)


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = None
    status: str | None = Field(
        default=None, pattern="^(planning|active|on_hold|completed|archived)$"
    )
    priority: str | None = Field(default=None, pattern="^(low|medium|high|critical)$")
    manager_id: uuid.UUID | None = None
    start_date: date | None = None
    deadline: date | None = None
    progress: int | None = Field(default=None, ge=0, le=100)


class ProjectMemberAdd(BaseModel):
    user_id: uuid.UUID
    role_in_project: str = Field(default="member", pattern="^(manager|lead|member)$")


class ProjectMemberOut(BaseModel):
    user_id: uuid.UUID
    full_name: str
    email: str
    role_in_project: str
    added_at: datetime


class ProjectOut(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    name: str
    key: str
    description: str | None = None
    status: str
    priority: str
    manager_id: uuid.UUID | None = None
    manager_name: str | None = None
    start_date: date | None = None
    deadline: date | None = None
    progress: int
    task_count: int = 0
    completed_task_count: int = 0
    members: list[ProjectMemberOut] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class ProjectAnalyticsOut(BaseModel):
    project_id: uuid.UUID
    project_name: str
    total_tasks: int
    completed_tasks: int
    overdue_tasks: int
    completion_rate: float
    tasks_by_status: dict[str, int]
    tasks_by_priority: dict[str, int]
