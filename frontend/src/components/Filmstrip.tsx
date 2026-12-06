import React, { useEffect, useRef } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Grid,
  Hand,
  Search,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  SunMedium,
} from "lucide-react";
import { thumbUrl } from "../api/client";
import type { PhotoItem, ReviewState, ToolMode, ViewMode } from "../types/nfview";
import { PhotoCard } from "./PhotoCard";

export interface FilmstripProps {
  readonly photos: PhotoItem[];
  readonly selectedKey: string | null;
  readonly compareKey: string | null;
  readonly review: ReviewState;
  readonly viewMode: ViewMode;
  readonly showFilmstrip: boolean;
  readonly selectedName: string | null;
  readonly hasPrev: boolean;
  readonly hasNext: boolean;
  readonly showAf: boolean;
  readonly showPeaking: boolean;
  readonly showClipping: boolean;
  readonly showGrid: boolean;
  readonly compareActive: boolean;
  readonly toolMode: ToolMode;
  readonly zoomLabel: string;
  readonly onSelect: (key: string) => void;
  readonly onDoubleClickPhoto: (key: string) => void;
  readonly onPrev: () => void;
  readonly onNext: () => void;
  readonly onToggleAf: () => void;
  readonly onTogglePeaking: () => void;
  readonly onToggleClipping: () => void;
  readonly onToggleGrid: () => void;
  readonly onToggleCompare: () => void;
  readonly onToggleToolMode: () => void;
  readonly onResetZoom: () => void;
  readonly onOpenCustomize: () => void;
  readonly onToggleFilmstrip: () => void;
  readonly onResetFilters: () => void;
}

export const Filmstrip: React.FC<FilmstripProps> = ({
  photos,
  selectedKey,
  compareKey,
  review,
  viewMode,
  showFilmstrip,
  selectedName,
  hasPrev,
  hasNext,
  showAf,
  showPeaking,
  showClipping,
  showGrid,
  compareActive,
  toolMode,
  zoomLabel,
  onSelect,
  onDoubleClickPhoto,
  onPrev,
  onNext,
  onToggleAf,
  onTogglePeaking,
  onToggleClipping,
  onToggleGrid,
  onToggleCompare,
  onToggleToolMode,
  onResetZoom,
  onOpenCustomize,
  onToggleFilmstrip,
  onResetFilters,
}) => {
  const ribbonRef = useRef<HTMLDivElement | null>(null);

  const favSet = new Set(review.favourites);
  const rejSet = new Set(review.rejected);
  const lockSet = new Set(review.locked);

  useEffect(() => {
    if (viewMode !== "loupe" || !selectedKey || !ribbonRef.current) return;
    const active = ribbonRef.current.querySelector(`[data-thumb-key="${CSS.escape(selectedKey)}"]`);
    if (active instanceof HTMLElement) {
      active.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [selectedKey, viewMode]);

  if (viewMode === "grid") {
    return (
      <section className="fixed inset-0 z-20 bg-surface-container-lowest pt-20 pb-8 px-8 overflow-y-auto glass-scroll">
        {photos.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm text-on-surface-variant">No photographs match the active filters.</p>
            <button
              type="button"
              onClick={onResetFilters}
              className="px-4 py-2 rounded-full bg-surface-container/80 liquid-glass text-xs text-on-surface font-medium"
            >
              Show All Photos
            </button>
          </div>
        ) : (
          <div className="max-w-7xl mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {photos.map((photo) => (
              <PhotoCard
                key={photo.key}
                photo={photo}
                selected={selectedKey === photo.key}
                isCompareRef={compareKey === photo.key}
                isPicked={favSet.has(photo.key)}
                isRejected={rejSet.has(photo.key)}
                isLocked={lockSet.has(photo.key)}
                onSelect={onSelect}
                onDoubleClick={onDoubleClickPhoto}
              />
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2.5 max-w-[92vw] pointer-events-none">
      {/* Horizontal Liquid Glass Filmstrip Ribbon */}
      {showFilmstrip && photos.length > 0 && (
        <div
          ref={ribbonRef}
          onWheel={(e) => {
            if (ribbonRef.current && Math.abs(e.deltaY) > 0) {
              ribbonRef.current.scrollLeft += e.deltaY;
            }
          }}
          className="pointer-events-auto rounded-2xl bg-surface-container/65 liquid-glass px-2 pt-2 pb-2.5 flex items-center gap-2 overflow-x-auto glass-scroll max-w-2xl"
        >
          {photos.map((photo) => {
            const isSelected = selectedKey === photo.key;
            const isPicked = favSet.has(photo.key);
            const isRej = rejSet.has(photo.key);
            return (
              <button
                key={photo.key}
                data-thumb-key={photo.key}
                type="button"
                onClick={() => onSelect(photo.key)}
                title={`${photo.name} (${photo.scoreLabel})`}
                className={`relative rounded-lg overflow-hidden shrink-0 transition-all duration-200 ease-studio ${
                  isSelected
                    ? "w-20 h-12 ring-2 ring-primary-container shadow-lg opacity-100"
                    : "w-16 h-11 opacity-70 hover:opacity-100 hover:-translate-y-0.5"
                }`}
              >
                <img
                  src={thumbUrl(photo.key)}
                  alt={photo.name}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                {isPicked && (
                  <span className="absolute bottom-1 right-1 w-2 h-2 rounded-full bg-tertiary shadow" />
                )}
                {!isPicked && isRej && (
                  <span className="absolute bottom-1 right-1 w-2 h-2 rounded-full bg-error shadow" />
                )}
                {!isPicked && !isRej && photo.recommended && (
                  <span className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-primary/80" />
                )}
                {compareKey === photo.key && (
                  <span className="absolute top-1 left-1 px-1 rounded bg-primary-container text-on-primary-fixed text-[9px] font-bold">
                    A
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Loupe Control Capsule */}
      <div className="pointer-events-auto rounded-full bg-surface-container/75 liquid-glass px-3.5 py-1.5 flex items-center gap-1.5 text-xs font-medium">
        <button
          type="button"
          onClick={onPrev}
          disabled={!hasPrev}
          title="Previous photo (←)"
          className="p-1 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/45 disabled:opacity-30 transition-all active:scale-95"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <span className="px-1.5 text-on-surface font-mono tabular-nums max-w-[160px] truncate">
          {selectedName ?? "No photo"}
        </span>

        <button
          type="button"
          onClick={onNext}
          disabled={!hasNext}
          title="Next photo (→)"
          className="p-1 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/45 disabled:opacity-30 transition-all active:scale-95"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        <div className="w-px h-4 bg-outline-variant/40 mx-1" />

        <button
          type="button"
          onClick={onToggleAf}
          title="Autofocus points (A)"
          className={`px-2.5 py-1 rounded-full flex items-center gap-1 transition-all active:scale-95 ${
            showAf
              ? "bg-secondary/20 text-secondary"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>AF</span>
        </button>

        <button
          type="button"
          onClick={onTogglePeaking}
          title="Focus peaking (K)"
          className={`px-2.5 py-1 rounded-full flex items-center gap-1 transition-all active:scale-95 ${
            showPeaking
              ? "bg-primary/20 text-primary"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Peaking</span>
        </button>

        <button
          type="button"
          onClick={onToggleClipping}
          title="Highlight & Shadow Clipping (J)"
          className={`px-2 py-1 rounded-full flex items-center gap-1 transition-all active:scale-95 ${
            showClipping
              ? "bg-error/20 text-error"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
          }`}
        >
          <SunMedium className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Clip</span>
        </button>

        <button
          type="button"
          onClick={onToggleGrid}
          title="Grid & Custom Guides (T)"
          className={`px-2.5 py-1 rounded-full flex items-center gap-1 transition-all active:scale-95 ${
            showGrid
              ? "bg-surface-bright/75 text-on-surface"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
          }`}
        >
          <Grid className="w-3.5 h-3.5" />
          <span>Grid</span>
        </button>

        <button
          type="button"
          onClick={onToggleCompare}
          title="Swipe Compare (C)"
          className={`px-2.5 py-1 rounded-full flex items-center gap-1 transition-all active:scale-95 ${
            compareActive
              ? "bg-primary-container text-on-primary-fixed font-semibold"
              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
          }`}
        >
          <SplitSquareHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{compareActive ? "End" : "Compare"}</span>
        </button>

        <div className="w-px h-4 bg-outline-variant/40 mx-0.5" />

        <button
          type="button"
          onClick={onToggleToolMode}
          title={`Left-drag mode: ${toolMode} (click to switch)`}
          className="p-1.5 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40 transition-all active:scale-95"
        >
          {toolMode === "pan" ? <Hand className="w-3.5 h-3.5" /> : <Search className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onResetZoom}
          title="Click to reset zoom to Fit (0)"
          className="px-2 py-1 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40 font-mono tabular-nums transition-all active:scale-95"
        >
          {zoomLabel}
        </button>

        <button
          type="button"
          onClick={onOpenCustomize}
          title="Customize AF/Peaking colors, Grid dimensions, Guides & Editor"
          className="px-2.5 py-1 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40 flex items-center gap-1 transition-all active:scale-95"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Settings</span>
        </button>

        <button
          type="button"
          onClick={onToggleFilmstrip}
          title={showFilmstrip ? "Collapse thumbnail strip (H)" : "Expand thumbnail strip (H)"}
          className="p-1.5 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40 transition-all active:scale-95"
        >
          {showFilmstrip ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
};
