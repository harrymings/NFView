import React, { useEffect, useState } from "react";
import {
  ArrowUp,
  Check,
  ChevronRight,
  Clock,
  Folder,
  FolderOpen,
  HardDrive,
  Loader2,
  X,
} from "lucide-react";
import { studioApi } from "../api/client";
import type { DirectoryListing, RecentFolderItem } from "../types/nfview";

export interface FolderNavigatorProps {
  readonly variant: "popover" | "sidebar";
  readonly currentFolder: string;
  readonly recentFolders: RecentFolderItem[];
  readonly onOpenFolder: (path: string) => Promise<boolean> | void;
  readonly onChooseNativeFolder: () => void;
  readonly onRemoveRecent: (path: string) => void;
  readonly onClearRecent: () => void;
  readonly onAfterSelect?: () => void;
}

const normFolder = (p: string): string =>
  p.replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();

const getDrivePrefix = (p: string): string => {
  const win = p.match(/^([a-zA-Z]:)/);
  if (win) return win[1].toUpperCase();
  if (p.startsWith("/")) return "/";
  return "";
};

export const FolderNavigator: React.FC<FolderNavigatorProps> = React.memo(
  ({
    variant,
    currentFolder,
    recentFolders,
    onOpenFolder,
    onChooseNativeFolder,
    onRemoveRecent,
    onClearRecent,
    onAfterSelect,
  }) => {
    const [tab, setTab] = useState<"recent" | "explorer">("recent");
    const [browsePath, setBrowsePath] = useState<string>(currentFolder);
    const [listing, setListing] = useState<DirectoryListing | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [openingPath, setOpeningPath] = useState<string | null>(null);

    useEffect(() => {
      if (currentFolder) {
        setBrowsePath(currentFolder);
      }
    }, [currentFolder]);

    useEffect(() => {
      if (tab !== "explorer") return;
      let cancelled = false;
      const controller = new AbortController();
      setLoading(true);
      setError(null);
      studioApi
        .listDirectory(browsePath || undefined, controller.signal)
        .then((res) => {
          if (cancelled) return;
          setListing(res);
        })
        .catch((err) => {
          if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
          setError(err instanceof Error ? err.message : "Could not read folder.");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
        controller.abort();
      };
    }, [tab, browsePath]);

    const currentNorm = currentFolder ? normFolder(currentFolder) : "";
    const activeDrive = listing ? getDrivePrefix(listing.current) : getDrivePrefix(browsePath);
    const listMaxH = variant === "popover" ? "max-h-64" : "max-h-44";

    const handleOpen = async (path: string) => {
      if (openingPath) return;
      if (currentNorm && normFolder(path) === currentNorm) {
        onAfterSelect?.();
        return;
      }
      setOpeningPath(path);
      try {
        await onOpenFolder(path);
        onAfterSelect?.();
      } finally {
        setOpeningPath(null);
      }
    };

    const isBrowsedCurrent = Boolean(listing && currentNorm && normFolder(listing.current) === currentNorm);

    return (
      <div className="flex flex-col gap-2.5 text-xs">
        {/* Segmented tabs + Native Browse shortcut */}
        <div className="flex items-center gap-1.5">
          <div
            role="tablist"
            aria-label="Folder switcher views"
            className="flex-1 grid grid-cols-2 gap-0.5 p-0.5 rounded-full bg-surface-container-lowest/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "recent"}
              onClick={() => setTab("recent")}
              className={`py-1 px-2 rounded-full text-[11px] font-medium flex items-center justify-center gap-1 transition-colors ${
                tab === "recent"
                  ? "bg-surface-bright/75 text-primary font-semibold"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Recent</span>
              {recentFolders.length > 0 && (
                <span className="tabular-nums opacity-75">{recentFolders.length}</span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "explorer"}
              onClick={() => setTab("explorer")}
              className={`py-1 px-2 rounded-full text-[11px] font-medium flex items-center justify-center gap-1 transition-colors ${
                tab === "explorer"
                  ? "bg-surface-bright/75 text-primary font-semibold"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <HardDrive className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Explorer</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onAfterSelect?.();
              onChooseNativeFolder();
            }}
            title="Windows Folder Dialog (Ctrl+O)"
            aria-label="Browse folder with Windows dialog"
            className="h-7 px-2 rounded-full bg-surface-bright/35 hover:bg-surface-bright/60 text-on-surface-variant hover:text-on-surface text-[11px] font-medium flex items-center gap-1 shrink-0 transition-colors active:scale-95"
          >
            <FolderOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{variant === "popover" ? "Browse…" : "OS"}</span>
          </button>
        </div>

        {/* RECENT TAB */}
        {tab === "recent" && (
          <div className="space-y-1.5">
            {recentFolders.length === 0 ? (
              <div className="py-5 px-2 text-center text-[11px] text-on-surface-variant">
                No recent folders yet. Switch to Explorer or click Browse to open a folder.
              </div>
            ) : (
              <div className={`${listMaxH} overflow-y-auto glass-scroll overscroll-contain space-y-1 pr-0.5`}>
                {recentFolders.map((item) => {
                  const isCurrent = Boolean(currentNorm && normFolder(item.path) === currentNorm);
                  const isOpening = openingPath === item.path;
                  return (
                    <div
                      key={item.path}
                      className={`group flex items-center gap-1.5 rounded-xl px-2 py-1.5 transition-colors ${
                        isCurrent
                          ? "bg-primary/15 text-on-surface border border-primary/25"
                          : "hover:bg-surface-bright/45 text-on-surface border border-transparent"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpen(item.path)}
                        disabled={Boolean(openingPath)}
                        title={item.path}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left disabled:opacity-60"
                      >
                        {isOpening ? (
                          <Loader2 className="w-3.5 h-3.5 text-primary animate-spin shrink-0" aria-hidden="true" />
                        ) : isCurrent ? (
                          <Check className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                        ) : (
                          <Folder className="w-3.5 h-3.5 text-on-surface-variant shrink-0" aria-hidden="true" />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium">{item.name}</span>
                          {item.parent && (
                            <span className="block truncate text-[11px] text-on-surface-variant">
                              {item.parent}
                            </span>
                          )}
                        </span>
                      </button>

                      {isCurrent ? (
                        <span className="text-[11px] font-medium text-primary shrink-0 px-1">
                          Open
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveRecent(item.path);
                          }}
                          title="Remove from recent history"
                          aria-label={`Remove ${item.name} from recent folders`}
                          className="w-6 h-6 rounded-full flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-error/15 opacity-70 group-hover:opacity-100 focus-visible:opacity-100 shrink-0 transition-colors"
                        >
                          <X className="w-3 h-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {recentFolders.length > 1 && (
              <div className="pt-1 border-t border-white/[0.06] flex justify-end">
                <button
                  type="button"
                  onClick={onClearRecent}
                  className="text-[11px] text-on-surface-variant hover:text-on-surface px-1.5 py-0.5 rounded transition-colors"
                >
                  Clear history
                </button>
              </div>
            )}
          </div>
        )}

        {/* EXPLORER TAB */}
        {tab === "explorer" && (
          <div className="space-y-2">
            {/* Drive pills */}
            {listing && listing.drives.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto glass-scroll pb-0.5">
                {listing.drives.map((drive) => {
                  const isDriveActive = getDrivePrefix(drive.path) === activeDrive;
                  return (
                    <button
                      key={drive.path}
                      type="button"
                      onClick={() => setBrowsePath(drive.path)}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono shrink-0 transition-colors ${
                        isDriveActive
                          ? "bg-primary/20 text-primary font-semibold"
                          : "bg-surface-bright/30 text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/50"
                      }`}
                    >
                      {drive.name}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Up button + Breadcrumbs */}
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                disabled={!listing?.parent || loading}
                onClick={() => listing?.parent && setBrowsePath(listing.parent)}
                title="Parent folder"
                aria-label="Go to parent folder"
                className="w-6 h-6 rounded-full bg-surface-bright/35 hover:bg-surface-bright/60 text-on-surface-variant hover:text-on-surface disabled:opacity-30 flex items-center justify-center shrink-0 transition-colors"
              >
                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <div className="flex-1 min-w-0 flex items-center gap-0.5 overflow-x-auto glass-scroll py-0.5 text-[11px]">
                {listing?.breadcrumbs.map((crumb, idx) => {
                  const isLast = idx === listing.breadcrumbs.length - 1;
                  return (
                    <React.Fragment key={crumb.path}>
                      {idx > 0 && (
                        <ChevronRight className="w-3 h-3 text-on-surface-variant/60 shrink-0" aria-hidden="true" />
                      )}
                      <button
                        type="button"
                        onClick={() => setBrowsePath(crumb.path)}
                        className={`px-1.5 py-0.5 rounded shrink-0 max-w-[120px] truncate transition-colors ${
                          isLast
                            ? "text-on-surface font-semibold bg-surface-bright/30"
                            : "text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/30"
                        }`}
                      >
                        {crumb.name}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            {/* Active browsed folder action row */}
            {listing && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-container-lowest/70 border border-white/[0.06] px-2.5 py-1.5">
                <div className="min-w-0">
                  <span className="block truncate text-xs font-medium text-on-surface">
                    {listing.currentName}
                  </span>
                  <span className="block text-[11px] tabular-nums text-on-surface-variant">
                    {listing.accessDenied
                      ? "Access denied"
                      : `${listing.directPhotoCount} ${listing.directPhotoCount === 1 ? "photo" : "photos"} here`}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isBrowsedCurrent || Boolean(openingPath) || Boolean(listing.accessDenied)}
                  onClick={() => handleOpen(listing.current)}
                  className="h-6 px-2.5 rounded-full bg-primary-container text-on-primary-fixed text-[11px] font-semibold shrink-0 hover:brightness-110 transition-[transform,filter,opacity] active:scale-95 disabled:opacity-45"
                >
                  {isBrowsedCurrent ? "Current" : openingPath === listing.current ? "Opening…" : "Open Here"}
                </button>
              </div>
            )}

            {/* Subfolder list */}
            {loading ? (
              <div className="py-5 flex items-center justify-center gap-2 text-[11px] text-on-surface-variant">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" aria-hidden="true" />
                <span>Loading folders…</span>
              </div>
            ) : error ? (
              <div className="py-4 px-2 text-center text-[11px] text-error">
                {error}
              </div>
            ) : listing && listing.folders.length === 0 ? (
              <div className="py-4 px-2 text-center text-[11px] text-on-surface-variant">
                {listing.accessDenied ? "Permission required to list this folder." : "No subfolders here."}
              </div>
            ) : (
              <div className={`${listMaxH} overflow-y-auto glass-scroll overscroll-contain space-y-0.5 pr-0.5`}>
                {listing?.folders.map((sub) => {
                  const isCurrent = Boolean(currentNorm && normFolder(sub.path) === currentNorm);
                  return (
                    <div
                      key={sub.path}
                      className={`group flex items-center gap-1 rounded-xl px-1.5 py-1 transition-colors ${
                        isCurrent
                          ? "bg-primary/15 text-on-surface"
                          : "hover:bg-surface-bright/45 text-on-surface"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setBrowsePath(sub.path)}
                        title={`Browse ${sub.path}`}
                        className="flex-1 min-w-0 flex items-center gap-2 px-1 py-0.5 text-left"
                      >
                        <Folder className="w-3.5 h-3.5 text-on-surface-variant shrink-0" aria-hidden="true" />
                        <span className="truncate text-xs">{sub.name}</span>
                        <ChevronRight
                          className="w-3 h-3 text-on-surface-variant/60 ml-auto opacity-0 group-hover:opacity-100 shrink-0"
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(openingPath)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpen(sub.path);
                        }}
                        aria-label={`Open folder ${sub.name}`}
                        className={`h-6 px-2 rounded-full text-[11px] font-medium shrink-0 transition-colors ${
                          isCurrent
                            ? "bg-primary/20 text-primary"
                            : "bg-surface-bright/35 hover:bg-primary-container hover:text-on-primary-fixed text-on-surface-variant"
                        }`}
                      >
                        {openingPath === sub.path ? "…" : isCurrent ? "Current" : "Open"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
);

FolderNavigator.displayName = "FolderNavigator";
