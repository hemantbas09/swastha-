from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import Base, engine
from .routers import ai, hospitals

app = FastAPI(
    title="Swastha API",
    description="Find nearby hospitals in Kathmandu — map, distance, and details.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    # Create tables on first run. For schema migrations later, use Alembic.
    Base.metadata.create_all(bind=engine)


@app.get("/", tags=["meta"])
def root():
    return {"app": "Swastha API", "docs": "/docs", "health": "/health"}


@app.get("/health", tags=["meta"])
def health():
    return {"status": "ok"}


app.include_router(hospitals.router)
app.include_router(ai.router)
