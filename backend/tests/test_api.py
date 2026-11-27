"""API tests for the HelpFirst FastAPI backend."""

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app
from app.models import Article


@pytest.fixture()
def client(tmp_path):
    """Create an isolated SQLite test database and FastAPI TestClient."""
    db_file = tmp_path / "test_helpfirst.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    with TestingSessionLocal() as db:
        db.add_all(
            [
                Article(
                    title="Resetting your password",
                    summary="Recover access to your account.",
                    body="Click Forgot Password on the login screen.",
                    category="Login Issues",
                ),
                Article(
                    title="How to update your billing method",
                    summary="Change your default credit card.",
                    body="Open Settings > Billing to add a card.",
                    category="Billing",
                ),
            ]
        )
        db.commit()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    engine.dispose()


def test_health(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_list_and_search_articles(client: TestClient):
    res = client.get("/api/articles")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 2

    search_res = client.get("/api/articles", params={"q": "billing"})
    assert search_res.status_code == 200
    filtered = search_res.json()
    assert len(filtered) == 1
    assert filtered[0]["category"] == "Billing"


def test_get_article_detail_and_404(client: TestClient):
    res = client.get("/api/articles/1")
    assert res.status_code == 200
    assert res.json()["title"] == "Resetting your password"

    missing = client.get("/api/articles/9999")
    assert missing.status_code == 404


def test_create_ticket_validation(client: TestClient):
    valid = client.post(
        "/api/tickets",
        json={
            "visitor_id": "visitor-123",
            "subject": "Need help with invoice",
            "message": "I cannot download my PDF receipt.",
        },
    )
    assert valid.status_code == 201
    body = valid.json()
    assert body["visitor_id"] == "visitor-123"
    assert body["subject"] == "Need help with invoice"
    assert "created_at" in body

    blank = client.post(
        "/api/tickets",
        json={
            "visitor_id": "   ",
            "subject": "Valid",
            "message": "Valid",
        },
    )
    assert blank.status_code == 422
