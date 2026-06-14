# Swastha — Backend API

FastAPI backend for the Swastha hospital finder. Hospitals are pulled **live**
from OpenStreetMap (Overpass API) — there is no static hospital dataset. An
AI agent (Groq) can search them in natural language.

> **Disclaimer:** For emergencies, call the ambulance / emergency services
> directly (102). This app provides information, not medical advice.

## Stack

- **FastAPI** + **httpx**
- **OpenStreetMap / Overpass API** — live hospital & clinic data (see
  [`app/osm.py`](app/osm.py)), free, no key
- **Groq** (free, OpenAI-compatible) — agentic natural-language search with a
  `find_hospitals` tool (see [`app/ai.py`](app/ai.py)); falls back to a keyword
  matcher when no key is set
- **SQLite** — used only for user-submitted **reviews**, keyed by the OSM
  hospital id (no foreign key, no hospital table)
- Distance sorting via the **Haversine** formula ([`app/services.py`](app/services.py))

## Quick start

```bash
cd backend
../.venv/bin/pip install -r requirements.txt
../.venv/bin/uvicorn app.main:app --reload
```

Open http://localhost:8000/docs for interactive API docs. No seeding step —
data is fetched live per request.

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| GET | `/hospitals/nearby?lat=&lng=` | Live, nearest-first hospitals with `distance_km` |
| GET | `/hospitals/{id}/reviews` | Reviews for a hospital (by OSM id) |
| POST | `/hospitals/{id}/reviews` | Add a review |
| POST | `/ai/agent` | Agentic natural-language search (`{query, lat, lng}`) |

**Filters** on `/hospitals/nearby`: `type` (govt/private), `emergency`,
`specialty`, `search`, `radius_km`, `limit`.

### Examples

```bash
# Nearest emergency hospitals to Thamel
curl "http://localhost:8000/hospitals/nearby?lat=27.7152&lng=85.3123&emergency=true&limit=5"

# Agentic search
curl -X POST http://localhost:8000/ai/agent -H 'Content-Type: application/json' \
  -d '{"query":"I need a neuro hospital near me","lat":27.7154,"lng":85.3123}'
```

## Enabling the AI agent

Without a key the agent still works (deterministic keyword → single live OSM
query). For the full tool-calling loop, add a free Groq key:

```bash
echo 'GROQ_API_KEY=gsk_your_key_here' >> .env   # from https://console.groq.com
```
