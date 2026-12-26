import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FolderOpen,
  HelpCircle,
  PanelRight,
  Plus,
  RefreshCw,
  Settings,
  Star,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { RecentFolderItem, ViewMode } from "../types/nfview";
import { FolderNavigator } from "./FolderNavigator";

export interface TopBarProps {
  readonly folderName: string;
  readonly folderPath: string;
  readonly recentFolders: RecentFolderItem[];
  readonly folderMenuOpen: boolean;
  readonly onFolderMenuOpenChange: (open: boolean) => void;
  readonly busy: boolean;
  readonly scanDone: number;
  readonly scanTotal: number;
  readonly totalCount: number;
  readonly recommendedCount: number;
  readonly canExport?: boolean;
  readonly viewMode: ViewMode;
  readonly hasSelection: boolean;
  readonly customListNames: string[];
  readonly listCounts?: Record<string, number>;
  readonly photoListNames: string[];
  readonly listMenuOpen: boolean;
  readonly onListMenuOpenChange: (open: boolean) => void;
  readonly inspectorOpen?: boolean;
  readonly onToggleInspector?: () => void;
  readonly filterOpen: boolean;
  readonly hasActiveFilters: boolean;
  readonly editorLabel: string;
  readonly editorPathHint: string;
  readonly openingEditor?: boolean;
  readonly onChooseFolder: () => void;
  readonly onOpenFolderByPath: (path: string) => Promise<boolean> | void;
  readonly onRemoveRecentFolder: (path: string) => void;
  readonly onClearRecentFolders: () => void;
  readonly onRescan: () => void;
  readonly onCancelScan: () => void;
  readonly onViewModeChange: (mode: ViewMode) => void;
  readonly onToggleFilterPopover: () => void;
  readonly onRevealExplorer: () => void;
  readonly onOpenEditor: () => void;
  readonly onOpenCustomize: () => void;
  readonly onOpenHelp: () => void;
  readonly onOpenCopyModal: () => void;
  readonly onTogglePhotoInList: (listName: string, currentlyInList: boolean) => void;
  readonly onCreateListWithPhoto: (listName: string) => Promise<boolean> | boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  folderName,
  folderPath,
  recentFolders,
  folderMenuOpen,
  onFolderMenuOpenChange,
  busy,
  scanDone,
  scanTotal,
  totalCount,
  recommendedCount,
  canExport,
  viewMode,
  hasSelection,
  customListNames,
  listCounts,
  photoListNames,
  listMenuOpen,
  onListMenuOpenChange,
  inspectorOpen = false,
  onToggleInspector,
  filterOpen,
  hasActiveFilters,
  editorLabel,
  editorPathHint,
  openingEditor = false,
  onChooseFolder,
  onOpenFolderByPath,
  onRemoveRecentFolder,
  onClearRecentFolders,
  onRescan,
  onCancelScan,
  onViewModeChange,
  onToggleFilterPopover,
  onRevealExplorer,
  onOpenEditor,
  onOpenCustomize,
  onOpenHelp,
  onOpenCopyModal,
  onTogglePhotoInList,
  onCreateListWithPhoto,
}) => {
  const [newListName, setNewListName] = useState("");
  const [creatingList, setCreatingList] = useState(false);
  const folderMenuRef = useRef<HTMLDivElement | null>(null);
  const listMenuRef = useRef<HTMLDivElement | null>(null);
  const newListInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!folderMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (folderMenuRef.current && !folderMenuRef.current.contains(e.target as Node)) {
        onFolderMenuOpenChange(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onFolderMenuOpenChange(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [folderMenuOpen, onFolderMenuOpenChange]);

  useEffect(() => {
    if (!listMenuOpen) return;
    const focusTimer = window.setTimeout(() => {
      newListInputRef.current?.focus();
    }, 20);
    const onPointerDown = (e: MouseEvent) => {
      if (listMenuRef.current && !listMenuRef.current.contains(e.target as Node)) {
        onListMenuOpenChange(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onListMenuOpenChange(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [listMenuOpen, onListMenuOpenChange]);

  const handleCreateAndAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed || creatingList) return;
    setCreatingList(true);
    try {
      const ok = await onCreateListWithPhoto(trimmed);
      if (ok) {
        setNewListName("");
        onListMenuOpenChange(false);
      }
    } finally {
      setCreatingList(false);
    }
  };

  return (
    <header className="fixed top-4 left-4 right-4 sm:left-6 sm:right-6 z-40 max-w-7xl mx-auto rounded-full bg-surface-container/70 liquid-glass px-3.5 sm:px-5 py-2 flex items-center justify-between gap-2 sm:gap-3">
      {/* Left: Brand + Folder Pill + Rescan */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
        <div className="flex items-center gap-2 pr-0.5 sm:pr-1 shrink-0">
          <img
            src="/NFView.png"
            alt="NFView"
            width={28}
            height={28}
            className="w-7 h-7 rounded-lg object-contain shrink-0"
          />
          <span className="hidden sm:inline text-[15px] font-semibold tracking-tight text-on-surface">
            NFView
          </span>
        </div>

        <div ref={folderMenuRef} className="relative min-w-0">
          <button
            type="button"
            onClick={() => {
              onListMenuOpenChange(false);
              onFolderMenuOpenChange(!folderMenuOpen);
            }}
            aria-expanded={folderMenuOpen}
            aria-haspopup="dialog"
            title={folderPath ? `${folderPath} · Click for Recent & Explorer (Ctrl+O for OS dialog)` : "Switch folder (Recent & Explorer)"}
            className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-full text-on-surface text-xs font-medium transition-[transform,background-color,color,opacity] duration-200 ease-studio active:scale-95 max-w-[140px] sm:max-w-[200px] lg:max-w-[240px] ${
              folderMenuOpen
                ? "bg-primary/20 text-primary"
                : "bg-surface-bright/40 hover:bg-surface-bright/65"
            }`}
          >
            <FolderOpen className={`w-3.5 h-3.5 shrink-0 ${folderMenuOpen ? "text-primary" : "text-on-surface-variant"}`} aria-hidden="true" />
            <span className="truncate">
              {folderName || "Open folder…"} ·{" "}
              <span className="tabular-nums text-on-surface-variant">
                {busy ? `${scanDone}/${Math.max(scanTotal, totalCount)}` : `${totalCount} files`}
              </span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${folderMenuOpen ? "rotate-180 text-primary" : "text-on-surface-variant"}`}
              aria-hidden="true"
            />
          </button>

          {folderMenuOpen && (
            <div
              role="dialog"
              aria-label="Recent folders and folder explorer"
              className="absolute left-0 top-full mt-2.5 w-[320px] sm:w-[360px] rounded-2xl bg-surface-container-high/95 liquid-glass p-3.5 shadow-2xl border border-white/[0.09] z-50 overscroll-contain"
            >
              <FolderNavigator
                variant="popover"
                currentFolder={folderPath}
                recentFolders={recentFolders}
                onOpenFolder={onOpenFolderByPath}
                onChooseNativeFolder={onChooseFolder}
                onRemoveRecent={onRemoveRecentFolder}
                onClearRecent={onClearRecentFolders}
                onAfterSelect={() => onFolderMenuOpenChange(false)}
              />
            </div>
          )}
        </div>

        {busy ? (
          <button
            type="button"
            onClick={onCancelScan}
            title="Stop scan"
            aria-label="Stop scan"
            className="w-8 h-8 rounded-full bg-error/15 hover:bg-error/25 text-error flex items-center justify-center transition-[transform,background-color,color] active:scale-95 shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onRescan}
            title="Rescan folder (S)"
            aria-label="Rescan folder"
            className="w-8 h-8 rounded-full bg-surface-bright/30 hover:bg-surface-bright/55 text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-[transform,background-color,color] duration-200 active:scale-95 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Center: Segmented Loupe / Grid + Filter & Date Trigger (always visible even on split-screen widths) */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center p-1 rounded-full bg-surface-container-lowest/60">
          <button
            type="button"
            onClick={() => onViewModeChange("loupe")}
            className={`px-2.5 sm:px-4 py-1 rounded-full text-xs font-medium transition-[transform,background-color,color] duration-200 ease-studio active:scale-95 ${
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
            className={`px-2.5 sm:px-4 py-1 rounded-full text-xs font-medium transition-[transform,background-color,color] duration-200 ease-studio active:scale-95 ${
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
          aria-expanded={filterOpen}
          className={`relative flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs font-medium transition-[transform,background-color,color] duration-200 ease-studio active:scale-95 ${
            filterOpen || hasActiveFilters
              ? "bg-primary/20 text-primary"
              : "bg-surface-bright/30 hover:bg-surface-bright/55 text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            Filter<span className="hidden lg:inline"> &amp; Date</span>
          </span>
          {hasActiveFilters && (
            <span className="w-1.5 h-1.5 rounded-full bg-primary" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Right: External Actions + Inspector Toggle + Primary Export Pill */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <div ref={listMenuRef} className="relative">
          <button
            type="button"
            onClick={() => {
              onFolderMenuOpenChange(false);
              onListMenuOpenChange(!listMenuOpen);
            }}
            disabled={!hasSelection}
            aria-label="Add photo to a collection"
            aria-expanded={listMenuOpen}
            title={
              photoListNames.length
                ? `In: ${photoListNames.join(", ")} · Click to add, remove, or create a list (M)`
                : "Add photo to a list or create a new list (M)"
            }
            className={`flex items-center justify-center w-9 h-9 rounded-full transition-[transform,background-color,color,opacity] active:scale-95 disabled:opacity-35 ${
              photoListNames.length
                ? "text-amber-300 bg-amber-300/10 hover:bg-amber-300/20"
                : "text-on-surface-variant hover:text-amber-300 hover:bg-surface-bright/45"
            }`}
          >
            <Star className={`w-4 h-4 ${photoListNames.length ? "fill-current" : ""}`} aria-hidden="true" />
          </button>
          {listMenuOpen && (
            <div
              role="menu"
              aria-label="Choose a collection"
              className="absolute right-0 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 top-full z-50 mt-2 w-64 rounded-2xl border border-white/10 bg-surface-container/95 liquid-glass p-2.5 shadow-2xl space-y-2 overscroll-contain"
            >
              <span className="block px-1.5 pt-0.5 text-[11px] font-semibold tracking-wider text-on-surface-variant">
                ADD PHOTO TO A LIST
              </span>

              {customListNames.length > 0 && (
                <div className="max-h-48 overflow-y-auto glass-scroll space-y-0.5 overscroll-contain">
                  {customListNames.map((name) => {
                    const isMember = photoListNames.includes(name);
                    const count = listCounts?.[name];
                    return (
                      <button
                        key={name}
                        type="button"
                        role="menuitem"
                        onClick={() => onTogglePhotoInList(name, isMember)}
                        className={`group w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs transition-colors ${
                          isMember
                            ? "bg-amber-300/10 text-on-surface hover:bg-error/15"
                            : "text-on-surface hover:bg-surface-bright/50"
                        }`}
                      >
                        {isMember ? (
                          <Check className="w-3.5 h-3.5 text-tertiary shrink-0" aria-hidden="true" />
                        ) : (
                          <Star className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                        )}
                        <span className="flex-1 truncate">{name}</span>
                        {typeof count === "number" && (
                          <span className="text-[11px] font-mono tabular-nums text-on-surface-variant">
                            {count}
                          </span>
                        )}
                        {isMember ? (
                          <span className="text-[11px] font-medium text-tertiary group-hover:text-error">
                            <span className="group-hover:hidden">Added</span>
                            <span className="hidden group-hover:inline">Remove</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-on-surface-variant">Add</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <form
                onSubmit={handleCreateAndAdd}
                className={`flex items-center gap-1.5 ${
                  customListNames.length > 0 ? "pt-2 border-t border-white/[0.08]" : ""
                }`}
              >
                <input
                  ref={newListInputRef}
                  type="text"
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="New list name…"
                  aria-label="New list name"
                  autoComplete="off"
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-full bg-surface-container-lowest/80 border border-white/[0.10] text-on-surface text-xs placeholder:text-on-surface-variant/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/80 focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={!newListName.trim() || creatingList}
                  title="Create list and add current photo"
                  className="h-8 px-2.5 rounded-full bg-primary-container text-on-primary-fixed text-[11px] font-semibold flex items-center gap-1 shrink-0 hover:brightness-110 transition-[transform,filter,opacity] active:scale-95 disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </form>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onRevealExplorer}
          disabled={!hasSelection}
          title="Show in Explorer (Ctrl+E)"
          aria-label="Show in File Explorer"
          className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full text-on-surface-variant hover:bg-surface-bright/45 hover:text-on-surface disabled:opacity-35 transition-[transform,background-color,color,opacity] active:scale-95"
        >
          <FolderOpen className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenEditor();
          }}
          disabled={!hasSelection || openingEditor}
          title={editorPathHint ? `Open in ${editorLabel} (${editorPathHint})` : `Open in ${editorLabel}`}
          className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-bright/30 hover:bg-surface-bright/55 text-xs font-medium text-on-surface-variant hover:text-on-surface disabled:opacity-35 transition-[transform,background-color,color,opacity] active:scale-95"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{openingEditor ? "Opening…" : editorLabel}</span>
        </button>

        <button
          type="button"
          onClick={onOpenCustomize}
          title="Overlay, Grid & Editor Settings"
          aria-label="Overlay, grid, and editor settings"
          className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full text-on-surface-variant hover:bg-surface-bright/45 hover:text-on-surface transition-[transform,background-color,color] active:scale-95"
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          title="Keyboard shortcuts (?)"
          aria-label="Keyboard shortcuts"
          className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full text-on-surface-variant hover:bg-surface-bright/45 hover:text-on-surface transition-[transform,background-color,color] active:scale-95"
        >
          <HelpCircle className="w-4 h-4" aria-hidden="true" />
        </button>

        {viewMode === "loupe" && onToggleInspector && (
          <button
            type="button"
            onClick={onToggleInspector}
            aria-label="Toggle Inspector panel"
            aria-pressed={inspectorOpen}
            title={inspectorOpen ? "Hide Inspector panel (I)" : "Show Inspector panel (I)"}
            className={`hidden sm:flex items-center justify-center w-8 h-8 rounded-full transition-[transform,background-color,color] active:scale-95 ${
              inspectorOpen
                ? "bg-primary/20 text-primary"
                : "text-on-surface-variant hover:bg-surface-bright/45 hover:text-on-surface"
            }`}
          >
            <PanelRight className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCopyModal}
          disabled={!(canExport ?? (!busy && recommendedCount > 0))}
          title={busy && canExport
            ? "Export Favourites or custom lists while the scan finishes"
            : busy
              ? "Wait for the scan to finish before exporting recommended photos"
              : "Export Recommended, Favourites, or a custom list"}
          className="flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-full bg-primary-container text-on-primary-fixed font-semibold text-xs shadow-[inset_0_1px_0_0_rgba(255,255,255,0.3)] hover:brightness-110 transition-[transform,filter,opacity] duration-200 active:scale-95 disabled:opacity-40"
        >
          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
};
