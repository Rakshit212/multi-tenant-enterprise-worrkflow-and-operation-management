import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

os.environ["APP_ENV"] = "test"
os.environ["CELERY_TASK_ALWAYS_EAGER"] = "true"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-32chars"

from app.core.config import settings
from app.database.session import Base, get_db
from app.main import app
from app.permissions.rbac import ensure_roles_and_permissions


@pytest.fixture(scope="function")
def db_session():
    with tempfile.TemporaryDirectory() as tmpdir:
        settings.UPLOAD_DIR = str(Path(tmpdir) / "uploads")
        db_path = Path(tmpdir) / "test.db"
        engine = create_engine(
            f"sqlite:///{db_path}",
            connect_args={"check_same_thread": False},
            future=True,
        )

        @event.listens_for(engine, "connect")
        def set_sqlite_pragma(dbapi_connection, connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        TestingSessionLocal = sessionmaker(
            autocommit=False, autoflush=False, bind=engine, expire_on_commit=False
        )
        Base.metadata.create_all(bind=engine)

        db = TestingSessionLocal()
        ensure_roles_and_permissions(db)
        try:
            yield db, TestingSessionLocal
        finally:
            db.close()
            engine.dispose()


@pytest.fixture(scope="function")
def client(db_session):
    db, TestingSessionLocal = db_session

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def register_org(client: TestClient, email: str, org_name: str, full_name: str = "Admin User"):
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "full_name": full_name,
            "organization_name": org_name,
            "industry": "Software",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()
