"""Live hospital discovery via OpenStreetMap's Overpass API (free, no key).

This is the single source of hospital data for the app — both browsing and the
AI agent call it. Results are normalized into the shape the rest of the app
uses. A short in-memory cache shields Overpass from rapid duplicate requests
(the UI naturally fires a few on load), since the public endpoint rate-limits.
"""

import asyncio
import time

import httpx

from .services import haversine_km

OVERPASS_URL = "https://overpass-api.de/api/interpreter"

# Overpass rejects requests without a descriptive User-Agent (HTTP 406).
_HEADERS = {"User-Agent": "Swastha/0.1 (hospital finder; contact: dev@swastha.app)"}

# Cache raw Overpass element lists keyed by (rounded lat, lng, radius). Filtering
# happens after the fetch, so one fetch serves many filtered queries.
_CACHE: dict[tuple, tuple[float, list]] = {}
_CACHE_TTL = 300  # seconds


async def _fetch_elements(lat: float, lng: float, radius_m: int) -> list:
    # Round the key so near-identical coordinates share a cache entry.
    key = (round(lat, 3), round(lng, 3), radius_m)
    cached = _CACHE.get(key)
    if cached and time.monotonic() - cached[0] < _CACHE_TTL:
        return cached[1]

    # `nwr` = nodes + ways + relations. We match actual hospitals (both the
    # classic `amenity=hospital` and the newer `healthcare=hospital` tagging),
    # NOT every clinic/pharmacy/lab — those flood the results with noise.
    query = f"""
    [out:json][timeout:50];
    (
      nwr["amenity"="hospital"](around:{radius_m},{lat},{lng});
      nwr["healthcare"="hospital"](around:{radius_m},{lat},{lng});
    );
    out center tags;
    """
    last_exc: Exception | None = None
    async with httpx.AsyncClient(timeout=30, headers=_HEADERS) as client:
        for attempt in range(2):  # one retry on transient failure / rate limit
            try:
                resp = await client.post(OVERPASS_URL, data={"data": query})
                resp.raise_for_status()
                elements = resp.json().get("elements", [])
                _CACHE[key] = (time.monotonic(), elements)
                return elements
            except Exception as exc:
                last_exc = exc
                if attempt == 0:
                    await asyncio.sleep(1.5)
    # Both attempts failed — serve a stale cache entry if we have one.
    if cached:
        return cached[1]
    raise last_exc  # type: ignore[misc]


def _first(tags: dict, *keys: str) -> str | None:
    for k in keys:
        if tags.get(k):
            return tags[k]
    return None


def _address(tags: dict) -> str:
    parts = [
        tags.get("addr:street"),
        tags.get("addr:suburb") or tags.get("addr:neighbourhood"),
        tags.get("addr:city"),
    ]
    return ", ".join(p for p in parts if p)


def _specialties(tags: dict) -> list[str]:
    raw = tags.get("healthcare:speciality") or tags.get("speciality") or ""
    return [s.strip().replace(" ", "_") for s in raw.split(";") if s.strip()]


# Words that mark an OSM feature mistagged as a hospital — beauty parlours,
# diagnostic labs, pharmacies, etc. Conservative on purpose so we don't hide
# real hospitals (e.g. "Dental Hospital" stays).
_NOT_A_HOSPITAL = (
    "beauty",
    "parlour",
    "parlor",
    "salon",
    "spa ",
    "optical",
    "x-ray",
    "x ray",
    "radiolog",
    "imaging",
    "patholog",
    "diagnostic",
    "pharmac",
    "medical hall",
    "medico",
)


def _normalize(el: dict, lat: float, lng: float) -> dict | None:
    tags = el.get("tags", {})
    name = _first(tags, "name:en", "name", "name:ne")
    if not name:
        return None
    low_name = name.lower()
    if any(w in low_name for w in _NOT_A_HOSPITAL):
        return None
    # Nodes have lat/lon; ways/relations have a computed center.
    elat = el.get("lat") or el.get("center", {}).get("lat")
    elng = el.get("lon") or el.get("center", {}).get("lon")
    if elat is None or elng is None:
        return None

    is_private = (tags.get("operator:type") or "").lower() in {"private", "ngo"}
    return {
        "id": -int(el["id"]),  # negative => "live / not in our DB"
        "name": name,
        "type": "private" if is_private else "govt",
        "address": _address(tags),
        "latitude": float(elat),
        "longitude": float(elng),
        "phone": _first(tags, "phone", "contact:phone"),
        "emergency": tags.get("emergency") == "yes",
        "open_24_7": tags.get("opening_hours") == "24/7",
        "has_icu": False,
        "specialties": _specialties(tags),
        "services": [],
        "rating": None,
        "website": _first(tags, "website", "contact:website"),
        "distance_km": round(haversine_km(lat, lng, float(elat), float(elng)), 2),
    }


async def find_hospitals(
    lat: float,
    lng: float,
    radius_km: float = 10.0,
    keyword: str | None = None,
    emergency_only: bool = False,
    type_: str | None = None,
    specialty: str | None = None,
    search: str | None = None,
    limit: int = 100,
) -> list[dict]:
    """Query Overpass for hospitals/clinics near a point, nearest-first.

    All filters are optional and combined (AND). This is the single live data
    source for the whole app — both browsing and the AI agent use it.
    """
    radius_m = int(max(0.5, min(radius_km, 30)) * 1000)
    elements = await _fetch_elements(lat, lng, radius_m)

    hospitals = [h for el in elements if (h := _normalize(el, lat, lng))]

    if emergency_only:
        hospitals = [h for h in hospitals if h["emergency"]]
    if keyword:
        kw = keyword.lower()
        hospitals = [
            h
            for h in hospitals
            if kw in h["name"].lower()
            or any(kw in s.lower() for s in h["specialties"])
        ]
    if type_:
        hospitals = [h for h in hospitals if h["type"] == type_]
    if specialty:
        sp = specialty.lower()
        hospitals = [
            h for h in hospitals if any(sp in s.lower() for s in h["specialties"])
        ]
    if search:
        q = search.lower()
        hospitals = [
            h
            for h in hospitals
            if q in h["name"].lower() or q in h["address"].lower()
        ]

    hospitals.sort(key=lambda h: h["distance_km"])
    return hospitals[:limit]
