from tests.conftest import register_org


def test_strict_organization_data_isolation(client):
    org_a = register_org(client, "admin@orga.com", "Org A", "Org A Admin")
    org_b = register_org(client, "admin@orgb.com", "Org B", "Org B Admin")

    headers_a = {
        "Authorization": f"Bearer {org_a['access_token']}",
        "X-Organization-ID": org_a["active_organization_id"],
    }
    headers_b = {
        "Authorization": f"Bearer {org_b['access_token']}",
        "X-Organization-ID": org_b["active_organization_id"],
    }

    # Org A creates project, task, ticket, and approval
    proj_a = client.post(
        "/api/v1/projects",
        headers=headers_a,
        json={"name": "Org A Secret Project", "key": "ORGA", "priority": "high"},
    )
    assert proj_a.status_code == 201
    proj_a_id = proj_a.json()["id"]

    task_a = client.post(
        "/api/v1/tasks",
        headers=headers_a,
        json={"project_id": proj_a_id, "title": "Org A Private Task"},
    )
    assert task_a.status_code == 201
    task_a_id = task_a.json()["id"]

    ticket_a = client.post(
        "/api/v1/tickets",
        headers=headers_a,
        json={"title": "Org A Private Ticket", "category": "it", "priority": "high"},
    )
    assert ticket_a.status_code == 201
    ticket_a_id = ticket_a.json()["id"]

    # Org B attempts to spoof X-Organization-ID to Org A -> 403 Forbidden
    spoof_headers = {
        "Authorization": f"Bearer {org_b['access_token']}",
        "X-Organization-ID": org_a["active_organization_id"],
    }
    assert client.get("/api/v1/projects", headers=spoof_headers).status_code == 403

    # Org B using its own context cannot see or fetch Org A resources by ID
    assert client.get("/api/v1/projects", headers=headers_b).json()["total"] == 0
    assert client.get(f"/api/v1/projects/{proj_a_id}", headers=headers_b).status_code == 404
    assert client.get(f"/api/v1/tasks/{task_a_id}", headers=headers_b).status_code == 404
    assert client.get(f"/api/v1/tickets/{ticket_a_id}", headers=headers_b).status_code == 404


def test_rbac_role_permissions_enforcement(client):
    org = register_org(client, "boss@rbac.com", "RBAC Corp", "Boss Admin")
    admin_headers = {
        "Authorization": f"Bearer {org['access_token']}",
        "X-Organization-ID": org["active_organization_id"],
    }

    # Admin invites an employee
    inv = client.post(
        "/api/v1/employees/invite",
        headers=admin_headers,
        json={
            "email": "worker@rbac.com",
            "full_name": "Worker One",
            "role_name": "employee",
            "department": "Engineering",
            "password": "WorkerPassword123!",
        },
    )
    assert inv.status_code == 201

    # Employee logs in
    emp_login = client.post(
        "/api/v1/auth/login",
        json={"email": "worker@rbac.com", "password": "WorkerPassword123!"},
    )
    assert emp_login.status_code == 200
    emp_headers = {
        "Authorization": f"Bearer {emp_login.json()['access_token']}",
        "X-Organization-ID": org["active_organization_id"],
    }

    # Employee cannot invite employees, create projects, update org, or read audit logs
    assert (
        client.post(
            "/api/v1/employees/invite",
            headers=emp_headers,
            json={"email": "other@rbac.com", "full_name": "Other"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/projects",
            headers=emp_headers,
            json={"name": "Unauthorized Project", "key": "NOPE"},
        ).status_code
        == 403
    )
    assert client.get("/api/v1/audit-logs", headers=emp_headers).status_code == 403

    # Employee CAN create an approval request, but CANNOT decide on it
    req = client.post(
        "/api/v1/approvals",
        headers=emp_headers,
        json={
            "request_type": "expense",
            "title": "Keyboard reimbursement",
            "amount": 120.0,
            "currency": "USD",
        },
    )
    assert req.status_code == 201
    approval_id = req.json()["id"]

    decide_emp = client.post(
        f"/api/v1/approvals/{approval_id}/decide",
        headers=emp_headers,
        json={"decision": "approved"},
    )
    assert decide_emp.status_code == 403

    # Admin CAN decide on it
    decide_admin = client.post(
        f"/api/v1/approvals/{approval_id}/decide",
        headers=admin_headers,
        json={"decision": "approved"},
    )
    assert decide_admin.status_code == 200
    assert decide_admin.json()["status"] == "approved"
