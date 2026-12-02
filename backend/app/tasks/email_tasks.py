import smtplib
from email.message import EmailMessage

from app.core.config import settings
from app.core.logging import logger
from app.tasks.celery_app import celery_app


@celery_app.task(name="app.tasks.email_tasks.send_email_notification")
def send_email_notification(to_email: str, subject: str, body: str) -> dict:
    """Send an email via SMTP when configured, otherwise log to structured outbox."""
    if not settings.SMTP_HOST:
        logger.info("[DEV EMAIL OUTBOX] to=%s | subject=%s | body=%s", to_email, subject, body)
        return {"status": "logged_outbox", "to": to_email, "subject": subject}

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.SMTP_FROM_EMAIL
    msg["To"] = to_email
    msg.set_content(body)

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
        server.starttls()
        if settings.SMTP_USER and settings.SMTP_PASSWORD:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)

    return {"status": "sent", "to": to_email, "subject": subject}


def enqueue_email(to_email: str, subject: str, body: str) -> None:
    """Safely enqueue an email task, falling back to synchronous execution if broker is offline."""
    try:
        if settings.CELERY_TASK_ALWAYS_EAGER:
            send_email_notification(to_email, subject, body)
        else:
            send_email_notification.delay(to_email, subject, body)
    except Exception as exc:
        logger.warning("Celery broker unavailable (%s); running email task inline", exc)
        send_email_notification(to_email, subject, body)
