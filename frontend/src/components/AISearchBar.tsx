import { useState } from "react";
import ModeChips from "./ModeChips";

export interface SearchInfo {
  explanation: string;
  tags: string[];
  steps?: string[];
  source: string;
  rejected?: boolean;
}

interface Props {
  loading: boolean;
  info: SearchInfo | null;
  onSearch: (query: string) => void;
  onClear: () => void;
}

const SOURCE_LABEL: Record<string, string> = {
  "ai-agents": "AI agents · live data",
  "agents-keywords": "live data",
};

export default function AISearchBar({ loading, info, onSearch, onClear }: Props) {
  const [text, setText] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (text.trim()) onSearch(text.trim());
  };

  return (
    <div className="p-4">
      <form onSubmit={submit} className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-soft transition focus-within:border-brand-400 focus-within:shadow-glow">
        <span className="pl-2.5 text-slate-400">🔍</span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask in plain words — e.g. a neuro hospital near me"
          className="flex-1 bg-transparent px-1 py-1.5 text-sm outline-none placeholder:text-slate-400"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 px-4 py-2 text-sm font-semibold text-white shadow-soft transition hover:brightness-105 active:scale-95 disabled:opacity-50"
        >
          {loading ? "…" : "Ask"}
        </button>
      </form>

      <div className="mt-3">
        <ModeChips
          size="sm"
          onPick={(q) => {
            setText(q);
            onSearch(q);
          }}
        />
      </div>

      {info?.rejected && (
        <div className="mt-2.5 animate-scale-in rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 shadow-soft">
          <span className="font-semibold">✋ Off-topic:</span> {info.explanation}
        </div>
      )}

      {info && !info.rejected && (
        <div className="mt-2.5 animate-scale-in rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50/80 to-white p-3 text-xs shadow-soft">
          <div className="flex items-start justify-between gap-2">
            <p className="leading-relaxed text-slate-700">
              <span className="font-semibold text-brand-700">✨ Understood:</span>{" "}
              {info.explanation}
            </p>
            <button
              onClick={() => {
                setText("");
                onClear();
              }}
              className="shrink-0 rounded-full px-2 py-0.5 text-slate-400 transition hover:bg-white hover:text-slate-700"
            >
              clear ✕
            </button>
          </div>

          {(info.tags.length > 0 || info.source) && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {info.tags.map((t) => (
                <span
                  key={t}
                  className="rounded-md bg-brand-100 px-2 py-0.5 font-medium text-brand-700"
                >
                  {t.replace(/_/g, " ")}
                </span>
              ))}
              <span className="rounded-md bg-white px-2 py-0.5 text-slate-400 ring-1 ring-slate-200">
                {SOURCE_LABEL[info.source] ?? info.source}
              </span>
            </div>
          )}

          {info.steps && info.steps.length > 0 && (
            <ul className="mt-2 space-y-1 border-t border-brand-100/70 pt-2 text-[11px] text-slate-500">
              {info.steps.map((s, i) => (
                <li key={i} className="flex gap-1.5">
                  <span>🔎</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
