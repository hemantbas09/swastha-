from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, osm, schemas
from ..database import get_db

router = APIRouter(prefix="/hospitals", tags=["hospitals"])


@router.get("/nearby", response_model=list[schemas.Hospital])
async def nearby_hospitals(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    radius_km: float = Query(12.0, gt=0, le=30),
    limit: int = Query(300, ge=1, le=500),
    type: str | None = Query(None, description="govt or private"),
    emergency: bool | None = None,
    specialty: str | None = Query(None, description="e.g. cardiology, maternity"),
    search: str | None = Query(None, description="match name or address"),
    db: Session = Depends(get_db),
):
    """Live, distance-sorted hospitals near a point (OpenStreetMap)."""
    try:
        hospitals = await osm.find_hospitals(
            lat,
            lng,
            radius_km=radius_km,
            emergency_only=bool(emergency),
            type_=type,
            specialty=specialty,
            search=search,
            limit=limit,
        )
    except Exception as exc:  # Overpass down / rate-limited
        raise HTTPException(status_code=502, detail=f"Live data unavailable: {exc}")
    return hospitals


@router.get("/{hospital_id}/reviews", response_model=list[schemas.Review])
def list_reviews(hospital_id: int, db: Session = Depends(get_db)):
    stmt = (
        select(models.Review)
        .where(models.Review.hospital_id == hospital_id)
        .order_by(models.Review.created_at.desc())
    )
    return list(db.scalars(stmt).all())


@router.post(
    "/{hospital_id}/reviews",
    response_model=schemas.Review,
    status_code=201,
)
def create_review(
    hospital_id: int,
    payload: schemas.ReviewCreate,
    db: Session = Depends(get_db),
):
    review = models.Review(hospital_id=hospital_id, **payload.model_dump())
    db.add(review)
    db.commit()
    db.refresh(review)
    return review
