// Suggestion chips — examples of natural-language queries. Clicking one runs it
// as if typed; the agent figures out the intent (nearest / specialty / emergency).
const SUGGESTIONS = [
  "📍 Hospital near me",
  "🦷 Hospital for tooth",
  "🧠 Neuro hospital",
  "👁️ Eye specialist",
  "🤰 Maternity hospital",
  "🚨 Emergency hospital",
];

// Strip the leading emoji to get the plain query text.
const toQuery = (s: string) => s.replace(/^\S+\s/, "");

export default function ModeChips({
  onPick,
  size = "md",
}: {
  onPick: (query: string) => void;
  size?: "md" | "sm";
}) {
  const pad = size === "sm" ? "px-3 py-1 text-xs" : "px-3.5 py-1.5 text-sm";
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {SUGGESTIONS.map((s) => (
        <button
          key={s}
          onClick={() => onPick(toQuery(s))}
          className={`rounded-full bg-white font-medium text-slate-600 shadow-soft ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:text-brand hover:ring-brand-300 ${pad}`}
        >
          {s}
        </button>
      ))}
    </div>
  );
}
