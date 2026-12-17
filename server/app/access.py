"""Optional self-hosted access control and per-principal AI request limits."""
from collections import deque
from secrets import compare_digest
from time import monotonic
from typing import Annotated

from fastapi import Depends, Header, HTTPException, Request

from app.config import settings


async def current_user(extension_key: Annotated[str, Header()] = "") -> str | None:
    if not settings.extension_key and not settings.user_keys:
        return None
    if extension_key.isascii():
        if settings.extension_key and compare_digest(
            extension_key, settings.extension_key.get_secret_value()
        ):
            return None
        for user, key in settings.user_keys.items():
            if compare_digest(extension_key, key.get_secret_value()):
                return user
    raise HTTPException(401, "扩展密钥无效或未设置")


Owner = Annotated[str | None, Depends(current_user)]


def limit_ai(request: Request, owner: str | None) -> None:
    # One bucket per configured identity, or one shared bucket for local mode.
    now = monotonic()
    times = request.app.state.ai_requests.setdefault(owner, deque())
    while times and times[0] <= now - 60:
        times.popleft()
    if len(times) >= settings.ai_requests_per_minute:
        raise HTTPException(
            429, "请求过于频繁，请稍后再试",
            headers={"Retry-After": str(int(times[0] + 60 - now) + 1)},
        )
    times.append(now)
