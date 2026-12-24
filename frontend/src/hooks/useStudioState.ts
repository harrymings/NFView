import { useCallback, useEffect, useRef, useState } from "react";
import { previewUrl, studioApi } from "../api/client";
import type { OverlaySettings, PhotoDetails, StudioStateResponse } from "../types/nfview";

export function useStudioState() {
  const [studio, setStudio] = useState<StudioStateResponse | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [details, setDetails] = useState<PhotoDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [openingEditor, setOpeningEditor] = useState(false);
  const [toast, setToast] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const detailsCacheRef = useRef<Map<string, PhotoDetails>>(new Map());
  const toastTimerRef = useRef<number | null>(null);
  const openingEditorRef = useRef(false);
  const openingTimerRef = useRef<number | null>(null);
  const initializedRef = useRef(false);

  const notify = useCallback((text: string, kind: "error" | "info" = "info") => {
    setToast({ kind, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const refreshState = useCallback(async () => {
    try {
      const next = await studioApi.getState();
      setStudio(next);
      if (!initializedRef.current) {
        const initialPhoto = next.initialKey && next.photos.some((p) => p.key === next.initialKey)
          ? next.initialKey
          : next.photos[0]?.key;
        if (initialPhoto) {
          setSelectedKey(initialPhoto);
          initializedRef.current = true;
        }
      }
    } catch {
      // Transient backend startup/poll ignore
    }
  }, []);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  useEffect(() => {
    const intervalMs = studio?.busy ? 450 : 2500;
    const id = window.setInterval(() => {
      if (studio?.busy) {
        refreshState();
      } else {
        studioApi.ping().catch(() => {});
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [studio?.busy, refreshState]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        studioApi.ping().catch(() => {});
      }
    };
    const onPageHide = (e: PageTransitionEvent) => {
      if (e.persisted) return;
      try {
        navigator.sendBeacon?.("/api/shutdown", "{}");
      } catch {
        // ignore
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, []);

  useEffect(() => {
    if (!selectedKey) {
      setDetails(null);
      return;
    }
    const cached = detailsCacheRef.current.get(selectedKey);
    if (cached) {
      setDetails(cached);
      setLoadingDetails(false);
      return;
    }
    let cancelled = false;
    setLoadingDetails(true);
    studioApi
      .getDetails(selectedKey)
      .then((res) => {
        if (cancelled) return;
        detailsCacheRef.current.set(selectedKey, res);
        if (detailsCacheRef.current.size > 24) {
          const oldest = detailsCacheRef.current.keys().next().value;
          if (oldest) detailsCacheRef.current.delete(oldest);
        }
        setDetails(res);
      })
      .catch((err) => {
        if (!cancelled) notify(err instanceof Error ? err.message : "Could not load photo details.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoadingDetails(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedKey, notify]);

  const preloadNeighbor = useCallback((neighborKey: string | null) => {
    if (!neighborKey) return;
    const img = new Image();
    img.src = previewUrl(neighborKey);
    if (!detailsCacheRef.current.has(neighborKey)) {
      studioApi
        .getDetails(neighborKey)
        .then((res) => detailsCacheRef.current.set(neighborKey, res))
        .catch(() => {});
    }
  }, []);

  const chooseFolder = useCallback(async () => {
    try {
      const res = await studioApi.chooseFolder();
      if (res.chosen) {
        detailsCacheRef.current.clear();
        setStudio(res.state);
        setSelectedKey(res.state.photos[0]?.key ?? null);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not open folder.", "error");
    }
  }, [notify]);

  const rescan = useCallback(
    async (force = false) => {
      try {
        const next = await studioApi.scan(force);
        setStudio(next);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not start scan.", "error");
      }
    },
    [notify]
  );

  const cancelScan = useCallback(async () => {
    try {
      await studioApi.cancelScan();
    } catch {
      // ignore
    }
  }, []);

  const setKeepPercent = useCallback(
    async (pct: number) => {
      try {
        const next = await studioApi.setKeepPercent(pct);
        setStudio(next);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Invalid percentage.", "error");
      }
    },
    [notify]
  );

  const setMode = useCallback(
    async (mode: "sharpness" | "stacking") => {
      try {
        const next = await studioApi.setMode(mode);
        setStudio(next);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not switch mode.", "error");
      }
    },
    [notify]
  );

  const updateSettings = useCallback(
    async (patch: Partial<OverlaySettings>) => {
      try {
        const res = await studioApi.updateSettings(patch);
        setStudio((prev) => (prev ? { ...prev, settings: res.settings } : prev));
        notify("Overlay settings saved", "info");
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not save settings.", "error");
      }
    },
    [notify]
  );

  const runReviewAction = useCallback(
    async (body: { action: string; key?: string; listName?: string; newName?: string }) => {
      try {
        const res = await studioApi.reviewAction(body);
        setStudio((prev) => (prev ? { ...prev, review: res.review } : prev));
        if (body.action === "add_to_list" && body.listName) {
          notify(`★ Added to “${body.listName}”`, "info");
        }
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : "Review update failed.", "error");
        return false;
      }
    },
    [notify]
  );

  const revealInExplorer = useCallback(
    async (key: string) => {
      try {
        await studioApi.revealInExplorer(key);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not open File Explorer.", "error");
      }
    },
    [notify]
  );

  const openInEditor = useCallback(
    async (key: string, editorName = "Photoshop") => {
      if (openingEditorRef.current) return;
      openingEditorRef.current = true;
      setOpeningEditor(true);
      if (openingTimerRef.current) {
        window.clearTimeout(openingTimerRef.current);
        openingTimerRef.current = null;
      }
      try {
        const res = await studioApi.openInEditor(key);
        if (res.alreadyOpen) {
          notify(`Already opening or open in ${editorName}`, "info");
        } else {
          notify(`Opening in ${editorName}…`, "info");
        }
        openingTimerRef.current = window.setTimeout(() => {
          openingEditorRef.current = false;
          setOpeningEditor(false);
          openingTimerRef.current = null;
        }, 1200);
      } catch (err) {
        openingEditorRef.current = false;
        setOpeningEditor(false);
        notify(err instanceof Error ? err.message : "Could not open photo editor.", "error");
      }
    },
    [notify]
  );

  const deletePhoto = useCallback(
    async (key: string) => {
      try {
        const next = await studioApi.deletePhoto(key);
        setStudio(next);
        detailsCacheRef.current.delete(key);
        notify("Moved photo to Recycle Bin", "info");
        if (selectedKey === key) {
          setSelectedKey(next.photos[0]?.key ?? null);
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not delete photo.", "error");
      }
    },
    [notify, selectedKey]
  );

  return {
    studio,
    selectedKey,
    setSelectedKey,
    details,
    loadingDetails,
    openingEditor,
    toast,
    notify,
    refreshState,
    preloadNeighbor,
    chooseFolder,
    rescan,
    cancelScan,
    setKeepPercent,
    setMode,
    updateSettings,
    runReviewAction,
    revealInExplorer,
    openInEditor,
    deletePhoto,
  };
}
