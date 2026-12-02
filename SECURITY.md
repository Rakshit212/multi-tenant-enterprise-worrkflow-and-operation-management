# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **EnterpriseFlow**, please do not open a public issue. Contact the maintainer directly:

- Maintainer: Rakshit Peshne
- GitHub: [@Rakshit212](https://github.com/Rakshit212)
- Email: rakshitpeshne@gmail.com

## Security Controls Implemented

- **Password Storage**: Argon2id hashing (`argon2-cffi`).
- **Authentication**: Short-lived JWT access tokens + rotating opaque/JWT refresh tokens tracked in the `refresh_tokens` table with reuse detection.
- **Multi-Tenant Isolation**: Mandatory `organization_id` membership verification on every tenant-scoped endpoint and database query.
- **RBAC**: Granular permission matrix across 5 system roles (`super_admin`, `org_admin`, `project_manager`, `team_leader`, `employee`).
- **Transport & API Protection**: Strict CORS allowlist, Redis/in-memory rate limiting middleware, Pydantic input validation, SQLAlchemy ORM parameterized queries, safe file upload validation (extension + size limits + UUID filenames).
- **Secret Management**: All secrets loaded from environment variables; `.env` is excluded from Git.
