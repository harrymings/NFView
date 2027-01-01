export interface CustomGuide {
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  angle: number; // degrees -180..180
  color: string;
}

export interface OverlaySettings {
  af_color: string;
  peaking_color: string;
  grid_cols: number;
  grid_rows: number;
  grid_width: number;
  grid_color: string;
  custom_guides: CustomGuide[];
  editor_path: string;
  auto_scan?: boolean;
}

export interface ReviewState {
  favourites: string[];
  rejected: string[];
  locked: string[];
  lists: Record<string, string[]>;
  listTotals?: Record<string, number>;
  rotations?: Record<string, number>;
}

export interface PhotoItem {
  key: string;
  name: string;
  score: number | null;
  scoreLabel: string;
  pending: boolean;
  error: string;
  recommended: boolean;
  timestamp: number;
  mtime: number;
  hasCaptureTime?: boolean;
}

export interface RecentFolderItem {
  path: string;
  name: string;
  parent: string;
}

export interface DirectoryEntry {
  name: string;
  path: string;
}

export interface DirectoryListing {
  current: string;
  currentName: string;
  parent: string | null;
  directPhotoCount: number;
  breadcrumbs: DirectoryEntry[];
  drives: DirectoryEntry[];
  folders: DirectoryEntry[];
  accessDenied?: boolean;
}

export interface StudioStateResponse {
  folder: string;
  folderName: string;
  busy: boolean;
  scanDone: number;
  scanTotal: number;
  statusMessage: string;
  keepPercent: number;
  cutoff: number | null;
  mode: "sharpness" | "stacking";
  initialKey: string | null;
  detectedEditor?: string;
  settings: OverlaySettings;
  review: ReviewState;
  recentFolders?: RecentFolderItem[];
  photos: PhotoItem[];
}

export interface PhotoMetadata {
  captured: string;
  camera: string;
  lens: string;
  focalLength: string;
  focusMode: string;
  aperture: string;
  shutter: string;
  iso: string;
}

export interface PhotoDetails {
  key: string;
  etag?: string;
  width: number;
  height: number;
  source: string;
  fileSizeMb: number;
  metadataText: string;
  metadata: PhotoMetadata;
  focusBoxes: [number, number, number, number][];
  focusNote: string;
  histogram: {
    r: number[];
    g: number[];
    b: number[];
  };
}

export type ViewMode = "loupe" | "grid";
export type ToolMode = "zoom" | "pan";
export type SortBy = "Score" | "Filename" | "Capture date / time" | "File modified";
export type SortOrder = "Descending" | "Ascending";

export interface CustomDateRange {
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
}

export interface CustomTimeRange {
  fromMin: number; // 0..1439
  toMin: number; // 0..1439
}
