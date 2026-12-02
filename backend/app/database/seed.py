"""Seed clearly identified demo organizations and sample accounts for local evaluation."""

from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.database.session import Base, SessionLocal, engine
from app.models.approval import ApprovalRequest
from app.models.audit import AuditLog
from app.models.notification import Notification
from app.models.organization import Organization, OrganizationMember
from app.models.project import Project, ProjectMember
from app.models.task import Task, TaskComment, TaskHistory
from app.models.ticket import Ticket, TicketComment, TicketHistory
from app.models.user import User
from app.permissions.rbac import ensure_roles_and_permissions


def seed_demo_data(db: Session) -> dict:
    """Populate idempotent sample organizations and demo accounts."""
    roles = ensure_roles_and_permissions(db)

    existing_org = db.scalar(
        select(Organization).where(Organization.slug == "acme-enterprise")
    )
    if existing_org:
        return {"status": "already_seeded", "organization": existing_org.name}

    now = datetime.now(timezone.utc)

    # Demo Organization A: Acme Enterprise
    admin_user = User(
        email="admin@acme-demo.enterpriseflow.dev",
        full_name="Rakshit Peshne (Demo Admin)",
        hashed_password=hash_password("DemoPass123!"),
        job_title="VP of Operations",
        is_active=True,
        is_verified=True,
        is_super_admin=False,
    )
    pm_user = User(
        email="pm@acme-demo.enterpriseflow.dev",
        full_name="Ananya Sharma (Demo PM)",
        hashed_password=hash_password("DemoPass123!"),
        job_title="Engineering Project Manager",
        is_active=True,
        is_verified=True,
    )
    lead_user = User(
        email="lead@acme-demo.enterpriseflow.dev",
        full_name="Rohan Verma (Demo Lead)",
        hashed_password=hash_password("DemoPass123!"),
        job_title="Platform Team Leader",
        is_active=True,
        is_verified=True,
    )
    emp_user = User(
        email="employee@acme-demo.enterpriseflow.dev",
        full_name="Priya Nair (Demo Employee)",
        hashed_password=hash_password("DemoPass123!"),
        job_title="Full Stack Software Engineer",
        is_active=True,
        is_verified=True,
    )

    # Demo Organization B: Globex Cloud (for testing tenant isolation)
    globex_admin = User(
        email="admin@globex-demo.enterpriseflow.dev",
        full_name="Vikram Mehta (Globex Admin)",
        hashed_password=hash_password("DemoPass123!"),
        job_title="Head of IT",
        is_active=True,
        is_verified=True,
    )

    db.add_all([admin_user, pm_user, lead_user, emp_user, globex_admin])
    db.flush()

    acme = Organization(
        name="Acme Enterprise (Demo)",
        slug="acme-enterprise",
        industry="Enterprise SaaS",
        size="50-200",
        website="https://acme-demo.example.com",
        timezone="Asia/Kolkata",
        owner_id=admin_user.id,
    )
    globex = Organization(
        name="Globex Cloud Systems (Demo)",
        slug="globex-cloud",
        industry="Cloud Infrastructure",
        size="200-500",
        timezone="UTC",
        owner_id=globex_admin.id,
    )
    db.add_all([acme, globex])
    db.flush()

    db.add_all(
        [
            OrganizationMember(
                organization_id=acme.id,
                user_id=admin_user.id,
                role_id=roles["org_admin"].id,
                department="Executive",
                job_title="VP of Operations",
                status="active",
            ),
            OrganizationMember(
                organization_id=acme.id,
                user_id=pm_user.id,
                role_id=roles["project_manager"].id,
                department="Engineering",
                job_title="Engineering Project Manager",
                status="active",
            ),
            OrganizationMember(
                organization_id=acme.id,
                user_id=lead_user.id,
                role_id=roles["team_leader"].id,
                department="Engineering",
                job_title="Platform Team Leader",
                status="active",
            ),
            OrganizationMember(
                organization_id=acme.id,
                user_id=emp_user.id,
                role_id=roles["employee"].id,
                department="Engineering",
                job_title="Full Stack Software Engineer",
                status="active",
            ),
            OrganizationMember(
                organization_id=globex.id,
                user_id=globex_admin.id,
                role_id=roles["org_admin"].id,
                department="IT Operations",
                job_title="Head of IT",
                status="active",
            ),
        ]
    )

    # Projects in Acme
    p1 = Project(
        organization_id=acme.id,
        name="Core Platform Modernization",
        key="CORE",
        description="Migrate legacy monolith services to FastAPI microservices with multi-tenant isolation.",
        status="active",
        priority="high",
        manager_id=pm_user.id,
        start_date=date.today() - timedelta(days=20),
        deadline=date.today() + timedelta(days=30),
        progress=50,
        created_by=admin_user.id,
    )
    p2 = Project(
        organization_id=acme.id,
        name="SOC2 Compliance & Audit Automation",
        key="SEC",
        description="Automate access reviews, audit trails, and quarterly security controls.",
        status="active",
        priority="critical",
        manager_id=admin_user.id,
        start_date=date.today() - timedelta(days=10),
        deadline=date.today() + timedelta(days=45),
        progress=33,
        created_by=admin_user.id,
    )
    # Isolated project in Globex
    p_globex = Project(
        organization_id=globex.id,
        name="Globex Confidential Migration",
        key="GLX",
        description="Private project strictly isolated to Globex Cloud Systems.",
        status="active",
        priority="high",
        manager_id=globex_admin.id,
        created_by=globex_admin.id,
    )
    db.add_all([p1, p2, p_globex])
    db.flush()

    for uid, role_p in [
        (pm_user.id, "manager"),
        (lead_user.id, "lead"),
        (emp_user.id, "member"),
    ]:
        db.add(
            ProjectMember(
                organization_id=acme.id,
                project_id=p1.id,
                user_id=uid,
                role_in_project=role_p,
            )
        )

    # Tasks in Acme
    tasks = [
        Task(
            organization_id=acme.id,
            project_id=p1.id,
            title="Implement JWT refresh token rotation",
            description="Add refresh token family tracking and reuse detection.",
            status="done",
            priority="high",
            assignee_id=emp_user.id,
            reporter_id=pm_user.id,
            due_date=now - timedelta(days=2),
            estimated_hours=8,
            completed_at=now - timedelta(days=3),
            created_at=now - timedelta(days=12),
        ),
        Task(
            organization_id=acme.id,
            project_id=p1.id,
            title="Build WebSocket real-time notification gateway",
            description="Deliver instant task and approval updates to connected browsers.",
            status="done",
            priority="medium",
            assignee_id=lead_user.id,
            reporter_id=pm_user.id,
            due_date=now - timedelta(days=1),
            estimated_hours=6,
            completed_at=now - timedelta(days=1),
            created_at=now - timedelta(days=10),
        ),
        Task(
            organization_id=acme.id,
            project_id=p1.id,
            title="Design multi-tenant analytics aggregation queries",
            description="Aggregate KPIs and cache results in Redis with invalidation.",
            status="in_progress",
            priority="high",
            assignee_id=emp_user.id,
            reporter_id=pm_user.id,
            due_date=now + timedelta(days=3),
            estimated_hours=10,
            created_at=now - timedelta(days=6),
        ),
        Task(
            organization_id=acme.id,
            project_id=p1.id,
            title="Configure automated Docker Compose healthchecks",
            description="Ensure PostgreSQL and Redis pass healthchecks before backend boot.",
            status="todo",
            priority="medium",
            assignee_id=lead_user.id,
            reporter_id=pm_user.id,
            due_date=now + timedelta(hours=18),
            estimated_hours=4,
            created_at=now - timedelta(days=4),
        ),
        Task(
            organization_id=acme.id,
            project_id=p2.id,
            title="Verify cross-organization RBAC isolation suite",
            description="Add negative integration tests for Org A vs Org B API access.",
            status="in_review",
            priority="urgent",
            assignee_id=emp_user.id,
            reporter_id=admin_user.id,
            due_date=now - timedelta(hours=12),
            estimated_hours=5,
            created_at=now - timedelta(days=5),
        ),
    ]
    db.add_all(tasks)
    db.flush()

    db.add(
        TaskComment(
            organization_id=acme.id,
            task_id=tasks[2].id,
            author_id=pm_user.id,
            content="Please ensure Redis cache invalidates whenever a task transitions to Done.",
        )
    )
    db.add(
        TaskHistory(
            organization_id=acme.id,
            task_id=tasks[0].id,
            changed_by=emp_user.id,
            field_name="status",
            old_value="in_review",
            new_value="done",
        )
    )

    # Tickets
    t1 = Ticket(
        organization_id=acme.id,
        ticket_number="TKT-0001",
        title="Provision PostgreSQL read-replica credentials for BI team",
        description="Analytics team needs read-only access to reporting schema.",
        category="access",
        priority="high",
        status="in_progress",
        requester_id=emp_user.id,
        assignee_id=lead_user.id,
    )
    t2 = Ticket(
        organization_id=acme.id,
        ticket_number="TKT-0002",
        title="Configure SSO Okta metadata for staging environment",
        description="Staging SAML certificate expires next Friday.",
        category="it",
        priority="medium",
        status="open",
        requester_id=pm_user.id,
        assignee_id=admin_user.id,
    )
    db.add_all([t1, t2])
    db.flush()
    db.add(
        TicketComment(
            organization_id=acme.id,
            ticket_id=t1.id,
            author_id=lead_user.id,
            content="Generating scoped IAM role and verifying network policy.",
            is_internal=False,
        )
    )
    db.add(
        TicketHistory(
            organization_id=acme.id,
            ticket_id=t1.id,
            changed_by=lead_user.id,
            field_name="status",
            old_value="open",
            new_value="in_progress",
        )
    )

    # Approval Requests
    db.add_all(
        [
            ApprovalRequest(
                organization_id=acme.id,
                request_type="leave",
                title="Annual Leave – Year-End Travel",
                description="Planned family trip; handover documented in Notion.",
                requester_id=emp_user.id,
                status="pending",
                start_date=date.today() + timedelta(days=14),
                end_date=date.today() + timedelta(days=18),
            ),
            ApprovalRequest(
                organization_id=acme.id,
                request_type="expense",
                title="PyCon India Workshop & Cloud Sandbox Credits",
                description="Developer conference pass and AWS/PostgreSQL test credits.",
                requester_id=lead_user.id,
                approver_id=admin_user.id,
                status="approved",
                amount=249.50,
                currency="USD",
                decided_at=now - timedelta(days=2),
            ),
        ]
    )

    # Notifications
    db.add_all(
        [
            Notification(
                organization_id=acme.id,
                user_id=admin_user.id,
                type="approval_update",
                title="Pending Leave Request",
                message="Priya Nair submitted 'Annual Leave – Year-End Travel' for approval.",
                link="/approvals",
            ),
            Notification(
                organization_id=acme.id,
                user_id=emp_user.id,
                type="task_assigned",
                title="Task Assigned: Design multi-tenant analytics aggregation queries",
                message="Ananya Sharma assigned a high-priority task to you.",
                link="/tasks",
            ),
        ]
    )

    # Audit log
    db.add(
        AuditLog(
            organization_id=acme.id,
            actor_id=admin_user.id,
            action="organization.seeded",
            resource_type="organization",
            resource_id=str(acme.id),
            details_json={"environment": "demo_seed"},
        )
    )

    db.commit()
    return {"status": "seeded", "organizations": [acme.name, globex.name]}


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    try:
        res = seed_demo_data(session)
        print(res)
    finally:
        session.close()
