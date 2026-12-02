from celery import Celery
from celery.schedules import crontab

from app.core.config import settings

celery_app = Celery(
    "enterpriseflow",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=["app.tasks.email_tasks", "app.tasks.reminder_tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_always_eager=settings.CELERY_TASK_ALWAYS_EAGER,
    beat_schedule={
        "scan-task-deadline-reminders-hourly": {
            "task": "app.tasks.reminder_tasks.send_upcoming_deadline_reminders",
            "schedule": crontab(minute=0),
        }
    },
)
