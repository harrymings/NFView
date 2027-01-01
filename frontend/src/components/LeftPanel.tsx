import React, { useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  FolderOpen,
  Grid,
  Hand,
  Pin,
  PinOff,
  Search,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  SunMedium,
} from "lucide-react";
import type { RecentFolderItem, SortBy, SortOrder, ToolMode } from "../types/nfview";
import { FilterControlsSection } from "./FilterControlsSection";
import { FolderNavigator } from "./FolderNavigator";

export interface LeftPanelProps {
  readonly open: boolean;
  readonly pinned: boolean;
  readonly currentFolder: string;
  readonly recentFolders: RecentFolderItem[];
  readonly keepPercent: number;
  readonly recommendedCount: number;
  readonly totalCount: number;
  readonly shownCount: number;
  readonly busy: boolean;
  readonly autoScan: boolean;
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
  readonly onChooseFolder: () => void;
  readonly onOpenFolderByPath: (path: string) => Promise<boolean> | void;
  readonly onRemoveRecentFolder: (path: string) => void;
  readonly onClearRecentFolders: () => void;
  readonly onKeepPercentChange: (pct: number) => void;
  readonly onModeChange: (mode: "sharpness" | "stacking") => void;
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
  currentFolder,
  recentFolders,
  keepPercent,
  recommendedCount,
  totalCount,
  shownCount,
  busy,
  autoScan,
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
  onChooseFolder,
  onOpenFolderByPath,
  onRemoveRecentFolder,
  onClearRecentFolders,
  onKeepPercentChange,
  onModeChange,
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
  const [foldersExpanded, setFoldersExpanded] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("nfview.leftFoldersOpen") !== "0";
    } catch {
      return true;
    }
  });

  const toggleFoldersExpanded = () => {
    setFoldersExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("nfview.leftFoldersOpen", next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={onExpand}
        title="Open Filter & Sharpness panel (B)"
        aria-label="Open Filter & Sharpness panel"
        className="fixed left-4 top-20 z-30 px-2.5 py-1.5 rounded-full bg-surface-container/65 liquid-glass text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/50 flex items-center gap-1 text-[11px] font-medium transition-[transform,background-color,color] active:scale-95"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    );
  }

  return (
    <aside className="fixed left-6 top-20 z-30 w-[264px] max-h-[calc(100vh-10.5rem)] overflow-y-auto glass-scroll overscroll-contain rounded-2xl bg-surface-container/65 liquid-glass p-4 flex flex-col gap-3.5 text-xs">
      {/* Header with Pin & Collapse */}
      <div className="flex items-center justify-between -mt-0.5 pb-1 border-b border-white/[0.08]">
        <span className="text-[11px] font-semibold tracking-wider text-on-surface">
          FILTER &amp; SHARPNESS
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onTogglePin}
            aria-label={pinned ? "Unpin left panel" : "Pin left panel"}
            title={pinned ? "Unpin panel (floats & auto-hides on stage click)" : "Pin panel beside photo (non-blocking)"}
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
            aria-label="Collapse Filter & Sharpness panel"
            title="Collapse panel (B)"
            className="w-6 h-6 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/45 flex items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 0. Collapsible Recent Folders & In-App Folder Explorer */}
      <div className="rounded-xl bg-surface-container-lowest/55 p-3 space-y-2.5">
        <button
          type="button"
          onClick={toggleFoldersExpanded}
          aria-expanded={foldersExpanded}
          className="w-full flex items-center justify-between text-[11px] font-semibold tracking-wider text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <span className="flex items-center gap-1.5">
            <FolderOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>FOLDERS</span>
          </span>
          <span className="flex items-center gap-1.5">
            {recentFolders.length > 0 && (
              <span className="font-mono tabular-nums text-[11px] text-primary font-medium">
                {recentFolders.length}
              </span>
            )}
            {foldersExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </span>
        </button>

        {foldersExpanded && (
          <FolderNavigator
            variant="sidebar"
            currentFolder={currentFolder}
            recentFolders={recentFolders}
            onOpenFolder={onOpenFolderByPath}
            onChooseNativeFolder={onChooseFolder}
            onRemoveRecent={onRemoveRecentFolder}
            onClearRecent={onClearRecentFolders}
          />
        )}
      </div>

      {/* 1. Sharpness Cutoff & Ranking Mode */}
      <div className="rounded-xl bg-surface-container-lowest/55 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wider text-on-surface-variant flex items-center gap-1.5">
            SHARPNESS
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

        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-full bg-surface-container-lowest/80">
          <button
            type="button"
            onClick={() => onModeChange("sharpness")}
            className={`py-1 rounded-full text-[11px] font-medium transition-colors ${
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
            className={`py-1 rounded-full text-[11px] font-medium transition-colors ${
              mode === "stacking"
                ? "bg-surface-bright/75 text-primary font-semibold"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            Stacking
          </button>
        </div>

        <div className="pt-1 border-t border-white/[0.06] flex items-center justify-between gap-2">
          <span className="text-[11px] text-on-surface-variant">Auto-scan on open</span>
          <button
            type="button"
            aria-pressed={autoScan}
            onClick={onToggleAutoScan}
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-colors ${
              autoScan
                ? "bg-primary/20 text-primary"
                : "bg-surface-bright/35 text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {autoScan ? "On" : "Off"}
          </button>
        </div>

        {!autoScan && !busy && (
          <button
            type="button"
            onClick={onRescan}
            className="w-full py-1.5 rounded-full bg-surface-bright/40 hover:bg-surface-bright/65 text-on-surface text-[11px] font-medium transition-colors active:scale-95"
          >
            Scan scores now
          </button>
        )}
      </div>

      {/* 2. Shared Filter, Date, Sort, Custom Lists & Burst Groups */}
      <FilterControlsSection
        layout="sidebar"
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
        hasActiveFilters={hasActiveFilters}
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

      {/* 3. Loupe Inspection & Overlay Tools */}
      <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
        <span className="block text-[11px] font-semibold tracking-wider text-on-surface-variant">
          INSPECTION TOOLS
        </span>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onToggleAf}
            aria-pressed={showAf}
            title="Autofocus points (A)"
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-[transform,background-color,color] active:scale-95 ${
              showAf
                ? "bg-secondary/20 text-secondary"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
            }`}
          >
            <Crosshair className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>AF</span>
          </button>

          <button
            type="button"
            onClick={onTogglePeaking}
            aria-pressed={showPeaking}
            title="Focus peaking (K)"
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-[transform,background-color,color] active:scale-95 ${
              showPeaking
                ? "bg-primary/20 text-primary"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Peaking</span>
          </button>

          <button
            type="button"
            onClick={onToggleClipping}
            aria-pressed={showClipping}
            title="Highlight & Shadow Clipping (J)"
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-[transform,background-color,color] active:scale-95 ${
              showClipping
                ? "bg-error/20 text-error"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
            }`}
          >
            <SunMedium className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Clip</span>
          </button>

          <button
            type="button"
            onClick={onToggleGrid}
            aria-pressed={showGrid}
            title="Grid & Custom Guides (T)"
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-[transform,background-color,color] active:scale-95 ${
              showGrid
                ? "bg-surface-bright/75 text-on-surface"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
            }`}
          >
            <Grid className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Grid</span>
          </button>

          <button
            type="button"
            onClick={onToggleCompare}
            aria-pressed={compareActive}
            title="Swipe Compare (C)"
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-[transform,background-color,color] active:scale-95 ${
              compareActive
                ? "bg-primary-container text-on-primary-fixed font-semibold"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
            }`}
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{compareActive ? "End" : "Compare"}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCustomize}
            title="Customize AF/Peaking colors, Grid dimensions, Guides & Editor"
            className="px-2.5 py-1.5 rounded-xl bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40 flex items-center gap-1.5 transition-[transform,background-color,color] active:scale-95"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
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
            className="flex-1 px-2.5 py-1.5 rounded-xl bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40 flex items-center justify-center gap-1.5 transition-[transform,background-color,color] active:scale-95"
          >
            {toolMode === "pan" ? <Hand className="w-3.5 h-3.5" aria-hidden="true" /> : <Search className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{toolMode === "pan" ? "Pan" : "Zoom"}</span>
          </button>

          <button
            type="button"
            onClick={onResetZoom}
            title="Click to reset zoom to Fit (0)"
            className="px-2.5 py-1.5 rounded-xl bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40 font-mono tabular-nums transition-[transform,background-color,color] active:scale-95"
          >
            {zoomLabel}
          </button>

          <button
            type="button"
            onClick={onToggleFilmstrip}
            aria-pressed={showFilmstrip}
            title={showFilmstrip ? "Collapse thumbnail strip (H)" : "Expand thumbnail strip (H)"}
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition-[transform,background-color,color] active:scale-95 ${
              showFilmstrip
                ? "bg-surface-bright/65 text-on-surface"
                : "bg-surface-container-lowest/55 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/40"
            }`}
          >
            {showFilmstrip ? <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>Strip</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
