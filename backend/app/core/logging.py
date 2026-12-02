import logging
import sys

from app.core.config import settings


def configure_logging() -> logging.Logger:
    """Configure structured application logging."""
    level = logging.DEBUG if settings.DEBUG else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
        handlers=[logging.StreamHandler(sys.stdout)],
        force=True,
    )
    return logging.getLogger("enterpriseflow")


logger = configure_logging()
