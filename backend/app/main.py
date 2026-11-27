"""FastAPI application entrypoint and API routes."""

from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import Base, engine, get_db
from app.models import Article, Ticket
from app.schemas import ArticleOut, HealthOut, TicketCreate, TicketOut

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Ensure database tables exist on startup."""
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="HelpFirst API",
    version="0.1.0",
    description="Backend API for HelpFirst customer support.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", response_model=HealthOut, tags=["health"])
def health_check() -> HealthOut:
    """Return service health status."""
    return HealthOut(status="ok")


@app.get("/api/articles", response_model=list[ArticleOut], tags=["articles"])
def list_articles(
    q: str | None = Query(default=None, description="Optional search query"),
    db: Session = Depends(get_db),
) -> list[Article]:
    """List help articles, optionally filtered by a case-insensitive text query."""
    query = db.query(Article)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Article.title.ilike(term),
                Article.summary.ilike(term),
                Article.body.ilike(term),
                Article.category.ilike(term),
            )
        )
    return query.order_by(Article.id.asc()).all()


@app.get("/api/articles/{article_id}", response_model=ArticleOut, tags=["articles"])
def get_article(article_id: int, db: Session = Depends(get_db)) -> Article:
    """Fetch a single help article by ID."""
    article = db.query(Article).filter(Article.id == article_id).first()
    if article is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Article {article_id} not found.",
        )
    return article


@app.post(
    "/api/tickets",
    response_model=TicketOut,
    status_code=status.HTTP_201_CREATED,
    tags=["tickets"],
)
def create_ticket(payload: TicketCreate, db: Session = Depends(get_db)) -> Ticket:
    """Create a new customer support ticket."""
    ticket = Ticket(
        visitor_id=payload.visitor_id,
        subject=payload.subject,
        message=payload.message,
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)
    return ticket
