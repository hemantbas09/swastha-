import type {
  FindResponse,
  Filters,
  HospitalWithDistance,
  Review,
} from "./types";

// In dev, "/api" is proxied to the FastAPI backend (see vite.config.ts).
// In production, set VITE_API_BASE to the deployed backend URL.
const BASE = import.meta.env.VITE_API_BASE ?? "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText}${detail ? `: ${detail}` : ""}`);
  }
  return res.json() as Promise<T>;
}

// Live, distance-sorted hospitals near a point (OpenStreetMap).
export function nearbyHospitals(
  lat: number,
  lng: number,
  filters: Filters,
  limit = 300,
  radiusKm = 12,
): Promise<HospitalWithDistance[]> {
  const params = new URLSearchParams();
  params.set("lat", String(lat));
  params.set("lng", String(lng));
  params.set("limit", String(limit));
  params.set("radius_km", String(radiusKm));
  if (filters.search) params.set("search", filters.search);
  if (filters.type) params.set("type", filters.type);
  if (filters.emergency) params.set("emergency", "true");
  if (filters.specialty) params.set("specialty", filters.specialty);
  return request<HospitalWithDistance[]>(`/hospitals/nearby?${params.toString()}`);
}

// Guarded, auto-routing search: the agent reads the natural-language query and
// decides whether to find by specialty, emergency, or just nearest.
export function findHospitals(
  query: string,
  lat: number,
  lng: number,
): Promise<FindResponse> {
  return request<FindResponse>(`/ai/find`, {
    method: "POST",
    body: JSON.stringify({ query, lat, lng }),
  });
}

export function listReviews(id: number): Promise<Review[]> {
  return request<Review[]>(`/hospitals/${id}/reviews`);
}

export function createReview(
  id: number,
  payload: { author: string; rating: number; comment: string },
): Promise<Review> {
  return request<Review>(`/hospitals/${id}/reviews`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
