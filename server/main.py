from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db.database import engine, init_db
from app.errors import register_handlers
from app.routes import explain, rewrite, words
from app.schemas import ErrorResponse, HealthResponse
from app.services.llm_client import LLMClient
from app.services.prompt_loader import warm_templates

APP_SERVICE = f"{settings.app_slug}-api"


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.ai_requests = {}
    app.state.llm = LLMClient()
    try:
        warm_templates()
        await init_db()
        yield
    finally:
        try:
            await app.state.llm.close()
        finally:
            await engine.dispose()


app = FastAPI(title=f"{settings.app_name} API", lifespan=lifespan)
register_handlers(app)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=settings.cors_origin_regex,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type", "Extension-Key", "Client-API-Version"],
    expose_headers=["X-Request-ID", "X-Next-Cursor", "Retry-After"],
)

api_v1 = APIRouter(responses={
    401: {"model": ErrorResponse},
    422: {"model": ErrorResponse},
    500: {"model": ErrorResponse},
})
api_v1.include_router(words.router, prefix="/words", tags=["words"])
ai_errors = {status: {"model": ErrorResponse} for status in (429, 502, 503, 504)}
api_v1.include_router(rewrite.router, prefix="/rewrite", tags=["rewrite"], responses=ai_errors)
api_v1.include_router(explain.router, prefix="/explain", tags=["explain"], responses=ai_errors)
app.include_router(api_v1, prefix="/api/v1")


@app.get("/health")
def health() -> HealthResponse:
    return HealthResponse(ok=True, api_version=settings.api_version, service=APP_SERVICE)
