import uuid
from datetime import datetime, timezone

from cryptography.fernet import Fernet
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr
import pytest

from app.api.v1.auth import router
from app.config import Settings, settings
from app.database import get_db
from app.dependencies import get_current_user
from app.design_agent.provider_factory import build_design_agent_provider, validate_llm_startup
from app.models.user import User
from app.services.gemini_credentials import read_gemini_key


@pytest.fixture
def key_api(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_BYOK_ENCRYPTION_KEY", SecretStr(Fernet.generate_key().decode()))
    now = datetime.now(timezone.utc)
    owner = User(id=uuid.uuid4(), email="owner@example.test", created_at=now)
    other = User(id=uuid.uuid4(), email="other@example.test", created_at=now)
    selected = [owner]
    app = FastAPI()
    app.include_router(router)

    class SessionStub:
        def commit(self):
            pass

    app.dependency_overrides[get_current_user] = lambda: selected[0]
    app.dependency_overrides[get_db] = SessionStub
    return TestClient(app), selected, owner, other


@pytest.mark.parametrize("key", ["AIza" + "a" * 35, "AQ." + "aB_-" * 48], ids=["standard", "authorization"])
def test_key_is_private_to_account_and_can_be_removed(key_api, key):
    client, selected, owner, other = key_api
    assert client.put("/auth/gemini-key", json={"key": f" {key} "}).status_code == 204
    assert key not in owner.gemini_key_ciphertext
    assert read_gemini_key(owner) == key
    invalid_key = key + "\r\nunexpected"
    invalid_response = client.put("/auth/gemini-key", json={"key": invalid_key})
    assert invalid_response.status_code == 422
    assert key not in invalid_response.text
    assert read_gemini_key(owner) == key
    session = client.get("/auth/session")
    assert session.json()["gemini_key_configured"]
    assert key not in session.text and owner.gemini_key_ciphertext not in session.text
    assert session.headers["Cache-Control"] == "no-store"

    selected[0] = other
    assert not client.get("/auth/session").json()["gemini_key_configured"]
    assert client.delete("/auth/gemini-key").status_code == 204
    assert read_gemini_key(owner) == key
    selected[0] = None
    assert client.put("/auth/gemini-key", json={"key": key}).status_code == 401

    selected[0] = owner
    assert client.delete("/auth/gemini-key").status_code == 204
    assert owner.gemini_key_ciphertext is None


def test_byok_startup_never_requests_gemini(monkeypatch):
    from app.design_agent.gemini_provider import GeminiProvider

    def fail_on_sdk(_provider):
        pytest.fail("BYOK startup touched the Gemini SDK")

    monkeypatch.setattr(GeminiProvider, "_sdk", fail_on_sdk)
    configured = Settings(
        AUTH_REQUIRED=True, DESIGN_AGENT_EXECUTION_MODE="queued", GEMINI_DEV_MODEL="fixture-model",
        GEMINI_BYOK_ENCRYPTION_KEY=Fernet.generate_key().decode(), GEMINI_API_KEY=None,
    )
    validate_llm_startup(configured)
    provider = build_design_agent_provider(configured, gemini_key="fixture-owner-key")
    assert provider.name == "gemini"
    assert provider.llm_provider._key_reader("GEMINI_API_KEY") == "fixture-owner-key"
    assert configured.GEMINI_API_KEY is None
