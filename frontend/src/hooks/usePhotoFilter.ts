import { useMemo, useState } from "react";
import type { CustomDateRange, CustomTimeRange, PhotoItem, ReviewState, SortBy, SortOrder } from "../types/nfview";
import { formatDateYmd, formatMinutes, naturalCompare } from "../utils/geometry";

export const CUSTOM_DATE_OPTION = "Custom date range…";
export const CUSTOM_TIME_OPTION = "Custom time range…";

export const TIME_BUCKETS = [
  "Any time",
  "Morning (05:00–11:59)",
  "Afternoon (12:00–16:59)",
  "Evening (17:00–19:59)",
  "Night (20:00–04:59)",
] as const;

export function usePhotoFilter(photos: PhotoItem[], review: ReviewState | undefined) {
  const [collection, setCollection] = useState<string>("All photos");
  const [dateFilter, setDateFilter] = useState<string>("All dates");
  const [timeFilter, setTimeFilter] = useState<string>("Any time");
  const [customDateRange, setCustomDateRange] = useState<CustomDateRange | null>(null);
  const [customTimeRange, setCustomTimeRange] = useState<CustomTimeRange | null>(null);
  const [sortBy, setSortBy] = useState<SortBy>("Score");
  const [sortOrder, setSortOrder] = useState<SortOrder>("Descending");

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

  const collectionOptions = useMemo(() => {
    const base = ["All photos", "Recommended", "Favourites", "Rejected", "Locked"];
    const lists = Object.keys(review?.lists ?? {}).sort((a, b) => a.localeCompare(b));
    return [...base, ...lists.map((name) => `List: ${name}`)];
  }, [review?.lists]);

  const filteredPhotos = useMemo(() => {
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

    const dir = sortOrder === "Descending" ? -1 : 1;
    list = [...list].sort((a, b) => {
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

    return list;
  }, [photos, review, collection, dateFilter, timeFilter, customDateRange, customTimeRange, sortBy, sortOrder]);

  const resetAllFilters = () => {
    setCollection("All photos");
    setDateFilter("All dates");
    setTimeFilter("Any time");
    setCustomDateRange(null);
    setCustomTimeRange(null);
  };

  return {
    collection,
    setCollection,
    collectionOptions,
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
    filteredPhotos,
    resetAllFilters,
  };
}
