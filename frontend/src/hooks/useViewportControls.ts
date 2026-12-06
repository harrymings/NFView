import { useCallback, useEffect, useRef, useState } from "react";
import type { ToolMode, ViewMode } from "../types/nfview";

interface PanelPrefs {
  leftOpen: boolean;
  leftPinned: boolean;
  rightOpen: boolean;
  rightPinned: boolean;
  showFilmstrip: boolean;
}

const PREFS_KEY = "nfview.panelPrefs.v1";

const DEFAULT_PREFS: PanelPrefs = {
  leftOpen: false,
  leftPinned: false,
  rightOpen: true,
  rightPinned: true,
  showFilmstrip: true,
};

function loadPanelPrefs(): PanelPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<PanelPrefs>;
    return {
      leftOpen: typeof parsed.leftOpen === "boolean" ? parsed.leftOpen : DEFAULT_PREFS.leftOpen,
      leftPinned: typeof parsed.leftPinned === "boolean" ? parsed.leftPinned : DEFAULT_PREFS.leftPinned,
      rightOpen: typeof parsed.rightOpen === "boolean" ? parsed.rightOpen : DEFAULT_PREFS.rightOpen,
      rightPinned: typeof parsed.rightPinned === "boolean" ? parsed.rightPinned : DEFAULT_PREFS.rightPinned,
      showFilmstrip: typeof parsed.showFilmstrip === "boolean" ? parsed.showFilmstrip : DEFAULT_PREFS.showFilmstrip,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function useViewportControls() {
  const [initialPrefs] = useState<PanelPrefs>(() => loadPanelPrefs());

  const [viewMode, setViewMode] = useState<ViewMode>("loupe");
  const [toolMode, setToolMode] = useState<ToolMode>("zoom");
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoomRef = useRef<number>(1);
  zoomRef.current = zoom;
  const [showAf, setShowAf] = useState<boolean>(false);
  const [showPeaking, setShowPeaking] = useState<boolean>(false);
  const [showClipping, setShowClipping] = useState<boolean>(false);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [compareKey, setCompareKey] = useState<string | null>(null);
  const [compareSplit, setCompareSplit] = useState<number>(0.5);

  const [leftOpen, setLeftOpen] = useState<boolean>(initialPrefs.leftOpen);
  const [leftPinned, setLeftPinned] = useState<boolean>(initialPrefs.leftPinned);
  const [rightOpen, setRightOpen] = useState<boolean>(initialPrefs.rightOpen);
  const [rightPinned, setRightPinned] = useState<boolean>(initialPrefs.rightPinned);
  const [showFilmstrip, setShowFilmstrip] = useState<boolean>(initialPrefs.showFilmstrip);

  useEffect(() => {
    try {
      const payload: PanelPrefs = {
        leftOpen,
        leftPinned,
        rightOpen,
        rightPinned,
        showFilmstrip,
      };
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [leftOpen, leftPinned, rightOpen, rightPinned, showFilmstrip]);

  const toggleLeftOpen = useCallback(() => {
    setLeftOpen((v) => !v);
  }, []);

  const toggleLeftPin = useCallback(() => {
    setLeftPinned((prev) => {
      const next = !prev;
      if (next) setLeftOpen(true);
      return next;
    });
  }, []);

  const toggleRightOpen = useCallback(() => {
    setRightOpen((v) => !v);
  }, []);

  const toggleRightPin = useCallback(() => {
    setRightPinned((prev) => {
      const next = !prev;
      if (next) setRightOpen(true);
      return next;
    });
  }, []);

  const toggleFilmstrip = useCallback(() => {
    setShowFilmstrip((v) => !v);
  }, []);

  const collapseUnpinnedPanels = useCallback(() => {
    let closedAny = false;
    if (leftOpen && !leftPinned) {
      setLeftOpen(false);
      closedAny = true;
    }
    if (rightOpen && !rightPinned) {
      setRightOpen(false);
      closedAny = true;
    }
    return closedAny;
  }, [leftOpen, leftPinned, rightOpen, rightPinned]);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const zoomBy = useCallback((factor: number) => {
    const prev = zoomRef.current;
    const next = Math.max(0.25, Math.min(8, Number((prev * factor).toFixed(3))));
    if (Math.abs(next - 1) <= 0.015) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const ratio = next / prev;
    setZoom(next);
    setPan((p) => ({ x: p.x * ratio, y: p.y * ratio }));
  }, []);

  useEffect(() => {
    const onResize = () => {
      if (zoom <= 1.01) setPan({ x: 0, y: 0 });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [zoom]);

  return {
    viewMode,
    setViewMode,
    toolMode,
    setToolMode,
    zoom,
    setZoom,
    pan,
    setPan,
    resetView,
    zoomBy,
    showAf,
    setShowAf,
    showPeaking,
    setShowPeaking,
    showClipping,
    setShowClipping,
    showGrid,
    setShowGrid,
    compareKey,
    setCompareKey,
    compareSplit,
    setCompareSplit,
    showFilmstrip,
    setShowFilmstrip,
    toggleFilmstrip,
    leftOpen,
    setLeftOpen,
    leftPinned,
    toggleLeftOpen,
    toggleLeftPin,
    rightOpen,
    setRightOpen,
    rightPinned,
    toggleRightOpen,
    toggleRightPin,
    collapseUnpinnedPanels,
  };
}
