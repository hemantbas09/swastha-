import { useState } from "react";
import ModeChips from "./ModeChips";

interface Props {
  loading: boolean;
  locating: boolean;
  onSearch: (query: string) => void;
  onBrowseAll: () => void;
}

export default function HomeSearch({
  loading,
  locating,
  onSearch,
  onBrowseAll,
}: Props) {
  const [text, setText] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (text.trim()) onSearch(text.trim());
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl animate-fade-in text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-500" />
          Live data · Kathmandu
        </span>

        <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          Find a hospital{" "}
          <span className="bg-gradient-to-r from-brand-500 to-brand-700 bg-clip-text text-transparent">
            near you
          </span>
        </h1>
        <p className="mx-auto mt-3 max-w-md text-base text-slate-500">
          Describe what you need in plain words. Swastha's AI finds real
          hospitals around you and maps the route.
        </p>

        <form onSubmit={submit} className="mt-9">
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-card transition focus-within:border-brand-400 focus-within:shadow-glow">
            <span className="pl-3 text-slate-400">🔍</span>
            <input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. I need a neuro hospital near me"
              className="flex-1 bg-transparent px-1 py-2.5 text-base outline-none placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 px-6 py-2.5 font-semibold text-white shadow-soft transition hover:brightness-105 active:scale-95 disabled:opacity-50"
            >
              {loading ? "Searching…" : "Ask"}
            </button>
          </div>
        </form>

        <div className="mt-6">
          <ModeChips
            onPick={(q) => {
              setText(q);
              onSearch(q);
            }}
          />
        </div>

        <button
          onClick={onBrowseAll}
          disabled={loading}
          className="mt-7 text-sm font-semibold text-brand transition hover:text-brand-dark disabled:opacity-50"
        >
          or browse all hospitals near me →
        </button>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-slate-400">
          {locating ? (
            <>
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-400" />
              Detecting your location…
            </>
          ) : (
            "Tip: allow location access for accurate distances."
          )}
        </p>
      </div>
    </div>
  );
}
