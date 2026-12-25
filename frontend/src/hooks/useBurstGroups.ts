import type { PhotoItem } from "../types/nfview";
import { naturalCompare } from "../utils/geometry";

/**
 * Automatic burst grouping (pure functions, no backend changes).
 *
 * Grouping is based on the `timestamp` field the backend already supplies
 * per photo. Photos taken close together (within the threshold) belong to
 * the same burst, so a burst can be reviewed group by group instead of
 * photo by photo.
 *
 * A photo only counts as having a real capture time when its `timestamp`
 * differs from its `mtime`. The backend falls back to the file's
 * modification time when no EXIF capture time can be read
 * (`nfview/web_server.py`: `taken = modified` when `read_capture_timestamp`
 * returns None), so `timestamp === mtime` means "no real capture time".
 * Such photos are never grouped by mtime; they are shown as individual
 * photos after all timed photos. (A real capture time could in theory
 * coincide with the file mtime to the exact second; that photo would be
 * treated as untimed. That is a rare, harmless misclassification, and a
 * backend `hasExifTime` flag would be needed to do better.)
 */

export const DEFAULT_BURST_THRESHOLD_SECONDS = 2;
export const MIN_BURST_THRESHOLD_SECONDS = 1;
export const MAX_BURST_THRESHOLD_SECONDS = 10;

export function clampBurstThresholdSeconds(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_BURST_THRESHOLD_SECONDS;
  return Math.max(
    MIN_BURST_THRESHOLD_SECONDS,
    Math.min(MAX_BURST_THRESHOLD_SECONDS, Math.round(value))
  );
}

/** True when the photo has a real EXIF capture time (see note above). */
export function hasRealCaptureTime(photo: PhotoItem): boolean {
  if (typeof photo.hasCaptureTime === "boolean") return photo.hasCaptureTime;
  return photo.timestamp > 0 && photo.timestamp !== photo.mtime;
}

export interface BurstGroup {
  /** Stable id derived from the first photo's key. */
  id: string;
  /** Photos in capture-time order. Always 2 or more. */
  photos: PhotoItem[];
  /** Highest sharpness score in the group (null scores rank lowest). */
  best: PhotoItem;
  /** Capture time of the first photo (unix seconds). */
  startTime: number;
  /** Capture time of the last photo (unix seconds). */
  endTime: number;
}

export type BurstRow =
  | { kind: "group"; group: BurstGroup }
  | { kind: "photo"; photo: PhotoItem };

/** Highest-scoring photo; ties break by natural filename order. */
export function bestPhotoOfGroup(photos: readonly PhotoItem[]): PhotoItem {
  let best = photos[0];
  for (const photo of photos.slice(1)) {
    const bestScore = best.score ?? -Infinity;
    const score = photo.score ?? -Infinity;
    if (score > bestScore || (score === bestScore && naturalCompare(photo.name, best.name) < 0)) {
      best = photo;
    }
  }
  return best;
}

/**
 * Group photos into bursts.
 *
 * Timed photos are sorted by capture time; a photo joins the current
 * burst when it was taken within `thresholdSeconds` of the previous timed
 * photo, otherwise it starts a new burst. Runs of 2+ photos become group
 * rows; lone timed photos become single photo rows. Photos without a real
 * capture time are appended as single photo rows in their input order.
 */
export function groupBursts(photos: readonly PhotoItem[], thresholdSeconds: number): BurstRow[] {
  const threshold = clampBurstThresholdSeconds(thresholdSeconds);
  const timed = photos.filter(hasRealCaptureTime).sort((a, b) => {
    if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
    return naturalCompare(a.name, b.name);
  });
  const untimed = photos.filter((p) => !hasRealCaptureTime(p));

  const rows: BurstRow[] = [];
  let run: PhotoItem[] = [];
  const flushRun = () => {
    if (run.length >= 2) {
      const group: BurstGroup = {
        id: `burst:${run[0].key}`,
        photos: run,
        best: bestPhotoOfGroup(run),
        startTime: run[0].timestamp,
        endTime: run[run.length - 1].timestamp,
      };
      rows.push({ kind: "group", group });
    } else if (run.length === 1) {
      rows.push({ kind: "photo", photo: run[0] });
    }
    run = [];
  };

  for (const photo of timed) {
    const prev = run[run.length - 1];
    if (prev && photo.timestamp - prev.timestamp > threshold) flushRun();
    run.push(photo);
  }
  flushRun();

  for (const photo of untimed) rows.push({ kind: "photo", photo: photo });
  return rows;
}

/** Flatten burst rows back into a photo list (groups in capture order). */
export function flattenBurstRows(rows: readonly BurstRow[]): PhotoItem[] {
  const out: PhotoItem[] = [];
  for (const row of rows) {
    if (row.kind === "group") out.push(...row.group.photos);
    else out.push(row.photo);
  }
  return out;
}

/** Flatten burst rows keeping only the best photo of each group. */
export function flattenBurstRowsBestOnly(rows: readonly BurstRow[]): PhotoItem[] {
  const out: PhotoItem[] = [];
  for (const row of rows) {
    if (row.kind === "group") out.push(row.group.best);
    else out.push(row.photo);
  }
  return out;
}
