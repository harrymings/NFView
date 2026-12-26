import React, { useMemo } from "react";
import { ChevronLeft, ChevronRight, Lock, Pin, PinOff, RotateCcw, RotateCw, Star, Trash2, Unlock, X } from "lucide-react";
import type { PhotoDetails, PhotoItem } from "../types/nfview";

export interface InspectorPanelProps {
  readonly open: boolean;
  readonly pinned: boolean;
  readonly photo: PhotoItem | null;
  readonly details: PhotoDetails | null;
  readonly loadingDetails: boolean;
  readonly isPicked: boolean;
  readonly isRejected: boolean;
  readonly isLocked: boolean;
  readonly photoListNames?: string[];
  readonly bottomClearance?: number;
  readonly onTogglePin: () => void;
  readonly onCollapse: () => void;
  readonly onExpand: () => void;
  readonly onTogglePick: () => void;
  readonly onToggleReject: () => void;
  readonly onToggleLock: () => void;
  readonly onRotateLeft: () => void;
  readonly onRotateRight: () => void;
  readonly onRemoveFromList?: (listName: string) => void;
  readonly onDeletePhoto: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  open,
  pinned,
  photo,
  details,
  loadingDetails,
  isPicked,
  isRejected,
  isLocked,
  photoListNames = [],
  bottomClearance = 136,
  onTogglePin,
  onCollapse,
  onExpand,
  onTogglePick,
  onToggleReject,
  onToggleLock,
  onRotateLeft,
  onRotateRight,
  onRemoveFromList,
  onDeletePhoto,
}) => {
  const histogramSvg = useMemo(() => {
    if (!details?.histogram) return null;
    const { r, g, b } = details.histogram;
    const interiorMax = Math.max(
      0,
      ...r.slice(2, 254),
      ...g.slice(2, 254),
      ...b.slice(2, 254)
    );
    const maxVal = interiorMax > 0 ? interiorMax : Math.max(1, ...r, ...g, ...b);
    const w = 240;
    const h = 68;
    const buildPath = (arr: number[], closeArea: boolean) => {
      const pts = arr.map((val, idx) => {
        const x = (idx / 255) * w;
        const norm = Math.min(1, val / maxVal);
        const y = h - norm * (h - 4);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      });
      if (closeArea) return `M 0,${h} L ${pts.join(" L ")} L ${w},${h} Z`;
      return `M ${pts.join(" L ")}`;
    };
    return {
      rLine: buildPath(r, false),
      gLine: buildPath(g, false),
      bLine: buildPath(b, false),
      rFill: buildPath(r, true),
      gFill: buildPath(g, true),
      bFill: buildPath(b, true),
      shClip: r[0] > 10 || g[0] > 10 || b[0] > 10,
      hiClip: r[255] > 10 || g[255] > 10 || b[255] > 10,
    };
  }, [details?.histogram]);

  const exposureLine = useMemo(() => {
    const m = details?.metadata;
    if (!m) return "";
    const parts: string[] = [];
    if (m.focalLength) parts.push(m.focalLength);
    if (m.aperture) parts.push(m.aperture);
    if (m.shutter) parts.push(m.shutter);
    if (m.iso) parts.push(`ISO ${m.iso}`);
    return parts.join(" · ");
  }, [details?.metadata]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={onExpand}
        title="Open Inspector panel (I)"
        aria-label="Open Inspector panel"
        className="fixed right-4 top-20 z-30 px-2.5 py-1.5 rounded-full bg-surface-container/65 liquid-glass text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/50 flex items-center gap-1 text-[11px] font-medium transition-[transform,background-color,color] active:scale-95"
      >
        <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Inspector</span>
      </button>
    );
  }

  return (
    <aside
      style={{ maxHeight: `calc(100vh - ${bottomClearance}px)` }}
      className="fixed right-6 top-20 z-30 w-[292px] overflow-y-auto glass-scroll overscroll-contain rounded-2xl bg-surface-container/65 liquid-glass p-4 flex flex-col gap-3.5"
    >
      {/* Header with Pin & Collapse */}
      <div className="flex items-center justify-between -mt-0.5 pb-1 border-b border-white/[0.08] gap-2">
        <span
          title={photo?.name ?? "Inspector"}
          className="text-[11px] font-semibold tracking-wider text-on-surface font-mono truncate"
        >
          {photo?.name ?? "INSPECTOR"}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onTogglePin}
            aria-label={pinned ? "Unpin inspector panel" : "Pin inspector panel"}
            title={pinned ? "Unpin inspector (floats & auto-hides on stage click)" : "Pin inspector beside photo (non-blocking)"}
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
              pinned
                ? "bg-primary/20 text-primary"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/45"
            }`}
          >
            {pinned ? <Pin className="w-3.5 h-3.5" aria-hidden="true" /> : <PinOff className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={onCollapse}
            aria-label="Collapse inspector panel"
            title="Collapse inspector (I)"
            className="w-6 h-6 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/45 flex items-center justify-center transition-colors"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Tactile Cull Pills */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onTogglePick}
          disabled={!photo}
          title="Add to or remove from favourites (P)"
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-full text-xs font-medium transition-[transform,background-color,color,opacity] duration-200 active:scale-95 disabled:opacity-40 ${
            isPicked
              ? "bg-amber-300/15 text-amber-300"
              : "bg-surface-bright/35 hover:bg-surface-bright/60 text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${isPicked ? "fill-current" : ""}`} aria-hidden="true" />
          <span>{isPicked ? "Favourited" : "Favourite"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleReject}
          disabled={!photo}
          title="Reject photo (X)"
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-full text-xs font-medium transition-[transform,background-color,color,opacity] duration-200 active:scale-95 disabled:opacity-40 ${
            isRejected
              ? "bg-error/20 text-error"
              : "bg-surface-bright/35 hover:bg-surface-bright/60 text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isRejected ? "Rejected" : "Reject"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleLock}
          disabled={!photo}
          title="Lock review choices (L)"
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-full text-xs font-medium transition-[transform,background-color,color,opacity] duration-200 active:scale-95 disabled:opacity-40 ${
            isLocked
              ? "bg-primary/20 text-primary"
              : "bg-surface-bright/35 hover:bg-surface-bright/60 text-on-surface-variant hover:text-on-surface"
          }`}
        >
          {isLocked ? <Lock className="w-3.5 h-3.5" aria-hidden="true" /> : <Unlock className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>{isLocked ? "Locked" : "Lock"}</span>
        </button>
      </div>

      {/* Non-Destructive Orientation Rotate Pills */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onRotateLeft}
          disabled={!photo}
          title="Rotate 90° counter-clockwise ([)"
          className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-full text-xs font-medium bg-surface-bright/35 hover:bg-surface-bright/60 text-on-surface-variant hover:text-on-surface transition-[transform,background-color,color,opacity] duration-200 active:scale-95 disabled:opacity-40"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Rotate Left</span>
        </button>
        <button
          type="button"
          onClick={onRotateRight}
          disabled={!photo}
          title="Rotate 90° clockwise (])"
          className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-full text-xs font-medium bg-surface-bright/35 hover:bg-surface-bright/60 text-on-surface-variant hover:text-on-surface transition-[transform,background-color,color,opacity] duration-200 active:scale-95 disabled:opacity-40"
        >
          <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Rotate Right</span>
        </button>
      </div>

      {/* Custom List Membership Chips */}
      {photo && photoListNames.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {photoListNames.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => onRemoveFromList?.(name)}
              title={`Remove from "${name}"`}
              className="group inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-300/15 text-amber-300 hover:bg-error/20 hover:text-error text-[11px] font-medium transition-colors"
            >
              <Star className="w-2.5 h-2.5 fill-current shrink-0" />
              <span className="max-w-[160px] truncate">{name}</span>
              <X className="w-2.5 h-2.5 opacity-70 group-hover:opacity-100 shrink-0" />
            </button>
          ))}
        </div>
      )}

      {/* Smooth Flowing RGB Histogram */}
      <div className="rounded-xl bg-surface-container-lowest/55 p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold tracking-wider text-on-surface-variant">
            RGB HISTOGRAM
          </span>
          <div className="flex items-center gap-1.5">
            {histogramSvg && (
              <>
                <span
                  title="Shadow clipping"
                  className={`w-1.5 h-1.5 rounded-full ${histogramSvg.shClip ? "bg-primary" : "bg-white/15"}`}
                />
                <span
                  title="Highlight clipping"
                  className={`w-1.5 h-1.5 rounded-full ${histogramSvg.hiClip ? "bg-error" : "bg-white/15"}`}
                />
              </>
            )}
            <span className="text-[11px] text-on-surface-variant font-mono tabular-nums">
              {details ? `${details.width}×${details.height}` : "NEF"}
            </span>
          </div>
        </div>

        {histogramSvg ? (
          <svg viewBox="0 0 240 68" className="w-full h-16 overflow-hidden rounded-lg" preserveAspectRatio="none">
            <defs>
              <linearGradient id="lg-hist-r" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#ffb4ab" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#ffb4ab" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="lg-hist-g" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#47e266" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#47e266" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="lg-hist-b" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#aac7ff" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#aac7ff" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={histogramSvg.bFill} fill="url(#lg-hist-b)" />
            <path d={histogramSvg.gFill} fill="url(#lg-hist-g)" />
            <path d={histogramSvg.rFill} fill="url(#lg-hist-r)" />
            <path d={histogramSvg.bLine} fill="none" stroke="#aac7ff" strokeOpacity="0.75" strokeWidth="1.2" />
            <path d={histogramSvg.gLine} fill="none" stroke="#47e266" strokeOpacity="0.7" strokeWidth="1.2" />
            <path d={histogramSvg.rLine} fill="none" stroke="#ffb4ab" strokeOpacity="0.65" strokeWidth="1.2" />
          </svg>
        ) : (
          <div className="h-16 flex items-center justify-center text-[11px] text-on-surface-variant">
            {photo ? (loadingDetails ? "Calculating…" : "Unavailable") : "Select a photo"}
          </div>
        )}
      </div>

      {/* Bold Exposure Summary Pill */}
      {exposureLine && (
        <div className="rounded-full bg-surface-bright/45 py-2 px-3.5 text-center">
          <span className="text-xs font-medium text-on-surface font-mono tabular-nums">
            {exposureLine}
          </span>
        </div>
      )}

      {/* Borderless Telemetry Rows */}
      {photo && (
        <div className="flex flex-col gap-2.5 text-xs">
          {details?.metadata.camera && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-on-surface-variant">Camera</span>
              <span className="text-on-surface font-medium text-right truncate">{details.metadata.camera}</span>
            </div>
          )}
          {details?.metadata.lens && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-on-surface-variant shrink-0">Lens</span>
              <span className="text-on-surface font-medium text-right break-words">{details.metadata.lens}</span>
            </div>
          )}
          {details && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-on-surface-variant">File Size</span>
                <span className="text-on-surface tabular-nums font-mono">{details.fileSizeMb} MB</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-on-surface-variant shrink-0">Source</span>
                <span className="text-on-surface text-right truncate" title={details.source}>
                  {details.source}
                </span>
              </div>
            </>
          )}
          {details?.metadata.focusMode && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-on-surface-variant">Focus Mode</span>
              <span className="text-on-surface font-mono">{details.metadata.focusMode}</span>
            </div>
          )}
          {details?.metadata.captured && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-on-surface-variant">Captured</span>
              <span className="text-on-surface font-mono tabular-nums">{details.metadata.captured}</span>
            </div>
          )}
        </div>
      )}

      {/* Focus Score Pill */}
      {photo && (
        <div className="flex items-center justify-between rounded-full bg-surface-container-lowest/60 px-3.5 py-2">
          <span className="text-xs text-on-surface-variant">Focus Score</span>
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${photo.recommended ? "bg-tertiary" : "bg-outline"}`} />
            <span className="text-xs font-medium text-on-surface font-mono tabular-nums">
              {photo.scoreLabel} · {photo.recommended ? "Sharp" : "Review"}
            </span>
          </div>
        </div>
      )}

      {/* Subtle Delete to Recycle Bin */}
      {photo && (
        <button
          type="button"
          onClick={onDeletePhoto}
          className="flex items-center justify-center gap-1.5 py-1.5 rounded-full text-[11px] text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Move to Recycle Bin</span>
        </button>
      )}
    </aside>
  );
};
