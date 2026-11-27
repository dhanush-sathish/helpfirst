"""Pydantic request and response schemas."""

from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator


class HealthOut(BaseModel):
    """Health check response."""

    status: str


class ArticleOut(BaseModel):
    """Serialized help article."""

    id: int
    title: str
    summary: str
    body: str
    category: str

    model_config = ConfigDict(from_attributes=True)


class TicketCreate(BaseModel):
    """Payload required to submit a support ticket."""

    visitor_id: str = Field(..., min_length=1, max_length=128)
    subject: str = Field(..., min_length=1, max_length=200)
    message: str = Field(..., min_length=1, max_length=5000)

    @field_validator("visitor_id", "subject", "message")
    @classmethod
    def must_not_be_blank(cls, value: str) -> str:
        """Strip whitespace and reject empty values."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field must not be empty or whitespace only.")
        return cleaned


class TicketOut(BaseModel):
    """Serialized support ticket."""

    id: int
    visitor_id: str
    subject: str
    message: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
