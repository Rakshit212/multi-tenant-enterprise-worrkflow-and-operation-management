from app.database.seed import seed_demo_data
from tests.conftest import register_org


def test_notifications_and_organization_switching(client):
    org1 = register_org(client, "multi@corp.com", "Primary Corp", "Multi User")
    headers1 = {
        "Authorization": f"Bearer {org1['access_token']}",
        "X-Organization-ID": org1["active_organization_id"],
    }

    # Create a second organization for the same user
    org2_resp = client.post(
        "/api/v1/organizations",
        headers={"Authorization": f"Bearer {org1['access_token']}"},
        json={"name": "Secondary Corp", "industry": "FinTech", "timezone": "UTC"},
    )
    assert org2_resp.status_code == 201
    org2_id = org2_resp.json()["id"]

    # Invite another user to Primary Corp and assign a task -> generates notification
    inv = client.post(
        "/api/v1/employees/invite",
        headers=headers1,
        json={
            "email": "teammate@corp.com",
            "full_name": "Teammate One",
            "role_name": "employee",
            "password": "TeamPassword123!",
        },
    )
    assert inv.status_code == 201
    teammate_id = inv.json()["user_id"]
    member_id = inv.json()["id"]

    proj = client.post(
        "/api/v1/projects",
        headers=headers1,
        json={"name": "Notif Project", "key": "NTF"},
    )
    assert proj.status_code == 201

    task = client.post(
        "/api/v1/tasks",
        headers=headers1,
        json={
            "project_id": proj.json()["id"],
            "title": "Check notification delivery",
            "assignee_id": teammate_id,
        },
    )
    assert task.status_code == 201

    # Teammate checks notifications
    tm_login = client.post(
        "/api/v1/auth/login",
        json={"email": "teammate@corp.com", "password": "TeamPassword123!"},
    )
    assert tm_login.status_code == 200
    tm_headers = {
        "Authorization": f"Bearer {tm_login.json()['access_token']}",
        "X-Organization-ID": org1["active_organization_id"],
    }

    unread = client.get("/api/v1/notifications/unread-count", headers=tm_headers)
    assert unread.status_code == 200
    assert unread.json()["unread_count"] >= 2

    notifs = client.get("/api/v1/notifications", headers=tm_headers)
    assert notifs.status_code == 200
    first_id = notifs.json()["items"][0]["id"]

    mark_one = client.patch(
        f"/api/v1/notifications/{first_id}/read", headers=tm_headers
    )
    assert mark_one.status_code == 200
    assert mark_one.json()["is_read"] is True

    mark_all = client.post("/api/v1/notifications/read-all", headers=tm_headers)
    assert mark_all.status_code == 200

    unread_after = client.get("/api/v1/notifications/unread-count", headers=tm_headers)
    assert unread_after.json()["unread_count"] == 0

    # Admin deactivates teammate -> teammate loses access to Primary Corp
    deact = client.patch(
        f"/api/v1/employees/{member_id}",
        headers=headers1,
        json={"status": "inactive"},
    )
    assert deact.status_code == 200
    assert deact.json()["status"] == "inactive"

    blocked = client.get("/api/v1/projects", headers=tm_headers)
    assert blocked.status_code == 403

    # Primary user can switch to Secondary Corp cleanly
    headers2 = {
        "Authorization": f"Bearer {org1['access_token']}",
        "X-Organization-ID": org2_id,
    }
    org2_projects = client.get("/api/v1/projects", headers=headers2)
    assert org2_projects.status_code == 200
    assert org2_projects.json()["total"] == 0


def test_seed_demo_data_is_idempotent(db_session):
    db, _ = db_session
    res1 = seed_demo_data(db)
    assert res1["status"] == "seeded"
    res2 = seed_demo_data(db)
    assert res2["status"] == "already_seeded"
