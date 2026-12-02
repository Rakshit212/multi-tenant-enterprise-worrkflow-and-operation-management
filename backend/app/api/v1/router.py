from fastapi import APIRouter

from app.api.v1.endpoints import (
    analytics,
    approvals,
    audit,
    auth,
    employees,
    notifications,
    organizations,
    projects,
    tasks,
    tickets,
    ws,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(organizations.router)
api_router.include_router(employees.router)
api_router.include_router(projects.router)
api_router.include_router(tasks.router)
api_router.include_router(tickets.router)
api_router.include_router(approvals.router)
api_router.include_router(notifications.router)
api_router.include_router(analytics.router)
api_router.include_router(audit.router)
api_router.include_router(ws.router)
