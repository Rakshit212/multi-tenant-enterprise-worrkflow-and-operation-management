from dataclasses import dataclass
from typing import Dict, List, Set

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.organization import Permission, Role, RolePermission


@dataclass(frozen=True)
class RoleSpec:
    name: str
    display_name: str
    description: str
    hierarchy_level: int


ROLE_SPECS: List[RoleSpec] = [
    RoleSpec("super_admin", "Super Admin", "Platform-wide administrator", 100),
    RoleSpec("org_admin", "Organization Admin", "Full organization administration", 80),
    RoleSpec("project_manager", "Project Manager", "Manage projects, tasks, tickets, and approvals", 60),
    RoleSpec("team_leader", "Team Leader", "Coordinate tasks, tickets, and team reviews", 40),
    RoleSpec("employee", "Employee", "Execute assigned tasks, raise tickets, submit requests", 20),
]

PERMISSIONS_CATALOG: List[tuple[str, str, str, str]] = [
    ("org:read", "org", "read", "View organization settings and summary"),
    ("org:update", "org", "update", "Update organization profile and settings"),
    ("employee:read", "employee", "read", "View employee directory"),
    ("employee:manage", "employee", "manage", "Invite, edit, assign roles, and toggle employee status"),
    ("project:read", "project", "read", "View organization projects"),
    ("project:create", "project", "create", "Create new projects"),
    ("project:update", "project", "update", "Edit project details, managers, and members"),
    ("project:delete", "project", "delete", "Delete or archive projects"),
    ("task:read", "task", "read", "View tasks"),
    ("task:create", "task", "create", "Create tasks"),
    ("task:update", "task", "update", "Update task status, details, and assignments"),
    ("task:delete", "task", "delete", "Delete tasks"),
    ("ticket:read", "ticket", "read", "View support tickets"),
    ("ticket:create", "ticket", "create", "Create support tickets"),
    ("ticket:manage", "ticket", "manage", "Assign, update status, and resolve tickets"),
    ("approval:read", "approval", "read", "View approval requests"),
    ("approval:create", "approval", "create", "Submit leave or expense requests"),
    ("approval:decide", "approval", "decide", "Approve or reject employee requests"),
    ("analytics:read", "analytics", "read", "View organization analytics dashboards"),
    ("audit:read", "audit", "read", "View organization audit logs"),
]

ROLE_PERMISSION_MAP: Dict[str, Set[str]] = {
    "super_admin": {code for code, _, _, _ in PERMISSIONS_CATALOG},
    "org_admin": {code for code, _, _, _ in PERMISSIONS_CATALOG},
    "project_manager": {
        "org:read",
        "employee:read",
        "project:read",
        "project:create",
        "project:update",
        "project:delete",
        "task:read",
        "task:create",
        "task:update",
        "task:delete",
        "ticket:read",
        "ticket:create",
        "ticket:manage",
        "approval:read",
        "approval:create",
        "approval:decide",
        "analytics:read",
    },
    "team_leader": {
        "org:read",
        "employee:read",
        "project:read",
        "project:update",
        "task:read",
        "task:create",
        "task:update",
        "ticket:read",
        "ticket:create",
        "ticket:manage",
        "approval:read",
        "approval:create",
        "approval:decide",
        "analytics:read",
    },
    "employee": {
        "org:read",
        "employee:read",
        "project:read",
        "task:read",
        "task:create",
        "task:update",
        "ticket:read",
        "ticket:create",
        "approval:read",
        "approval:create",
        "analytics:read",
    },
}


def ensure_roles_and_permissions(db: Session) -> Dict[str, Role]:
    """Idempotently seed system roles, permissions, and their mappings."""
    existing_perms = {
        p.code: p for p in db.scalars(select(Permission)).all()
    }
    for code, resource, action, desc in PERMISSIONS_CATALOG:
        if code not in existing_perms:
            perm = Permission(code=code, resource=resource, action=action, description=desc)
            db.add(perm)
            db.flush()
            existing_perms[code] = perm

    existing_roles = {r.name: r for r in db.scalars(select(Role)).all()}
    for spec in ROLE_SPECS:
        if spec.name not in existing_roles:
            role = Role(
                name=spec.name,
                display_name=spec.display_name,
                description=spec.description,
                hierarchy_level=spec.hierarchy_level,
                is_system=True,
            )
            db.add(role)
            db.flush()
            existing_roles[spec.name] = role

    existing_links = {
        (rp.role_id, rp.permission_id)
        for rp in db.scalars(select(RolePermission)).all()
    }
    for role_name, perm_codes in ROLE_PERMISSION_MAP.items():
        role = existing_roles[role_name]
        for code in perm_codes:
            perm = existing_perms[code]
            key = (role.id, perm.id)
            if key not in existing_links:
                db.add(RolePermission(role_id=role.id, permission_id=perm.id))
                existing_links.add(key)

    db.commit()
    return existing_roles


def get_permissions_for_role(role_name: str) -> Set[str]:
    return ROLE_PERMISSION_MAP.get(role_name, set())
