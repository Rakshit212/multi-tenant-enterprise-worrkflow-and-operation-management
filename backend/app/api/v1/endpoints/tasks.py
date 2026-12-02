import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.api.deps import TenantContext, require_permission
from app.core.exceptions import NotFoundError
from app.database.session import get_db
from app.models.project import Project
from app.models.task import Task, TaskAttachment, TaskComment, TaskHistory
from app.repositories.tenant_repository import (
    ensure_user_in_organization,
    get_org_scoped_or_404,
)
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.task import (
    TaskAttachmentOut,
    TaskCommentCreate,
    TaskCommentOut,
    TaskCreate,
    TaskDetailOut,
    TaskHistoryOut,
    TaskOut,
    TaskUpdate,
)
from app.services.analytics_service import invalidate_org_analytics_cache
from app.services.audit_service import record_audit_log
from app.services.notification_service import create_notification
from app.utils.files import resolve_org_file_path, save_upload_file
from app.utils.pagination import paginate_query

router = APIRouter(prefix="/tasks", tags=["Tasks"])


def _recalculate_project_progress(db: Session, project_id: uuid.UUID) -> None:
    tasks = db.scalars(select(Task).where(Task.project_id == project_id)).all()
    project = db.get(Project, project_id)
    if not project:
        return
    if not tasks:
        project.progress = 0
        return
    done_count = sum(1 for t in tasks if t.status == "done")
    project.progress = round((done_count / len(tasks)) * 100)


def _to_task_out(task: Task) -> TaskOut:
    return TaskOut(
        id=task.id,
        organization_id=task.organization_id,
        project_id=task.project_id,
        project_name=task.project.name if task.project else None,
        project_key=task.project.key if task.project else None,
        title=task.title,
        description=task.description,
        status=task.status,
        priority=task.priority,
        assignee_id=task.assignee_id,
        assignee_name=task.assignee.full_name if task.assignee else None,
        reporter_id=task.reporter_id,
        reporter_name=task.reporter.full_name if task.reporter else None,
        due_date=task.due_date,
        estimated_hours=task.estimated_hours,
        position=task.position,
        completed_at=task.completed_at,
        comment_count=len(task.comments or []),
        attachment_count=len(task.attachments or []),
        created_at=task.created_at,
        updated_at=task.updated_at,
    )


def _to_task_detail(task: Task) -> TaskDetailOut:
    base = _to_task_out(task)
    return TaskDetailOut(
        **base.model_dump(),
        comments=[
            TaskCommentOut(
                id=c.id,
                task_id=c.task_id,
                author_id=c.author_id,
                author_name=c.author.full_name if c.author else "Unknown",
                content=c.content,
                created_at=c.created_at,
            )
            for c in (task.comments or [])
        ],
        attachments=[
            TaskAttachmentOut(
                id=a.id,
                task_id=a.task_id,
                uploaded_by=a.uploaded_by,
                uploader_name=a.uploader.full_name if a.uploader else "Unknown",
                filename=a.filename,
                content_type=a.content_type,
                file_size=a.file_size,
                created_at=a.created_at,
            )
            for a in (task.attachments or [])
        ],
        history=[
            TaskHistoryOut(
                id=h.id,
                task_id=h.task_id,
                changed_by=h.changed_by,
                actor_name=h.actor.full_name if h.actor else "System",
                field_name=h.field_name,
                old_value=h.old_value,
                new_value=h.new_value,
                created_at=h.created_at,
            )
            for h in (task.history or [])
        ],
    )


def _load_task(db: Session, task_id: uuid.UUID, org_id: uuid.UUID) -> Task:
    task = db.scalar(
        select(Task)
        .options(
            joinedload(Task.project),
            joinedload(Task.assignee),
            joinedload(Task.reporter),
            joinedload(Task.comments).joinedload(TaskComment.author),
            joinedload(Task.attachments).joinedload(TaskAttachment.uploader),
            joinedload(Task.history).joinedload(TaskHistory.actor),
        )
        .where(Task.id == task_id, Task.organization_id == org_id)
    )
    if not task:
        raise NotFoundError("Task not found")
    return task


@router.get("", response_model=PaginatedResponse[TaskOut])
def list_tasks(
    search: Optional[str] = Query(default=None),
    project_id: Optional[uuid.UUID] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    priority: Optional[str] = Query(default=None),
    assignee_id: Optional[uuid.UUID] = Query(default=None),
    sort_by: str = Query(default="created_at", pattern="^(created_at|due_date|priority|position)$"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    ctx: TenantContext = Depends(require_permission("task:read")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Task)
        .options(
            joinedload(Task.project),
            joinedload(Task.assignee),
            joinedload(Task.reporter),
            selectinload(Task.comments),
            selectinload(Task.attachments),
        )
        .where(Task.organization_id == ctx.organization_id)
    )
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(or_(Task.title.ilike(term), Task.description.ilike(term)))
    if project_id:
        stmt = stmt.where(Task.project_id == project_id)
    if status_filter:
        stmt = stmt.where(Task.status == status_filter)
    if priority:
        stmt = stmt.where(Task.priority == priority)
    if assignee_id:
        stmt = stmt.where(Task.assignee_id == assignee_id)

    sort_col = getattr(Task, sort_by)
    stmt = stmt.order_by(sort_col.asc() if sort_order == "asc" else sort_col.desc())
    return paginate_query(db, stmt, page=page, page_size=page_size, mapper=_to_task_out)


@router.post("", response_model=TaskDetailOut, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    ctx: TenantContext = Depends(require_permission("task:create")),
    db: Session = Depends(get_db),
):
    project = get_org_scoped_or_404(
        db, Project, payload.project_id, ctx.organization_id, label="Project"
    )
    if payload.assignee_id is not None:
        ensure_user_in_organization(db, payload.assignee_id, ctx.organization_id)

    completed_at = datetime.now(timezone.utc) if payload.status == "done" else None
    task = Task(
        organization_id=ctx.organization_id,
        project_id=project.id,
        title=payload.title.strip(),
        description=payload.description,
        status=payload.status,
        priority=payload.priority,
        assignee_id=payload.assignee_id,
        reporter_id=ctx.user.id,
        due_date=payload.due_date,
        estimated_hours=payload.estimated_hours,
        position=payload.position,
        completed_at=completed_at,
    )
    db.add(task)
    db.flush()

    db.add(
        TaskHistory(
            organization_id=ctx.organization_id,
            task_id=task.id,
            changed_by=ctx.user.id,
            field_name="created",
            old_value=None,
            new_value=task.status,
        )
    )
    _recalculate_project_progress(db, project.id)

    record_audit_log(
        db,
        action="task.created",
        resource_type="task",
        resource_id=str(task.id),
        organization_id=ctx.organization_id,
        actor_id=ctx.user.id,
        details={"title": task.title, "project_id": str(project.id)},
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )
    if task.assignee_id and task.assignee_id != ctx.user.id:
        create_notification(
            db,
            organization_id=ctx.organization_id,
            user_id=task.assignee_id,
            notif_type="task_assigned",
            title=f"New Task Assigned: {task.title}",
            message=f"{ctx.user.full_name} assigned '{task.title}' to you in project {project.name}.",
            link=f"/tasks?taskId={task.id}",
            send_email=True,
        )

    db.commit()
    invalidate_org_analytics_cache(ctx.organization_id)
    return _to_task_detail(_load_task(db, task.id, ctx.organization_id))


@router.get("/{task_id}", response_model=TaskDetailOut)
def get_task(
    task_id: uuid.UUID,
    ctx: TenantContext = Depends(require_permission("task:read")),
    db: Session = Depends(get_db),
):
    return _to_task_detail(_load_task(db, task_id, ctx.organization_id))


@router.patch("/{task_id}", response_model=TaskDetailOut)
def update_task(
    task_id: uuid.UUID,
    payload: TaskUpdate,
    ctx: TenantContext = Depends(require_permission("task:update")),
    db: Session = Depends(get_db),
):
    task = get_org_scoped_or_404(
        db, Task, task_id, ctx.organization_id, label="Task"
    )
    updates = payload.model_dump(exclude_unset=True)

    if "assignee_id" in updates and updates["assignee_id"] is not None:
        ensure_user_in_organization(db, updates["assignee_id"], ctx.organization_id)

    previous_assignee = task.assignee_id
    for field, new_val in updates.items():
        old_val = getattr(task, field)
        if old_val != new_val:
            db.add(
                TaskHistory(
                    organization_id=ctx.organization_id,
                    task_id=task.id,
                    changed_by=ctx.user.id,
                    field_name=field,
                    old_value=str(old_val) if old_val is not None else None,
                    new_value=str(new_val) if new_val is not None else None,
                )
            )
            setattr(task, field, new_val)

    if "status" in updates:
        task.completed_at = (
            datetime.now(timezone.utc) if task.status == "done" else None
        )

    _recalculate_project_progress(db, task.project_id)

    record_audit_log(
        db,
        action="task.updated",
        resource_type="task",
        resource_id=str(task.id),
        organization_id=ctx.organization_id,
        actor_id=ctx.user.id,
        details=updates,
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )

    if (
        task.assignee_id
        and task.assignee_id != previous_assignee
        and task.assignee_id != ctx.user.id
    ):
        create_notification(
            db,
            organization_id=ctx.organization_id,
            user_id=task.assignee_id,
            notif_type="task_assigned",
            title=f"Task Assigned: {task.title}",
            message=f"{ctx.user.full_name} assigned '{task.title}' to you.",
            link=f"/tasks?taskId={task.id}",
            send_email=True,
        )

    db.commit()
    invalidate_org_analytics_cache(ctx.organization_id)
    return _to_task_detail(_load_task(db, task.id, ctx.organization_id))


@router.delete("/{task_id}", response_model=MessageResponse)
def delete_task(
    task_id: uuid.UUID,
    ctx: TenantContext = Depends(require_permission("task:delete")),
    db: Session = Depends(get_db),
):
    task = get_org_scoped_or_404(
        db, Task, task_id, ctx.organization_id, label="Task"
    )
    project_id = task.project_id
    record_audit_log(
        db,
        action="task.deleted",
        resource_type="task",
        resource_id=str(task.id),
        organization_id=ctx.organization_id,
        actor_id=ctx.user.id,
        details={"title": task.title},
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )
    db.delete(task)
    db.flush()
    _recalculate_project_progress(db, project_id)
    db.commit()
    invalidate_org_analytics_cache(ctx.organization_id)
    return MessageResponse(message="Task deleted successfully")


@router.post("/{task_id}/comments", response_model=TaskCommentOut, status_code=status.HTTP_201_CREATED)
def add_task_comment(
    task_id: uuid.UUID,
    payload: TaskCommentCreate,
    ctx: TenantContext = Depends(require_permission("task:read")),
    db: Session = Depends(get_db),
):
    task = get_org_scoped_or_404(
        db, Task, task_id, ctx.organization_id, label="Task"
    )
    comment = TaskComment(
        organization_id=ctx.organization_id,
        task_id=task.id,
        author_id=ctx.user.id,
        content=payload.content.strip(),
    )
    db.add(comment)
    db.flush()

    if task.assignee_id and task.assignee_id != ctx.user.id:
        create_notification(
            db,
            organization_id=ctx.organization_id,
            user_id=task.assignee_id,
            notif_type="task_comment",
            title=f"New Comment on {task.title}",
            message=f"{ctx.user.full_name} commented on '{task.title}'.",
            link=f"/tasks?taskId={task.id}",
        )

    db.commit()
    return TaskCommentOut(
        id=comment.id,
        task_id=comment.task_id,
        author_id=comment.author_id,
        author_name=ctx.user.full_name,
        content=comment.content,
        created_at=comment.created_at,
    )


@router.post("/{task_id}/attachments", response_model=TaskAttachmentOut, status_code=status.HTTP_201_CREATED)
async def upload_task_attachment(
    task_id: uuid.UUID,
    file: UploadFile = File(...),
    ctx: TenantContext = Depends(require_permission("task:update")),
    db: Session = Depends(get_db),
):
    task = get_org_scoped_or_404(
        db, Task, task_id, ctx.organization_id, label="Task"
    )
    orig_name, stored_name, content_type, size = await save_upload_file(
        file, ctx.organization_id
    )
    attachment = TaskAttachment(
        organization_id=ctx.organization_id,
        task_id=task.id,
        uploaded_by=ctx.user.id,
        filename=orig_name,
        stored_filename=stored_name,
        content_type=content_type,
        file_size=size,
    )
    db.add(attachment)
    db.add(
        TaskHistory(
            organization_id=ctx.organization_id,
            task_id=task.id,
            changed_by=ctx.user.id,
            field_name="attachment_added",
            old_value=None,
            new_value=orig_name,
        )
    )
    db.commit()
    db.refresh(attachment)
    return TaskAttachmentOut(
        id=attachment.id,
        task_id=attachment.task_id,
        uploaded_by=attachment.uploaded_by,
        uploader_name=ctx.user.full_name,
        filename=attachment.filename,
        content_type=attachment.content_type,
        file_size=attachment.file_size,
        created_at=attachment.created_at,
    )


@router.get("/{task_id}/attachments/{attachment_id}/download")
def download_task_attachment(
    task_id: uuid.UUID,
    attachment_id: uuid.UUID,
    ctx: TenantContext = Depends(require_permission("task:read")),
    db: Session = Depends(get_db),
):
    attachment = db.scalar(
        select(TaskAttachment).where(
            TaskAttachment.id == attachment_id,
            TaskAttachment.task_id == task_id,
            TaskAttachment.organization_id == ctx.organization_id,
        )
    )
    if not attachment:
        raise NotFoundError("Attachment not found")

    path = resolve_org_file_path(ctx.organization_id, attachment.stored_filename)
    if not path.exists():
        raise NotFoundError("Stored attachment file missing")

    return FileResponse(
        path=str(path),
        filename=attachment.filename,
        media_type=attachment.content_type,
    )
