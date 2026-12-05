from fastapi.testclient import TestClient
from app.main import app
from app.seed import run_seed

run_seed()
client = TestClient(app)


def test_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_kyzylorda_map_config_and_layers():
    cfg = client.get("/api/map/config")
    assert cfg.status_code == 200
    data = cfg.json()
    assert data["city"] == "Қызылорда қаласы"
    assert abs(data["center"]["latitude"] - 44.8488) < 0.001
    assert abs(data["center"]["longitude"] - 65.4823) < 0.001

    layers = client.get("/api/map/layers")
    assert layers.status_code == 200
    slugs = {l["slug"] for l in layers.json()}
    assert slugs == {"lighting", "incidents", "road_safety", "public_safety"}

    areas = client.get("/api/map/areas")
    assert areas.status_code == 200
    assert len(areas.json()) >= 10


def test_kyzylorda_map_reports_and_bounds():
    res = client.get("/api/map/reports")
    assert res.status_code == 200
    items = res.json()
    assert len(items) >= 10
    for item in items:
        assert 44.72 <= item["latitude"] <= 44.98
        assert 65.32 <= item["longitude"] <= 65.66

    # Reject coordinates outside Kyzylorda (e.g. Astana)
    layers = client.get("/api/map/layers").json()
    cat_id = layers[0]["categories"][0]["id"]
    bad = client.post(
        "/api/map/reports",
        json={
            "category_id": cat_id,
            "description": "Астанадағы координат тексерісі — қабылданбауы тиіс.",
            "latitude": 51.1282,
            "longitude": 71.4304,
            "is_anonymous": True,
        },
    )
    assert bad.status_code == 422

    # Accept valid Kyzylorda lighting report
    good = client.post(
        "/api/map/reports",
        json={
            "category_id": cat_id,
            "description": "Бұл көшеде түнде жарық жоқ, жаяу жүргіншілерге қиын.",
            "approx_location": "Орталық, жаяу жүргіншілер аймағы",
            "latitude": 44.8488,
            "longitude": 65.4823,
            "is_anonymous": True,
            "lighting": {"lighting_status": "not_working", "affected_poles": 3, "reported_at_night": True},
        },
    )
    assert good.status_code == 201
    created = good.json()
    assert created["tracking_code"].startswith("QZ-")
    assert created["lighting_status"] == "not_working"


def test_ai_message_analyzer_fallback():
    res = client.post(
        "/api/ai/analyze-message",
        json={
            "text": "Сіздің Kaspi картаңыз бұғатталды! 1414 SMS-кодты тез жіберіңіз: https://kaspi-verify.xyz",
            "source_type": "sms",
            "consent_external_ai": False,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["risk_score"] >= 45
    assert data["is_preliminary"] is True
    assert len(data["indicators"]) >= 2


def test_ai_chat_kazakh_response():
    res = client.post(
        "/api/ai/chat",
        json={"message": "Маған банктен хабарласты, не істеуім керек?"},
    )
    assert res.status_code == 200
    assert "SMS-код" in res.json()["reply"]


def test_rbac_and_admin_kyzylorda_monitoring():
    user_login = client.post(
        "/api/auth/login",
        json={"email": "aidos@example.kz", "password": "UserSafe2026!"},
    )
    assert user_login.status_code == 200
    user_token = user_login.json()["access_token"]
    assert client.get("/api/admin/kyzylorda/monitoring", headers={"Authorization": f"Bearer {user_token}"}).status_code == 403

    admin_login = client.post(
        "/api/auth/login",
        json={"email": "admin@zanmentartip.kz", "password": "AdminSafe2026!"},
    )
    assert admin_login.status_code == 200
    admin_token = admin_login.json()["access_token"]

    mon = client.get("/api/admin/kyzylorda/monitoring", headers={"Authorization": f"Bearer {admin_token}"})
    assert mon.status_code == 200
    mdata = mon.json()
    assert mdata["total_reports_kyzylorda"] >= 10
    assert mdata["lighting_reports_count"] >= 4
    assert len(mdata["reports_by_neighborhood"]) >= 4
