import React, { useEffect, useState } from "react";
import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import { MAX_BURST_THRESHOLD_SECONDS, MIN_BURST_THRESHOLD_SECONDS } from "../hooks/useBurstGroups";
import { CUSTOM_DATE_OPTION, CUSTOM_TIME_OPTION } from "../hooks/usePhotoFilter";
import type { SortBy, SortOrder } from "../types/nfview";

export interface FilterControlsSectionProps {
  readonly layout: "sidebar" | "popover";
  readonly shownCount: number;
  readonly totalCount: number;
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
}

export const FilterControlsSection: React.FC<FilterControlsSectionProps> = ({
  layout,
  shownCount,
  totalCount,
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
}) => {
  const [newListName, setNewListName] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");

  const isCustomListSelected = collection.startsWith("List: ");
  const activeListName = isCustomListSelected ? collection.slice(6) : "";

  useEffect(() => {
    setIsRenaming(false);
    setRenameDraft("");
  }, [activeListName]);

  const selectClass =
    "w-full h-8 px-2.5 rounded-xl bg-surface-container-lowest/70 text-on-surface border border-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/80 focus:border-primary";

  const collectionField = (
    <label className="block space-y-1 min-w-0">
      <span className="text-[11px] text-on-surface-variant">Collection</span>
      <select
        value={collection}
        onChange={(e) => onCollectionChange(e.target.value)}
        className={selectClass}
      >
        {collectionOptions.map((opt) => (
          <option key={opt} value={opt} className="bg-surface-container text-on-surface">
            {collectionLabels?.[opt] ?? opt}
          </option>
        ))}
      </select>
    </label>
  );

  const sortField = (
    <label className="block space-y-1 min-w-0">
      <span className="text-[11px] text-on-surface-variant">
        {layout === "popover" ? "Sort order" : "Sort"}
      </span>
      <div className="flex items-center gap-1.5">
        <select
          value={sortBy}
          onChange={(e) => onSortByChange(e.target.value as SortBy)}
          className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-surface-container-lowest/70 text-on-surface border border-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/80 focus:border-primary"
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
          aria-label={`Sort order: ${sortOrder}. Click to toggle`}
          className="h-8 px-2.5 rounded-xl bg-surface-bright/45 hover:bg-surface-bright/70 text-on-surface font-mono text-[11px] shrink-0 transition-colors"
        >
          {sortOrder === "Descending" ? "Desc" : "Asc"}
        </button>
      </div>
    </label>
  );

  const dateField = (
    <label className="space-y-1 min-w-0">
      <span className="text-[11px] text-on-surface-variant">
        {layout === "popover" ? "Capture Date" : "Date"}
      </span>
      <select
        value={dateFilter}
        onChange={(e) => {
          if (e.target.value === CUSTOM_DATE_OPTION) onOpenCustomDate();
          else onDateSelect(e.target.value);
        }}
        className={selectClass}
      >
        {dateOptions.map((opt) => (
          <option key={opt} value={opt} className="bg-surface-container text-on-surface">
            {opt}
          </option>
        ))}
      </select>
    </label>
  );

  const timeField = (
    <label className="space-y-1 min-w-0">
      <span className="text-[11px] text-on-surface-variant">
        {layout === "popover" ? "Capture Time" : "Time"}
      </span>
      <select
        value={timeFilter}
        onChange={(e) => {
          if (e.target.value === CUSTOM_TIME_OPTION) onOpenCustomTime();
          else onTimeSelect(e.target.value);
        }}
        className={selectClass}
      >
        {timeOptions.map((opt) => (
          <option key={opt} value={opt} className="bg-surface-container text-on-surface">
            {opt}
          </option>
        ))}
      </select>
    </label>
  );

  const listManageControls = isCustomListSelected && (
    isRenaming ? (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = renameDraft.trim();
          if (trimmed && trimmed !== activeListName) {
            onRenameList(activeListName, trimmed);
          }
          setIsRenaming(false);
        }}
        className="flex items-center gap-1.5"
      >
        <input
          type="text"
          value={renameDraft}
          onChange={(e) => setRenameDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setIsRenaming(false);
            }
          }}
          placeholder="List name…"
          aria-label="Rename custom list"
          autoComplete="off"
          autoFocus
          className="flex-1 min-w-0 h-7 px-2.5 rounded-full bg-surface-container-lowest/80 border border-primary/60 text-on-surface text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/80"
        />
        <button
          type="submit"
          disabled={!renameDraft.trim()}
          className="h-7 px-2.5 rounded-full bg-primary-container text-on-primary-fixed text-[11px] font-semibold shrink-0 disabled:opacity-40 transition-colors"
        >
          Save
        </button>
        <button
          type="button"
          onClick={() => setIsRenaming(false)}
          className="h-7 px-2 rounded-full bg-surface-bright/40 hover:bg-surface-bright/65 text-on-surface-variant text-[11px] shrink-0 transition-colors"
        >
          Cancel
        </button>
      </form>
    ) : (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setRenameDraft(activeListName);
            setIsRenaming(true);
          }}
          className="flex-1 flex items-center justify-center gap-1 py-1 px-2.5 rounded-full bg-surface-bright/35 hover:bg-surface-bright/60 text-[11px] text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <Pencil className="w-3 h-3 shrink-0" />
          <span className="truncate">
            {layout === "popover" ? `Rename “${activeListName}”` : "Rename list"}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onRequestDeleteList(activeListName)}
          className="flex items-center justify-center gap-1 py-1 px-2.5 rounded-full bg-surface-bright/35 hover:bg-error/20 text-[11px] text-on-surface-variant hover:text-error transition-colors shrink-0"
        >
          <Trash2 className="w-3 h-3 shrink-0" />
          <span>{layout === "popover" ? "Delete list" : "Delete"}</span>
        </button>
      </div>
    )
  );

  return (
    <>
      {/* Filter, Date & Sort */}
      <div className="space-y-2.5">
        {layout === "sidebar" && (
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-on-surface-variant">
              FILTER &amp; SORT
            </span>
            <span className="text-[11px] text-on-surface-variant font-mono tabular-nums">
              {shownCount}/{totalCount}
            </span>
          </div>
        )}

        {layout === "popover" ? (
          <div className="grid grid-cols-2 gap-3">
            {collectionField}
            {sortField}
            {dateField}
            {timeField}
          </div>
        ) : (
          <>
            {collectionField}
            {listManageControls}
            {sortField}
            <div className="grid grid-cols-2 gap-2">
              {dateField}
              {timeField}
            </div>
          </>
        )}

        {/* Custom Lists */}
        <div className={layout === "popover" ? "pt-2 border-t border-white/[0.08] space-y-2" : "space-y-2 pt-0.5"}>
          {layout === "popover" && (
            <span className="block text-[11px] text-on-surface-variant font-medium">Custom Lists</span>
          )}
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
              placeholder={layout === "popover" ? "Create new list…" : "New custom list…"}
              aria-label="New custom list name"
              autoComplete="off"
              className="flex-1 min-w-0 h-8 px-3 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] text-on-surface text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/80 focus:border-primary"
            />
            <button
              type="submit"
              className={`h-8 px-3 rounded-full text-[11px] shrink-0 transition-colors ${
                layout === "popover"
                  ? "bg-primary-container text-on-primary-fixed font-semibold hover:brightness-110"
                  : "bg-surface-bright/50 hover:bg-surface-bright/75 text-on-surface font-medium"
              }`}
            >
              {layout === "popover" ? "Create" : "Add"}
            </button>
          </form>

          {customListNames.length > 0 && (
            <div className="space-y-1">
              {layout === "sidebar" && (
                <span className="block text-[11px] text-on-surface-variant">Toggle current photo in a list</span>
              )}
              <div className="flex flex-wrap gap-1.5">
                {customListNames.map((name) => {
                  const isMember = photoListNames.includes(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      disabled={!hasSelection}
                      onClick={() => onTogglePhotoInList(name, isMember)}
                      title={isMember ? `Remove current photo from ${name}` : `Add current photo to ${name}`}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium disabled:opacity-40 transition-colors ${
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

          {layout === "popover" && listManageControls}
        </div>

        {layout === "sidebar" && hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-full bg-surface-bright/35 hover:bg-surface-bright/60 text-[11px] text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset filters</span>
          </button>
        )}
      </div>

      {/* Burst Groups */}
      <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between">
          <span
            className={
              layout === "popover"
                ? "text-[11px] text-on-surface-variant font-medium"
                : "text-[11px] font-semibold tracking-wider text-on-surface-variant"
            }
          >
            {layout === "popover" ? "Burst Groups" : "BURST GROUPS"}
          </span>
          <button
            type="button"
            onClick={onToggleBurst}
            title={burstEnabled ? "Turn off burst grouping" : "Group photos taken close together into bursts"}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-[transform,background-color,color] active:scale-95 ${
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
              className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between transition-[transform,background-color,color] active:scale-95 ${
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
    </>
  );
};
