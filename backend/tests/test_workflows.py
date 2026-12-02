from datetime import date, datetime, timedelta, timezone

from tests.conftest import register_org


def test_full_enterprise_workflows(client):
    org = register_org(client, "lead@flow.com", "Flow Corp", "Flow Admin")
    headers = {
        "Authorization": f"Bearer {org['access_token']}",
        "X-Organization-ID": org["active_organization_id"],
    }

    # 1. Invite a team member
    emp_resp = client.post(
        "/api/v1/employees/invite",
        headers=headers,
        json={
            "email": "dev@flow.com",
            "full_name": "Dev Engineer",
            "role_name": "project_manager",
            "department": "Platform",
            "password": "DevPassword123!",
        },
    )
    assert emp_resp.status_code == 201
    dev_user_id = emp_resp.json()["user_id"]

    # 2. Create project & verify analytics
    proj_resp = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "API Gateway v2",
            "key": "GWV2",
            "priority": "high",
            "deadline": str(date.today() + timedelta(days=14)),
            "member_ids": [dev_user_id],
        },
    )
    assert proj_resp.status_code == 201
    project_id = proj_resp.json()["id"]

    # 3. Create task assigned to dev_user_id, update status, comment, upload/download file
    due_soon = (datetime.now(timezone.utc) + timedelta(hours=6)).isoformat()
    task_resp = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={
            "project_id": project_id,
            "title": "Implement rate limiter",
            "priority": "urgent",
            "assignee_id": dev_user_id,
            "due_date": due_soon,
        },
    )
    assert task_resp.status_code == 201
    task_id = task_resp.json()["id"]

    # Transition task to done -> project progress becomes 100%
    upd_task = client.patch(
        f"/api/v1/tasks/{task_id}",
        headers=headers,
        json={"status": "done"},
    )
    assert upd_task.status_code == 200
    assert upd_task.json()["status"] == "done"
    assert len(upd_task.json()["history"]) >= 2

    proj_after = client.get(f"/api/v1/projects/{project_id}", headers=headers)
    assert proj_after.json()["progress"] == 100

    # Comment & Attachment
    c_resp = client.post(
        f"/api/v1/tasks/{task_id}/comments",
        headers=headers,
        json={"content": "Verified Redis sliding window behavior."},
    )
    assert c_resp.status_code == 201

    att_resp = client.post(
        f"/api/v1/tasks/{task_id}/attachments",
        headers=headers,
        files={"file": ("spec.txt", b"Rate limit spec content", "text/plain")},
    )
    assert att_resp.status_code == 201
    att_id = att_resp.json()["id"]

    dl_resp = client.get(
        f"/api/v1/tasks/{task_id}/attachments/{att_id}/download", headers=headers
    )
    assert dl_resp.status_code == 200
    assert dl_resp.content == b"Rate limit spec content"

    # 4. Support Ticket workflow
    tkt = client.post(
        "/api/v1/tickets",
        headers=headers,
        json={
            "title": "VPN certificate renewal",
            "category": "it",
            "priority": "high",
            "assignee_id": dev_user_id,
        },
    )
    assert tkt.status_code == 201
    ticket_id = tkt.json()["id"]
    assert tkt.json()["ticket_number"] == "TKT-0001"

    tkt_upd = client.patch(
        f"/api/v1/tickets/{ticket_id}",
        headers=headers,
        json={"status": "resolved", "resolution_notes": "Renewed root cert."},
    )
    assert tkt_upd.status_code == 200
    assert tkt_upd.json()["resolved_at"] is not None

    # 5. Approval rejection requires reason
    leave = client.post(
        "/api/v1/approvals",
        headers=headers,
        json={
            "request_type": "leave",
            "title": "Conference Trip",
            "start_date": str(date.today() + timedelta(days=5)),
            "end_date": str(date.today() + timedelta(days=7)),
        },
    )
    assert leave.status_code == 201
    leave_id = leave.json()["id"]

    bad_reject = client.post(
        f"/api/v1/approvals/{leave_id}/decide",
        headers=headers,
        json={"decision": "rejected"},
    )
    assert bad_reject.status_code == 422

    ok_reject = client.post(
        f"/api/v1/approvals/{leave_id}/decide",
        headers=headers,
        json={"decision": "rejected", "rejection_reason": "Sprint freeze window"},
    )
    assert ok_reject.status_code == 200
    assert ok_reject.json()["status"] == "rejected"

    # 6. Analytics & Audit logs
    analytics = client.get("/api/v1/analytics/dashboard", headers=headers)
    assert analytics.status_code == 200
    a_data = analytics.json()
    assert a_data["total_employees"] == 2
    assert a_data["total_projects"] == 1
    assert a_data["completed_tasks"] == 1
    assert a_data["project_completion_rate"] == 100.0

    audits = client.get("/api/v1/audit-logs", headers=headers)
    assert audits.status_code == 200
    assert audits.json()["total"] >= 5

    # Verify paginated list endpoints with populated collections
    assert client.get("/api/v1/projects", headers=headers).json()["total"] == 1
    assert client.get("/api/v1/tasks", headers=headers).json()["total"] == 1
    assert client.get("/api/v1/tickets", headers=headers).json()["total"] == 1
    assert client.get("/api/v1/approvals", headers=headers).json()["total"] == 1
    assert client.get("/api/v1/employees", headers=headers).json()["total"] == 2

    # 7. WebSocket notifications connection
    with client.websocket_connect(
        f"/api/v1/ws/notifications?token={org['access_token']}&organization_id={org['active_organization_id']}"
    ) as ws:
        msg = ws.receive_json()
        assert msg["event"] == "connected"
        ws.send_text("ping")
        assert ws.receive_text() == "pong"
