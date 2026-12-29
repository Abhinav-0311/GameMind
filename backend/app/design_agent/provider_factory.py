from app.config import Settings, settings
from app.design_agent.llm_provider import NvidiaProvider
from app.design_agent.nvidia_provider import (
    NvidiaDesignAgentProvider,
    ResilientDesignAgentProvider,
)
from app.design_agent.provider import DesignAgentProvider, MockDesignAgentProvider


def effective_provider_name(app_settings: Settings = settings) -> str:
    if app_settings.GEMINI_BYOK_ENCRYPTION_KEY is not None:
        return "gemini"
    if app_settings.LLM_PROFILE == "test":
        return "mock"
    if app_settings.LLM_PROFILE in {"dev", "showcase"}:
        return "gemini"
    return (app_settings.DESIGN_AGENT_PROVIDER or app_settings.LLM_PROVIDER).strip().lower()


def build_design_agent_provider(
    app_settings: Settings = settings,
    *,
    gemini_key: str | None = None,
) -> DesignAgentProvider:
    """Build the configured provider without weakening the local default."""
    if app_settings.GEMINI_BYOK_ENCRYPTION_KEY is not None:
        from app.design_agent.gemini_provider import GeminiProvider, GeminiDesignAgentProvider
        run_settings = app_settings.model_copy(update={"LLM_PROFILE": "dev", "GEMINI_API_KEY": gemini_key})
        return GeminiDesignAgentProvider(llm_provider=GeminiProvider(run_settings))

    provider_name = effective_provider_name(app_settings)
    if provider_name == "mock":
        return MockDesignAgentProvider()
    if app_settings.LLM_PROFILE in {"dev", "showcase"}:
        from app.design_agent.gemini_provider import GeminiProvider, GeminiDesignAgentProvider
        primary = GeminiDesignAgentProvider(llm_provider=GeminiProvider(app_settings))
        return (ResilientDesignAgentProvider(primary=primary, fallback=MockDesignAgentProvider(),
                    disabled_nodes=app_settings.DESIGN_AGENT_FALLBACK_DISABLED_NODES)
                if app_settings.DESIGN_AGENT_FALLBACK_TO_MOCK else primary)

    if provider_name != "nvidia":
        raise ValueError(
            "LLM_PROVIDER/DESIGN_AGENT_PROVIDER must be either 'mock' or 'nvidia'."
        )

    primary = NvidiaDesignAgentProvider(
        llm_provider=NvidiaProvider(
            base_url=app_settings.NVIDIA_BASE_URL,
            timeout_seconds=app_settings.NVIDIA_TIMEOUT_SECONDS,
            repair_enabled=app_settings.NVIDIA_REPAIR_ENABLED,
            retry_backoff_seconds=app_settings.NVIDIA_RETRY_BACKOFF_SECONDS,
            key_reader=lambda name: getattr(app_settings, name, None),
        )
    )
    if not app_settings.DESIGN_AGENT_FALLBACK_TO_MOCK:
        return primary
    return ResilientDesignAgentProvider(
        primary=primary,
        fallback=MockDesignAgentProvider(),
    )


def validate_llm_startup(app_settings: Settings = settings) -> None:
    if app_settings.GEMINI_BYOK_ENCRYPTION_KEY is not None:
        if not app_settings.AUTH_REQUIRED or app_settings.DESIGN_AGENT_EXECUTION_MODE != "queued":
            raise RuntimeError("Gemini BYOK requires authenticated accounts and queued Design Agent jobs.")
        if app_settings.GEMINI_API_KEY:
            raise RuntimeError("Remove the server Gemini key before enabling Gemini BYOK.")
        from cryptography.fernet import Fernet
        try:
            Fernet(app_settings.GEMINI_BYOK_ENCRYPTION_KEY.get_secret_value().encode("ascii"))
        except ValueError:
            raise RuntimeError("Gemini BYOK needs a valid Fernet encryption key.") from None
        build_design_agent_provider(app_settings)
        return
    if app_settings.LLM_PROFILE in {"dev", "showcase"}:
        from app.design_agent.gemini_provider import GeminiProvider
        provider = GeminiProvider(app_settings)
        try:
            provider.validate_models()
        finally:
            provider.close()
