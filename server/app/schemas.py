from typing import Annotated, Literal, get_args
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]
Context = Annotated[str, StringConstraints(max_length=16000)]
RewriteStyle = Literal["professional", "native", "casual", "twitter_tech"]
DEFAULT_STYLES = get_args(RewriteStyle)


class HealthResponse(BaseModel):
    ok: bool
    api_version: str
    service: str


class ErrorResponse(BaseModel):
    code: str
    detail: str
    request_id: str
    fields: list[str] | None = None


class RequestBody(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ExplainBody(RequestBody):
    text: Text
    sentence: Context | None = None


class ExplainResponse(BaseModel):
    explanation: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class RewriteRequest(RequestBody):
    text: Text
    styles: list[RewriteStyle] | None = Field(default=None, min_length=1, max_length=4)

    @field_validator("styles")
    @classmethod
    def unique_styles(cls, styles):
        if styles and len(set(styles)) != len(styles):
            raise ValueError("Duplicate styles")
        return styles


class RewriteResult(BaseModel):
    style: RewriteStyle
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class RewriteResponse(BaseModel):
    results: list[RewriteResult] = Field(min_length=1)


class WordCreate(RequestBody):
    # Old clients may send user_id. Only the authenticated owner is used.
    user_id: str | None = Field(default=None, max_length=128, exclude=True, deprecated=True)
    id: UUID | None = None
    word: Text
    sentence: Context | None = None
    context_sentence: Context | None = None
    explanation: Context | None = None
    translation: Context | None = None
    source_url: str | None = Field(default=None, max_length=8192)
    source_title: str | None = Field(default=None, max_length=2048)
    source_site: str | None = Field(default=None, max_length=512)


class WordUpdate(RequestBody):
    translation: Context | None


class WordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str | None
    word: str
    sentence: str | None
    context_sentence: str | None
    explanation: str | None
    translation: str | None
    source_url: str | None
    source_title: str | None
    source_site: str | None
    created_at: int | None

    @model_validator(mode="after")
    def default_context(self):
        if self.context_sentence is None:
            self.context_sentence = self.sentence
        return self
