from fastapi import APIRouter

from .. import ai, schemas

router = APIRouter(prefix="/ai", tags=["ai"])


@router.post("/find", response_model=schemas.FindResponse)
async def find(payload: schemas.AgentSearchRequest):
    """Guarded, auto-routing hospital search.

    The user types naturally ("hospital near me", "hospital for tooth", "dental").
    A triage guard validates and extracts intent; the system routes to the right
    result set (specialty / emergency / nearest) and a Finder agent summarizes.
    """
    r = await ai.smart_search(payload.query, payload.lat, payload.lng)
    return schemas.FindResponse(
        valid=r["valid"],
        intent=r["intent"],
        need=r["need"],
        summary=r["summary"],
        source=r["source"],
        results=[schemas.Hospital(**h) for h in r["results"]],
    )
