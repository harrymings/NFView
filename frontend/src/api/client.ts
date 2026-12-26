import type {
  DirectoryListing,
  OverlaySettings,
  PhotoDetails,
  RecentFolderItem,
  ReviewState,
  StudioStateResponse,
} from "../types/nfview";

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
  } catch {
    throw new Error(
      "Cannot reach NFView backend — if NFView was closed or updated, please close this window and reopen NFView."
    );
  }
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof payload.error === "string" ? payload.error : `Request failed (${res.status})`);
  }
  return payload as T;
}

export const thumbUrl = (key: string, rot = 0, rev = 0): string =>
  `/api/thumb?key=${encodeURIComponent(key)}${rot ? `&rot=${rot}` : ""}${rev ? `&v=${rev}` : ""}`;
export const previewUrl = (key: string, rot = 0, rev = 0): string =>
  `/api/preview?key=${encodeURIComponent(key)}${rot ? `&rot=${rot}` : ""}${rev ? `&v=${rev}` : ""}`;

export const studioApi = {
  getState: () => requestJson<StudioStateResponse>("/api/state"),
  getDetails: (key: string, signal?: AbortSignal) =>
    requestJson<PhotoDetails>(`/api/details?key=${encodeURIComponent(key)}`, signal ? { signal } : undefined),
  ping: () => requestJson<{ ok: boolean }>("/api/ping", { method: "POST", body: "{}" }),
  scan: (force = false) =>
    requestJson<StudioStateResponse>("/api/scan", { method: "POST", body: JSON.stringify({ force }) }),
  cancelScan: () =>
    requestJson<{ ok: boolean }>("/api/scan", { method: "POST", body: JSON.stringify({ action: "cancel" }) }),
  setKeepPercent: (keepPercent: number) =>
    requestJson<StudioStateResponse>("/api/keep-percent", {
      method: "POST",
      body: JSON.stringify({ keepPercent }),
    }),
  setMode: (mode: "sharpness" | "stacking") =>
    requestJson<StudioStateResponse>("/api/mode", { method: "POST", body: JSON.stringify({ mode }) }),
  chooseFolder: () =>
    requestJson<{ chosen: string | null; state: StudioStateResponse }>("/api/folder/choose", {
      method: "POST",
      body: "{}",
    }),
  openFolder: (path: string) =>
    requestJson<StudioStateResponse>("/api/folder/open", {
      method: "POST",
      body: JSON.stringify({ path }),
    }),
  listDirectory: (path?: string, signal?: AbortSignal) =>
    requestJson<DirectoryListing>(
      path ? `/api/fs/list?path=${encodeURIComponent(path)}` : "/api/fs/list",
      signal ? { signal } : undefined
    ),
  removeRecentFolder: (path: string) =>
    requestJson<{ recentFolders: RecentFolderItem[] }>("/api/folder/recent/remove", {
      method: "POST",
      body: JSON.stringify({ path }),
    }),
  clearRecentFolders: () =>
    requestJson<{ recentFolders: RecentFolderItem[] }>("/api/folder/recent/remove", {
      method: "POST",
      body: JSON.stringify({ clearAll: true }),
    }),
  chooseDirectory: (initialDir: string) =>
    requestJson<{ path: string | null }>("/api/choose-directory", {
      method: "POST",
      body: JSON.stringify({ initialDir }),
    }),
  updateSettings: (settings: Partial<OverlaySettings>) =>
    requestJson<{ settings: OverlaySettings }>("/api/settings", {
      method: "POST",
      body: JSON.stringify(settings),
    }),
  reviewAction: (body: { action: string; key?: string; listName?: string; newName?: string }) =>
    requestJson<{ review: ReviewState }>("/api/review", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  revealInExplorer: (key: string) =>
    requestJson<{ ok: boolean }>("/api/reveal", { method: "POST", body: JSON.stringify({ key }) }),
  openInEditor: (key: string) =>
    requestJson<{ ok: boolean; launched?: boolean; alreadyOpen?: boolean }>("/api/open-editor", {
      method: "POST",
      body: JSON.stringify({ key }),
    }),
  deletePhoto: (key: string) =>
    requestJson<StudioStateResponse>("/api/delete", { method: "POST", body: JSON.stringify({ key }) }),
  copyRecommended: (
    parentDir: string,
    folderName: string,
    includeReports: boolean,
    source: ExportSource = "recommended",
    listName = "",
    createSubfolder = true,
    includeSidecars = true
  ) =>
    requestJson<{ copied: number; skipped: number; destination: string; reports: string[] }>("/api/copy", {
      method: "POST",
      body: JSON.stringify({
        parentDir,
        folderName,
        includeReports,
        source,
        listName,
        createSubfolder,
        includeSidecars,
      }),
    }),
};

export type ExportSource = "recommended" | "favourites" | "list";
