import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Layers, Star } from "lucide-react";
import { thumbUrl } from "../api/client";
import type { BurstRow } from "../hooks/useBurstGroups";
import { hasRealCaptureTime } from "../hooks/useBurstGroups";
import type { PhotoItem, ReviewState, ViewMode } from "../types/nfview";
import { PhotoCard } from "./PhotoCard";

export interface FilmstripProps {
  readonly photos: PhotoItem[];
  readonly selectedKey: string | null;
  readonly compareKey: string | null;
  readonly review: ReviewState;
  readonly viewMode: ViewMode;
  readonly showFilmstrip: boolean;
  readonly filterKey: string;
  readonly mediaRev?: number;
  /** Burst rows (groups + single photos) when burst grouping is on; null when off. */
  readonly burstRows?: BurstRow[] | null;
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
  filterKey,
  mediaRev = 0,
  burstRows = null,
  onSelect,
  onDoubleClickPhoto,
  onToggleFilmstrip,
  onResetFilters,
}) => {
  const ribbonRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdRafRef = useRef<number | null>(null);
  const didHoldScrollRef = useRef(false);
  const prevFilterKeyRef = useRef(filterKey);
  const prevShowFilmstripRef = useRef(showFilmstrip);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(new Set());

  const toggleGroupCollapsed = useCallback((groupId: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }, []);

  const favSet = new Set(review.favourites);
  const rejSet = new Set(review.rejected);
  const lockSet = new Set(review.locked);
  const listNamesByPhoto = new Map<string, string[]>();
  for (const [listName, keys] of Object.entries(review.lists)) {
    for (const key of keys) {
      const names = listNamesByPhoto.get(key) ?? [];
      names.push(listName);
      listNamesByPhoto.set(key, names);
    }
  }

  const renderRibbonThumb = (photo: PhotoItem) => {
    const isSelected = selectedKey === photo.key;
    const isPicked = favSet.has(photo.key);
    const isRej = rejSet.has(photo.key);
    const listNames = listNamesByPhoto.get(photo.key) ?? [];
    const rot = review.rotations?.[photo.key] ?? 0;
    return (
      <button
        key={photo.key}
        data-thumb-key={photo.key}
        type="button"
        onClick={() => onSelect(photo.key)}
        title={`${photo.name} (${photo.scoreLabel})${listNames.length ? ` · In list: ${listNames.join(", ")}` : ""}`}
        className={`relative rounded-lg overflow-hidden shrink-0 transition-all duration-200 ease-studio ${
          isSelected
            ? "w-20 h-12 ring-2 ring-primary-container shadow-lg opacity-100"
            : "w-16 h-11 opacity-70 hover:opacity-100 hover:-translate-y-0.5"
        }`}
      >
        <img
          src={thumbUrl(photo.key, rot, mediaRev)}
          alt={photo.name}
          loading="lazy"
          className="w-full h-full object-contain bg-surface-container-lowest/90"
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
        {listNames.length > 0 && (
          <span
            title={`In list: ${listNames.join(", ")}`}
            aria-label={`In list: ${listNames.join(", ")}`}
            className="absolute top-1 right-1 h-4 min-w-4 px-1 rounded-full bg-amber-300 text-amber-950 flex items-center justify-center shadow"
          >
            <Star className="w-2.5 h-2.5 fill-current" />
          </span>
        )}
      </button>
    );
  };

  const updateScrollButtons = useCallback(() => {
    const el = ribbonRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(el.scrollLeft > 1);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);

  const stopHoldScroll = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdRafRef.current !== null) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
  }, []);

  const startHoldScroll = useCallback(
    (dir: -1 | 1) => {
      stopHoldScroll();
      didHoldScrollRef.current = false;
      holdTimerRef.current = window.setTimeout(() => {
        didHoldScrollRef.current = true;
        const step = () => {
          const el = ribbonRef.current;
          if (!el) return;
          el.scrollLeft += dir * 16;
          updateScrollButtons();
          holdRafRef.current = window.requestAnimationFrame(step);
        };
        holdRafRef.current = window.requestAnimationFrame(step);
      }, 180);
    },
    [stopHoldScroll, updateScrollButtons]
  );

  const handleScrollClick = useCallback((dir: -1 | 1) => {
    if (didHoldScrollRef.current) {
      didHoldScrollRef.current = false;
      return;
    }
    const el = ribbonRef.current;
    if (!el) return;
    el.scrollBy({
      left: dir * Math.max(240, Math.round(el.clientWidth * 0.75)),
      behavior: "smooth",
    });
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const rafId = window.requestAnimationFrame(updateScrollButtons);
    window.addEventListener("resize", updateScrollButtons);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updateScrollButtons);
    };
  }, [photos.length, showFilmstrip, viewMode, updateScrollButtons]);

  useEffect(() => stopHoldScroll, [stopHoldScroll]);

  useEffect(() => {
    const filterOrVisibilityChanged = prevFilterKeyRef.current !== filterKey || !prevShowFilmstripRef.current;
    prevFilterKeyRef.current = filterKey;
    prevShowFilmstripRef.current = showFilmstrip;

    if (viewMode !== "loupe" || !showFilmstrip || !selectedKey || !ribbonRef.current) return;
    const rafId = window.requestAnimationFrame(() => {
      const container = ribbonRef.current;
      if (!container) return;
      const active = container.querySelector(`[data-thumb-key="${CSS.escape(selectedKey)}"]`);
      if (active instanceof HTMLElement) {
        active.scrollIntoView({
          behavior: filterOrVisibilityChanged ? "auto" : "smooth",
          inline: "center",
          block: "nearest",
        });
        updateScrollButtons();
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [selectedKey, viewMode, showFilmstrip, filterKey, updateScrollButtons]);

  if (viewMode === "grid") {
    // Burst sections: each burst gets a header + its own card grid;
    // consecutive single photos share one grid. A batch made only of
    // photos without a capture time is labelled as such.
    const renderGridCard = (photo: PhotoItem) => (
      <PhotoCard
        key={photo.key}
        photo={photo}
        selected={selectedKey === photo.key}
        isCompareRef={compareKey === photo.key}
        isPicked={favSet.has(photo.key)}
        isRejected={rejSet.has(photo.key)}
        isLocked={lockSet.has(photo.key)}
        listNames={listNamesByPhoto.get(photo.key) ?? []}
        rotation={review.rotations?.[photo.key] ?? 0}
        mediaRev={mediaRev}
        onSelect={onSelect}
        onDoubleClick={onDoubleClickPhoto}
      />
    );
    const renderGridSection = (key: string, title: React.ReactNode, cards: PhotoItem[]) => (
      <div key={key} className="max-w-7xl mx-auto mb-6 last:mb-0">
        {title}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {cards.map(renderGridCard)}
        </div>
      </div>
    );
    const renderBurstHeader = (label: string, count: number, bestLabel: string, groupId: string) => {
      const collapsed = collapsedGroups.has(groupId);
      return (
        <button
          type="button"
          onClick={() => toggleGroupCollapsed(groupId)}
          title={collapsed ? "Expand burst" : "Collapse burst"}
          className="w-full flex items-center gap-2 mb-2 text-left text-xs text-on-surface-variant hover:text-on-surface"
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span className="font-semibold text-on-surface">{label}</span>
          <span className="tabular-nums">{count} photos</span>
          <span className="tabular-nums">Best {bestLabel}</span>
        </button>
      );
    };

    let gridBody: React.ReactNode;
    if (photos.length === 0) {
      gridBody = (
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
      );
    } else if (burstRows) {
      const sections: React.ReactNode[] = [];
      let pending: PhotoItem[] = [];
      const flushPending = () => {
        if (pending.length === 0) return;
        const allUntimed = pending.every((p) => !hasRealCaptureTime(p));
        const title = allUntimed ? (
          <p className="mb-2 text-xs text-on-surface-variant">
            No capture time · {pending.length} photo{pending.length === 1 ? "" : "s"}
          </p>
        ) : null;
        sections.push(renderGridSection(`singles-${pending[0].key}`, title, pending));
        pending = [];
      };
      for (const row of burstRows) {
        if (row.kind === "group") {
          flushPending();
          const { group } = row;
          const collapsed = collapsedGroups.has(group.id);
          sections.push(
            <div key={group.id} className="max-w-7xl mx-auto mb-6 last:mb-0">
              {renderBurstHeader("Burst", group.photos.length, group.best.scoreLabel, group.id)}
              {!collapsed && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                  {group.photos.map(renderGridCard)}
                </div>
              )}
            </div>
          );
        } else {
          pending.push(row.photo);
        }
      }
      flushPending();
      gridBody = <>{sections}</>;
    } else {
      gridBody = renderGridSection("all", null, photos);
    }

    return (
      <section className="fixed inset-0 z-20 bg-surface-container-lowest pt-20 pb-8 px-8 overflow-y-auto glass-scroll">
        {gridBody}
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
      <button
        type="button"
        disabled={!canScrollLeft}
        onClick={() => handleScrollClick(-1)}
        onPointerDown={() => startHoldScroll(-1)}
        onPointerUp={stopHoldScroll}
        onPointerLeave={stopHoldScroll}
        onPointerCancel={stopHoldScroll}
        aria-label="Scroll filmstrip left"
        title="Scroll filmstrip left (hold for fast scroll)"
        className="pointer-events-auto shrink-0 w-8 h-8 rounded-full bg-surface-container/75 liquid-glass text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/50 disabled:opacity-25 flex items-center justify-center transition-all active:scale-95"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      {/* Horizontal Liquid Glass Filmstrip Ribbon */}
      <div
        ref={ribbonRef}
        onScroll={updateScrollButtons}
        onWheel={(e) => {
          if (ribbonRef.current && Math.abs(e.deltaY) > 0) {
            ribbonRef.current.scrollLeft += e.deltaY;
          }
        }}
        className="pointer-events-auto rounded-2xl bg-surface-container/65 liquid-glass px-2 pt-2 pb-2 flex items-center gap-2 overflow-x-auto glass-scroll max-w-2xl"
      >
        {burstRows
          ? burstRows.map((row) => {
              if (row.kind === "photo") return renderRibbonThumb(row.photo);
              const { group } = row;
              const collapsed = collapsedGroups.has(group.id);
              return (
                <div
                  key={group.id}
                  className="shrink-0 rounded-xl border border-white/[0.10] bg-surface-container-lowest/45 px-1.5 pt-1 pb-1.5 flex flex-col gap-1"
                >
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapsed(group.id)}
                    title={collapsed ? "Expand burst" : "Collapse burst"}
                    className="flex items-center gap-1 px-0.5 text-[10px] text-on-surface-variant hover:text-on-surface whitespace-nowrap"
                  >
                    {collapsed ? (
                      <ChevronRight className="w-3 h-3 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3 h-3 shrink-0" />
                    )}
                    <Layers className="w-3 h-3 shrink-0" />
                    <span className="font-semibold text-on-surface">Burst</span>
                    <span className="tabular-nums">{group.photos.length} photos</span>
                    <span className="tabular-nums">Best {group.best.scoreLabel}</span>
                  </button>
                  {!collapsed && <div className="flex items-center gap-2">{group.photos.map(renderRibbonThumb)}</div>}
                </div>
              );
            })
          : photos.map(renderRibbonThumb)}
      </div>

      <button
        type="button"
        disabled={!canScrollRight}
        onClick={() => handleScrollClick(1)}
        onPointerDown={() => startHoldScroll(1)}
        onPointerUp={stopHoldScroll}
        onPointerLeave={stopHoldScroll}
        onPointerCancel={stopHoldScroll}
        aria-label="Scroll filmstrip right"
        title="Scroll filmstrip right (hold for fast scroll)"
        className="pointer-events-auto shrink-0 w-8 h-8 rounded-full bg-surface-container/75 liquid-glass text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/50 disabled:opacity-25 flex items-center justify-center transition-all active:scale-95"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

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
