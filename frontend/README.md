# Swastha — Frontend

React + Vite + TypeScript + Tailwind + Leaflet. Map UI for finding nearby
hospitals in Kathmandu.

## Setup

```bash
npm install
npm run dev
```

The dev server runs on http://localhost:5173 and proxies `/api/*` to the
FastAPI backend on http://localhost:8000 (start the backend first — see
`../backend/README.md`).

## Features

- 📍 Browser geolocation (falls back to central Kathmandu / Thamel)
- 🗺️ Leaflet + OpenStreetMap map with hospital pins (red = has ER)
- 📋 List sorted by distance (uses `/hospitals/nearby`)
- 🔍 Search + filters: type, specialty, emergency, 24/7, ICU
- 🏥 Detail panel: contact, call, Google Maps directions, reviews
- 🚨 Emergency mode toggle + one-tap ambulance call (102)

## Configuration

| Variable        | Purpose                                    |
| --------------- | ------------------------------------------ |
| `VITE_API_BASE` | Backend URL in production (see `.env.example`) |

## Build

```bash
npm run build   # type-check + production bundle into dist/
npm run preview
```

## Deploy (Vercel)

Set the project root to `frontend/`, build command `npm run build`, output
`dist`, and add `VITE_API_BASE` pointing at the deployed backend.
