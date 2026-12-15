from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from app.database.session import SessionLocal
from app.models.notification import Notification
from app.models.task import Task
from app.tasks.celery_app import celery_app


@celery_app.task(name="app.tasks.reminder_tasks.send_upcoming_deadline_reminders")
def send_upcoming_deadline_reminders() -> dict:
    """Create in-app deadline reminder notifications for tasks due within 24 hours."""
    db = SessionLocal()
    created = 0
    try:
        now = datetime.now(UTC)
        soon = now + timedelta(hours=24)
        tasks = db.scalars(
            select(Task).where(
                Task.status != "done",
                Task.assignee_id.is_not(None),
                Task.due_date.is_not(None),
                Task.due_date >= now,
                Task.due_date <= soon,
            )
        ).all()

        for task in tasks:
            title = f"Deadline Reminder: {task.title}"
            exists = db.scalar(
                select(Notification.id).where(
                    Notification.organization_id == task.organization_id,
                    Notification.user_id == task.assignee_id,
                    Notification.type == "deadline_reminder",
                    Notification.title == title,
                )
            )
            if not exists and task.assignee_id is not None and task.due_date is not None:
                db.add(
                    Notification(
                        organization_id=task.organization_id,
                        user_id=task.assignee_id,
                        type="deadline_reminder",
                        title=title,
                        message=f"Task '{task.title}' is due before {task.due_date.isoformat()}.",
                        link=f"/tasks?taskId={task.id}",
                    )
                )
                created += 1
        db.commit()
    finally:
        db.close()

    return {"reminders_created": created}
