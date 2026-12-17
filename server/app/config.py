"""All environment reads live here. LLM credentials are only needed for AI calls."""
import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv
from pydantic import BaseModel, ConfigDict, Field, Json, SecretStr, model_validator

from app.errors import AIUnavailable

SERVER_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(SERVER_ROOT / ".env")

_DEFAULT_ORIGINS = "http://localhost:8000,http://127.0.0.1:8000,http://localhost:5173"
_PRESETS = {
    "openai": (None, "gpt-4o"),
    "deepseek": ("https://api.deepseek.com", "deepseek-chat"),
    "anthropic": (None, "claude-sonnet-4-6"),
    "moonshot": ("https://api.moonshot.cn/v1", "moonshot-v1-8k"),
    "groq": ("https://api.groq.com/openai/v1", "llama-3.3-70b-versatile"),
    "openai_compatible": (None, "gpt-4o"),
}


def _env(name: str, default: str = "") -> str:
    return os.getenv(name, "").strip() or default


@dataclass(frozen=True)
class LLMSettings:
    provider: str
    api_key: str = field(repr=False)
    base_url: str | None = field(repr=False)
    model: str
    json_mode: bool


def load_llm_settings() -> LLMSettings:
    provider = _env("LLM_PROVIDER", "openai").lower()
    provider = "moonshot" if provider == "ms" else provider
    preset = _PRESETS.get("moonshot" if provider == "kimi" else provider)
    if preset is None:
        raise AIUnavailable("Unknown LLM_PROVIDER")
    default_url, default_model = preset
    key = _env("LLM_API_KEY") or _env(f"{provider.upper()}_API_KEY")
    if not key and provider in ("kimi", "moonshot"):
        key = _env("KIMI_API_KEY") or _env("MOONSHOT_API_KEY")
    if not key:
        raise AIUnavailable("Missing provider API key")
    base = _env("LLM_BASE_URL") or default_url
    if provider == "openai_compatible" and not base:
        raise AIUnavailable("Missing LLM_BASE_URL")
    return LLMSettings(
        provider=provider,
        api_key=key,
        base_url=base,
        model=_env("LLM_MODEL", default_model),
        json_mode=_env("LLM_JSON_RESPONSE_FORMAT", "1").lower() not in {"0", "false", "no", "off"},
    )


class Settings(BaseModel):
    model_config = ConfigDict(hide_input_in_errors=True)
    app_name: str
    app_slug: str
    api_version: str
    cors_origins: list[str]
    cors_origin_regex: str | None
    prompt_rewrite: str = Field(pattern=r"^[\w.-]+$")
    prompt_explain: str = Field(pattern=r"^[\w.-]+$")
    database_url: str = Field(min_length=1, repr=False)
    extension_key: SecretStr | None = None
    user_keys: Json[dict[str, SecretStr]] = Field(default_factory=dict, repr=False)
    ai_requests_per_minute: int = Field(default=60, ge=1, le=10000)
    ai_timeout: float = Field(default=12, gt=0, le=120)

    @model_validator(mode="after")
    def check_keys(self):
        if self.extension_key and self.user_keys:
            raise ValueError("Choose either OTTER_EXTENSION_KEY or OTTER_USER_KEYS")
        keys = [v.get_secret_value() for v in self.user_keys.values()]
        if self.extension_key:
            keys.append(self.extension_key.get_secret_value())
        if any(not user.strip() for user in self.user_keys):
            raise ValueError("Empty user name")
        if len(set(keys)) != len(keys) or any(
            not k or k != k.strip() or not k.isascii() or not k.isprintable() for k in keys
        ):
            raise ValueError("Extension keys must be distinct, non-empty ASCII strings")
        return self


def load_settings() -> Settings:
    origins = os.getenv("CORS_ORIGINS", _DEFAULT_ORIGINS).split(",")
    return Settings.model_validate({
        "app_name": _env("APP_NAME", "Otter"),
        "app_slug": _env("APP_SLUG", "otter").lower(),
        "api_version": _env("API_VERSION", "1"),
        "cors_origins": [origin.strip() for origin in origins if origin.strip()],
        "cors_origin_regex": _env("CORS_ALLOW_ORIGIN_REGEX") or None,
        "prompt_rewrite": _env("PROMPT_VERSION_REWRITE", "rewrite_v1"),
        "prompt_explain": _env("PROMPT_VERSION_EXPLAIN", "explain_v1"),
        "database_url": os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./copilot.db"),
        "extension_key": os.getenv("OTTER_EXTENSION_KEY") or None,
        "user_keys": os.getenv("OTTER_USER_KEYS", "{}"),
        "ai_requests_per_minute": os.getenv("OTTER_AI_RPM", "60"),
        "ai_timeout": os.getenv("OTTER_AI_TIMEOUT", "12"),
    })


settings = load_settings()
