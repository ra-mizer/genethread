"""Site-manager user management: /api/v1/users/."""
from rest_framework.test import APIClient

from apps.accounts.models import PasswordChangeRequest, User
from apps.activity.audit import verify_chain
from apps.activity.models import AuditEvent
from tests.test_api import client_for, seeded  # noqa: F401  (fixture)

GOOD_PW = "Tr1cky-Helix-Passphrase"


def test_only_managers_can_manage_users(seeded):
    assert APIClient().get("/api/v1/users/").status_code == 403
    analyst = client_for("analyst")
    assert analyst.get("/api/v1/users/").status_code == 403
    assert analyst.post("/api/v1/users/", {"username": "x", "password": GOOD_PW}).status_code == 403
    rachel_id = User.objects.get(username="rachel").id
    assert analyst.patch(f"/api/v1/users/{rachel_id}/", {"first_name": "Hacked"}).status_code == 403


def test_manager_lists_users_without_password_hashes(seeded):
    r = client_for("rachel").get("/api/v1/users/")
    assert r.status_code == 200
    names = {u["username"] for u in r.json()}
    assert {"rachel", "analyst"} <= names
    assert all("password" not in u for u in r.json())


def test_manager_creates_user_who_can_log_in(seeded):
    c = client_for("rachel")
    r = c.post("/api/v1/users/", {
        "username": "jdoe", "first_name": "Jo", "last_name": "Doe", "email": "jo@example.com",
        "role": "user", "password": GOOD_PW,
    }, format="json")
    assert r.status_code == 201, r.json()
    assert "password" not in r.json()
    u = User.objects.get(username="jdoe")
    assert u.check_password(GOOD_PW) and u.role == "user" and not u.is_staff
    login = APIClient().post("/api/v1/auth/login/", {"username": "jdoe", "password": GOOD_PW}, format="json")
    assert login.status_code == 200
    assert AuditEvent.objects.filter(action="user.created").exists()
    assert verify_chain()[0]


def test_create_requires_password_and_unique_username(seeded):
    c = client_for("rachel")
    r = c.post("/api/v1/users/", {"username": "nopass"}, format="json")
    assert r.status_code == 400 and "password" in r.json()
    r = c.post("/api/v1/users/", {"username": "ANALYST", "password": GOOD_PW}, format="json")
    assert r.status_code == 400 and "username" in r.json()


def test_weak_password_rejected(seeded):
    r = client_for("rachel").post("/api/v1/users/", {"username": "weak", "password": "password"}, format="json")
    assert r.status_code == 400 and "password" in r.json()
    assert not User.objects.filter(username="weak").exists()


def test_manager_edits_other_user_role_status_and_password(seeded):
    c = client_for("rachel")
    analyst = User.objects.get(username="analyst")
    PasswordChangeRequest.objects.create(user=analyst, reason="forgot")
    r = c.patch(f"/api/v1/users/{analyst.id}/", {
        "first_name": "Alexis", "role": "manager", "password": GOOD_PW,
    }, format="json")
    assert r.status_code == 200, r.json()
    analyst.refresh_from_db()
    assert analyst.first_name == "Alexis" and analyst.is_manager and analyst.is_staff
    assert analyst.check_password(GOOD_PW)
    assert r.json()["pending_password_request"] is False
    req = analyst.password_requests.get()
    assert req.status == "completed" and req.resolved_by.username == "rachel"
    actions = set(AuditEvent.objects.values_list("action", flat=True))
    assert {"user.updated", "user.password_set"} <= actions
    assert all(GOOD_PW not in str(e.detail) for e in AuditEvent.objects.all())

    # Deactivating blocks login; blank password leaves it unchanged.
    r = c.patch(f"/api/v1/users/{analyst.id}/", {"is_active": False, "password": ""}, format="json")
    assert r.status_code == 200
    analyst.refresh_from_db()
    assert not analyst.is_active and analyst.check_password(GOOD_PW)
    login = APIClient().post("/api/v1/auth/login/", {"username": "analyst", "password": GOOD_PW}, format="json")
    assert login.status_code == 400


def test_no_hard_delete(seeded):
    analyst_id = User.objects.get(username="analyst").id
    assert client_for("rachel").delete(f"/api/v1/users/{analyst_id}/").status_code == 405


def test_manager_edits_self_but_cannot_lock_self_out(seeded):
    rachel = User.objects.get(username="rachel")
    c = APIClient()
    c.force_login(rachel)  # real session, to check it survives a self password change
    url = f"/api/v1/users/{rachel.id}/"
    assert c.patch(url, {"role": "user"}, format="json").status_code == 400
    assert c.patch(url, {"is_active": False}, format="json").status_code == 400
    rachel.refresh_from_db()
    assert rachel.is_manager and rachel.is_active

    r = c.patch(url, {"email": "rachel@example.com", "last_name": "M.", "password": GOOD_PW}, format="json")
    assert r.status_code == 200, r.json()
    rachel.refresh_from_db()
    assert rachel.email == "rachel@example.com" and rachel.check_password(GOOD_PW)
    assert c.get("/api/v1/auth/me/").status_code == 200  # still logged in
