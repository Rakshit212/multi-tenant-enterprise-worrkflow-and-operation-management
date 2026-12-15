import uuid

from pydantic import BaseModel


class StatusCountItem(BaseModel):
    name: str
    value: int


class MonthlyActivityItem(BaseModel):
    month: str
    tasks_created: int
    tasks_completed: int
    tickets_opened: int


class EmployeeProductivityItem(BaseModel):
    user_id: uuid.UUID
    full_name: str
    assigned_tasks: int
    completed_tasks: int
    completion_rate: float


class DashboardAnalyticsOut(BaseModel):
    total_employees: int
    active_employees: int
    total_projects: int
    active_projects: int
    total_tasks: int
    completed_tasks: int
    pending_tasks: int
    overdue_tasks: int
    open_tickets: int
    pending_approvals: int
    project_completion_rate: float
    task_distribution: list[StatusCountItem]
    ticket_distribution: list[StatusCountItem]
    monthly_activity: list[MonthlyActivityItem]
    employee_productivity: list[EmployeeProductivityItem]
