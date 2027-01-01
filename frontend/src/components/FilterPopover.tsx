import React from "react";
import { RotateCcw, X } from "lucide-react";
import type { SortBy, SortOrder } from "../types/nfview";
import { FilterControlsSection } from "./FilterControlsSection";

export interface FilterPopoverProps {
  readonly open: boolean;
  readonly keepPercent: number;
  readonly recommendedCount: number;
  readonly totalCount: number;
  readonly shownCount: number;
  readonly busy: boolean;
  readonly autoScan: boolean;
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
  readonly onToggleAutoScan: () => void;
  readonly onRescan: () => void;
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
  readonly onRequestDeleteList: (name: string) => void;
  readonly onClose: () => void;
}

export const FilterPopover: React.FC<FilterPopoverProps> = ({
  open,
  keepPercent,
  recommendedCount,
  totalCount,
  shownCount,
  busy,
  autoScan,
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
  onToggleAutoScan,
  onRescan,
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
  onRequestDeleteList,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Filter, sharpness, and sort"
      className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-[440px] max-w-[92vw] max-h-[calc(100vh-6rem)] overflow-y-auto glass-scroll overscroll-contain rounded-2xl bg-surface-container/85 liquid-glass p-5 space-y-4 text-xs"
    >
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
          aria-label="Close filter popover"
          className="w-7 h-7 rounded-full bg-surface-bright/40 hover:bg-surface-bright/70 text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Keep Sharpest Cutoff */}
      <div className="rounded-xl bg-surface-container-lowest/55 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-on-surface-variant font-medium flex items-center gap-1.5">
            Keep sharpest cutoff
            {busy && <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" title="Scan in progress" aria-hidden="true" />}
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
          aria-label="Keep sharpest percentage"
          onChange={(e) => onKeepPercentChange(Number(e.target.value))}
          className="glass-slider w-full"
        />

        <div className="pt-1.5 border-t border-white/[0.06] flex items-center justify-between gap-2">
          <div>
            <span className="block text-[11px] text-on-surface font-medium">Auto-scan sharpness on open</span>
            <span className="block text-[11px] text-on-surface-variant">Turn off to browse folders instantly without scoring</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {!autoScan && !busy && (
              <button
                type="button"
                onClick={onRescan}
                className="px-2.5 py-1 rounded-full bg-surface-bright/45 hover:bg-surface-bright/70 text-on-surface text-[11px] font-medium transition-colors"
              >
                Scan now
              </button>
            )}
            <button
              type="button"
              aria-pressed={autoScan}
              onClick={onToggleAutoScan}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                autoScan
                  ? "bg-primary/20 text-primary"
                  : "bg-surface-bright/35 text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {autoScan ? "On" : "Off"}
            </button>
          </div>
        </div>
      </div>

      <FilterControlsSection
        layout="popover"
        shownCount={shownCount}
        totalCount={totalCount}
        collection={collection}
        collectionOptions={collectionOptions}
        collectionLabels={collectionLabels}
        dateFilter={dateFilter}
        dateOptions={dateOptions}
        timeFilter={timeFilter}
        timeOptions={timeOptions}
        sortBy={sortBy}
        sortOrder={sortOrder}
        burstEnabled={burstEnabled}
        burstThresholdSeconds={burstThresholdSeconds}
        bestPerGroupOnly={bestPerGroupOnly}
        burstGroupCount={burstGroupCount}
        burstPhotoCount={burstPhotoCount}
        hasSelection={hasSelection}
        hasActiveFilters={false}
        customListNames={customListNames}
        photoListNames={photoListNames}
        onCollectionChange={onCollectionChange}
        onDateSelect={onDateSelect}
        onTimeSelect={onTimeSelect}
        onSortByChange={onSortByChange}
        onToggleSortOrder={onToggleSortOrder}
        onToggleBurst={onToggleBurst}
        onBurstThresholdChange={onBurstThresholdChange}
        onToggleBestPerGroupOnly={onToggleBestPerGroupOnly}
        onOpenCustomDate={onOpenCustomDate}
        onOpenCustomTime={onOpenCustomTime}
        onResetFilters={onResetFilters}
        onCreateList={onCreateList}
        onTogglePhotoInList={onTogglePhotoInList}
        onRenameList={onRenameList}
        onRequestDeleteList={onRequestDeleteList}
      />

      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={onResetFilters}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-bright/35 hover:bg-surface-bright/60 text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>Reset all filters</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-full bg-surface-bright/60 hover:bg-surface-bright/80 text-on-surface font-medium transition-colors"
        >
          Done
        </button>
      </div>
    </div>
  );
};
