import uuid
from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, Field, model_validator


class ApprovalCreate(BaseModel):
    request_type: str = Field(pattern="^(leave|expense)$")
    title: str = Field(min_length=3, max_length=180)
    description: Optional[str] = None
    amount: Optional[float] = Field(default=None, gt=0)
    currency: Optional[str] = Field(default="USD", max_length=10)
    start_date: Optional[date] = None
    end_date: Optional[date] = None

    @model_validator(mode="after")
    def validate_type_fields(self):
        if self.request_type == "expense" and self.amount is None:
            raise ValueError("Expense requests require an amount greater than 0")
        if self.request_type == "leave":
            if self.start_date is None or self.end_date is None:
                raise ValueError("Leave requests require start_date and end_date")
            if self.end_date < self.start_date:
                raise ValueError("end_date cannot be earlier than start_date")
        return self


class ApprovalDecisionRequest(BaseModel):
    decision: str = Field(pattern="^(approved|rejected)$")
    rejection_reason: Optional[str] = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def validate_rejection_reason(self):
        if self.decision == "rejected" and (
            not self.rejection_reason or not self.rejection_reason.strip()
        ):
            raise ValueError("A rejection reason is required when rejecting a request")
        return self


class ApprovalOut(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    request_type: str
    title: str
    description: Optional[str] = None
    requester_id: uuid.UUID
    requester_name: Optional[str] = None
    approver_id: Optional[uuid.UUID] = None
    approver_name: Optional[str] = None
    status: str
    amount: Optional[float] = None
    currency: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    rejection_reason: Optional[str] = None
    decided_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
