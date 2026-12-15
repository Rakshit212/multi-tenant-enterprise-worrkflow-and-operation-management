import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class EmployeeInviteRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=150)
    role_name: str = Field(default="employee")
    department: str | None = Field(default=None, max_length=100)
    job_title: str | None = Field(default=None, max_length=120)
    password: str | None = Field(default=None, min_length=8, max_length=128)


class EmployeeUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    phone: str | None = Field(default=None, max_length=40)
    department: str | None = Field(default=None, max_length=100)
    job_title: str | None = Field(default=None, max_length=120)
    role_name: str | None = None
    status: str | None = Field(default=None, pattern="^(active|inactive|invited)$")


class EmployeeOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    organization_id: uuid.UUID
    email: EmailStr
    full_name: str
    phone: str | None = None
    department: str | None = None
    job_title: str | None = None
    role_name: str
    role_display_name: str
    status: str
    is_verified: bool
    joined_at: datetime
    temporary_password: str | None = None
