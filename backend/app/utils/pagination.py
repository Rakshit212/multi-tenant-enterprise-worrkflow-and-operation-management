import math
from collections.abc import Callable
from typing import Any, TypeVar

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.schemas.common import PaginatedResponse

T = TypeVar("T")


def paginate_query(
    db: Session,
    stmt: Any,
    page: int = 1,
    page_size: int = 20,
    mapper: Callable[[Any], T] | None = None,
) -> PaginatedResponse[T]:
    """Execute a SQLAlchemy 2.0 select statement with offset/limit pagination."""
    page = max(1, page)
    page_size = max(1, min(page_size, 100))

    count_stmt = select(func.count()).select_from(stmt.order_by(None).subquery())
    total = db.scalar(count_stmt) or 0

    rows = db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)).unique().all()
    items: list[T] = [mapper(row) for row in rows] if mapper else list(rows)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )
