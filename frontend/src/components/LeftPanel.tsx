import React, { useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Grid,
  Hand,
  Pencil,
  Pin,
  PinOff,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  SunMedium,
  Trash2,
} from "lucide-react";
import { CUSTOM_DATE_OPTION, CUSTOM_TIME_OPTION } from "../hooks/usePhotoFilter";
import { MAX_BURST_THRESHOLD_SECONDS, MIN_BURST_THRESHOLD_SECONDS } from "../hooks/useBurstGroups";
import type { SortBy, SortOrder, ToolMode } from "../types/nfview";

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
  readonly collectionLabels?: Record<string, string>;
  readonly dateFilter: string;
  readonly dateOptions: string[];
  readonly timeFilter: string;
  readonly timeOptions: string[];
  readonly sortBy: SortBy;
  readonly sortOrder: SortOrder;
  readonly burstEnabled: boolean;
  readonly burstThresholdSeconds: number;
  readonly bestPerGroupOnly: boolean;
  readonly burstGroupCount: number;
  readonly burstPhotoCount: number;
  readonly hasSelection: boolean;
  readonly hasActiveFilters: boolean;
  readonly customListNames: string[];
  readonly photoListNames?: string[];
  readonly showAf: boolean;
  readonly showPeaking: boolean;
  readonly showClipping: boolean;
  readonly showGrid: boolean;
  readonly compareActive: boolean;
  readonly toolMode: ToolMode;
  readonly zoomLabel: string;
  readonly showFilmstrip: boolean;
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
  readonly onToggleBurst: () => void;
  readonly onBurstThresholdChange: (seconds: number) => void;
  readonly onToggleBestPerGroupOnly: () => void;
  readonly onOpenCustomDate: () => void;
  readonly onOpenCustomTime: () => void;
  readonly onResetFilters: () => void;
  readonly onCreateList: (name: string) => void;
  readonly onTogglePhotoInList: (name: string, currentlyInList: boolean) => void;
  readonly onRenameList: (oldName: string, newName: string) => void;
  readonly onDeleteList: (name: string) => void;
  readonly onToggleAf: () => void;
  readonly onTogglePeaking: () => void;
  readonly onToggleClipping: () => void;
  readonly onToggleGrid: () => void;
  readonly onToggleCompare: () => void;
  readonly onToggleToolMode: () => void;
  readonly onResetZoom: () => void;
  readonly onOpenCustomize: () => void;
  readonly onToggleFilmstrip: () => void;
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
  collectionLabels,
  dateFilter,
  dateOptions,
  timeFilter,
  timeOptions,
  sortBy,
  sortOrder,
  burstEnabled,
  burstThresholdSeconds,
  bestPerGroupOnly,
  burstGroupCount,
  burstPhotoCount,
  hasSelection,
  hasActiveFilters,
  customListNames,
  photoListNames = [],
  showAf,
  showPeaking,
  showClipping,
  showGrid,
  compareActive,
  toolMode,
  zoomLabel,
  showFilmstrip,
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
  onToggleBurst,
  onBurstThresholdChange,
  onToggleBestPerGroupOnly,
  onOpenCustomDate,
  onOpenCustomTime,
  onResetFilters,
  onCreateList,
  onTogglePhotoInList,
  onRenameList,
  onDeleteList,
  onToggleAf,
  onTogglePeaking,
  onToggleClipping,
  onToggleGrid,
  onToggleCompare,
  onToggleToolMode,
  onResetZoom,
  onOpenCustomize,
  onToggleFilmstrip,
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
    <aside className="fixed left-6 top-20 z-30 w-[264px] max-h-[calc(100vh-10.5rem)] overflow-y-auto glass-scroll rounded-2xl bg-surface-container/65 liquid-glass p-4 flex flex-col gap-3.5 text-xs">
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
                {collectionLabels?.[opt] ?? opt}
              </option>
            ))}
          </select>
        </label>

        {collection.startsWith("List: ") && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const currentName = collection.slice(6);
                const next = window.prompt(`Rename list "${currentName}" to:`, currentName);
                if (next && next.trim() && next.trim() !== currentName) {
                  onRenameList(currentName, next.trim());
                }
              }}
              className="flex-1 flex items-center justify-center gap-1 py-1 px-2 rounded-full bg-surface-bright/35 hover:bg-surface-bright/60 text-[11px] text-on-surface-variant hover:text-on-surface"
            >
              <Pencil className="w-3 h-3" />
              <span>Rename list</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const currentName = collection.slice(6);
                if (window.confirm(`Delete custom list "${currentName}"? Photos will not be deleted.`)) {
                  onDeleteList(currentName);
                }
              }}
              className="flex items-center justify-center gap-1 py-1 px-2.5 rounded-full bg-surface-bright/35 hover:bg-error/20 text-[11px] text-on-surface-variant hover:text-error"
            >
              <Trash2 className="w-3 h-3" />
              <span>Delete</span>
            </button>
          </div>
        )}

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
          <div className="space-y-1">
            <span className="block text-[10px] text-on-surface-variant">Toggle current photo in a list</span>
            <div className="flex flex-wrap gap-1">
              {customListNames.map((name) => {
                const isMember = photoListNames.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    disabled={!hasSelection}
                    onClick={() => onTogglePhotoInList(name, isMember)}
                    title={isMember ? `Remove current photo from ${name}` : `Add current photo to ${name}`}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium disabled:opacity-40 transition-colors ${
                      isMember
                        ? "bg-amber-300/20 text-amber-300 hover:bg-error/20 hover:text-error"
                        : "bg-surface-bright/45 hover:bg-primary-container/70 text-on-surface"
                    }`}
                  >
                    {isMember ? `★ ${name} ✓` : `+ ${name}`}
                  </button>
                );
              })}
            </div>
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

      {/* 2b. Burst Groups */}
      <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wider text-on-surface-variant">
            BURST GROUPS
          </span>
          <button
            type="button"
            onClick={onToggleBurst}
            title={burstEnabled ? "Turn off burst grouping" : "Group photos taken close together into bursts"}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all active:scale-95 ${
              burstEnabled
                ? "bg-primary-container text-on-primary-fixed"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {burstEnabled ? "On" : "Off"}
          </button>
        </div>

        {burstEnabled && (
          <>
            <label className="block space-y-1">
              <span className="flex items-center justify-between text-[11px] text-on-surface-variant">
                <span>Photos within</span>
                <span className="font-mono tabular-nums text-primary font-semibold">
                  {burstThresholdSeconds}s
                </span>
              </span>
              <input
                type="range"
                min={MIN_BURST_THRESHOLD_SECONDS}
                max={MAX_BURST_THRESHOLD_SECONDS}
                step={1}
                value={burstThresholdSeconds}
                onChange={(e) => onBurstThresholdChange(Number(e.target.value))}
                className="glass-slider w-full"
              />
            </label>

            <button
              type="button"
              onClick={onToggleBestPerGroupOnly}
              title="Show only the sharpest photo of each burst"
              className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between transition-all active:scale-95 ${
                bestPerGroupOnly
                  ? "bg-primary/20 text-primary"
                  : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <span>Best per group only</span>
              <span className="font-mono text-[11px]">{bestPerGroupOnly ? "On" : "Off"}</span>
            </button>

            {burstGroupCount > 0 && (
              <p className="text-[11px] text-on-surface-variant tabular-nums">
                {burstGroupCount} burst{burstGroupCount === 1 ? "" : "s"} · {burstPhotoCount} photo
                {burstPhotoCount === 1 ? "" : "s"} in bursts
              </p>
            )}
            <p className="text-[11px] text-on-surface-variant">
              Bursts are shown in capture-time order. Photos without a capture time are never grouped.
              Jump between bursts with Shift+← / →.
            </p>
          </>
        )}
      </div>

      {/* 3. Loupe Inspection & Overlay Tools */}
      <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
        <span className="block text-[11px] font-semibold tracking-wider text-on-surface-variant">
          INSPECTION TOOLS
        </span>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onToggleAf}
            title="Autofocus points (A)"
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-all active:scale-95 ${
              showAf
                ? "bg-secondary/20 text-secondary"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
            }`}
          >
            <Crosshair className="w-3.5 h-3.5 shrink-0" />
            <span>AF</span>
          </button>

          <button
            type="button"
            onClick={onTogglePeaking}
            title="Focus peaking (K)"
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-all active:scale-95 ${
              showPeaking
                ? "bg-primary/20 text-primary"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Peaking</span>
          </button>

          <button
            type="button"
            onClick={onToggleClipping}
            title="Highlight & Shadow Clipping (J)"
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-all active:scale-95 ${
              showClipping
                ? "bg-error/20 text-error"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
            }`}
          >
            <SunMedium className="w-3.5 h-3.5 shrink-0" />
            <span>Clip</span>
          </button>

          <button
            type="button"
            onClick={onToggleGrid}
            title="Grid & Custom Guides (T)"
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-all active:scale-95 ${
              showGrid
                ? "bg-surface-bright/75 text-on-surface"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
            }`}
          >
            <Grid className="w-3.5 h-3.5 shrink-0" />
            <span>Grid</span>
          </button>

          <button
            type="button"
            onClick={onToggleCompare}
            title="Swipe Compare (C)"
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-all active:scale-95 ${
              compareActive
                ? "bg-primary-container text-on-primary-fixed font-semibold"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
            }`}
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>{compareActive ? "End" : "Compare"}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCustomize}
            title="Customize AF/Peaking colors, Grid dimensions, Guides & Editor"
            className="px-2.5 py-1.5 rounded-xl bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40 flex items-center gap-1.5 transition-all active:scale-95"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>Settings</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleToolMode}
            title={
              toolMode === "zoom"
                ? "Zoom mode: drag down-right to zoom in, drag up-left (or Alt+drag) to zoom out (click to switch to Pan)"
                : "Left-drag mode: Pan (click to switch to Zoom)"
            }
            className="flex-1 px-2.5 py-1.5 rounded-xl bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40 flex items-center justify-center gap-1.5 transition-all active:scale-95"
          >
            {toolMode === "pan" ? <Hand className="w-3.5 h-3.5" /> : <Search className="w-3.5 h-3.5" />}
            <span>{toolMode === "pan" ? "Pan" : "Zoom"}</span>
          </button>

          <button
            type="button"
            onClick={onResetZoom}
            title="Click to reset zoom to Fit (0)"
            className="px-2.5 py-1.5 rounded-xl bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40 font-mono tabular-nums transition-all active:scale-95"
          >
            {zoomLabel}
          </button>

          <button
            type="button"
            onClick={onToggleFilmstrip}
            title={showFilmstrip ? "Collapse thumbnail strip (H)" : "Expand thumbnail strip (H)"}
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition-all active:scale-95 ${
              showFilmstrip
                ? "bg-surface-bright/65 text-on-surface"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
            }`}
          >
            {showFilmstrip ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>Strip</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
