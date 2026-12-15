import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field, model_validator


class ApprovalCreate(BaseModel):
    request_type: str = Field(pattern="^(leave|expense)$")
    title: str = Field(min_length=3, max_length=180)
    description: str | None = None
    amount: float | None = Field(default=None, gt=0)
    currency: str | None = Field(default="USD", max_length=10)
    start_date: date | None = None
    end_date: date | None = None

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
    rejection_reason: str | None = Field(default=None, max_length=1000)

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
    description: str | None = None
    requester_id: uuid.UUID
    requester_name: str | None = None
    approver_id: uuid.UUID | None = None
    approver_name: str | None = None
    status: str
    amount: float | None = None
    currency: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    rejection_reason: str | None = None
    decided_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
