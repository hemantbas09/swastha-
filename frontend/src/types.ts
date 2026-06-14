export interface Hospital {
  id: number;
  name: string;
  type: "govt" | "private" | string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string | null;
  emergency: boolean;
  open_24_7: boolean;
  has_icu: boolean;
  specialties: string[];
  services: string[];
  rating: number | null;
}

export interface HospitalWithDistance extends Hospital {
  distance_km: number;
  // Present on live OpenStreetMap results; absent on DB results.
  website?: string | null;
}

export interface Review {
  id: number;
  hospital_id: number;
  author: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface Filters {
  search: string;
  type: "" | "govt" | "private";
  emergency: boolean;
  specialty: string;
}

export interface Coords {
  lat: number;
  lng: number;
}

export interface AgentSearchResponse {
  answer: string;
  steps: string[];
  source: "ai-agent" | "agent-keywords";
  results: HospitalWithDistance[];
}

export interface FindResponse {
  valid: boolean;
  intent: "best" | "nearest" | "rejected";
  need: string | null;
  summary: string;
  source: "ai-agent" | "agent-keywords";
  results: HospitalWithDistance[];
}
