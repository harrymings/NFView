import React, { useState } from "react";
import { ChevronLeft, ChevronRight, Pin, PinOff, RotateCcw } from "lucide-react";
import { CUSTOM_DATE_OPTION, CUSTOM_TIME_OPTION } from "../hooks/usePhotoFilter";
import type { SortBy, SortOrder } from "../types/nfview";

export interface LeftPanelProps {
  readonly open: boolean;
  readonly pinned: boolean;
  readonly keepPercent: number;
  readonly recommendedCount: number;
  readonly totalCount: number;
  readonly shownCount: number;
  readonly busy: boolean;
  readonly mode: "sharpness" | "stacking";
  readonly collection: string;
  readonly collectionOptions: string[];
  readonly dateFilter: string;
  readonly dateOptions: string[];
  readonly timeFilter: string;
  readonly timeOptions: string[];
  readonly sortBy: SortBy;
  readonly sortOrder: SortOrder;
  readonly hasSelection: boolean;
  readonly hasActiveFilters: boolean;
  readonly customListNames: string[];
  readonly onTogglePin: () => void;
  readonly onCollapse: () => void;
  readonly onExpand: () => void;
  readonly onKeepPercentChange: (pct: number) => void;
  readonly onModeChange: (mode: "sharpness" | "stacking") => void;
  readonly onCollectionChange: (val: string) => void;
  readonly onDateSelect: (val: string) => void;
  readonly onTimeSelect: (val: string) => void;
  readonly onSortByChange: (val: SortBy) => void;
  readonly onToggleSortOrder: () => void;
  readonly onOpenCustomDate: () => void;
  readonly onOpenCustomTime: () => void;
  readonly onResetFilters: () => void;
  readonly onCreateList: (name: string) => void;
  readonly onAddToList: (name: string) => void;
}

export const LeftPanel: React.FC<LeftPanelProps> = ({
  open,
  pinned,
  keepPercent,
  recommendedCount,
  totalCount,
  shownCount,
  busy,
  mode,
  collection,
  collectionOptions,
  dateFilter,
  dateOptions,
  timeFilter,
  timeOptions,
  sortBy,
  sortOrder,
  hasSelection,
  hasActiveFilters,
  customListNames,
  onTogglePin,
  onCollapse,
  onExpand,
  onKeepPercentChange,
  onModeChange,
  onCollectionChange,
  onDateSelect,
  onTimeSelect,
  onSortByChange,
  onToggleSortOrder,
  onOpenCustomDate,
  onOpenCustomTime,
  onResetFilters,
  onCreateList,
  onAddToList,
}) => {
  const [newListName, setNewListName] = useState("");

  if (!open) {
    return (
      <button
        type="button"
        onClick={onExpand}
        title="Open Filter & Sharpness panel (B)"
        aria-label="Open Filter & Sharpness panel"
        className="fixed left-2 top-1/2 -translate-y-1/2 z-30 py-3.5 px-1.5 rounded-full bg-surface-container/65 liquid-glass text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/50 transition-all active:scale-95"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    );
  }

  return (
    <aside className="fixed left-6 top-20 z-30 w-[264px] max-h-[calc(100vh-13.5rem)] overflow-y-auto glass-scroll rounded-2xl bg-surface-container/65 liquid-glass p-4 flex flex-col gap-3.5 text-xs">
      {/* Header with Pin & Collapse */}
      <div className="flex items-center justify-between -mt-0.5 pb-1 border-b border-white/[0.08]">
        <span className="text-[11px] font-semibold tracking-wider text-on-surface">
          FILTER &amp; SHARPNESS
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onTogglePin}
            title={pinned ? "Unpin panel (floats & auto-hides on stage click)" : "Pin panel beside photo (non-blocking)"}
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${
              pinned
                ? "bg-primary/20 text-primary"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/45"
            }`}
          >
            {pinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onCollapse}
            title="Collapse panel (B)"
            className="w-6 h-6 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/45 flex items-center justify-center transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 1. Sharpness Cutoff & Ranking Mode */}
      <div className="rounded-xl bg-surface-container-lowest/55 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wider text-on-surface-variant flex items-center gap-1.5">
            SHARPNESS
            {busy && <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" title="Scan in progress" />}
          </span>
          <span className="font-mono tabular-nums text-primary font-semibold">
            {keepPercent}% ({recommendedCount})
          </span>
        </div>

        <input
          type="range"
          min={5}
          max={100}
          step={5}
          value={keepPercent}
          onChange={(e) => onKeepPercentChange(Number(e.target.value))}
          className="glass-slider w-full"
        />

        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-full bg-surface-container-lowest/80">
          <button
            type="button"
            onClick={() => onModeChange("sharpness")}
            className={`py-1 rounded-full text-[11px] font-medium transition-all ${
              mode === "sharpness"
                ? "bg-surface-bright/75 text-primary font-semibold"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            Sharpness
          </button>
          <button
            type="button"
            onClick={() => onModeChange("stacking")}
            className={`py-1 rounded-full text-[11px] font-medium transition-all ${
              mode === "stacking"
                ? "bg-surface-bright/75 text-primary font-semibold"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            Stacking
          </button>
        </div>
      </div>

      {/* 2. Filter, Date & Sort */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wider text-on-surface-variant">
            FILTER &amp; SORT
          </span>
          <span className="text-[11px] text-on-surface-variant font-mono tabular-nums">
            {shownCount}/{totalCount}
          </span>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] text-on-surface-variant">Collection</span>
          <select
            value={collection}
            onChange={(e) => onCollectionChange(e.target.value)}
            className="w-full h-8 px-2.5 rounded-xl bg-surface-container-lowest/70 text-on-surface border border-white/[0.08] focus:outline-none focus:border-primary"
          >
            {collectionOptions.map((opt) => (
              <option key={opt} value={opt} className="bg-surface-container text-on-surface">
                {opt}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] text-on-surface-variant">Sort</span>
          <div className="flex items-center gap-1.5">
            <select
              value={sortBy}
              onChange={(e) => onSortByChange(e.target.value as SortBy)}
              className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-surface-container-lowest/70 text-on-surface border border-white/[0.08] focus:outline-none"
            >
              <option value="Score" className="bg-surface-container">Score</option>
              <option value="Filename" className="bg-surface-container">Filename</option>
              <option value="Capture date / time" className="bg-surface-container">Capture date / time</option>
              <option value="File modified" className="bg-surface-container">File modified</option>
            </select>
            <button
              type="button"
              onClick={onToggleSortOrder}
              title="Toggle sort direction"
              className="h-8 px-2.5 rounded-xl bg-surface-bright/45 hover:bg-surface-bright/70 text-on-surface font-mono text-[11px] shrink-0"
            >
              {sortOrder === "Descending" ? "Desc" : "Asc"}
            </button>
          </div>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 min-w-0">
            <span className="text-[11px] text-on-surface-variant">Date</span>
            <select
              value={dateFilter}
              onChange={(e) => {
                if (e.target.value === CUSTOM_DATE_OPTION) onOpenCustomDate();
                else onDateSelect(e.target.value);
              }}
              className="w-full h-8 px-2 rounded-xl bg-surface-container-lowest/70 text-on-surface border border-white/[0.08] focus:outline-none"
            >
              {dateOptions.map((opt) => (
                <option key={opt} value={opt} className="bg-surface-container text-on-surface">
                  {opt}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 min-w-0">
            <span className="text-[11px] text-on-surface-variant">Time</span>
            <select
              value={timeFilter}
              onChange={(e) => {
                if (e.target.value === CUSTOM_TIME_OPTION) onOpenCustomTime();
                else onTimeSelect(e.target.value);
              }}
              className="w-full h-8 px-2 rounded-xl bg-surface-container-lowest/70 text-on-surface border border-white/[0.08] focus:outline-none"
            >
              {timeOptions.map((opt) => (
                <option key={opt} value={opt} className="bg-surface-container text-on-surface">
                  {opt}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Custom Lists */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = newListName.trim();
            if (!trimmed) return;
            onCreateList(trimmed);
            setNewListName("");
          }}
          className="flex items-center gap-1.5 pt-0.5"
        >
          <input
            type="text"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="New custom list…"
            className="flex-1 min-w-0 h-7 px-2.5 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] text-on-surface text-[11px] focus:outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="h-7 px-2.5 rounded-full bg-surface-bright/50 hover:bg-surface-bright/75 text-on-surface text-[11px] font-medium shrink-0"
          >
            Add
          </button>
        </form>

        {customListNames.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {customListNames.map((name) => (
              <button
                key={name}
                type="button"
                disabled={!hasSelection}
                onClick={() => onAddToList(name)}
                title="Add current photo to this list"
                className="px-2 py-0.5 rounded-full bg-surface-bright/35 hover:bg-surface-bright/65 text-on-surface text-[11px] disabled:opacity-40"
              >
                + {name}
              </button>
            ))}
          </div>
        )}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-full bg-surface-bright/35 hover:bg-surface-bright/60 text-[11px] text-on-surface-variant hover:text-on-surface"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset filters</span>
          </button>
        )}
      </div>
    </aside>
  );
};
