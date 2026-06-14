# 🏥 Swastha — AI Hospital Finder for Kathmandu

Swastha ("स्वास्थ्य" = *health*) helps people in the Kathmandu Valley find the
right hospital, fast. Type what you need in plain words — *"hospital for tooth"*,
*"neuro hospital"*, *"emergency near me"* — and an AI agent finds **real, live
hospitals** around you, shows them as cards, and draws a driving route to the one
you pick.

> ⚠️ **Disclaimer:** Swastha provides information, not medical advice. For
> emergencies, call the ambulance (**102**) directly.

---

## ✨ Key features

- 🗣️ **Natural-language search** — just describe what you need; no forms or filters.
- 🧠 **AI agents** — a guard validates your request, then a finder agent routes it.
- 🎯 **Best vs. Nearest, automatically** — say "near me" and it ranks by distance;
  otherwise it ranks by hospital capability (best for the case).
- 🩺 **Specialty understanding** — "tooth" → dental, "heart" → cardiology, etc.
- 🌍 **100% live data** — hospitals come from OpenStreetMap in real time; there is
  no static, out-of-date hospital list.
- 🗺️ **Map with real route** — pick a hospital and see the driving route, distance,
  and ETA from your location.
- 📞 **One-tap actions** — call, get Google Maps directions, open the website.
- ⭐ **Reviews** — community reviews per hospital.
- 🚨 **Emergency mode** — one tap finds the nearest hospitals with an ER.
- 🛡️ **On-topic guard** — politely declines anything that isn't a hospital search
  (jokes, essays, code, etc.).

---

## 🧭 How it works (the agent flow)

```
 user types "hospital for tooth near me"
              │
              ▼
   ┌──────────────────────┐
   │  Agent 0: Triage Guard │  validates + extracts intent (specialty/emergency)
   └──────────┬───────────┘  rejects off-topic ("write an essay about neuro")
              │ valid
              ▼
   ┌──────────────────────┐   one live OpenStreetMap fetch (Overpass API)
   │   Router (in code)     │   • specialty named → that specialty's hospitals
   └──────────┬───────────┘   • emergency → ER hospitals
              │               • else → all hospitals
              ▼
   ┌──────────────────────┐   • "near me" / "nearby" → rank by DISTANCE
   │   Ranking              │   • otherwise → rank by CAPABILITY (best)
   └──────────┬───────────┘
              ▼
   ┌──────────────────────┐
   │ Agent 1: Finder Agent  │  writes the one-line summary above results
   └──────────┬───────────┘
              ▼
        cards → pick one → map + driving route (OSRM)
```

**Agents** (in [`backend/app/ai.py`](backend/app/ai.py)) each use a structured
prompt — *Role / Context / Task / Constraints (what NOT to do) / Output*. When a
Groq API key is configured they run on an LLM; without one they fall back to a
robust keyword/heuristic implementation, so the app always works.

---

## 🏗️ Architecture

```
┌────────────────────┐     REST/JSON      ┌────────────────────┐
│   React + Vite     │  ───────────────▶  │      FastAPI       │
│  Leaflet map UI    │  ◀───────────────  │      backend       │
│  (TypeScript)      │                    └─────────┬──────────┘
└─────────┬──────────┘                              │
          │ browser geolocation          ┌──────────┼───────────────┐
          │ OSRM routing (driving line)  ▼          ▼               ▼
          ▼                         OpenStreetMap   Groq API     SQLite
   Google Maps (directions)         Overpass API    (AI agents)  (reviews only)
                                    (live hospitals)
```

- **Hospitals** are fetched live from the **OpenStreetMap Overpass API** per
  request (cached briefly in memory) — never stored.
- **SQLite** stores only **user reviews**, keyed by the stable OSM hospital id.
- **Groq** (free, OpenAI-compatible) powers the AI agents when a key is set.
- **OSRM** public server returns the driving route shown on the map.

---

## 🧰 Tech stack

| Layer        | Technology |
|--------------|------------|
| Frontend     | React 18, Vite 4, TypeScript, Tailwind CSS, Leaflet + react-leaflet |
| Backend      | FastAPI, Pydantic v2, SQLAlchemy 2, httpx |
| Hospital data| OpenStreetMap (Overpass API) — free, no key |
| Routing      | OSRM public demo server — free, no key |
| AI           | Groq (Llama, OpenAI-compatible) — free tier, optional |
| Database     | SQLite (reviews only); swappable to Postgres |
| Maps/tiles   | OpenStreetMap tiles |

---

## 🚀 Getting started

**Prerequisites:** Python 3.11+ and Node 16+ (a virtualenv at `.venv/` is used by
the backend).

### 1. Backend (port 8000)

```bash
cd backend
../.venv/bin/pip install -r requirements.txt
../.venv/bin/uvicorn app.main:app --reload
```

API docs: http://localhost:8000/docs · No seeding step — data is live.

### 2. Frontend (port 5173)

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. The dev server proxies `/api/*` to the backend.
Allow location access for accurate distances (falls back to central Kathmandu).

### 3. (Optional) Enable the AI agents

Without a key, the agents use deterministic fallbacks. For the full LLM behavior,
get a free key at https://console.groq.com and add it:

```bash
echo 'GROQ_API_KEY=gsk_your_key_here' >> backend/.env
```

---

## 🔌 API

| Method | Path | Description |
|--------|------|-------------|
| GET  | `/health` | Health check |
| GET  | `/hospitals/nearby?lat=&lng=` | Live, distance-sorted hospitals (filters: `type`, `emergency`, `specialty`, `search`, `radius_km`, `limit`) |
| GET  | `/hospitals/{id}/reviews` | Reviews for a hospital (by OSM id) |
| POST | `/hospitals/{id}/reviews` | Add a review |
| POST | `/ai/find` | Guarded, auto-routing search: `{ query, lat, lng }` → `{ valid, intent, need, summary, results }` |

**Example**

```bash
curl -X POST http://localhost:8000/ai/find \
  -H 'Content-Type: application/json' \
  -d '{"query":"dental hospital near me","lat":27.7154,"lng":85.3123}'
```

---

## 📁 Project structure

```
swastha/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI app + CORS
│   │   ├── config.py        # settings (DB url, CORS, Groq key)
│   │   ├── osm.py           # live hospital fetch (Overpass) + cache
│   │   ├── ai.py            # agents: guard, finder, routing, ranking
│   │   ├── routers/
│   │   │   ├── hospitals.py # /hospitals/nearby + reviews
│   │   │   └── ai.py        # /ai/find
│   │   ├── models.py        # Review model (SQLite)
│   │   ├── schemas.py       # Pydantic request/response models
│   │   ├── services.py      # haversine distance
│   │   └── database.py      # SQLAlchemy session
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    └── src/
        ├── App.tsx                 # views: home → results → detail
        ├── api.ts                  # backend client
        ├── types.ts                # shared types
        ├── hooks/useGeolocation.ts # browser geolocation
        └── components/
            ├── HomeSearch.tsx      # centered input (ChatGPT-style)
            ├── ModeChips.tsx       # suggestion chips
            ├── AISearchBar.tsx     # results-page search + summary
            ├── HospitalCard.tsx    # result card
            ├── HospitalDetail.tsx  # details + reviews panel
            └── RouteMap.tsx        # Leaflet map + driving route
```

---

## ⚠️ Notes & limitations

- **Live data quality:** OpenStreetMap is community-maintained, so some hospitals
  lack a phone, specialty, or operator tag, and a few non-hospitals may be
  mistagged (a conservative blocklist filters the obvious ones).
- **"Best" ranking** is a heuristic from available OSM signals (specialty, ER,
  ICU, size cues) — it is **not** a clinical quality rating.
- **Public APIs** (Overpass, OSRM) are rate-limited demo servers — fine for a
  portfolio/demo, but use hosted/keyed services for production traffic.
- **Not medical advice.** The AI only routes you to a *type* of hospital; it
  never diagnoses. In an emergency, call **102**.

---

## 📦 Deployment (suggested)

- **Frontend** → Vercel (root `frontend/`, build `npm run build`, output `dist`,
  set `VITE_API_BASE` to the backend URL).
- **Backend** → Render / Fly / Railway. Set `GROQ_API_KEY` and `CORS_ORIGINS`;
  swap `DATABASE_URL` to managed Postgres for persistent reviews.
