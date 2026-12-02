# Contributing to EnterpriseFlow

Thank you for your interest in contributing to **EnterpriseFlow**.

## Development Workflow

1. Fork the repository and create a feature branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Follow the repository structure and keep backend/frontend changes modular.
3. Never commit `.env` files, secrets, credentials, `node_modules/`, or virtual environments.
4. Ensure all backend and frontend tests pass before opening a pull request:
   ```bash
   # Backend
   cd backend && pytest

   # Frontend
   cd frontend && npm test && npm run build
   ```

## Commit Convention

Follow [Conventional Commits](https://www.conventionalcommits.org/):
- `feat(scope): add new capability`
- `fix(scope): resolve bug`
- `test(scope): add or update tests`
- `docs(scope): update documentation`
- `refactor(scope): restructure code without changing behavior`
- `ci(scope): update CI/CD workflows`

## Code Quality Standards

- Backend: Python 3.11+, type annotations, Pydantic validation, strict `organization_id` tenant scoping on every query.
- Frontend: Strict TypeScript, reusable UI components, accessible controls, responsive layout, light and dark mode support.
