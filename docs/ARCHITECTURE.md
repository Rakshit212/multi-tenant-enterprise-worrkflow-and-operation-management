# EnterpriseFlow System Architecture

## 1. High-Level Overview

EnterpriseFlow is a multi-tenant SaaS platform designed for enterprise operations management: projects, tasks (Kanban), support tickets, leave/expense approvals, real-time notifications, audit logging, and operational analytics.

```mermaid
flowchart LR
    Client["React + TypeScript SPA<br/>(Vite, Tailwind, Recharts)"]
    WS["WebSocket Client<br/>(/ws/notifications)"]
    API["FastAPI Backend<br/>(REST + OpenAPI + Auth + RBAC)"]
    MW["Tenant Isolation &<br/>Rate Limit Middleware"]
    Services["Service & Repository Layer"]
    DB[("PostgreSQL 16<br/>(Multi-Tenant Schema)")]
    Redis[("Redis 7<br/>(Cache, Rate Limit, Broker, PubSub)")]
    Celery["Celery Workers & Beat<br/>(Emails, Deadline Reminders)"]

    Client -->|HTTPS / REST + JWT + X-Organization-ID| API
    WS <-->|WS + JWT| API
    API --> MW --> Services
    Services --> DB
    Services --> Redis
    Services -->|Enqueue async tasks| Redis
    Redis --> Celery
    Celery --> DB
```

## 2. Multi-Tenant Isolation Model

EnterpriseFlow uses a **Shared Database, Shared Schema with Strict Row-Level Tenant Scoping** model:

1. Every tenant-owned entity (`projects`, `tasks`, `tickets`, `approval_requests`, `notifications`, `audit_logs`, `organization_members`, etc.) carries an indexed `organization_id` foreign key.
2. Every authenticated tenant request resolves a `TenantContext` dependency (`app/api/deps.py`) using:
   - The verified JWT `sub` (user ID)
   - The `X-Organization-ID` header (or the user's primary active organization if omitted)
   - An explicit membership lookup in `organization_members` where `status == 'active'`
3. Every repository and service query takes `organization_id` as an explicit parameter and filters `Model.organization_id == organization_id`. Cross-organization IDs yield `404 Not Found` or `403 Forbidden` without leaking resource existence.

## 3. Backend Layering

- `app/api/v1/endpoints/`: FastAPI routers, HTTP status codes, request parsing, response serialization.
- `app/permissions/`: Role hierarchy and permission checker dependencies.
- `app/services/`: Business rules, transaction orchestration, audit logging, notification dispatch.
- `app/repositories/`: Encapsulated SQLAlchemy 2.0 queries with mandatory `organization_id` scoping.
- `app/models/`: Normalized SQLAlchemy ORM entities.
- `app/schemas/`: Pydantic v2 request/response DTOs.
- `app/tasks/`: Celery app, async email dispatch, scheduled deadline reminders.
- `app/middleware/`: Security headers, rate limiting, request logging.

## 4. Role-Based Access Control (RBAC)

| Role | Level | Scope |
|------|-------|-------|
| `super_admin` | 100 | Platform-wide administration & cross-org oversight |
| `org_admin` | 80 | Full organization settings, members, roles, billing/approvals, audit logs |
| `project_manager` | 60 | Create/manage projects, tasks, tickets, approve team requests, view analytics |
| `team_leader` | 40 | Manage team tasks, resolve tickets, review team requests |
| `employee` | 20 | Work on assigned tasks, raise tickets, submit leave/expense requests |

## 5. Real-Time & Background Processing

- **WebSockets**: Authenticated clients connect to `/api/v1/ws/notifications?token=<jwt>&organization_id=<uuid>`. Notifications saved in PostgreSQL are immediately pushed over active WebSocket connections (and fanned out via Redis Pub/Sub when multi-worker).
- **Celery + Redis**: Handles email notifications (verification, password reset, task assignment, approval decisions) and periodic Celery Beat scans for upcoming/overdue task deadlines.
