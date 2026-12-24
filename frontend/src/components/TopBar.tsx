import React, { useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FolderOpen,
  HelpCircle,
  RefreshCw,
  Settings,
  Star,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { ViewMode } from "../types/nfview";

export interface TopBarProps {
  readonly folderName: string;
  readonly folderPath: string;
  readonly busy: boolean;
  readonly scanDone: number;
  readonly scanTotal: number;
  readonly totalCount: number;
  readonly recommendedCount: number;
  readonly canExport?: boolean;
  readonly viewMode: ViewMode;
  readonly hasSelection: boolean;
  readonly customListNames: string[];
  readonly photoListNames: string[];
  readonly filterOpen: boolean;
  readonly hasActiveFilters: boolean;
  readonly editorLabel: string;
  readonly editorPathHint: string;
  readonly openingEditor?: boolean;
  readonly onChooseFolder: () => void;
  readonly onRescan: () => void;
  readonly onCancelScan: () => void;
  readonly onViewModeChange: (mode: ViewMode) => void;
  readonly onToggleFilterPopover: () => void;
  readonly onRevealExplorer: () => void;
  readonly onOpenEditor: () => void;
  readonly onOpenCustomize: () => void;
  readonly onOpenHelp: () => void;
  readonly onOpenCopyModal: () => void;
  readonly onAddPhotoToList: (listName: string) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  folderName,
  folderPath,
  busy,
  scanDone,
  scanTotal,
  totalCount,
  recommendedCount,
  canExport,
  viewMode,
  hasSelection,
  customListNames,
  photoListNames,
  filterOpen,
  hasActiveFilters,
  editorLabel,
  editorPathHint,
  openingEditor = false,
  onChooseFolder,
  onRescan,
  onCancelScan,
  onViewModeChange,
  onToggleFilterPopover,
  onRevealExplorer,
  onOpenEditor,
  onOpenCustomize,
  onOpenHelp,
  onOpenCopyModal,
  onAddPhotoToList,
}) => {
  const [listMenuOpen, setListMenuOpen] = useState(false);

  return (
    <header className="fixed top-4 left-6 right-6 z-40 max-w-7xl mx-auto rounded-full bg-surface-container/70 liquid-glass px-5 py-2 flex items-center justify-between gap-3">
      {/* Left: Brand + Folder Pill + Rescan */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 pr-1">
          <img
            src="/NFView.png"
            alt="NFView"
            className="w-7 h-7 rounded-lg object-contain shrink-0"
          />
          <span className="text-[15px] font-semibold tracking-tight text-on-surface">
            NFView
          </span>
        </div>

        <button
          type="button"
          onClick={onChooseFolder}
          disabled={busy}
          title={folderPath || "Choose photo folder (Ctrl+O)"}
          className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-bright/40 hover:bg-surface-bright/65 text-on-surface text-xs font-medium transition-all duration-200 ease-studio active:scale-95 disabled:opacity-50 max-w-[240px]"
        >
          <FolderOpen className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
          <span className="truncate">
            {folderName || "Open folder…"} ·{" "}
            <span className="tabular-nums text-on-surface-variant">
              {busy ? `${scanDone}/${Math.max(scanTotal, totalCount)}` : `${totalCount} files`}
            </span>
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
        </button>

        {busy ? (
          <button
            type="button"
            onClick={onCancelScan}
            title="Stop scan"
            className="w-8 h-8 rounded-full bg-error/15 hover:bg-error/25 text-error flex items-center justify-center transition-all active:scale-95"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onRescan}
            title="Rescan folder (S)"
            className="w-8 h-8 rounded-full bg-surface-bright/30 hover:bg-surface-bright/55 text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-all duration-200 active:scale-95"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Center: Segmented Loupe / Grid + Filter & Date Trigger */}
      <div className="hidden md:flex items-center gap-2">
        <div className="flex items-center p-1 rounded-full bg-surface-container-lowest/60">
          <button
            type="button"
            onClick={() => onViewModeChange("loupe")}
            className={`px-4 py-1 rounded-full text-xs font-medium transition-all duration-200 ease-studio active:scale-95 ${
              viewMode === "loupe"
                ? "bg-surface-bright/75 text-primary font-semibold"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/35"
            }`}
          >
            Loupe
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("grid")}
            className={`px-4 py-1 rounded-full text-xs font-medium transition-all duration-200 ease-studio active:scale-95 ${
              viewMode === "grid"
                ? "bg-surface-bright/75 text-primary font-semibold"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/35"
            }`}
          >
            Grid
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleFilterPopover}
          className={`relative flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all duration-200 ease-studio active:scale-95 ${
            filterOpen || hasActiveFilters
              ? "bg-primary/20 text-primary"
              : "bg-surface-bright/30 hover:bg-surface-bright/55 text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Filter &amp; Date</span>
          {hasActiveFilters && (
            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
          )}
        </button>
      </div>

      {/* Right: External Actions + Inspector Toggle + Primary Export Pill */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div
          className="relative"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setListMenuOpen(false);
          }}
        >
          <button
            type="button"
            onClick={() => setListMenuOpen((open) => !open)}
            disabled={!hasSelection}
            aria-label="Add photo to a collection"
            aria-expanded={listMenuOpen}
            title={photoListNames.length ? `Photo is in: ${photoListNames.join(", ")}. Add to another list` : "Add photo to a list"}
            className={`flex items-center justify-center w-9 h-9 rounded-full transition-all active:scale-95 disabled:opacity-35 ${
              photoListNames.length
                ? "text-amber-300 bg-amber-300/10 hover:bg-amber-300/20"
                : "text-on-surface-variant hover:text-amber-300 hover:bg-surface-bright/45"
            }`}
          >
            <Star className={`w-4 h-4 ${photoListNames.length ? "fill-current" : ""}`} />
          </button>
          {listMenuOpen && (
            <div
              role="menu"
              aria-label="Choose a collection"
              className="absolute left-1/2 top-full z-50 mt-2 w-52 -translate-x-1/2 rounded-2xl border border-white/10 bg-surface-container/95 liquid-glass p-2 shadow-2xl"
            >
              <span className="block px-2 py-1.5 text-[10px] font-semibold tracking-wider text-on-surface-variant">
                ADD PHOTO TO A LIST
              </span>
              {customListNames.length ? customListNames.map((name) => {
                const isMember = photoListNames.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    role="menuitem"
                    disabled={isMember}
                    onClick={() => {
                      onAddPhotoToList(name);
                      setListMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs text-on-surface hover:bg-surface-bright/50 disabled:opacity-60"
                  >
                    {isMember ? <Check className="w-3.5 h-3.5 text-tertiary" /> : <Star className="w-3.5 h-3.5 text-amber-300" />}
                    <span className="flex-1 truncate">{name}</span>
                    <span className="text-[10px] text-on-surface-variant">{isMember ? "Added" : "Add"}</span>
                  </button>
                );
              }) : (
                <p className="px-2.5 py-2 text-xs text-on-surface-variant">Create a list in Filter &amp; Sort first.</p>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onRevealExplorer}
          disabled={!hasSelection}
          title="Show in Explorer (Ctrl+E)"
          className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full text-on-surface-variant hover:bg-surface-bright/45 hover:text-on-surface disabled:opacity-35 transition-all active:scale-95"
        >
          <FolderOpen className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenEditor();
          }}
          disabled={!hasSelection || openingEditor}
          title={editorPathHint ? `Open in ${editorLabel} (${editorPathHint})` : `Open in ${editorLabel}`}
          className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-bright/30 hover:bg-surface-bright/55 text-xs font-medium text-on-surface-variant hover:text-on-surface disabled:opacity-35 transition-all active:scale-95"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span>{openingEditor ? "Opening…" : editorLabel}</span>
        </button>

        <button
          type="button"
          onClick={onOpenCustomize}
          title="Overlay, Grid & Editor Settings"
          className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full text-on-surface-variant hover:bg-surface-bright/45 hover:text-on-surface transition-all active:scale-95"
        >
          <Settings className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          title="Keyboard shortcuts (?)"
          className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full text-on-surface-variant hover:bg-surface-bright/45 hover:text-on-surface transition-all active:scale-95"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenCopyModal}
          disabled={!(canExport ?? (!busy && recommendedCount > 0))}
          title={busy && canExport
            ? "Export Favourites or custom lists while the scan finishes"
            : busy
              ? "Wait for the scan to finish before exporting recommended photos"
              : "Export Recommended, Favourites, or a custom list"}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-primary-container text-on-primary-fixed font-semibold text-xs shadow-[inset_0_1px_0_0_rgba(255,255,255,0.3)] hover:brightness-110 transition-all duration-200 active:scale-95 disabled:opacity-40"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
};
