import uuid
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.models.audit import AuditLog
from app.schemas.audit import AuditLogOut


def record_audit_log(
    db: Session,
    *,
    action: str,
    resource_type: str,
    resource_id: Optional[str] = None,
    organization_id: Optional[uuid.UUID] = None,
    actor_id: Optional[uuid.UUID] = None,
    details: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> AuditLog:
    """Persist an immutable audit log entry."""
    entry = AuditLog(
        organization_id=organization_id,
        actor_id=actor_id,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        details_json=details or {},
        ip_address=ip_address,
        user_agent=user_agent[:255] if user_agent else None,
    )
    db.add(entry)
    return entry


def serialize_audit_log(log: AuditLog) -> AuditLogOut:
    return AuditLogOut(
        id=log.id,
        organization_id=log.organization_id,
        actor_id=log.actor_id,
        actor_name=log.actor.full_name if log.actor else "System",
        actor_email=log.actor.email if log.actor else None,
        action=log.action,
        resource_type=log.resource_type,
        resource_id=log.resource_id,
        details_json=log.details_json or {},
        ip_address=log.ip_address,
        user_agent=log.user_agent,
        created_at=log.created_at,
    )
