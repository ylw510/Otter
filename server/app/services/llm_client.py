"""One reusable SDK client per application lifetime, initialized on first use."""
import asyncio
from typing import Any

import anthropic
import openai

from app.config import LLMSettings, load_llm_settings, settings
from app.errors import AIError, AITimeout, AIUnavailable, ProviderRateLimit


class LLMClient:
    def __init__(self):
        self._client: openai.AsyncOpenAI | anthropic.AsyncAnthropic | None = None
        self._config: LLMSettings | None = None

    def _connect(self, config: LLMSettings):
        sdk = anthropic if config.provider == "anthropic" else openai
        options: dict[str, Any] = {
            "api_key": config.api_key,
            "timeout": sdk.Timeout(settings.ai_timeout, connect=min(3, settings.ai_timeout)),
            "max_retries": 0,
        }
        if config.base_url:
            options["base_url"] = config.base_url
        if config.provider == "anthropic":
            return anthropic.AsyncAnthropic(**options)
        return openai.AsyncOpenAI(**options)

    async def close(self) -> None:
        if self._client is not None:
            await self._client.close()
            self._client = None
            self._config = None

    async def complete(self, prompt: str, *, temperature: float, json_mode: bool) -> str:
        try:
            async with asyncio.timeout(settings.ai_timeout):
                if self._client is None:
                    self._config = load_llm_settings()
                    self._client = self._connect(self._config)
                assert self._config is not None
                model = self._config.model
                if isinstance(self._client, anthropic.AsyncAnthropic):
                    # Anthropic SDK 2.x no longer accepts temperature.
                    response = await self._client.messages.create(
                        model=model,
                        messages=[{"role": "user", "content": prompt}],
                        max_tokens=4096 if json_mode else 512,
                    )
                    if response.stop_reason in ("max_tokens", "refusal"):
                        raise AIError()
                    return "\n".join(
                        block.text for block in response.content if block.type == "text"
                    ).strip()

                extra = {}
                if json_mode and self._config.json_mode:
                    extra["response_format"] = {"type": "json_object"}
                completion = await self._client.chat.completions.create(
                    model=model,
                    messages=[{"role": "user", "content": prompt}],
                    temperature=temperature,
                    **extra,
                )
                if not completion.choices:
                    raise AIError()
                choice = completion.choices[0]
                if choice.finish_reason in ("length", "content_filter") or not choice.message:
                    raise AIError()
                content = choice.message.content
                if not isinstance(content, str):
                    raise AIError()
                return content.strip()
        except (TimeoutError, openai.APITimeoutError, anthropic.APITimeoutError) as exc:
            raise AITimeout() from exc
        except (openai.RateLimitError, anthropic.RateLimitError) as exc:
            raise ProviderRateLimit() from exc
        except (openai.AuthenticationError, anthropic.AuthenticationError) as exc:
            raise AIUnavailable() from exc
        except (openai.APIError, anthropic.APIError) as exc:
            raise AIError() from exc
