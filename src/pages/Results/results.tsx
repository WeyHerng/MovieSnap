// src/pages/Results/results.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { saveToHistory, type HistoryItem } from "../../utils/historystore";
import "./results.css";

interface GeminiResult {
  uploadId: string;
  savedFilename: string;
  titles: string[];
  count: number;
}

type PosterInfo = {
  id: number | null;
  posterUrl: string | null;
  mediaType: "movie" | "tv";
  releaseDate?: string | null;
};

type ExpandedDetails = {
  id: number;
  media_type: "movie" | "tv";
  title: string;
  year: string;

  poster_path: string | null;

  vote_average: number;
  vote_count: number;

  overview: string;
  genres: { id: number; name: string }[];

  runtimeText: string;

  cast: {
    id: number;
    name: string;
    character?: string;
    profile_path?: string | null;
  }[];

  similar: {
    id: number;
    media_type: "movie" | "tv";
    title: string;
    poster_path: string | null;
    vote_average: number;
    vote_count: number;
    year?: string;
  }[];
};

const BACKEND_BASE = "http://localhost:8000";
const TMDB_IMG = "https://image.tmdb.org/t/p/w342";
const TMDB_PROFILE = "https://image.tmdb.org/t/p/w185";

function minutesToRuntime(m?: number) {
  if (!m || m <= 0) return "—";
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return h > 0 ? `${h}h ${mm}m` : `${mm}m`;
}

export default function Results() {
  const navigate = useNavigate();
  const location = useLocation();

  const historyItem = (location.state as any)?.historyItem as HistoryItem | undefined;
  const fromHistory = !!historyItem;

  const [result, setResult] = useState<GeminiResult | null>(null);

  // Posters state (title -> poster info)
  const [posters, setPosters] = useState<Record<string, PosterInfo>>({});
  const [postersLoading, setPostersLoading] = useState(false);

  // Expanded modal state
  const [selectedTitle, setSelectedTitle] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ExpandedDetails | null>(null);
  const [expandedLoading, setExpandedLoading] = useState(false);
  const [expandedError, setExpandedError] = useState<string | null>(null);

  const expandedCache = useMemo(() => new Map<string, ExpandedDetails>(), []);
  const lastSavedUploadIdRef = useRef<string | null>(null);

  const uploadedImageUrl = useMemo(() => {
    return localStorage.getItem("uploadedImageUrl") || "";
  }, []);

  // Load result either from History navigation OR latestResult localStorage
  useEffect(() => {
    if (historyItem) {
      const parsed: GeminiResult = {
        uploadId: historyItem.uploadId,
        savedFilename: historyItem.savedFilename,
        titles: historyItem.titles,
        count: historyItem.count,
      };
      setResult(parsed);
      return;
    }

    const stored = localStorage.getItem("latestResult");
    if (stored) {
      try {
        const parsed: GeminiResult = JSON.parse(stored);
        setResult(parsed);
      } catch (e) {
        console.error("Failed to parse stored result:", e);
      }
    }
  }, [historyItem]);

  // Save to History (only when not viewing a History item)
  useEffect(() => {
    if (!result) return;
    if (fromHistory) return;

    if (lastSavedUploadIdRef.current === result.uploadId) return;

    saveToHistory({
      uploadId: result.uploadId,
      savedFilename: result.savedFilename,
      titles: result.titles,
      count: result.count,
    });

    lastSavedUploadIdRef.current = result.uploadId;
  }, [result, fromHistory]);

  // ✅ Lock background scroll when modal open
  useEffect(() => {
    if (selectedTitle) document.body.classList.add("modalOpen");
    else document.body.classList.remove("modalOpen");

    return () => document.body.classList.remove("modalOpen");
  }, [selectedTitle]);

  // ESC to close expanded modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedTitle(null);
        setExpanded(null);
        setExpandedError(null);
        setExpandedLoading(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Fetch posters for each extracted title (sequentially to avoid rate spikes)
  useEffect(() => {
    if (!result || !result.titles || result.titles.length === 0) return;

    const titles = result.titles;
    let cancelled = false;

    async function fetchPosters() {
      setPostersLoading(true);

      try {
        for (const title of titles) {
          if (cancelled) return;

          // skip if already fetched
          if (posters[title]) continue;

          try {
            const res = await fetch(
              `${BACKEND_BASE}/tmdb/search?q=${encodeURIComponent(title)}`
            );
            if (!res.ok) continue;

            const data = await res.json();
            const top: any = (data.results || [])[0];

            const posterUrl = top?.poster_path ? `${TMDB_IMG}${top.poster_path}` : null;

            const info: PosterInfo = {
              id: top?.id ?? null,
              posterUrl,
              mediaType: top?.media_type || "movie",
              releaseDate: top?.release_date || null,
            };

            if (!cancelled) {
              setPosters((prev) => ({ ...prev, [title]: info }));
            }
          } catch {
            // ignore per-title errors
          }
        }
      } finally {
        if (!cancelled) setPostersLoading(false);
      }
    }

    fetchPosters();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  async function fetchExpandedDetails(type: "movie" | "tv", id: number) {
    const key = `${type}-${id}`;
    const cached = expandedCache.get(key);
    if (cached) return cached;

    const [detailsRes, creditsRes, similarRes] = await Promise.all([
      fetch(`${BACKEND_BASE}/tmdb/details?type=${type}&id=${id}`),
      fetch(`${BACKEND_BASE}/tmdb/credits?type=${type}&id=${id}`),
      fetch(`${BACKEND_BASE}/tmdb/similar?type=${type}&id=${id}`),
    ]);

    if (!detailsRes.ok) throw new Error(await detailsRes.text());
    if (!creditsRes.ok) throw new Error(await creditsRes.text());
    if (!similarRes.ok) throw new Error(await similarRes.text());

    const details = await detailsRes.json();
    const credits = await creditsRes.json();
    const similar = await similarRes.json();

    const title = type === "movie" ? details.title : details.name;
    const date = type === "movie" ? details.release_date : details.first_air_date;
    const year = date ? String(date).split("-")[0] : "N/A";

    const runtimeText =
      type === "movie"
        ? minutesToRuntime(details.runtime)
        : `${details.number_of_seasons ?? "—"} seasons`;

    const topCast = (credits.cast || []).slice(0, 6).map((c: any) => ({
      id: c.id,
      name: c.name,
      character: c.character,
      profile_path: c.profile_path ?? null,
    }));

    const similarMapped = (similar.results || [])
      .slice(0, 12)
      .map((s: any) => {
        const stitle = type === "movie" ? s.title : s.name;
        const sdate = type === "movie" ? s.release_date : s.first_air_date;
        const syear = sdate ? String(sdate).split("-")[0] : undefined;
        return {
          id: s.id,
          media_type: type,
          title: stitle,
          poster_path: s.poster_path ?? null,
          vote_average: s.vote_average ?? 0,
          vote_count: s.vote_count ?? 0,
          year: syear,
        };
      });

    const merged: ExpandedDetails = {
      id,
      media_type: type,
      title: title || "Unknown",
      year,

      poster_path: details.poster_path ?? null, // ✅ added (Fix 1)

      overview: details.overview || "No overview available.",
      vote_average: details.vote_average ?? 0,
      vote_count: details.vote_count ?? 0,
      genres: details.genres || [],
      runtimeText,
      cast: topCast,
      similar: similarMapped,
    };

    expandedCache.set(key, merged);
    return merged;
  }

  async function openDetailsForTitle(t: string) {
    setSelectedTitle(t);
    setExpanded(null);
    setExpandedError(null);

    const info = posters[t];
    if (!info?.id) {
      setExpandedError("No TMDB match found for this title.");
      return;
    }

    setExpandedLoading(true);
    try {
      const data = await fetchExpandedDetails(info.mediaType, info.id);
      setExpanded(data);
    } catch (e: any) {
      setExpandedError(e?.message || "Failed to load details.");
    } finally {
      setExpandedLoading(false);
    }
  }

  if (!result) {
    return (
      <div className="resultsPage">
        <div className="resultsEmpty">
          <h2>No results found</h2>
          <p>Upload an image to get started!</p>
          <button className="backButton" onClick={() => navigate("/")}>
            Go to Upload
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="resultsPage">
      <div className="resultsContainer">
        <h1 className="resultsTitle">Extracted Titles</h1>

        {uploadedImageUrl ? (
          <div style={{ marginBottom: 16 }}>
            <div style={{ opacity: 0.8, fontSize: 14, marginBottom: 8 }}>
              Uploaded image
            </div>
            <img
              src={uploadedImageUrl}
              alt="Uploaded"
              style={{
                width: "100%",
                maxWidth: 560,
                borderRadius: 14,
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            />
          </div>
        ) : null}

        <div className="resultsCard">
          <div className="extractedCount">
            {result.count} titles extracted
            {postersLoading ? (
              <span style={{ opacity: 0.7, marginLeft: 10, fontWeight: 600 }}>
                (loading posters…)
              </span>
            ) : null}
          </div>

          <div style={{ marginBottom: 32 }}>
            <h3 style={{ margin: "0 0 12px" }}>
              Posters shown automatically — click a card to open details
            </h3>

            <div className="posterGrid">
              {result.titles.map((t, idx) => {
                const info = posters[t];
                const posterUrl = info?.posterUrl || null;
                const layoutId = `poster-${encodeURIComponent(t)}`;

                return (
                  <motion.button
                    key={`${t}-${idx}`}
                    type="button"
                    className="posterCard"
                    layoutId={layoutId}
                    onClick={() => openDetailsForTitle(t)}
                    title={t}
                    whileTap={{ scale: 0.98 }}
                  >
                    <div className="posterThumb">
                      {posterUrl ? (
                        <img src={posterUrl} alt={t} loading="lazy" />
                      ) : (
                        <div className="posterFallback">No poster</div>
                      )}
                    </div>

                    <div className="posterText">
                      <div className="posterTitle">{t}</div>
                      <div className="posterSub">
                        {info ? info.mediaType.toUpperCase() : "—"}
                        {info?.releaseDate ? ` • ${info.releaseDate}` : ""}
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* EXPAND MODAL */}
            <AnimatePresence>
              {selectedTitle && (
                <>
                  <motion.div
                    className="detailOverlay"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => {
                      setSelectedTitle(null);
                      setExpanded(null);
                      setExpandedError(null);
                      setExpandedLoading(false);
                    }}
                  />

                  <motion.div
                    className="detailWrap"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => {
                      setSelectedTitle(null);
                      setExpanded(null);
                      setExpandedError(null);
                      setExpandedLoading(false);
                    }}
                  >
                    {(() => {
                      const t = selectedTitle;
                      const info = posters[t];

                      const posterUrl =
                        expanded?.poster_path
                          ? `${TMDB_IMG}${expanded.poster_path}`
                          : info?.posterUrl || null;

                      const layoutId = `poster-${encodeURIComponent(t)}`;

                      const year =
                        expanded?.year ||
                        (info?.releaseDate ? String(info.releaseDate).split("-")[0] : "N/A");

                      return (
                        <motion.div
                          className="detailCard"
                          layoutId={layoutId}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            className="detailClose"
                            onClick={() => {
                              setSelectedTitle(null);
                              setExpanded(null);
                              setExpandedError(null);
                              setExpandedLoading(false);
                            }}
                            aria-label="Close"
                          >
                            ✕
                          </button>

                          <div className="detailTop">
                            <div className="detailPosterWrap">
                              {posterUrl ? (
                                <img
                                  className="detailPoster"
                                  src={posterUrl}
                                  alt={expanded?.title || t}
                                />
                              ) : (
                                <div className="detailPosterFallback">No poster</div>
                              )}
                            </div>

                            <div className="detailInfo">
                              <h2 className="detailTitle">
                                {expanded?.title || t}{" "}
                                <span style={{ opacity: 0.75, fontWeight: 700 }}>
                                  ({year})
                                </span>
                              </h2>

                              <div className="detailChips">
                                <span className="chip">
                                  {(expanded?.media_type || info?.mediaType || "movie").toUpperCase()}
                                </span>

                                <span className="chip">
                                  {expanded ? expanded.runtimeText : "Loading…"}
                                </span>

                                <span className="chip">
                                  ⭐ {expanded ? `${expanded.vote_average.toFixed(1)}` : "—"}{" "}
                                  {expanded ? `(${expanded.vote_count.toLocaleString()})` : ""}
                                </span>
                              </div>

                              {expanded?.genres?.length ? (
                                <div
                                  style={{
                                    display: "flex",
                                    flexWrap: "wrap",
                                    gap: 8,
                                    marginTop: 10,
                                  }}
                                >
                                  {expanded.genres.slice(0, 6).map((g) => (
                                    <span key={g.id} className="chip">
                                      {g.name}
                                    </span>
                                  ))}
                                </div>
                              ) : null}

                              <div style={{ marginTop: 12 }}>
                                {expandedLoading ? (
                                  <p className="detailHint">Loading details…</p>
                                ) : expandedError ? (
                                  <p className="detailHint" style={{ color: "salmon" }}>
                                    {expandedError}
                                  </p>
                                ) : expanded ? (
                                  <>
                                    <p className="detailHint" style={{ marginBottom: 10 }}>
                                      {expanded.overview}
                                    </p>

                                    {/* Cast */}
                                    <div style={{ marginTop: 12 }}>
                                      <div style={{ fontWeight: 800, marginBottom: 8 }}>
                                        Top Cast
                                      </div>
                                      {expanded.cast.length ? (
                                        <div
                                          style={{
                                            display: "grid",
                                            gridTemplateColumns:
                                              "repeat(auto-fill, minmax(160px, 1fr))",
                                            gap: 10,
                                          }}
                                        >
                                          {expanded.cast.map((c) => (
                                            <div
                                              key={c.id}
                                              style={{
                                                display: "flex",
                                                gap: 10,
                                                alignItems: "center",
                                                padding: 10,
                                                borderRadius: 12,
                                                border: "1px solid rgba(255,255,255,0.10)",
                                                background: "rgba(255,255,255,0.04)",
                                              }}
                                            >
                                              <div
                                                style={{
                                                  width: 38,
                                                  height: 38,
                                                  borderRadius: 10,
                                                  overflow: "hidden",
                                                  background: "rgba(255,255,255,0.06)",
                                                  flex: "0 0 auto",
                                                }}
                                              >
                                                {c.profile_path ? (
                                                  <img
                                                    src={`${TMDB_PROFILE}${c.profile_path}`}
                                                    alt={c.name}
                                                    style={{
                                                      width: "100%",
                                                      height: "100%",
                                                      objectFit: "cover",
                                                    }}
                                                    loading="lazy"
                                                  />
                                                ) : null}
                                              </div>

                                              <div style={{ minWidth: 0 }}>
                                                <div
                                                  style={{
                                                    fontWeight: 800,
                                                    fontSize: 13,
                                                    whiteSpace: "nowrap",
                                                    overflow: "hidden",
                                                    textOverflow: "ellipsis",
                                                  }}
                                                  title={c.name}
                                                >
                                                  {c.name}
                                                </div>
                                                {c.character ? (
                                                  <div
                                                    style={{
                                                      opacity: 0.75,
                                                      fontSize: 12,
                                                      whiteSpace: "nowrap",
                                                      overflow: "hidden",
                                                      textOverflow: "ellipsis",
                                                    }}
                                                    title={c.character}
                                                  >
                                                    as {c.character}
                                                  </div>
                                                ) : (
                                                  <div style={{ opacity: 0.6, fontSize: 12 }}>—</div>
                                                )}
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      ) : (
                                        <div style={{ opacity: 0.75, fontSize: 13 }}>
                                          No cast data found.
                                        </div>
                                      )}
                                    </div>

                                    {/* Similar */}
                                    <div style={{ marginTop: 16 }}>
                                      <div style={{ fontWeight: 800, marginBottom: 8 }}>
                                        Similar Titles
                                      </div>

                                      {expanded.similar.length ? (
                                        <div
                                          style={{
                                            display: "grid",
                                            gridTemplateColumns:
                                              "repeat(auto-fill, minmax(120px, 1fr))",
                                            gap: 12,
                                          }}
                                        >
                                          {expanded.similar.map((s) => {
                                            const img = s.poster_path ? `${TMDB_IMG}${s.poster_path}` : "";
                                            return (
                                              <button
                                                key={`${s.media_type}-${s.id}`}
                                                type="button"
                                                onClick={async () => {
                                                  setExpandedError(null);
                                                  setExpandedLoading(true);
                                                  try {
                                                    const data = await fetchExpandedDetails(
                                                      s.media_type,
                                                      s.id
                                                    );
                                                    setExpanded(data);
                                                  } catch (e: any) {
                                                    setExpandedError(
                                                      e?.message || "Failed to load similar title."
                                                    );
                                                  } finally {
                                                    setExpandedLoading(false);
                                                  }
                                                }}
                                                style={{
                                                  textAlign: "left",
                                                  border: "1px solid rgba(255,255,255,0.10)",
                                                  borderRadius: 14,
                                                  overflow: "hidden",
                                                  background: "rgba(255,255,255,0.04)",
                                                  cursor: "pointer",
                                                  padding: 0,
                                                  color: "inherit",
                                                }}
                                                title={s.title}
                                              >
                                                <div
                                                  style={{
                                                    width: "100%",
                                                    aspectRatio: "2 / 3",
                                                    background: "rgba(255,255,255,0.06)",
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                  }}
                                                >
                                                  {img ? (
                                                    <img
                                                      src={img}
                                                      alt={s.title}
                                                      style={{
                                                        width: "100%",
                                                        height: "100%",
                                                        objectFit: "cover",
                                                      }}
                                                      loading="lazy"
                                                    />
                                                  ) : (
                                                    <div style={{ padding: 10, opacity: 0.7, fontSize: 12 }}>
                                                      No poster
                                                    </div>
                                                  )}
                                                </div>

                                                <div style={{ padding: 10 }}>
                                                  <div
                                                    style={{
                                                      fontWeight: 800,
                                                      fontSize: 13,
                                                      color: "#e9eef5",
                                                      display: "-webkit-box",
                                                      WebkitLineClamp: 2,
                                                      WebkitBoxOrient: "vertical",
                                                      overflow: "hidden",
                                                    }}
                                                  >
                                                    {s.title}
                                                  </div>
                                                  <div style={{ opacity: 0.75, fontSize: 12, marginTop: 4 }}>
                                                    {s.year ? s.year : ""}
                                                    {s.year ? " • " : ""}
                                                    ⭐ {s.vote_average.toFixed(1)}
                                                  </div>
                                                </div>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      ) : (
                                        <div style={{ opacity: 0.75, fontSize: 13 }}>
                                          No similar titles found.
                                        </div>
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  <p className="detailHint">Loading details…</p>
                                )}
                              </div>

                              <div className="detailActions" style={{ marginTop: 14 }}>
                                <button
                                  className="detailActionBtn secondary"
                                  type="button"
                                  onClick={() => {
                                    setSelectedTitle(null);
                                    setExpanded(null);
                                    setExpandedError(null);
                                    setExpandedLoading(false);
                                  }}
                                >
                                  Close
                                </button>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })()}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          <button className="backButton" onClick={() => navigate("/")}>
            Upload Another Image
          </button>
        </div>
      </div>
    </div>
  );
}