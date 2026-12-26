import React, { useEffect, useMemo, useState } from "react";
import { FolderOpen, X } from "lucide-react";
import { studioApi, type ExportSource } from "../api/client";

export interface CopyExportModalProps {
  readonly open: boolean;
  readonly sourceFolder: string;
  readonly folderName: string;
  readonly recommendedCount: number;
  readonly favouritesCount: number;
  readonly listCounts: ReadonlyArray<{ name: string; count: number }>;
  readonly activeCollection?: string;
  readonly mode: "sharpness" | "stacking";
  readonly onClose: () => void;
  readonly onCopied: (message: string) => void;
}

// Option value: "recommended" | "favourites" | "list:<name>"
type SourceValue = string;

const slug = (text: string) =>
  text
    .trim()
    .replace(/[<>:"/\\|?*]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/[. ]+$/, "") || "list";

export const CopyExportModal: React.FC<CopyExportModalProps> = ({
  open,
  sourceFolder,
  folderName,
  recommendedCount,
  favouritesCount,
  listCounts,
  activeCollection,
  mode,
  onClose,
  onCopied,
}) => {
  const defaultParent = sourceFolder.replace(/[\\/][^\\/]+$/, "") || sourceFolder;
  const [parentDir, setParentDir] = useState(defaultParent);
  const [sourceValue, setSourceValue] = useState<SourceValue>("recommended");
  const [newName, setNewName] = useState("");
  const [nameEdited, setNameEdited] = useState(false);
  const [createSubfolder, setCreateSubfolder] = useState(true);
  const [imagesOnly, setImagesOnly] = useState(false);
  const [includeReports, setIncludeReports] = useState(false);
  const [copying, setCopying] = useState(false);
  const [error, setError] = useState("");

  const options = useMemo(
    () => [
      {
        value: "recommended",
        label: mode === "stacking" ? "Recommended (stackable photos)" : "Recommended (sharpest photos)",
        count: recommendedCount,
        suffix: mode === "stacking" ? "stackable" : "focused",
      },
      { value: "favourites", label: "Favourites", count: favouritesCount, suffix: "favourites" },
      ...listCounts.map((l) => ({
        value: `list:${l.name}`,
        label: `List: ${l.name}`,
        count: l.count,
        suffix: slug(l.name),
      })),
    ],
    [recommendedCount, favouritesCount, listCounts, mode]
  );

  const selected = options.find((o) => o.value === sourceValue) ?? options[0];

  // Reset when the modal opens: prefer the active collection if non-empty, else the first non-empty source.
  useEffect(() => {
    if (!open) return;
    let preferredValue: SourceValue | null = null;
    if (activeCollection === "Favourites") preferredValue = "favourites";
    else if (activeCollection?.startsWith("List: ")) preferredValue = `list:${activeCollection.slice(6)}`;
    const preferred = preferredValue ? options.find((o) => o.value === preferredValue && o.count > 0) : null;
    const first = preferred ?? options.find((o) => o.count > 0) ?? options[0];
    setSourceValue(first.value);
    setNameEdited(false);
    setError("");
    setParentDir(defaultParent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep the suggested folder name in sync with the chosen source until the user edits it.
  useEffect(() => {
    if (!nameEdited) setNewName(`${folderName}-${selected.suffix}`);
  }, [selected.suffix, folderName, nameEdited]);

  if (!open) return null;

  const browseParent = async () => {
    try {
      const res = await studioApi.chooseDirectory(parentDir);
      if (res.path) setParentDir(res.path);
    } catch {
      // ignore
    }
  };

  const handleCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setCopying(true);
    try {
      let source: ExportSource = "recommended";
      let listName = "";
      if (selected.value === "favourites") source = "favourites";
      else if (selected.value.startsWith("list:")) {
        source = "list";
        listName = selected.value.slice(5);
      }
      const summary = await studioApi.copyRecommended(
        parentDir,
        newName,
        includeReports && !imagesOnly,
        source,
        listName,
        createSubfolder,
        !imagesOnly
      );
      onCopied(`Copied ${summary.copied} photos into ${summary.destination}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Copy failed.");
    } finally {
      setCopying(false);
    }
  };

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4 overscroll-contain"
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Export originals"
        onSubmit={handleCopy}
        className="w-full max-w-md rounded-2xl bg-surface-container/85 liquid-glass overflow-hidden overscroll-contain"
      >
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-on-surface">Export Originals</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="w-7 h-7 rounded-full bg-surface-bright/40 hover:bg-surface-bright/70 text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          <p className="text-on-surface-variant">
            Copies your selected originals safely without altering your source folder or adding hidden app files.
          </p>

          <label className="block space-y-1.5">
            <span className="text-on-surface-variant font-medium">Export from</span>
            <select
              value={selected.value}
              onChange={(e) => setSourceValue(e.target.value)}
              className="w-full h-8 px-3 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/80 focus:border-primary"
            >
              {options.map((o) => (
                <option key={o.value} value={o.value} disabled={o.count === 0} className="bg-surface-container">
                  {o.label} ({o.count})
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1.5">
            <span className="text-on-surface-variant font-medium">
              {createSubfolder ? "Parent folder" : "Destination folder"}
            </span>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={parentDir}
                aria-label={createSubfolder ? "Parent folder" : "Destination folder"}
                onChange={(e) => setParentDir(e.target.value)}
                className="flex-1 min-w-0 h-8 px-3 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
              />
              <button
                type="button"
                onClick={browseParent}
                className="h-8 px-3 rounded-full bg-surface-bright/45 hover:bg-surface-bright/70 text-on-surface flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                Browse
              </button>
            </div>
          </div>

          {createSubfolder && (
            <label className="block space-y-1.5">
              <span className="text-on-surface-variant font-medium">New folder name</span>
              <input
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setNameEdited(true);
                }}
                className="w-full h-8 px-3 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
              />
            </label>
          )}

          <div className="space-y-2 pt-0.5">
            <label className="flex items-center gap-2 text-on-surface-variant cursor-pointer">
              <input
                type="checkbox"
                checked={createSubfolder}
                onChange={(e) => setCreateSubfolder(e.target.checked)}
                className="rounded border-white/20 bg-surface-container-lowest"
              />
              Create new subfolder
            </label>

            <label className="flex items-center gap-2 text-on-surface-variant cursor-pointer">
              <input
                type="checkbox"
                checked={imagesOnly}
                onChange={(e) => {
                  setImagesOnly(e.target.checked);
                  if (e.target.checked) setIncludeReports(false);
                }}
                className="rounded border-white/20 bg-surface-container-lowest"
              />
              Export images only (skip .xmp / .pp3 / .dop sidecar files)
            </label>

            <label className={`flex items-center gap-2 ${imagesOnly ? "text-on-surface-variant/45 cursor-not-allowed" : "text-on-surface-variant cursor-pointer"}`}>
              <input
                type="checkbox"
                checked={includeReports && !imagesOnly}
                disabled={imagesOnly}
                onChange={(e) => setIncludeReports(e.target.checked)}
                className="rounded border-white/20 bg-surface-container-lowest disabled:opacity-40"
              />
              Also export CSV and HTML culling reports
            </label>
          </div>

          {error && <p className="text-[11px] text-error">{error}</p>}
        </div>

        <div className="px-6 py-3.5 border-t border-white/[0.08] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-full bg-surface-bright/40 hover:bg-surface-bright/65 text-xs text-on-surface-variant"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={copying || selected.count === 0}
            className="h-8 px-5 rounded-full bg-primary-container text-on-primary-fixed text-xs font-semibold disabled:opacity-50"
          >
            {copying ? "Copying…" : `Export ${selected.count} Photo${selected.count === 1 ? "" : "s"}`}
          </button>
        </div>
      </form>
    </div>
  );
};
