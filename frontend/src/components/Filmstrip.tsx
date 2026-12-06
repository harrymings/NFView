import React, { useEffect, useRef } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { thumbUrl } from "../api/client";
import type { PhotoItem, ReviewState, ViewMode } from "../types/nfview";
import { PhotoCard } from "./PhotoCard";

export interface FilmstripProps {
  readonly photos: PhotoItem[];
  readonly selectedKey: string | null;
  readonly compareKey: string | null;
  readonly review: ReviewState;
  readonly viewMode: ViewMode;
  readonly showFilmstrip: boolean;
  readonly onSelect: (key: string) => void;
  readonly onDoubleClickPhoto: (key: string) => void;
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
  onSelect,
  onDoubleClickPhoto,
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

  if (!showFilmstrip || photos.length === 0) {
    return (
      <div className="fixed bottom-2 left-1/2 -translate-x-1/2 z-30">
        <button
          type="button"
          onClick={onToggleFilmstrip}
          title="Expand thumbnail strip (H)"
          className="px-3 py-1 rounded-full bg-surface-container/70 liquid-glass text-on-surface-variant hover:text-on-surface flex items-center gap-1 text-[11px] font-medium transition-all active:scale-95"
        >
          <ChevronUp className="w-3.5 h-3.5" />
          <span>Filmstrip</span>
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 max-w-[92vw] pointer-events-none">
      {/* Horizontal Liquid Glass Filmstrip Ribbon */}
      <div
        ref={ribbonRef}
        onWheel={(e) => {
          if (ribbonRef.current && Math.abs(e.deltaY) > 0) {
            ribbonRef.current.scrollLeft += e.deltaY;
          }
        }}
        className="pointer-events-auto rounded-2xl bg-surface-container/65 liquid-glass px-2 pt-2 pb-2 flex items-center gap-2 overflow-x-auto glass-scroll max-w-2xl"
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

      <button
        type="button"
        onClick={onToggleFilmstrip}
        title="Collapse thumbnail strip (H)"
        className="pointer-events-auto shrink-0 p-2 rounded-full bg-surface-container/70 liquid-glass text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/45 transition-all active:scale-95"
      >
        <ChevronDown className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
