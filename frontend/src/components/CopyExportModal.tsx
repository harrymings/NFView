import React, { useState } from "react";
import { FolderOpen, X } from "lucide-react";
import { studioApi } from "../api/client";

export interface CopyExportModalProps {
  readonly open: boolean;
  readonly sourceFolder: string;
  readonly folderName: string;
  readonly recommendedCount: number;
  readonly mode: "sharpness" | "stacking";
  readonly onClose: () => void;
  readonly onCopied: (message: string) => void;
}

export const CopyExportModal: React.FC<CopyExportModalProps> = ({
  open,
  sourceFolder,
  folderName,
  recommendedCount,
  mode,
  onClose,
  onCopied,
}) => {
  const defaultParent = sourceFolder.replace(/[\\/][^\\/]+$/, "") || sourceFolder;
  const [parentDir, setParentDir] = useState(defaultParent);
  const [newName, setNewName] = useState(`${folderName}-${mode === "stacking" ? "stackable" : "focused"}`);
  const [includeReports, setIncludeReports] = useState(false);
  const [copying, setCopying] = useState(false);
  const [error, setError] = useState("");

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
      const summary = await studioApi.copyRecommended(parentDir, newName, includeReports);
      onCopied(`Copied ${summary.copied} photos into ${summary.destination}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Copy failed.");
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4">
      <form
        onSubmit={handleCopy}
        className="w-full max-w-md rounded-2xl bg-surface-container/85 liquid-glass overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-on-surface">
            Export {recommendedCount} Recommended Originals
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-surface-bright/40 hover:bg-surface-bright/70 text-on-surface-variant flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          <p className="text-on-surface-variant">
            Originals and sidecars (.xmp/.pp3/.dop) are copied safely without altering your source folder.
          </p>

          <div className="space-y-1.5">
            <span className="text-on-surface-variant font-medium">Parent folder</span>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={parentDir}
                onChange={(e) => setParentDir(e.target.value)}
                className="flex-1 h-8 px-3 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
              />
              <button
                type="button"
                onClick={browseParent}
                className="h-8 px-3 rounded-full bg-surface-bright/45 hover:bg-surface-bright/70 text-on-surface flex items-center gap-1.5"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Browse
              </button>
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-on-surface-variant font-medium">New folder name</span>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full h-8 px-3 rounded-full bg-surface-container-lowest/70 border border-white/[0.08] font-mono text-on-surface"
            />
          </label>

          <label className="flex items-center gap-2 text-on-surface-variant cursor-pointer">
            <input
              type="checkbox"
              checked={includeReports}
              onChange={(e) => setIncludeReports(e.target.checked)}
              className="rounded border-white/20 bg-surface-container-lowest"
            />
            Also export CSV and HTML culling reports
          </label>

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
            disabled={copying}
            className="h-8 px-5 rounded-full bg-primary-container text-on-primary-fixed text-xs font-semibold disabled:opacity-50"
          >
            {copying ? "Copying…" : `Export ${recommendedCount} Picks`}
          </button>
        </div>
      </form>
    </div>
  );
};
