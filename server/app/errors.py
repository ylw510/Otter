"""Public errors carry a stable code and a server-generated trace ID."""
import logging
from time import perf_counter
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

logger = logging.getLogger("uvicorn.error")


class AIError(Exception):
    status = 502
    code = "invalid_model_response"
    message = "模型服务返回异常，请稍后重试"


class AIUnavailable(AIError):
    status = 503
    code = "model_unavailable"
    message = "模型服务配置不可用，请检查后端设置"


class AITimeout(AIError):
    status = 504
    code = "model_timeout"
    message = "模型响应超时，请稍后重试"


class ProviderRateLimit(AIError):
    status = 429
    code = "provider_rate_limit"
    message = "模型服务请求过多，请稍后重试"


_HTTP_CODES = {
    401: "unauthorized",
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    422: "invalid_request",
    429: "rate_limit",
}


def _error(request: Request, status: int, code: str, detail: str, **extra) -> JSONResponse:
    request.state.error_code = code
    return JSONResponse(
        {"code": code, "detail": detail, "request_id": request.state.request_id, **extra},
        status_code=status,
    )


def register_handlers(app: FastAPI) -> None:
    @app.middleware("http")
    async def trace_request(request: Request, call_next):
        request.state.request_id = uuid4().hex
        started = perf_counter()
        try:
            response = await call_next(request)
        except Exception as exc:
            # SDK and validation exceptions may contain the submitted text or credentials.
            request.state.cause = type(exc).__name__
            response = _error(request, 500, "internal_error", "服务器内部错误")

        response.headers["X-Request-ID"] = request.state.request_id
        if response.status_code >= 400:
            route = getattr(request.scope.get("route"), "path", "unmatched")
            logger.log(
                logging.ERROR if response.status_code >= 500 else logging.WARNING,
                "request_id=%s method=%s route=%s status=%d code=%s cause=%s duration_ms=%.1f",
                request.state.request_id, request.method, route, response.status_code,
                getattr(request.state, "error_code", "http_error"),
                getattr(request.state, "cause", "-"), (perf_counter() - started) * 1000,
            )
        return response

    @app.exception_handler(RequestValidationError)
    async def invalid_input(request: Request, exc: RequestValidationError):
        fields = sorted({
            str(err["loc"][1]) for err in exc.errors()
            if len(err["loc"]) > 1 and isinstance(err["loc"][1], str)
            and err["type"] != "extra_forbidden"
        })
        return _error(request, 422, "invalid_request", "请检查输入内容和长度", fields=fields)

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        code = _HTTP_CODES.get(exc.status_code, "http_error")
        response = _error(request, exc.status_code, code, exc.detail)
        response.headers.update(exc.headers or {})
        return response

    @app.exception_handler(AIError)
    async def ai_error(request: Request, exc: AIError):
        request.state.cause = type(exc.__cause__ or exc).__name__
        return _error(request, exc.status, exc.code, exc.message)
