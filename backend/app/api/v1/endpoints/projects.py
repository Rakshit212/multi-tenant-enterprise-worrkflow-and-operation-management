import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.api.deps import TenantContext, require_permission
from app.core.exceptions import ConflictError, NotFoundError
from app.database.session import get_db
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.repositories.tenant_repository import (
    ensure_user_in_organization,
    get_org_scoped_or_404,
)
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.project import (
    ProjectAnalyticsOut,
    ProjectCreate,
    ProjectMemberAdd,
    ProjectMemberOut,
    ProjectOut,
    ProjectUpdate,
)
from app.services.analytics_service import invalidate_org_analytics_cache
from app.services.audit_service import record_audit_log
from app.utils.pagination import paginate_query

router = APIRouter(prefix="/projects", tags=["Projects"])


def _to_project_out(project: Project) -> ProjectOut:
    tasks = project.tasks or []
    completed = sum(1 for t in tasks if t.status == "done")
    members_out = [
        ProjectMemberOut(
            user_id=m.user_id,
            full_name=m.user.full_name,
            email=m.user.email,
            role_in_project=m.role_in_project,
            added_at=m.added_at,
        )
        for m in (project.members or [])
        if m.user is not None
    ]
    return ProjectOut(
        id=project.id,
        organization_id=project.organization_id,
        name=project.name,
        key=project.key,
        description=project.description,
        status=project.status,
        priority=project.priority,
        manager_id=project.manager_id,
        manager_name=project.manager.full_name if project.manager else None,
        start_date=project.start_date,
        deadline=project.deadline,
        progress=project.progress,
        task_count=len(tasks),
        completed_task_count=completed,
        members=members_out,
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


def _load_project(db: Session, project_id: uuid.UUID, org_id: uuid.UUID) -> Project:
    proj = db.scalar(
        select(Project)
        .options(
            joinedload(Project.manager),
            joinedload(Project.tasks),
            joinedload(Project.members).joinedload(ProjectMember.user),
        )
        .where(Project.id == project_id, Project.organization_id == org_id)
    )
    if not proj:
        raise NotFoundError("Project not found")
    return proj


@router.get("", response_model=PaginatedResponse[ProjectOut])
def list_projects(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    priority: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    ctx: TenantContext = Depends(require_permission("project:read")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Project)
        .options(
            joinedload(Project.manager),
            selectinload(Project.tasks),
            selectinload(Project.members).joinedload(ProjectMember.user),
        )
        .where(Project.organization_id == ctx.organization_id)
    )
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Project.name.ilike(term),
                Project.key.ilike(term),
                Project.description.ilike(term),
            )
        )
    if status_filter:
        stmt = stmt.where(Project.status == status_filter)
    if priority:
        stmt = stmt.where(Project.priority == priority)

    stmt = stmt.order_by(Project.created_at.desc())
    return paginate_query(db, stmt, page=page, page_size=page_size, mapper=_to_project_out)


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    ctx: TenantContext = Depends(require_permission("project:create")),
    db: Session = Depends(get_db),
):
    key_upper = payload.key.upper()
    existing_key = db.scalar(
        select(Project.id).where(
            Project.organization_id == ctx.organization_id,
            Project.key == key_upper,
        )
    )
    if existing_key:
        raise ConflictError(f"Project key '{key_upper}' already exists in this organization")

    manager_id = payload.manager_id or ctx.user.id
    ensure_user_in_organization(db, manager_id, ctx.organization_id)

    project = Project(
        organization_id=ctx.organization_id,
        name=payload.name.strip(),
        key=key_upper,
        description=payload.description,
        status=payload.status,
        priority=payload.priority,
        manager_id=manager_id,
        start_date=payload.start_date,
        deadline=payload.deadline,
        created_by=ctx.user.id,
    )
    db.add(project)
    db.flush()

    added_users = {manager_id}
    db.add(
        ProjectMember(
            organization_id=ctx.organization_id,
            project_id=project.id,
            user_id=manager_id,
            role_in_project="manager",
        )
    )
    for uid in payload.member_ids:
        if uid not in added_users:
            ensure_user_in_organization(db, uid, ctx.organization_id)
            db.add(
                ProjectMember(
                    organization_id=ctx.organization_id,
                    project_id=project.id,
                    user_id=uid,
                    role_in_project="member",
                )
            )
            added_users.add(uid)

    record_audit_log(
        db,
        action="project.created",
        resource_type="project",
        resource_id=str(project.id),
        organization_id=ctx.organization_id,
        actor_id=ctx.user.id,
        details={"name": project.name, "key": project.key},
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )
    db.commit()
    invalidate_org_analytics_cache(ctx.organization_id)

    return _to_project_out(_load_project(db, project.id, ctx.organization_id))


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(
    project_id: uuid.UUID,
    ctx: TenantContext = Depends(require_permission("project:read")),
    db: Session = Depends(get_db),
):
    return _to_project_out(_load_project(db, project_id, ctx.organization_id))


@router.patch("/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: uuid.UUID,
    payload: ProjectUpdate,
    ctx: TenantContext = Depends(require_permission("project:update")),
    db: Session = Depends(get_db),
):
    project = get_org_scoped_or_404(
        db, Project, project_id, ctx.organization_id, label="Project"
    )
    if payload.manager_id is not None:
        ensure_user_in_organization(db, payload.manager_id, ctx.organization_id)
        project.manager_id = payload.manager_id
    if payload.name is not None:
        project.name = payload.name.strip()
    if payload.description is not None:
        project.description = payload.description
    if payload.status is not None:
        project.status = payload.status
    if payload.priority is not None:
        project.priority = payload.priority
    if payload.start_date is not None:
        project.start_date = payload.start_date
    if payload.deadline is not None:
        project.deadline = payload.deadline
    if payload.progress is not None:
        project.progress = payload.progress

    record_audit_log(
        db,
        action="project.updated",
        resource_type="project",
        resource_id=str(project.id),
        organization_id=ctx.organization_id,
        actor_id=ctx.user.id,
        details=payload.model_dump(exclude_none=True),
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )
    db.commit()
    invalidate_org_analytics_cache(ctx.organization_id)
    return _to_project_out(_load_project(db, project.id, ctx.organization_id))


@router.delete("/{project_id}", response_model=MessageResponse)
def delete_project(
    project_id: uuid.UUID,
    ctx: TenantContext = Depends(require_permission("project:delete")),
    db: Session = Depends(get_db),
):
    project = get_org_scoped_or_404(
        db, Project, project_id, ctx.organization_id, label="Project"
    )
    record_audit_log(
        db,
        action="project.deleted",
        resource_type="project",
        resource_id=str(project.id),
        organization_id=ctx.organization_id,
        actor_id=ctx.user.id,
        details={"name": project.name, "key": project.key},
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
    )
    db.delete(project)
    db.commit()
    invalidate_org_analytics_cache(ctx.organization_id)
    return MessageResponse(message="Project deleted successfully")


@router.post("/{project_id}/members", response_model=ProjectOut)
def add_project_member(
    project_id: uuid.UUID,
    payload: ProjectMemberAdd,
    ctx: TenantContext = Depends(require_permission("project:update")),
    db: Session = Depends(get_db),
):
    project = get_org_scoped_or_404(
        db, Project, project_id, ctx.organization_id, label="Project"
    )
    ensure_user_in_organization(db, payload.user_id, ctx.organization_id)
    existing = db.scalar(
        select(ProjectMember).where(
            ProjectMember.project_id == project.id,
            ProjectMember.user_id == payload.user_id,
        )
    )
    if existing:
        existing.role_in_project = payload.role_in_project
    else:
        db.add(
            ProjectMember(
                organization_id=ctx.organization_id,
                project_id=project.id,
                user_id=payload.user_id,
                role_in_project=payload.role_in_project,
            )
        )
    db.commit()
    return _to_project_out(_load_project(db, project.id, ctx.organization_id))


@router.delete("/{project_id}/members/{user_id}", response_model=ProjectOut)
def remove_project_member(
    project_id: uuid.UUID,
    user_id: uuid.UUID,
    ctx: TenantContext = Depends(require_permission("project:update")),
    db: Session = Depends(get_db),
):
    project = get_org_scoped_or_404(
        db, Project, project_id, ctx.organization_id, label="Project"
    )
    member = db.scalar(
        select(ProjectMember).where(
            ProjectMember.project_id == project.id,
            ProjectMember.user_id == user_id,
            ProjectMember.organization_id == ctx.organization_id,
        )
    )
    if member:
        db.delete(member)
        db.commit()
    return _to_project_out(_load_project(db, project.id, ctx.organization_id))


@router.get("/{project_id}/analytics", response_model=ProjectAnalyticsOut)
def get_project_analytics(
    project_id: uuid.UUID,
    ctx: TenantContext = Depends(require_permission("project:read")),
    db: Session = Depends(get_db),
):
    project = get_org_scoped_or_404(
        db, Project, project_id, ctx.organization_id, label="Project"
    )
    tasks = db.scalars(
        select(Task).where(
            Task.project_id == project.id,
            Task.organization_id == ctx.organization_id,
        )
    ).all()
    now = datetime.now(timezone.utc)
    by_status = {"todo": 0, "in_progress": 0, "in_review": 0, "done": 0}
    by_priority = {"low": 0, "medium": 0, "high": 0, "urgent": 0}
    overdue = 0

    for t in tasks:
        by_status[t.status] = by_status.get(t.status, 0) + 1
        by_priority[t.priority] = by_priority.get(t.priority, 0) + 1
        if t.status != "done" and t.due_date is not None:
            due = t.due_date if t.due_date.tzinfo else t.due_date.replace(tzinfo=timezone.utc)
            if due < now:
                overdue += 1

    total = len(tasks)
    completed = by_status["done"]
    rate = round((completed / total) * 100, 1) if total else 0.0
    return ProjectAnalyticsOut(
        project_id=project.id,
        project_name=project.name,
        total_tasks=total,
        completed_tasks=completed,
        overdue_tasks=overdue,
        completion_rate=rate,
        tasks_by_status=by_status,
        tasks_by_priority=by_priority,
    )
