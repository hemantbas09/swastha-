import { useEffect, useState } from "react";
import { findHospitals } from "./api";
import { useGeolocation } from "./hooks/useGeolocation";
import type { HospitalWithDistance } from "./types";
import HomeSearch from "./components/HomeSearch";
import AISearchBar, { type SearchInfo } from "./components/AISearchBar";
import HospitalCard from "./components/HospitalCard";
import RouteMap from "./components/RouteMap";
import HospitalDetail from "./components/HospitalDetail";

// Nepal ambulance / emergency number.
const EMERGENCY_NUMBER = "102";

export default function App() {
  const { coords, loading: locating, located, error: geoError, request } =
    useGeolocation();

  const [results, setResults] = useState<HospitalWithDistance[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchInfo, setSearchInfo] = useState<SearchInfo | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [selected, setSelected] = useState<HospitalWithDistance | null>(null);

  // Ask for the user's location once on first load.
  useEffect(() => {
    request();
  }, [request]);

  function goHome() {
    setSelected(null);
    setHasSearched(false);
    setSearchInfo(null);
    setResults([]);
    setError(null);
  }

  async function runSearch(query: string) {
    setLoading(true);
    setError(null);
    setSelected(null);
    setHasSearched(true);
    try {
      const res = await findHospitals(query, coords.lat, coords.lng);
      setResults(res.results);
      setSearchInfo({
        explanation: res.summary,
        tags: res.need ? [res.need] : [],
        source: res.source,
        rejected: !res.valid,
      });
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  const browseAll = () => runSearch("hospitals near me");

  const view = selected ? "detail" : hasSearched ? "results" : "home";

  return (
    <div className="app-bg flex h-screen flex-col">
      {/* Top bar */}
      <header className="sticky top-0 z-[700] flex items-center justify-between gap-3 border-b border-white/40 bg-white/70 px-4 py-3 backdrop-blur-xl">
        <button onClick={goHome} className="group flex items-center gap-2.5 text-left">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-lg shadow-glow">
            🏥
          </span>
          <span>
            <span className="block text-base font-bold leading-tight text-slate-800">
              Swastha
            </span>
            <span className="block text-[11px] leading-tight text-slate-500">
              {locating
                ? "Locating you…"
                : located
                  ? "Near your location"
                  : geoError
                    ? "Central Kathmandu"
                    : "Central Kathmandu"}
            </span>
          </span>
        </button>
        <div className="flex items-center gap-2">
          <button
            onClick={() => runSearch("nearest emergency hospital, urgent")}
            className="rounded-xl bg-gradient-to-br from-rose-500 to-emergency px-3.5 py-2 text-sm font-semibold text-white shadow-soft transition hover:brightness-105 active:scale-95"
          >
            🚨 Emergency
          </button>
          <a
            href={`tel:${EMERGENCY_NUMBER}`}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-soft transition hover:border-brand hover:text-brand active:scale-95"
          >
            📞 {EMERGENCY_NUMBER}
          </a>
        </div>
      </header>

      {/* HOME — centered input only */}
      {view === "home" && (
        <HomeSearch
          loading={loading}
          locating={locating}
          onSearch={(q) => runSearch(q)}
          onBrowseAll={browseAll}
        />
      )}

      {/* RESULTS — single ranked list from the selected agent */}
      {view === "results" && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="mx-auto w-full max-w-3xl">
            <AISearchBar
              loading={loading}
              info={searchInfo}
              onSearch={(q) => runSearch(q)}
              onClear={goHome}
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-3xl p-4">
              {loading && (
                <div className="flex flex-col items-center gap-3 py-16 text-sm text-slate-500">
                  <span className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-brand" />
                  Finding hospitals near you…
                </div>
              )}
              {error && !loading && (
                <p className="py-10 text-center text-sm text-red-600">{error}</p>
              )}
              {!loading && !error && results.length === 0 && (
                <div className="py-12 text-center text-sm text-slate-500">
                  {searchInfo?.rejected ? (
                    <>
                      <div className="mb-2 text-3xl">🏥</div>
                      I can only help you find hospitals. Try a specialty above,
                      or describe a symptom.
                    </>
                  ) : (
                    "No hospitals found. Try a different search or browse all."
                  )}
                </div>
              )}
              {!loading && results.length > 0 && (
                <>
                  <p className="mb-3 text-sm font-medium text-slate-500">
                    {results.length} hospital{results.length === 1 ? "" : "s"} found
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {results.map((h, i) => (
                      <div
                        key={h.id}
                        className="animate-fade-in"
                        style={{ animationDelay: `${Math.min(i * 40, 400)}ms` }}
                      >
                        <HospitalCard hospital={h} onSelect={() => setSelected(h)} />
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DETAIL — map with route + details */}
      {view === "detail" && selected && (
        <div className="flex min-h-0 flex-1 animate-fade-in flex-col md:flex-row">
          <div className="relative h-72 md:h-auto md:flex-1">
            <button
              onClick={() => setSelected(null)}
              className="absolute left-3 top-3 z-[600] rounded-xl bg-white/90 px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-card ring-1 ring-slate-200 backdrop-blur transition hover:bg-white active:scale-95"
            >
              ← Back
            </button>
            <RouteMap origin={coords} hospital={selected} />
          </div>
          <div className="w-full border-t border-slate-200 bg-white md:max-w-md md:border-l md:border-t-0 md:shadow-card">
            <HospitalDetail hospital={selected} origin={coords} />
          </div>
        </div>
      )}

      <footer className="border-t border-white/40 bg-white/60 px-4 py-2 text-center text-xs text-slate-500 backdrop-blur">
        ⚠️ For emergencies call{" "}
        <a href={`tel:${EMERGENCY_NUMBER}`} className="font-semibold text-emergency">
          {EMERGENCY_NUMBER}
        </a>{" "}
        (ambulance). Swastha provides information, not medical advice.
      </footer>
    </div>
  );
}
