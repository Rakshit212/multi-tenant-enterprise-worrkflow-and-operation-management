# EnterpriseFlow – Multi-Tenant Enterprise Workflow & Operations Management Platform

[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis & Celery](https://img.shields.io/badge/Redis_%26_Celery-Async-DC382D?logo=redis&logoColor=white)](https://docs.celeryq.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## 1. Project Overview

**EnterpriseFlow** is a production-oriented, multi-tenant SaaS operations platform engineered with **FastAPI**, **SQLAlchemy 2.0**, **PostgreSQL**, **Redis**, **Celery**, **WebSockets**, and **React + TypeScript + Tailwind CSS**. It enables multiple organizations to manage employees, role-based permissions, projects, Kanban tasks, support tickets, leave/expense approval workflows, real-time notifications, audit logs, and operational analytics inside strictly isolated tenant workspaces.

## 2. Problem Statement

Growing organizations often juggle disconnected tools for project tracking, internal IT/HR support tickets, employee directory management, and leave/expense approvals—leading to fragmented permissions, missing audit trails, and zero unified operational visibility. **EnterpriseFlow** consolidates these enterprise workflows into a single multi-tenant platform with strict organization-level data isolation.

## 3. Key Features

- **Multi-Tenant Isolation**: Shared-schema relational architecture with mandatory `organization_id` scoping and `X-Organization-ID` membership verification on every tenant query.
- **Authentication & Token Security**: Argon2id password hashing, JWT access tokens, rotating refresh tokens with family-based reuse detection, email verification, and password reset.
- **5-Tier Role-Based Access Control (RBAC)**: `Super Admin`, `Organization Admin`, `Project Manager`, `Team Leader`, and `Employee` with granular resource-action permission checks.
- **Organization & Employee Management**: Multi-org workspace switcher, organization creation & settings, employee invitations, role assignment, search/filter/pagination, and account activation/deactivation.
- **Project & Kanban Task Management**: Project progress auto-calculation, team member assignment, project analytics, interactive Kanban board + list view, task comments, secure file attachments (upload/download), and field-level task history.
- **Support Ticket Management**: Auto-numbered tickets (`TKT-0001`), priority/category/status workflows, public & internal support notes, resolution tracking, and ticket history.
- **Approval Workflows**: Employee leave and expense claims, manager approval, mandatory rejection reason enforcement, and approval audit trail.
- **Real-Time Notifications & Background Processing**: FastAPI WebSocket gateway (`/api/v1/ws/notifications`), persistent Notification Center, Celery async email tasks, and Celery Beat hourly task deadline reminders.
- **Analytics & Audit Logs**: Role-adaptive dashboard KPIs, Recharts monthly activity & distribution charts, Redis-cached analytics aggregation, and immutable security audit logs.
- **Modern Enterprise UI**: Linear/Notion-inspired responsive workspace with light & dark mode, loading/empty/error states, and toast notifications.

## 4. Technology Stack

| Layer | Technologies |
|------|---------------|
| **Backend** | Python 3.12/3.13, FastAPI, SQLAlchemy 2.0, Pydantic v2, Alembic, PyJWT, Argon2-cffi |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, React Router, Axios, Recharts, React Hook Form, Lucide Icons |
| **Database & Cache** | PostgreSQL 16 (SQLite supported for standalone dev/CI), Redis 7 |
| **Background & Real-Time** | Celery 5, Celery Beat, FastAPI WebSockets |
| **Testing** | Pytest, FastAPI TestClient, Vitest, React Testing Library |
| **DevOps & Docs** | Docker, Docker Compose, Nginx, GitHub Actions CI, OpenAPI / Swagger UI |

## 5. System Architecture

```mermaid
flowchart LR
    SPA["React + TypeScript SPA<br/>(Vite / Nginx)"]
    API["FastAPI Backend<br/>(REST + WebSockets + RBAC)"]
    DB[("PostgreSQL 16<br/>(Multi-Tenant Schema)")]
    Redis[("Redis 7<br/>(Cache, Rate Limit, Broker)")]
    Celery["Celery Worker & Beat<br/>(Emails, Deadline Reminders)"]

    SPA <-->|HTTPS REST + WS + JWT + X-Organization-ID| API
    API --> DB
    API <--> Redis
    API -->|Enqueue Tasks| Redis
    Redis --> Celery
    Celery --> DB
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for full architectural details.

## 6. Database Architecture & ER Diagram

EnterpriseFlow uses 17 normalized relational tables covering users, refresh tokens, organizations, roles, permissions, memberships, projects, project members, tasks, comments, attachments, task history, support tickets, ticket comments/history, approval requests, notifications, and audit logs.

See the full Mermaid ER diagram in [docs/ER_DIAGRAM.md](docs/ER_DIAGRAM.md).

## 7. Application Interface & Demo Accounts

Seeded sample organizations and accounts (`backend/app/database/seed.py`) are available for local evaluation (password for all seeded demo accounts: `DemoPass123!`):

| Organization | Role | Email |
|--------------|------|-------|
| Acme Enterprise (Demo) | Organization Admin | `admin@acme-demo.enterpriseflow.dev` |
| Acme Enterprise (Demo) | Project Manager | `pm@acme-demo.enterpriseflow.dev` |
| Acme Enterprise (Demo) | Team Leader | `lead@acme-demo.enterpriseflow.dev` |
| Acme Enterprise (Demo) | Employee | `employee@acme-demo.enterpriseflow.dev` |
| Globex Cloud Systems (Demo) | Organization Admin | `admin@globex-demo.enterpriseflow.dev` |

> **Note**: Screenshots can be captured after running the local dev server or Docker Compose stack and placed in `docs/screenshots/`.

## 8. Installation Requirements

- **Python** 3.11+ (tested on 3.12 and 3.13)
- **Node.js** 20+ / 22+ and npm
- **Docker & Docker Compose** (recommended for full PostgreSQL + Redis + Celery stack)
- **Git**

## 9. Local Setup Instructions (Without Docker)

### Backend Setup

```bash
cd enterpriseflow/backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
```

For quick standalone local development without an external PostgreSQL server, set `DATABASE_URL=sqlite:///./enterpriseflow_dev.db` and `CELERY_TASK_ALWAYS_EAGER=true` in `backend/.env` (these are also the safe defaults in `app/core/config.py`).

### Database Migration & Seed

```bash
cd enterpriseflow/backend
alembic upgrade head
python -m app.database.seed
```

### Backend Startup

```bash
uvicorn app.main:app --reload --port 8000
```

### Frontend Startup

```bash
cd enterpriseflow/frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## 10. Environment Variables Documentation

Configured in `backend/.env.example`:

| Variable | Description | Default / Example |
|----------|-------------|-------------------|
| `APP_NAME` | Application display name | `EnterpriseFlow` |
| `APP_ENV` | `development`, `test`, or `production` | `development` |
| `SECRET_KEY` | JWT signing key (use 64-char random hex in prod) | Generated fallback in dev |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT access token TTL | `30` |
| `REFRESH_TOKEN_EXPIRE_DAYS` | Rotating refresh token TTL | `7` |
| `DATABASE_URL` | PostgreSQL or SQLite connection string | `postgresql+psycopg2://...` |
| `REDIS_URL` | Redis cache & rate-limit connection URL | `redis://localhost:6379/0` |
| `CELERY_BROKER_URL` | Celery broker URL | `redis://localhost:6379/1` |
| `CELERY_RESULT_BACKEND` | Celery result backend URL | `redis://localhost:6379/2` |
| `CELERY_TASK_ALWAYS_EAGER` | Run Celery tasks inline when broker isn't running | `false` (`true` in standalone dev) |
| `CORS_ORIGINS` | Allowed frontend origins JSON list | `["http://localhost:5173"]` |
| `UPLOAD_DIR` | Directory for task attachment storage | `uploads` |
| `MAX_UPLOAD_SIZE_MB` | Maximum attachment file size | `10` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | Optional SMTP credentials (logs outbox when empty) | Empty in dev |

## 11. Docker Setup (Recommended Full Stack)

Run PostgreSQL 16, Redis 7, FastAPI Backend, Celery Worker, Celery Beat, and Nginx Frontend with one command:

```bash
cd enterpriseflow
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend API & Swagger: `http://localhost:8000/docs`

To populate demo organizations inside Docker:

```bash
docker compose exec backend python -m app.database.seed
```

## 12. API Documentation

Interactive OpenAPI documentation is automatically generated by FastAPI:
- **Swagger UI**: `http://localhost:8000/docs`
- **ReDoc**: `http://localhost:8000/redoc`
- **OpenAPI JSON**: `http://localhost:8000/openapi.json`

All tenant-scoped routes accept `Authorization: Bearer <access_token>` and `X-Organization-ID: <organization_uuid>`.

## 13. Testing Instructions

```bash
# Backend Pytest suite (Auth, Token Rotation, Multi-Tenant Isolation, RBAC, Workflows, WebSockets)
cd enterpriseflow/backend
pytest -v

# Frontend React Testing Library suite + TypeScript + Vite build
cd enterpriseflow/frontend
npm test
npm run build
```

## 14. Deployment Guide

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for production environment checklists and cloud deployment instructions (Render / Railway / AWS ECS).

## 15. Security Features

- Argon2id password hashing (`argon2-cffi`)
- Short-lived JWT access tokens + rotating refresh tokens with family reuse revocation
- Strict `organization_id` query scoping & active membership verification
- RBAC permission guards on every protected route
- Safe file upload extension allowlist, size limits, UUID filenames, and path traversal guards
- Rate-limiting middleware (`X-RateLimit-*` headers) and HTTP security headers (`X-Frame-Options`, `X-Content-Type-Options`)
- Zero hardcoded secrets; `.env` excluded via `.gitignore` (see [SECURITY.md](SECURITY.md))

## 16. Folder Structure

```text
enterpriseflow/
├── .github/workflows/ci.yml
├── backend/
│   ├── alembic/
│   ├── app/
│   │   ├── api/v1/endpoints/
│   │   ├── core/
│   │   ├── database/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── permissions/
│   │   ├── repositories/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── tasks/
│   │   ├── utils/
│   │   └── main.py
│   ├── tests/
│   ├── Dockerfile
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── contexts/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── test/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DEPLOYMENT.md
│   ├── DEVELOPMENT_LOG.md
│   ├── ER_DIAGRAM.md
│   └── ROADMAP.md
├── scripts/
├── docker-compose.yml
├── CONTRIBUTING.md
├── LICENSE
├── SECURITY.md
└── README.md
```

## 17. Development Roadmap & Log

- 60-Day Engineering Plan: [docs/ROADMAP.md](docs/ROADMAP.md)
- Daily Development Log: [docs/DEVELOPMENT_LOG.md](docs/DEVELOPMENT_LOG.md)

## 18. Future Enhancements

- SAML 2.0 / OAuth2 Enterprise Single Sign-On (SSO)
- CSV/PDF scheduled executive analytics exports
- Slack & Microsoft Teams webhook integrations for approvals and ticket alerts
- Custom per-organization role builder UI

## 19. Author & Repository

- **Developer**: Rakshit Peshne
- **GitHub**: [@Rakshit212](https://github.com/Rakshit212)
- **Repository**: [https://github.com/Rakshit212/multi-tenant-enterprise-worrkflow-and-operation-management](https://github.com/Rakshit212/multi-tenant-enterprise-worrkflow-and-operation-management)

## 20. License

Licensed under the [MIT License](LICENSE).
