import { useEffect, useState } from "react";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import type { Coords, HospitalWithDistance } from "../types";

type LatLng = [number, number];

const userIcon = L.divIcon({
  className: "",
  html: `<div style="background:#2563eb;width:14px;height:14px;border-radius:50%;border:3px solid white;box-shadow:0 0 0 4px rgba(37,99,235,0.3)"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

const hospitalIcon = (emergency: boolean) =>
  L.divIcon({
    className: "",
    html: `<div style="background:${emergency ? "#dc2626" : "#0d9488"};width:20px;height:20px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid white;box-shadow:0 1px 4px rgba(0,0,0,0.4)"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 20],
    popupAnchor: [0, -20],
  });

// Fit the map to show both endpoints (and the route).
function FitBounds({ points }: { points: LatLng[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), { padding: [50, 50] });
    }
  }, [points, map]);
  return null;
}

interface RouteInfo {
  line: LatLng[];
  distanceKm: number;
  durationMin: number;
}

export default function RouteMap({
  origin,
  hospital,
}: {
  origin: Coords;
  hospital: HospitalWithDistance;
}) {
  const dest: LatLng = [hospital.latitude, hospital.longitude];
  const start: LatLng = [origin.lat, origin.lng];
  const [route, setRoute] = useState<RouteInfo | null>(null);

  useEffect(() => {
    let active = true;
    setRoute(null);
    // Free public OSRM demo server — driving route as GeoJSON.
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${hospital.longitude},${hospital.latitude}?overview=full&geometries=geojson`;
    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const r0 = data.routes?.[0];
        if (!r0) return;
        const line: LatLng[] = r0.geometry.coordinates.map(
          ([lng, lat]: [number, number]) => [lat, lng],
        );
        setRoute({
          line,
          distanceKm: r0.distance / 1000,
          durationMin: r0.duration / 60,
        });
      })
      .catch(() => {
        /* fall back to straight line below */
      });
    return () => {
      active = false;
    };
  }, [origin.lat, origin.lng, hospital.latitude, hospital.longitude]);

  const line = route?.line ?? [start, dest];

  return (
    <div className="relative h-full w-full">
      <MapContainer center={dest} zoom={14} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={line} />
        <Polyline
          positions={line}
          pathOptions={{ color: "#0d9488", weight: 5, opacity: 0.8 }}
        />
        <Marker position={start} icon={userIcon}>
          <Popup>You are here</Popup>
        </Marker>
        <Marker position={dest} icon={hospitalIcon(hospital.emergency)}>
          <Popup>{hospital.name}</Popup>
        </Marker>
      </MapContainer>

      {route && (
        <div className="absolute left-3 top-3 z-[500] rounded-lg bg-white/95 px-3 py-2 text-sm shadow ring-1 ring-slate-200">
          <span className="font-semibold text-brand">
            {route.distanceKm.toFixed(1)} km
          </span>{" "}
          <span className="text-slate-500">
            · ~{Math.round(route.durationMin)} min drive
          </span>
        </div>
      )}
    </div>
  );
}
