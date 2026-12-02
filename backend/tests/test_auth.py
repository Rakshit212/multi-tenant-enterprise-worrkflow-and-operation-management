from tests.conftest import register_org


def test_register_verify_login_and_me(client):
    data = register_org(client, "alice@alpha.com", "Alpha Corp", "Alice Founder")
    assert data["access_token"]
    assert data["refresh_token"]
    assert data["user"]["is_verified"] is False
    assert len(data["organizations"]) == 1
    org_id = data["active_organization_id"]

    # Verify email
    verify_resp = client.post(
        "/api/v1/auth/verify-email",
        json={"token": data["verification_token"]},
    )
    assert verify_resp.status_code == 200

    # Login
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "alice@alpha.com", "password": "StrongPassword123!"},
    )
    assert login_resp.status_code == 200
    tokens = login_resp.json()
    assert tokens["user"]["is_verified"] is True

    me_resp = client.get(
        "/api/v1/auth/me",
        headers={
            "Authorization": f"Bearer {tokens['access_token']}",
            "X-Organization-ID": org_id,
        },
    )
    assert me_resp.status_code == 200
    assert me_resp.json()["user"]["email"] == "alice@alpha.com"


def test_refresh_token_rotation_and_reuse_detection(client):
    data = register_org(client, "bob@beta.com", "Beta Corp", "Bob Admin")
    first_refresh = data["refresh_token"]

    # Rotate once -> succeeds
    r1 = client.post("/api/v1/auth/refresh", json={"refresh_token": first_refresh})
    assert r1.status_code == 200
    second_refresh = r1.json()["refresh_token"]
    assert second_refresh != first_refresh

    # Replay the old refresh token -> triggers reuse detection and revokes family
    replay = client.post("/api/v1/auth/refresh", json={"refresh_token": first_refresh})
    assert replay.status_code == 401

    # Even the newer refresh token in the same family is now revoked
    r2 = client.post("/api/v1/auth/refresh", json={"refresh_token": second_refresh})
    assert r2.status_code == 401


def test_forgot_and_reset_password_and_logout(client):
    data = register_org(client, "carol@gamma.com", "Gamma Corp", "Carol Lead")

    forgot = client.post(
        "/api/v1/auth/forgot-password", json={"email": "carol@gamma.com"}
    )
    assert forgot.status_code == 200
    reset_token = forgot.json()["token"]
    assert reset_token

    reset = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": "NewStrongPassword456!"},
    )
    assert reset.status_code == 200

    # Old password fails
    old_login = client.post(
        "/api/v1/auth/login",
        json={"email": "carol@gamma.com", "password": "StrongPassword123!"},
    )
    assert old_login.status_code == 401

    # New password works
    new_login = client.post(
        "/api/v1/auth/login",
        json={"email": "carol@gamma.com", "password": "NewStrongPassword456!"},
    )
    assert new_login.status_code == 200
    tokens = new_login.json()

    logout = client.post(
        "/api/v1/auth/logout",
        json={"refresh_token": tokens["refresh_token"]},
        headers={"Authorization": f"Bearer {tokens['access_token']}"},
    )
    assert logout.status_code == 200

    after_logout = client.post(
        "/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}
    )
    assert after_logout.status_code == 401
