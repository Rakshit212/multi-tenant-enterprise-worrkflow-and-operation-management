from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import TenantContext, require_permission
from app.database.session import get_db
from app.schemas.analytics import DashboardAnalyticsOut
from app.services.analytics_service import compute_dashboard_analytics

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/dashboard", response_model=DashboardAnalyticsOut)
def get_dashboard_analytics(
    ctx: TenantContext = Depends(require_permission("analytics:read")),
    db: Session = Depends(get_db),
):
    return compute_dashboard_analytics(db, ctx.organization_id)
