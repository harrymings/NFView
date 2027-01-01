import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Layers, Star } from "lucide-react";
import { thumbUrl } from "../api/client";
import type { BurstRow } from "../hooks/useBurstGroups";
import { hasRealCaptureTime } from "../hooks/useBurstGroups";
import type { PhotoItem, ReviewState, ViewMode } from "../types/nfview";
import { PhotoCard } from "./PhotoCard";

const RIBBON_ITEM_W = 68;
const RIBBON_GAP = 8;
const RIBBON_PAD_X = 8;
const RIBBON_STRIDE = RIBBON_ITEM_W + RIBBON_GAP;
const RIBBON_OVERSCAN = 12;
const VIRTUALIZE_THRESHOLD = 80;
const EMPTY_LIST_NAMES: string[] = [];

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

interface RibbonThumbProps {
  readonly photo: PhotoItem;
  readonly isSelected: boolean;
  readonly isPicked: boolean;
  readonly isRejected: boolean;
  readonly isCompareRef: boolean;
  readonly listNames: string[];
  readonly rotation: number;
  readonly mediaRev: number;
  readonly marginRight?: number;
  readonly onSelect: (key: string) => void;
}

const RibbonThumb = React.memo<RibbonThumbProps>(function RibbonThumb({
  photo,
  isSelected,
  isPicked,
  isRejected,
  isCompareRef,
  listNames,
  rotation,
  mediaRev,
  marginRight,
  onSelect,
}) {
  return (
    <button
      data-thumb-key={photo.key}
      type="button"
      onClick={() => onSelect(photo.key)}
      style={marginRight !== undefined ? { marginRight } : undefined}
      title={`${photo.name} (${photo.scoreLabel})${listNames.length ? ` · In list: ${listNames.join(", ")}` : ""}`}
      className={`relative w-[68px] h-12 rounded-lg overflow-hidden shrink-0 transition-[transform,opacity,box-shadow] duration-150 ease-studio ${
        isSelected
          ? "ring-2 ring-primary-container shadow-lg opacity-100 scale-[1.03] z-10"
          : "opacity-70 hover:opacity-100 hover:-translate-y-0.5"
      }`}
    >
      <img
        src={thumbUrl(photo.key, rotation, mediaRev)}
        alt={photo.name}
        width={68}
        height={48}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-contain bg-surface-container-lowest/90"
      />
      {isPicked && (
        <span className="absolute bottom-1 right-1 w-2 h-2 rounded-full bg-tertiary shadow" aria-hidden="true" />
      )}
      {!isPicked && isRejected && (
        <span className="absolute bottom-1 right-1 w-2 h-2 rounded-full bg-error shadow" aria-hidden="true" />
      )}
      {!isPicked && !isRejected && photo.recommended && (
        <span className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-primary/80" aria-hidden="true" />
      )}
      {isCompareRef && (
        <span className="absolute top-0.5 left-0.5 px-1 rounded bg-primary-container text-on-primary-fixed text-[11px] font-bold leading-4">
          A
        </span>
      )}
      {listNames.length > 0 && (
        <span
          title={`In list: ${listNames.join(", ")}`}
          aria-label={`In list: ${listNames.join(", ")}`}
          className="absolute top-1 right-1 h-4 min-w-4 px-1 rounded-full bg-amber-300 text-amber-950 flex items-center justify-center shadow"
        >
          <Star className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
        </span>
      )}
    </button>
  );
});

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
  const gridRef = useRef<HTMLElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdRafRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const didHoldScrollRef = useRef(false);
  const prevFilterKeyRef = useRef(filterKey);
  const prevShowFilmstripRef = useRef(showFilmstrip);
  const prevGridViewModeRef = useRef<ViewMode>(viewMode);
  const prevGridFilterKeyRef = useRef(filterKey);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [scrollState, setScrollState] = useState({ left: 0, width: 672 });
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(new Set());

  const toggleGroupCollapsed = useCallback((groupId: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }, []);

  const favSet = useMemo(() => new Set(review.favourites), [review.favourites]);
  const rejSet = useMemo(() => new Set(review.rejected), [review.rejected]);
  const lockSet = useMemo(() => new Set(review.locked), [review.locked]);
  const listNamesByPhoto = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const [listName, keys] of Object.entries(review.lists)) {
      for (const key of keys) {
        const names = map.get(key) ?? [];
        names.push(listName);
        map.set(key, names);
      }
    }
    return map;
  }, [review.lists]);

  const shouldVirtualize = !burstRows && photos.length > VIRTUALIZE_THRESHOLD;

  const updateScrollButtons = useCallback(() => {
    const el = ribbonRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(el.scrollLeft > 1);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    if (shouldVirtualize) {
      const nextLeft = el.scrollLeft;
      const nextWidth = el.clientWidth || 672;
      setScrollState((prev) =>
        Math.abs(prev.left - nextLeft) < RIBBON_STRIDE / 2 && prev.width === nextWidth
          ? prev
          : { left: nextLeft, width: nextWidth }
      );
    }
  }, [shouldVirtualize]);

  const handleRibbonScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      updateScrollButtons();
    });
  }, [updateScrollButtons]);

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

  useEffect(() => {
    return () => {
      stopHoldScroll();
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, [stopHoldScroll]);

  useEffect(() => {
    const filterOrVisibilityChanged = prevFilterKeyRef.current !== filterKey || !prevShowFilmstripRef.current;
    prevFilterKeyRef.current = filterKey;
    prevShowFilmstripRef.current = showFilmstrip;

    if (viewMode !== "loupe" || !showFilmstrip || !selectedKey || !ribbonRef.current) return;
    const rafId = window.requestAnimationFrame(() => {
      const container = ribbonRef.current;
      if (!container) return;
      if (shouldVirtualize) {
        const idx = photosRef.current.findIndex((p) => p.key === selectedKey);
        if (idx >= 0) {
          const itemCenter = RIBBON_PAD_X + idx * RIBBON_STRIDE + RIBBON_ITEM_W / 2;
          const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
          const targetLeft = Math.max(0, Math.min(maxScroll, itemCenter - container.clientWidth / 2));
          container.scrollTo({
            left: targetLeft,
            behavior: filterOrVisibilityChanged ? "auto" : "smooth",
          });
          if (filterOrVisibilityChanged) {
            setScrollState({ left: targetLeft, width: container.clientWidth || 672 });
            updateScrollButtons();
          }
        }
        return;
      }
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
  }, [selectedKey, viewMode, showFilmstrip, filterKey, shouldVirtualize, updateScrollButtons]);

  useLayoutEffect(() => {
    const enteredGrid = prevGridViewModeRef.current !== "grid" && viewMode === "grid";
    const filterChangedInGrid = viewMode === "grid" && prevGridFilterKeyRef.current !== filterKey;
    prevGridViewModeRef.current = viewMode;
    prevGridFilterKeyRef.current = filterKey;

    if ((!enteredGrid && !filterChangedInGrid) || !selectedKey || !gridRef.current) return;
    const centerSelectedCard = () => {
      const container = gridRef.current;
      if (!container) return;
      const el = container.querySelector(`[data-grid-key="${CSS.escape(selectedKey)}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: "auto", block: "center", inline: "nearest" });
      }
    };
    centerSelectedCard();
    const rafId = window.requestAnimationFrame(centerSelectedCard);
    return () => window.cancelAnimationFrame(rafId);
  }, [viewMode, filterKey, selectedKey]);

  const renderRibbonThumb = (photo: PhotoItem, marginRight?: number) => (
    <RibbonThumb
      key={photo.key}
      photo={photo}
      isSelected={selectedKey === photo.key}
      isPicked={favSet.has(photo.key)}
      isRejected={rejSet.has(photo.key)}
      isCompareRef={compareKey === photo.key}
      listNames={listNamesByPhoto.get(photo.key) ?? EMPTY_LIST_NAMES}
      rotation={review.rotations?.[photo.key] ?? 0}
      mediaRev={mediaRev}
      marginRight={marginRight}
      onSelect={onSelect}
    />
  );

  if (viewMode === "grid") {
    const renderGridCard = (photo: PhotoItem) => (
      <PhotoCard
        key={photo.key}
        photo={photo}
        selected={selectedKey === photo.key}
        isCompareRef={compareKey === photo.key}
        isPicked={favSet.has(photo.key)}
        isRejected={rejSet.has(photo.key)}
        isLocked={lockSet.has(photo.key)}
        listNames={listNamesByPhoto.get(photo.key) ?? EMPTY_LIST_NAMES}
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
          aria-expanded={!collapsed}
          title={collapsed ? "Expand burst" : "Collapse burst"}
          className="w-full flex items-center gap-2 mb-2 text-left text-xs text-on-surface-variant hover:text-on-surface transition-colors"
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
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
            className="px-4 py-2 rounded-full bg-surface-container/80 liquid-glass text-xs text-on-surface font-medium hover:bg-surface-bright/60 transition-colors"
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
      <section ref={gridRef} className="fixed inset-0 z-20 bg-surface-container-lowest pt-20 pb-8 px-8 overflow-y-auto glass-scroll">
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
          aria-label="Expand thumbnail strip"
          title="Expand thumbnail strip (H)"
          className="px-3 py-1 rounded-full bg-surface-container/70 liquid-glass text-on-surface-variant hover:text-on-surface flex items-center gap-1 text-[11px] font-medium transition-[transform,background-color,color] active:scale-95"
        >
          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Filmstrip</span>
        </button>
      </div>
    );
  }

  let ribbonContent: React.ReactNode;
  if (burstRows) {
    ribbonContent = burstRows.map((row) => {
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
            aria-expanded={!collapsed}
            title={collapsed ? "Expand burst" : "Collapse burst"}
            className="flex items-center gap-1 px-0.5 text-[11px] text-on-surface-variant hover:text-on-surface whitespace-nowrap transition-colors"
          >
            {collapsed ? (
              <ChevronRight className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
            <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="font-semibold text-on-surface">Burst</span>
            <span className="tabular-nums">{group.photos.length} photos</span>
            <span className="tabular-nums">Best {group.best.scoreLabel}</span>
          </button>
          {!collapsed && <div className="flex items-center gap-2">{group.photos.map((p) => renderRibbonThumb(p))}</div>}
        </div>
      );
    });
  } else if (shouldVirtualize) {
    const startIdx = Math.max(0, Math.floor(scrollState.left / RIBBON_STRIDE) - RIBBON_OVERSCAN);
    const endIdx = Math.min(
      photos.length,
      Math.ceil((scrollState.left + Math.max(672, scrollState.width)) / RIBBON_STRIDE) + RIBBON_OVERSCAN
    );
    const leftSpacerW = startIdx * RIBBON_STRIDE;
    const rightSpacerW =
      endIdx < photos.length ? Math.max(0, (photos.length - endIdx) * RIBBON_STRIDE - RIBBON_GAP) : 0;
    ribbonContent = (
      <>
        {leftSpacerW > 0 && <div style={{ width: leftSpacerW }} className="shrink-0" aria-hidden="true" />}
        {photos.slice(startIdx, endIdx).map((photo, offset) => {
          const globalIdx = startIdx + offset;
          return renderRibbonThumb(photo, globalIdx < photos.length - 1 ? RIBBON_GAP : 0);
        })}
        {rightSpacerW > 0 && <div style={{ width: rightSpacerW }} className="shrink-0" aria-hidden="true" />}
      </>
    );
  } else {
    ribbonContent = photos.map((photo) => renderRibbonThumb(photo));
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
        className="pointer-events-auto shrink-0 w-8 h-8 rounded-full bg-surface-container/75 liquid-glass text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/50 disabled:opacity-25 flex items-center justify-center transition-[transform,background-color,color,opacity] active:scale-95"
      >
        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
      </button>

      {/* Horizontal Liquid Glass Filmstrip Ribbon */}
      <div
        ref={ribbonRef}
        onScroll={handleRibbonScroll}
        onWheel={(e) => {
          if (ribbonRef.current && Math.abs(e.deltaY) > 0) {
            ribbonRef.current.scrollLeft += e.deltaY;
          }
        }}
        className={`pointer-events-auto rounded-2xl bg-surface-container/65 liquid-glass px-2 pt-2 pb-2 flex items-center overflow-x-auto glass-scroll max-w-2xl ${
          shouldVirtualize ? "gap-0" : "gap-2"
        }`}
      >
        {ribbonContent}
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
        className="pointer-events-auto shrink-0 w-8 h-8 rounded-full bg-surface-container/75 liquid-glass text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/50 disabled:opacity-25 flex items-center justify-center transition-[transform,background-color,color,opacity] active:scale-95"
      >
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onToggleFilmstrip}
        aria-label="Collapse thumbnail strip"
        title="Collapse thumbnail strip (H)"
        className="pointer-events-auto shrink-0 p-2 rounded-full bg-surface-container/70 liquid-glass text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/45 transition-[transform,background-color,color] active:scale-95"
      >
        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
};
