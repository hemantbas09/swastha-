import { useEffect, useState } from "react";
import { createReview, listReviews } from "../api";
import type { Coords, Hospital, HospitalWithDistance, Review } from "../types";

interface Props {
  hospital: HospitalWithDistance;
  origin: Coords;
}

function directionsUrl(origin: Coords, h: Hospital): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${h.latitude},${h.longitude}`;
}

export default function HospitalDetail({ hospital, origin }: Props) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Review form state.
  const [author, setAuthor] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Reviews are keyed by the (stable) OpenStreetMap hospital id.
  useEffect(() => {
    let active = true;
    setError(null);
    listReviews(hospital.id)
      .then((r) => active && setReviews(r))
      .catch((e) => active && setError(String(e)));
    return () => {
      active = false;
    };
  }, [hospital.id]);

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const review = await createReview(hospital.id, {
        author: author.trim() || "Anonymous",
        rating,
        comment: comment.trim(),
      });
      setReviews((prev) => [review, ...prev]);
      setAuthor("");
      setComment("");
      setRating(5);
    } catch (err) {
      setError(String(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-white">
      <div>
        {error && <p className="p-5 text-sm text-rose-600">{error}</p>}

        {(
          <div className="space-y-5 p-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-100">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Live data · OpenStreetMap
              </span>
              <h3 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                {hospital.name}
              </h3>
              {hospital.address && (
                <p className="mt-0.5 text-sm text-slate-500">{hospital.address}</p>
              )}
            </div>

            <div className="flex flex-wrap gap-2 text-sm">
              {hospital.phone && (
                <a
                  href={`tel:${hospital.phone}`}
                  className="rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 px-4 py-2 font-semibold text-white shadow-soft transition hover:brightness-105 active:scale-95"
                >
                  📞 Call
                </a>
              )}
              <a
                href={directionsUrl(origin, hospital)}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-brand-200 px-4 py-2 font-semibold text-brand transition hover:bg-brand-50 active:scale-95"
              >
                🧭 Directions
              </a>
              {hospital.website && (
                <a
                  href={hospital.website}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 active:scale-95"
                >
                  🌐 Website
                </a>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-2 text-sm">
              {[
                ["Type", hospital.type === "govt" ? "Government" : "Private"],
                ["Emergency", hospital.emergency ? "Yes" : "No"],
                ["Open 24/7", hospital.open_24_7 ? "Yes" : "No"],
                ["Phone", hospital.phone ?? "—"],
              ].map(([k, v]) => (
                <div
                  key={k}
                  className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2"
                >
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                    {k}
                  </dt>
                  <dd className="mt-0.5 font-medium text-slate-700">{v}</dd>
                </div>
              ))}
            </dl>

            {hospital.specialties.length > 0 && (
              <div>
                <h4 className="mb-1.5 text-sm font-semibold text-slate-700">
                  Specialties
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {hospital.specialties.map((s) => (
                    <span
                      key={s}
                      className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-brand-100"
                    >
                      {s.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <section>
              <h4 className="mb-2 text-sm font-semibold text-slate-700">
                Reviews ({reviews.length})
              </h4>
              <form
                onSubmit={submitReview}
                className="mb-3 space-y-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3"
              >
                <div className="flex gap-2">
                  <input
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="Your name"
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400"
                  />
                  <select
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-brand-400"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} ★
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share your experience…"
                  rows={2}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 px-4 py-2 text-sm font-semibold text-white shadow-soft transition hover:brightness-105 active:scale-95 disabled:opacity-50"
                >
                  {submitting ? "Posting…" : "Post review"}
                </button>
              </form>

              {reviews.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400">
                  No reviews yet. Be the first to share your experience.
                </p>
              )}
              <ul className="space-y-2">
                {reviews.map((r) => (
                  <li
                    key={r.id}
                    className="rounded-xl border border-slate-100 bg-white p-3 text-sm shadow-soft"
                  >
                    <div className="flex justify-between">
                      <span className="font-semibold text-slate-700">{r.author}</span>
                      <span className="text-amber-400">{"★".repeat(r.rating)}</span>
                    </div>
                    {r.comment && <p className="mt-0.5 text-slate-600">{r.comment}</p>}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
