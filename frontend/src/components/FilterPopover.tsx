import React, { useState } from "react";
import { Pencil, RotateCcw, Trash2, X } from "lucide-react";
import { CUSTOM_DATE_OPTION, CUSTOM_TIME_OPTION } from "../hooks/usePhotoFilter";
import { MAX_BURST_THRESHOLD_SECONDS, MIN_BURST_THRESHOLD_SECONDS } from "../hooks/useBurstGroups";
import type { SortBy, SortOrder } from "../types/nfview";

export interface FilterPopoverProps {
  readonly open: boolean;
  readonly keepPercent: number;
  readonly recommendedCount: number;
  readonly totalCount: number;
  readonly shownCount: number;
  readonly busy: boolean;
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
  readonly customListNames: string[];
  readonly photoListNames?: string[];
  readonly onKeepPercentChange: (pct: number) => void;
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
  readonly onClose: () => void;
}

export const FilterPopover: React.FC<FilterPopoverProps> = ({
  open,
  keepPercent,
  recommendedCount,
  totalCount,
  shownCount,
  busy,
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
  customListNames,
  photoListNames = [],
  onKeepPercentChange,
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
  onClose,
}) => {
  const [newListName, setNewListName] = useState("");

  if (!open) return null;

  return (
    <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-[440px] max-w-[92vw] rounded-2xl bg-surface-container/85 liquid-glass p-5 space-y-4 text-xs">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-on-surface">Filter, Sharpness &amp; Sort</h3>
          <p className="text-[11px] text-on-surface-variant tabular-nums">
            Showing {shownCount} of {totalCount} photos · {recommendedCount} sharp
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-full bg-surface-bright/40 hover:bg-surface-bright/70 text-on-surface-variant hover:text-on-surface flex items-center justify-center"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Keep Sharpest Cutoff */}
      <div className="rounded-xl bg-surface-container-lowest/55 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-on-surface-variant font-medium flex items-center gap-1.5">
            Keep sharpest cutoff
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
      </div>

      {/* Filters Grid */}
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1">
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

        <label className="space-y-1">
          <span className="text-[11px] text-on-surface-variant">Sort order</span>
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
              className="h-8 px-2.5 rounded-xl bg-surface-bright/45 hover:bg-surface-bright/70 text-on-surface font-mono text-[11px]"
            >
              {sortOrder === "Descending" ? "Desc" : "Asc"}
            </button>
          </div>
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-on-surface-variant">Capture Date</span>
          <select
            value={dateFilter}
            onChange={(e) => {
              if (e.target.value === CUSTOM_DATE_OPTION) onOpenCustomDate();
              else onDateSelect(e.target.value);
            }}
            className="w-full h-8 px-2.5 rounded-xl bg-surface-container-lowest/70 text-on-surface border border-white/[0.08] focus:outline-none"
          >
            {dateOptions.map((opt) => (
              <option key={opt} value={opt} className="bg-surface-container text-on-surface">
                {opt}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-on-surface-variant">Capture Time</span>
          <select
            value={timeFilter}
            onChange={(e) => {
              if (e.target.value === CUSTOM_TIME_OPTION) onOpenCustomTime();
              else onTimeSelect(e.target.value);
            }}
            className="w-full h-8 px-2.5 rounded-xl bg-surface-container-lowest/70 text-on-surface border border-white/[0.08] focus:outline-none"
          >
            {timeOptions.map((opt) => (
              <option key={opt} value={opt} className="bg-surface-container text-on-surface">
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Burst Groups */}
      <div className="pt-2 border-t border-white/[0.08] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-on-surface-variant font-medium">Burst Groups</span>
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

      {/* Custom Lists */}
      <div className="pt-2 border-t border-white/[0.08] space-y-2">
        <span className="text-[11px] text-on-surface-variant font-medium">Custom Lists</span>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = newListName.trim();
            if (!trimmed) return;
            onCreateList(trimmed);
            setNewListName("");
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="Create new list…"
            className="flex-1 h-8 px-3 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] text-on-surface focus:outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="h-8 px-3.5 rounded-full bg-primary-container text-on-primary-fixed font-semibold"
          >
            Create
          </button>
        </form>
        {customListNames.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {customListNames.map((name) => {
              const isMember = photoListNames.includes(name);
              return (
                <button
                  key={name}
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onTogglePhotoInList(name, isMember)}
                  title={isMember ? `Remove current photo from ${name}` : `Add current photo to ${name}`}
                  className={`px-2.5 py-1 rounded-full text-[11px] disabled:opacity-40 transition-colors ${
                    isMember
                      ? "bg-amber-300/20 text-amber-300 hover:bg-error/20 hover:text-error"
                      : "bg-surface-bright/40 hover:bg-surface-bright/65 text-on-surface"
                  }`}
                >
                  {isMember ? `★ ${name} ✓` : `+ ${name}`}
                </button>
              );
            })}
          </div>
        )}
        {collection.startsWith("List: ") && (
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                const currentName = collection.slice(6);
                const next = window.prompt(`Rename list "${currentName}" to:`, currentName);
                if (next && next.trim() && next.trim() !== currentName) {
                  onRenameList(currentName, next.trim());
                }
              }}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-bright/35 hover:bg-surface-bright/60 text-[11px] text-on-surface-variant hover:text-on-surface"
            >
              <Pencil className="w-3 h-3" />
              <span>Rename “{collection.slice(6)}”</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const currentName = collection.slice(6);
                if (window.confirm(`Delete custom list "${currentName}"? Photos will not be deleted.`)) {
                  onDeleteList(currentName);
                }
              }}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-bright/35 hover:bg-error/20 text-[11px] text-on-surface-variant hover:text-error"
            >
              <Trash2 className="w-3 h-3" />
              <span>Delete list</span>
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={onResetFilters}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-bright/35 hover:bg-surface-bright/60 text-on-surface-variant hover:text-on-surface"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset all filters</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-full bg-surface-bright/60 text-on-surface font-medium"
        >
          Done
        </button>
      </div>
    </div>
  );
};
