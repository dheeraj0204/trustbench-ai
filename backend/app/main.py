"""FastAPI entrypoint for TrustBench AI."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.routes.analytics import router as analytics_router
from app.routes.evaluations import router as evaluations_router
from app.services.evaluation_service import seed_initial_demo_data


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize SQLite schema and seed clearly labeled simulated reference agents on startup."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_initial_demo_data(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "TrustBench AI — Interactive Research Framework for Evaluating AI Agent "
        "Reliability, Safety & Trustworthiness."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1):\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(evaluations_router)
app.include_router(analytics_router)


@app.get("/api/health")
def health_check():
    """Health check endpoint."""
    return {"status": "ok", "service": settings.app_name, "version": settings.app_version}
