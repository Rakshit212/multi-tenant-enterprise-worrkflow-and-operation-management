import uuid
from pathlib import Path

from fastapi import UploadFile

from app.core.config import settings
from app.core.exceptions import AppException

ALLOWED_EXTENSIONS = {
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".txt",
    ".md",
    ".csv",
    ".xlsx",
    ".docx",
    ".json",
    ".zip",
}


async def save_upload_file(
    upload_file: UploadFile, organization_id: uuid.UUID
) -> tuple[str, str, str, int]:
    """Validate and persist an uploaded file into an org-scoped upload folder."""
    original_name = Path(upload_file.filename or "attachment").name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise AppException(
            f"File extension '{ext or 'unknown'}' is not allowed",
            status_code=400,
            code="invalid_file_type",
        )

    content = await upload_file.read()
    size = len(content)
    if size == 0:
        raise AppException("Empty files cannot be uploaded", status_code=400, code="empty_file")
    if size > settings.max_upload_bytes:
        raise AppException(
            f"File exceeds maximum size of {settings.MAX_UPLOAD_SIZE_MB} MB",
            status_code=413,
            code="file_too_large",
        )

    org_dir = settings.upload_path / str(organization_id)
    org_dir.mkdir(parents=True, exist_ok=True)
    stored_filename = f"{uuid.uuid4().hex}{ext}"
    dest = org_dir / stored_filename
    dest.write_bytes(content)

    content_type = upload_file.content_type or "application/octet-stream"
    return original_name, stored_filename, content_type, size


def resolve_org_file_path(organization_id: uuid.UUID, stored_filename: str) -> Path:
    """Safely resolve a stored attachment path inside the organization's upload directory."""
    safe_name = Path(stored_filename).name
    base_dir = (settings.upload_path / str(organization_id)).resolve()
    target = (base_dir / safe_name).resolve()
    if base_dir not in target.parents:
        raise AppException("Invalid attachment path", status_code=400, code="invalid_path")
    return target
