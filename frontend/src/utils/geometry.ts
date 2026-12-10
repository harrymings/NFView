export function hexToRgb(color: string, fallback: [number, number, number] = [230, 185, 76]): [number, number, number] {
  const raw = color.trim().replace(/^#/, "");
  const normalized = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  if (normalized.length !== 6) return fallback;
  const parsed = Number.parseInt(normalized, 16);
  if (Number.isNaN(parsed)) return fallback;
  return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255];
}

export function clipGuideLine(
  cx: number,
  cy: number,
  angleDeg: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): [number, number, number, number] | null {
  if (x1 <= x0 || y1 <= y0) return null;
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  let tMin = -Infinity;
  let tMax = Infinity;

  if (Math.abs(dx) < 1e-12) {
    if (cx < x0 || cx > x1) return null;
  } else {
    const tx0 = (x0 - cx) / dx;
    const tx1 = (x1 - cx) / dx;
    tMin = Math.max(tMin, Math.min(tx0, tx1));
    tMax = Math.min(tMax, Math.max(tx0, tx1));
  }

  if (Math.abs(dy) < 1e-12) {
    if (cy < y0 || cy > y1) return null;
  } else {
    const ty0 = (y0 - cy) / dy;
    const ty1 = (y1 - cy) / dy;
    tMin = Math.max(tMin, Math.min(ty0, ty1));
    tMax = Math.min(tMax, Math.max(ty0, ty1));
  }

  if (tMin >= tMax || !Number.isFinite(tMin) || !Number.isFinite(tMax)) return null;
  return [cx + tMin * dx, cy + tMin * dy, cx + tMax * dx, cy + tMax * dy];
}

const NATURAL_SPLIT_RE = /(\d+)/;

export function naturalCompare(a: string, b: string): number {
  const partsA = a.split(NATURAL_SPLIT_RE);
  const partsB = b.split(NATURAL_SPLIT_RE);
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i += 1) {
    const pa = partsA[i] ?? "";
    const pb = partsB[i] ?? "";
    if (pa === pb) continue;
    const na = /^\d+$/.test(pa) ? Number(pa) : null;
    const nb = /^\d+$/.test(pb) ? Number(pb) : null;
    if (na !== null && nb !== null) {
      if (na !== nb) return na - nb;
    } else {
      const ca = pa.toLowerCase();
      const cb = pb.toLowerCase();
      if (ca < cb) return -1;
      if (ca > cb) return 1;
    }
  }
  return 0;
}

export function formatMinutes(mins: number): string {
  const m = Math.max(0, Math.min(1439, Math.round(mins)));
  const hh = String(Math.floor(m / 60)).padStart(2, "0");
  const mm = String(m % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function formatDateYmd(unixSeconds: number): string {
  if (!unixSeconds || unixSeconds <= 0) return "";
  const d = new Date(unixSeconds * 1000);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export interface DragZoomInput {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  altKey: boolean;
  zoom: number;
  availW: number;
  availH: number;
}

export interface DragZoomResult {
  direction: "in" | "out";
  valid: boolean;
  nextZoom: number;
  snapToFit: boolean;
}

export function computeDragZoomTarget({
  startX,
  startY,
  curX,
  curY,
  altKey,
  zoom,
  availW,
  availH,
}: DragZoomInput): DragZoomResult {
  const x0 = Math.min(startX, curX);
  const y0 = Math.min(startY, curY);
  const x1 = Math.max(startX, curX);
  const y1 = Math.max(startY, curY);
  const boxW = x1 - x0;
  const boxH = y1 - y0;
  const direction: "in" | "out" = altKey || (curX < startX && curY < startY) ? "out" : "in";

  if (direction === "out") {
    const dragDist = Math.hypot(boxW, boxH);
    const valid = dragDist >= 18;
    const refDist = Math.max(160, Math.min(availW, availH) * 0.55);
    const outFactor = Math.pow(2, -(dragDist / refDist) * 2.2);
    if (zoom > 1.02) {
      const rawZoom = zoom * outFactor;
      if (rawZoom <= 1.05) {
        return { direction: "out", valid, nextZoom: 1, snapToFit: true };
      }
      return { direction: "out", valid, nextZoom: rawZoom, snapToFit: false };
    }
    return {
      direction: "out",
      valid,
      nextZoom: Math.max(0.25, zoom * outFactor),
      snapToFit: false,
    };
  }

  const valid = boxW >= 14 && boxH >= 14;
  const nextZoom = Math.max(
    1,
    Math.min(8, zoom * Math.min(availW / Math.max(1, boxW), availH / Math.max(1, boxH)))
  );
  return { direction: "in", valid, nextZoom, snapToFit: false };
}
