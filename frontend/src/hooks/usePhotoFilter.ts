import { useCallback, useEffect, useMemo, useState } from "react";
import type { CustomDateRange, CustomTimeRange, PhotoItem, ReviewState, SortBy, SortOrder } from "../types/nfview";
import { formatDateYmd, formatMinutes, naturalCompare } from "../utils/geometry";
import {
  DEFAULT_BURST_THRESHOLD_SECONDS,
  flattenBurstRows,
  flattenBurstRowsBestOnly,
  groupBursts,
  type BurstRow,
} from "./useBurstGroups";

export const CUSTOM_DATE_OPTION = "Custom date range…";
export const CUSTOM_TIME_OPTION = "Custom time range…";

export const TIME_BUCKETS = [
  "Any time",
  "Morning (05:00–11:59)",
  "Afternoon (12:00–16:59)",
  "Evening (17:00–19:59)",
  "Night (20:00–04:59)",
] as const;

export function usePhotoFilter(
  photos: PhotoItem[],
  review: ReviewState | undefined,
  options?: { busy?: boolean; folder?: string }
) {
  const busy = Boolean(options?.busy);
  const folder = options?.folder ?? "";
  const [collection, setCollection] = useState<string>("All photos");
  const [dateFilter, setDateFilter] = useState<string>("All dates");
  const [timeFilter, setTimeFilter] = useState<string>("Any time");
  const [customDateRange, setCustomDateRange] = useState<CustomDateRange | null>(null);
  const [customTimeRange, setCustomTimeRange] = useState<CustomTimeRange | null>(null);
  const [sortBy, setSortBy] = useState<SortBy>("Score");
  const [sortOrder, setSortOrder] = useState<SortOrder>("Descending");
  // Burst grouping: photos taken within the threshold of the previous
  // photo form a burst. Off by default; existing behaviour is unchanged
  // while it is off.
  const [burstEnabled, setBurstEnabled] = useState(false);
  const [burstThresholdSeconds, setBurstThresholdSeconds] = useState(DEFAULT_BURST_THRESHOLD_SECONDS);
  const [bestPerGroupOnly, setBestPerGroupOnly] = useState(false);
  const [frozenOrder, setFrozenOrder] = useState<{ sig: string; keys: string[] } | null>(null);

  const { dateOptions, timeOptions } = useMemo(() => {
    const dayCounts = new Map<string, number>();
    const hourCounts = new Map<number, number>();
    for (const p of photos) {
      if (!p.timestamp || p.timestamp <= 0) continue;
      const dt = new Date(p.timestamp * 1000);
      if (Number.isNaN(dt.getTime())) continue;
      const ymd = formatDateYmd(p.timestamp);
      if (ymd) dayCounts.set(ymd, (dayCounts.get(ymd) ?? 0) + 1);
      const hr = dt.getHours();
      hourCounts.set(hr, (hourCounts.get(hr) ?? 0) + 1);
    }

    const dates = [
      "All dates",
      ...Array.from(dayCounts.keys())
        .sort((a, b) => (a < b ? 1 : -1))
        .map((d) => `${d} (${dayCounts.get(d)})`),
    ];
    if (customDateRange) {
      dates.push(`Custom: ${customDateRange.from}..${customDateRange.to}`);
    }
    dates.push(CUSTOM_DATE_OPTION);

    const times = [
      ...TIME_BUCKETS,
      ...Array.from(hourCounts.keys())
        .sort((a, b) => a - b)
        .map((h) => `${String(h).padStart(2, "0")}:00–${String(h).padStart(2, "0")}:59 (${hourCounts.get(h)})`),
    ];
    if (customTimeRange) {
      times.push(`Custom: ${formatMinutes(customTimeRange.fromMin)}–${formatMinutes(customTimeRange.toMin)}`);
    }
    times.push(CUSTOM_TIME_OPTION);

    return { dateOptions: dates, timeOptions: times };
  }, [photos, customDateRange, customTimeRange]);

  const { collectionOptions, collectionLabels } = useMemo(() => {
    const present = new Set(photos.map((p) => p.key));
    const countPresent = (keys: string[] | undefined) =>
      (keys ?? []).reduce((n, k) => (present.has(k) ? n + 1 : n), 0);
    const recCount = photos.reduce((n, p) => (p.recommended ? n + 1 : n), 0);
    const base = ["All photos", "Recommended", "Favourites", "Rejected", "Locked"];
    const lists = Object.keys(review?.lists ?? {}).sort((a, b) => a.localeCompare(b));
    const opts = [...base, ...lists.map((name) => `List: ${name}`)];
    const labels: Record<string, string> = {
      "All photos": `All photos (${photos.length})`,
      Recommended: `Recommended (${recCount})`,
      Favourites: `Favourites (${countPresent(review?.favourites)})`,
      Rejected: `Rejected (${countPresent(review?.rejected)})`,
      Locked: `Locked (${countPresent(review?.locked)})`,
    };
    for (const name of lists) {
      const inFolder = countPresent(review?.lists?.[name]);
      const total = review?.listTotals?.[name] ?? inFolder;
      labels[`List: ${name}`] =
        total !== inFolder ? `List: ${name} (${inFolder} here · ${total} total)` : `List: ${name} (${inFolder})`;
    }
    return { collectionOptions: opts, collectionLabels: labels };
  }, [photos, review?.favourites, review?.rejected, review?.locked, review?.lists, review?.listTotals]);

  // Collection/date/time filtering only (no ordering). Burst grouping and
  // sorting are applied on top of this list below.
  const baseFilteredPhotos = useMemo(() => {
    const favSet = new Set(review?.favourites ?? []);
    const rejSet = new Set(review?.rejected ?? []);
    const lockSet = new Set(review?.locked ?? []);

    let list = photos.filter((p) => {
      if (collection === "Recommended" && !p.recommended) return false;
      if (collection === "Favourites" && !favSet.has(p.key)) return false;
      if (collection === "Rejected" && !rejSet.has(p.key)) return false;
      if (collection === "Locked" && !lockSet.has(p.key)) return false;
      if (collection.startsWith("List: ")) {
        const members = review?.lists?.[collection.slice(6)] ?? [];
        if (!members.includes(p.key)) return false;
      }

      const hasDate = dateFilter !== "All dates" && dateFilter !== CUSTOM_DATE_OPTION;
      const hasTime = timeFilter !== "Any time" && timeFilter !== CUSTOM_TIME_OPTION;
      if (!hasDate && !hasTime) return true;

      if (!p.timestamp || p.timestamp <= 0) return false;
      const dt = new Date(p.timestamp * 1000);
      if (Number.isNaN(dt.getTime())) return false;

      if (hasDate) {
        const ymd = formatDateYmd(p.timestamp);
        if (dateFilter.startsWith("Custom: ") && customDateRange) {
          if (ymd < customDateRange.from || ymd > customDateRange.to) return false;
        } else {
          const targetDay = dateFilter.split(" ", 1)[0];
          if (ymd !== targetDay) return false;
        }
      }

      if (hasTime) {
        if (timeFilter.startsWith("Custom: ") && customTimeRange) {
          const mins = dt.getHours() * 60 + dt.getMinutes();
          const { fromMin, toMin } = customTimeRange;
          if (fromMin <= toMin) {
            if (mins < fromMin || mins > toMin) return false;
          } else {
            if (mins < fromMin && mins > toMin) return false;
          }
        } else {
          const hr = dt.getHours();
          if (timeFilter.startsWith("Morning") && !(hr >= 5 && hr <= 11)) return false;
          else if (timeFilter.startsWith("Afternoon") && !(hr >= 12 && hr <= 16)) return false;
          else if (timeFilter.startsWith("Evening") && !(hr >= 17 && hr <= 19)) return false;
          else if (timeFilter.startsWith("Night") && !(hr >= 20 || hr <= 4)) return false;
          else if (/^\d{2}:/.test(timeFilter)) {
            const targetHr = Number.parseInt(timeFilter.slice(0, 2), 10);
            if (hr !== targetHr) return false;
          }
        }
      }

      return true;
    });

    return list;
  }, [photos, review, collection, dateFilter, timeFilter, customDateRange, customTimeRange]);

  // Burst rows are computed from the collection/date/time-filtered list.
  // When grouping is on, the displayed order is capture-time order
  // (rows order), which supersedes the sort controls.
  const burstRows: BurstRow[] | null = useMemo(
    () => (burstEnabled ? groupBursts(baseFilteredPhotos, burstThresholdSeconds) : null),
    [burstEnabled, baseFilteredPhotos, burstThresholdSeconds]
  );

  const liveSortedPhotos = useMemo(() => {
    if (burstEnabled && burstRows) {
      return bestPerGroupOnly ? flattenBurstRowsBestOnly(burstRows) : flattenBurstRows(burstRows);
    }
    const dir = sortOrder === "Descending" ? -1 : 1;
    return [...baseFilteredPhotos].sort((a, b) => {
      if (sortBy === "Score") {
        const sa = a.score ?? -Infinity;
        const sb = b.score ?? -Infinity;
        if (sa !== sb) return (sa - sb) * dir;
        return naturalCompare(a.name, b.name) * dir;
      }
      if (sortBy === "Filename") {
        return naturalCompare(a.name, b.name) * dir;
      }
      if (sortBy === "File modified") {
        if (a.mtime !== b.mtime) return (a.mtime - b.mtime) * dir;
        return naturalCompare(a.name, b.name) * dir;
      }
      if (a.timestamp !== b.timestamp) return (a.timestamp - b.timestamp) * dir;
      return naturalCompare(a.name, b.name) * dir;
    });
  }, [burstEnabled, burstRows, bestPerGroupOnly, baseFilteredPhotos, sortBy, sortOrder]);

  const isDynamicSort = !burstEnabled && (sortBy === "Score" || sortBy === "Capture date / time");
  const filterSignature = `${folder}|${collection}|${dateFilter}|${timeFilter}|${sortBy}|${sortOrder}|${burstEnabled}|${burstThresholdSeconds}|${bestPerGroupOnly}`;
  const activeFrozenKeys =
    frozenOrder && frozenOrder.sig === filterSignature && isDynamicSort ? frozenOrder.keys : null;

  const frozenOrderMap = useMemo(() => {
    if (!activeFrozenKeys) return null;
    const map = new Map<string, number>();
    for (let i = 0; i < activeFrozenKeys.length; i += 1) {
      map.set(activeFrozenKeys[i], i);
    }
    return map;
  }, [activeFrozenKeys]);

  const filteredPhotos = useMemo(() => {
    if (!frozenOrderMap) return liveSortedPhotos;
    return [...liveSortedPhotos].sort(
      (a, b) => (frozenOrderMap.get(a.key) ?? Infinity) - (frozenOrderMap.get(b.key) ?? Infinity)
    );
  }, [liveSortedPhotos, frozenOrderMap]);

  const hasPendingOrderUpdate = useMemo(() => {
    if (!frozenOrderMap || liveSortedPhotos.length !== filteredPhotos.length) return false;
    for (let i = 0; i < liveSortedPhotos.length; i += 1) {
      if (liveSortedPhotos[i].key !== filteredPhotos[i].key) return true;
    }
    return false;
  }, [frozenOrderMap, liveSortedPhotos, filteredPhotos]);

  useEffect(() => {
    if (busy && isDynamicSort && !activeFrozenKeys && liveSortedPhotos.length > 0) {
      setFrozenOrder({ sig: filterSignature, keys: liveSortedPhotos.map((p) => p.key) });
    } else if (!busy && activeFrozenKeys && !hasPendingOrderUpdate) {
      setFrozenOrder(null);
    }
  }, [busy, isDynamicSort, activeFrozenKeys, filterSignature, liveSortedPhotos, hasPendingOrderUpdate]);

  const applyLatestOrder = useCallback(() => {
    if (busy && isDynamicSort) {
      setFrozenOrder({ sig: filterSignature, keys: liveSortedPhotos.map((p) => p.key) });
    } else {
      setFrozenOrder(null);
    }
  }, [busy, isDynamicSort, filterSignature, liveSortedPhotos]);

  // Representative (first shown) photo of each burst in the displayed list,
  // in display order. Used for Shift+Arrow group navigation. When "best per
  // group only" is on, the representative is the group's best photo.
  const burstGroupStartKeys = useMemo(() => {
    if (!burstEnabled || !burstRows) return [];
    const shown = new Set(filteredPhotos.map((p) => p.key));
    const starts: string[] = [];
    for (const row of burstRows) {
      if (row.kind !== "group") continue;
      const key = bestPerGroupOnly ? row.group.best.key : row.group.photos[0].key;
      if (shown.has(key)) starts.push(key);
    }
    return starts;
  }, [burstEnabled, burstRows, bestPerGroupOnly, filteredPhotos]);

  const resetAllFilters = () => {
    setCollection("All photos");
    setDateFilter("All dates");
    setTimeFilter("Any time");
    setCustomDateRange(null);
    setCustomTimeRange(null);
    setBurstEnabled(false);
    setBestPerGroupOnly(false);
  };

  return {
    collection,
    setCollection,
    collectionOptions,
    collectionLabels,
    dateFilter,
    setDateFilter,
    dateOptions,
    timeFilter,
    setTimeFilter,
    timeOptions,
    customDateRange,
    setCustomDateRange,
    customTimeRange,
    setCustomTimeRange,
    sortBy,
    setSortBy,
    sortOrder,
    setSortOrder,
    burstEnabled,
    setBurstEnabled,
    burstThresholdSeconds,
    setBurstThresholdSeconds,
    bestPerGroupOnly,
    setBestPerGroupOnly,
    burstRows,
    burstGroupStartKeys,
    filteredPhotos,
    orderFrozen: Boolean(activeFrozenKeys),
    hasPendingOrderUpdate,
    applyLatestOrder,
    resetAllFilters,
  };
}
