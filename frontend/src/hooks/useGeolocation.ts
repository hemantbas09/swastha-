import { useCallback, useState } from "react";
import type { Coords } from "../types";

// Kathmandu (Thamel) — fallback when the user denies or has no geolocation.
export const DEFAULT_COORDS: Coords = { lat: 27.7154, lng: 85.3123 };

interface GeolocationState {
  coords: Coords;
  /** true while a location request is in flight */
  loading: boolean;
  /** true once we have the user's real (non-fallback) position */
  located: boolean;
  error: string | null;
  request: () => void;
}

export function useGeolocation(): GeolocationState {
  const [coords, setCoords] = useState<Coords>(DEFAULT_COORDS);
  const [loading, setLoading] = useState(false);
  const [located, setLocated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const request = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setError("Geolocation is not supported by this browser.");
      return;
    }
    setLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocated(true);
        setLoading(false);
      },
      (err) => {
        setError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied — showing central Kathmandu."
            : "Could not get your location — showing central Kathmandu.",
        );
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, []);

  return { coords, loading, located, error, request };
}
