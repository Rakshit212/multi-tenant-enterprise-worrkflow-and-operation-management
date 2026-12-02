import uuid
from collections import defaultdict
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.redis_client import cache_backend
from app.models.approval import ApprovalRequest
from app.models.organization import OrganizationMember
from app.models.project import Project
from app.models.task import Task
from app.models.ticket import Ticket
from app.models.user import User
from app.schemas.analytics import (
    DashboardAnalyticsOut,
    EmployeeProductivityItem,
    MonthlyActivityItem,
    StatusCountItem,
)


def invalidate_org_analytics_cache(organization_id: uuid.UUID) -> None:
    cache_backend.delete_prefix(f"analytics:{organization_id}")


def compute_dashboard_analytics(
    db: Session, organization_id: uuid.UUID
) -> DashboardAnalyticsOut:
    cache_key = f"analytics:{organization_id}:dashboard"
    cached = cache_backend.get_json(cache_key)
    if cached:
        return DashboardAnalyticsOut(**cached)

    members = db.scalars(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id
        )
    ).all()
    total_employees = len(members)
    active_employees = sum(1 for m in members if m.status == "active")

    projects = db.scalars(
        select(Project).where(Project.organization_id == organization_id)
    ).all()
    total_projects = len(projects)
    active_projects = sum(1 for p in projects if p.status == "active")
    completed_projects = sum(1 for p in projects if p.status == "completed")

    tasks = db.scalars(
        select(Task).where(Task.organization_id == organization_id)
    ).all()
    now = datetime.now(timezone.utc)
    total_tasks = len(tasks)
    completed_tasks = sum(1 for t in tasks if t.status == "done")
    pending_tasks = sum(1 for t in tasks if t.status != "done")

    overdue_tasks = 0
    task_status_counts: dict[str, int] = {
        "todo": 0,
        "in_progress": 0,
        "in_review": 0,
        "done": 0,
    }
    for t in tasks:
        task_status_counts[t.status] = task_status_counts.get(t.status, 0) + 1
        if t.status != "done" and t.due_date is not None:
            due = t.due_date if t.due_date.tzinfo else t.due_date.replace(tzinfo=timezone.utc)
            if due < now:
                overdue_tasks += 1

    tickets = db.scalars(
        select(Ticket).where(Ticket.organization_id == organization_id)
    ).all()
    open_tickets = sum(1 for tk in tickets if tk.status in ("open", "in_progress", "waiting"))
    ticket_status_counts: dict[str, int] = {
        "open": 0,
        "in_progress": 0,
        "waiting": 0,
        "resolved": 0,
        "closed": 0,
    }
    for tk in tickets:
        ticket_status_counts[tk.status] = ticket_status_counts.get(tk.status, 0) + 1

    approvals = db.scalars(
        select(ApprovalRequest).where(
            ApprovalRequest.organization_id == organization_id,
            ApprovalRequest.status == "pending",
        )
    ).all()
    pending_approvals = len(approvals)

    if total_tasks > 0:
        project_completion_rate = round((completed_tasks / total_tasks) * 100, 1)
    elif total_projects > 0:
        project_completion_rate = round((completed_projects / total_projects) * 100, 1)
    else:
        project_completion_rate = 0.0

    # Monthly activity for the last 6 months
    monthly_map: dict[str, dict[str, int]] = defaultdict(
        lambda: {"tasks_created": 0, "tasks_completed": 0, "tickets_opened": 0}
    )
    month_keys: list[str] = []
    year, month = now.year, now.month
    for offset in range(5, -1, -1):
        m = month - offset
        y = year
        while m <= 0:
            m += 12
            y -= 1
        key = f"{y:04d}-{m:02d}"
        month_keys.append(key)
        _ = monthly_map[key]

    for t in tasks:
        created_key = t.created_at.strftime("%Y-%m")
        if created_key in monthly_map:
            monthly_map[created_key]["tasks_created"] += 1
        if t.completed_at:
            comp_key = t.completed_at.strftime("%Y-%m")
            if comp_key in monthly_map:
                monthly_map[comp_key]["tasks_completed"] += 1

    for tk in tickets:
        tk_key = tk.created_at.strftime("%Y-%m")
        if tk_key in monthly_map:
            monthly_map[tk_key]["tickets_opened"] += 1

    monthly_activity = [
        MonthlyActivityItem(
            month=k,
            tasks_created=monthly_map[k]["tasks_created"],
            tasks_completed=monthly_map[k]["tasks_completed"],
            tickets_opened=monthly_map[k]["tickets_opened"],
        )
        for k in month_keys
    ]

    # Employee productivity
    user_ids = {m.user_id for m in members}
    users_by_id = (
        {
            u.id: u
            for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()
        }
        if user_ids
        else {}
    )
    emp_stats: dict[uuid.UUID, list[int]] = defaultdict(lambda: [0, 0])
    for t in tasks:
        if t.assignee_id and t.assignee_id in users_by_id:
            emp_stats[t.assignee_id][0] += 1
            if t.status == "done":
                emp_stats[t.assignee_id][1] += 1

    productivity = []
    for uid, counts in emp_stats.items():
        assigned, done = counts
        rate = round((done / assigned) * 100, 1) if assigned else 0.0
        productivity.append(
            EmployeeProductivityItem(
                user_id=uid,
                full_name=users_by_id[uid].full_name,
                assigned_tasks=assigned,
                completed_tasks=done,
                completion_rate=rate,
            )
        )
    productivity.sort(key=lambda item: (item.completed_tasks, item.completion_rate), reverse=True)

    result = DashboardAnalyticsOut(
        total_employees=total_employees,
        active_employees=active_employees,
        total_projects=total_projects,
        active_projects=active_projects,
        total_tasks=total_tasks,
        completed_tasks=completed_tasks,
        pending_tasks=pending_tasks,
        overdue_tasks=overdue_tasks,
        open_tickets=open_tickets,
        pending_approvals=pending_approvals,
        project_completion_rate=project_completion_rate,
        task_distribution=[
            StatusCountItem(name="To Do", value=task_status_counts["todo"]),
            StatusCountItem(name="In Progress", value=task_status_counts["in_progress"]),
            StatusCountItem(name="In Review", value=task_status_counts["in_review"]),
            StatusCountItem(name="Done", value=task_status_counts["done"]),
        ],
        ticket_distribution=[
            StatusCountItem(name="Open", value=ticket_status_counts["open"]),
            StatusCountItem(name="In Progress", value=ticket_status_counts["in_progress"]),
            StatusCountItem(name="Waiting", value=ticket_status_counts["waiting"]),
            StatusCountItem(name="Resolved", value=ticket_status_counts["resolved"]),
            StatusCountItem(name="Closed", value=ticket_status_counts["closed"]),
        ],
        monthly_activity=monthly_activity,
        employee_productivity=productivity[:10],
    )

    cache_backend.set_json(cache_key, result.model_dump(), ttl_seconds=30)
    return result
