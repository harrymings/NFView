import { useCallback, useEffect, useRef, useState } from "react";
import { previewUrl, studioApi } from "../api/client";
import type { OverlaySettings, PhotoDetails, StudioStateResponse } from "../types/nfview";

export function useStudioState() {
  const [studio, setStudio] = useState<StudioStateResponse | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [details, setDetails] = useState<PhotoDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [openingEditor, setOpeningEditor] = useState(false);
  const [mediaRev, setMediaRev] = useState(0);
  const [toast, setToast] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const detailsCacheRef = useRef<Map<string, PhotoDetails>>(new Map());
  const studioRef = useRef<StudioStateResponse | null>(null);
  studioRef.current = studio;
  const selectedKeyRef = useRef<string | null>(null);
  selectedKeyRef.current = selectedKey;
  const detailsRef = useRef<PhotoDetails | null>(null);
  detailsRef.current = details;
  const mediaRevRef = useRef(0);
  mediaRevRef.current = mediaRev;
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
    const checkExternalMediaUpdate = () => {
      studioApi.ping().catch(() => {});
      const key = selectedKeyRef.current;
      if (!key) return;
      studioApi
        .getDetails(key)
        .then((res) => {
          const prev = detailsRef.current;
          const changed =
            prev &&
            prev.key === key &&
            ((res.etag && prev.etag && res.etag !== prev.etag) ||
              res.width !== prev.width ||
              res.height !== prev.height);
          if (changed) {
            detailsCacheRef.current.clear();
            detailsCacheRef.current.set(key, res);
            setDetails(res);
            setMediaRev((v) => v + 1);
          }
        })
        .catch(() => {});
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        checkExternalMediaUpdate();
      }
    };
    const onFocus = () => {
      checkExternalMediaUpdate();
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
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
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
    const controller = new AbortController();
    setLoadingDetails(true);
    studioApi
      .getDetails(selectedKey, controller.signal)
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
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        notify(err instanceof Error ? err.message : "Could not load photo details.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoadingDetails(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selectedKey, notify]);

  const preloadNeighbor = useCallback((neighborKey: string | null) => {
    if (!neighborKey) return;
    const rot = studioRef.current?.review.rotations?.[neighborKey] ?? 0;
    const img = new Image();
    img.src = previewUrl(neighborKey, rot, mediaRevRef.current);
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
        return true;
      }
      return false;
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not open folder.", "error");
      return false;
    }
  }, [notify]);

  const openFolderByPath = useCallback(
    async (path: string): Promise<boolean> => {
      try {
        const next = await studioApi.openFolder(path);
        detailsCacheRef.current.clear();
        setStudio(next);
        setSelectedKey(next.photos[0]?.key ?? null);
        notify(`Opened ${next.folderName}`, "info");
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not open folder.", "error");
        return false;
      }
    },
    [notify]
  );

  const removeRecentFolder = useCallback(
    async (path: string) => {
      try {
        const res = await studioApi.removeRecentFolder(path);
        setStudio((prev) => (prev ? { ...prev, recentFolders: res.recentFolders } : prev));
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not update recent folders.", "error");
      }
    },
    [notify]
  );

  const clearRecentFolders = useCallback(async () => {
    try {
      const res = await studioApi.clearRecentFolders();
      setStudio((prev) => (prev ? { ...prev, recentFolders: res.recentFolders } : prev));
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not clear recent folders.", "error");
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
      notify("Stopped sharpness scan — all photos remain browsable", "info");
      window.setTimeout(() => {
        refreshState();
      }, 180);
    } catch {
      // ignore
    }
  }, [notify, refreshState]);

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
        if (patch.auto_scan === false && studioRef.current?.busy) {
          notify("Auto-scan turned off — stopping current scan", "info");
          window.setTimeout(() => {
            refreshState();
          }, 200);
        } else if (patch.auto_scan === true || patch.auto_scan === false) {
          notify(patch.auto_scan ? "Auto-scan on open enabled" : "Auto-scan on open disabled", "info");
        } else {
          notify("Overlay settings saved", "info");
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not save settings.", "error");
      }
    },
    [notify, refreshState]
  );

  const runReviewAction = useCallback(
    async (body: { action: string; key?: string; listName?: string; newName?: string }) => {
      try {
        const res = await studioApi.reviewAction(body);
        setStudio((prev) => (prev ? { ...prev, review: res.review } : prev));
        if ((body.action === "rotate_left" || body.action === "rotate_right") && body.key) {
          const rotKey = body.key;
          detailsCacheRef.current.delete(rotKey);
          if (selectedKeyRef.current === rotKey) {
            studioApi
              .getDetails(rotKey)
              .then((nextDetails) => {
                detailsCacheRef.current.set(rotKey, nextDetails);
                if (selectedKeyRef.current === rotKey) {
                  setDetails(nextDetails);
                }
              })
              .catch(() => {});
          }
        }
        if (body.action === "create_list" && body.listName) {
          notify(
            body.key ? `★ Created “${body.listName}” & added photo` : `Created list “${body.listName}”`,
            "info"
          );
        } else if (body.action === "add_to_list" && body.listName) {
          notify(`★ Added to “${body.listName}”`, "info");
        } else if (body.action === "remove_from_list" && body.listName) {
          notify(`Removed from “${body.listName}”`, "info");
        } else if (body.action === "rename_list" && body.newName) {
          notify(`Renamed list to “${body.newName}”`, "info");
        } else if (body.action === "delete_list" && body.listName) {
          notify(`Deleted list “${body.listName}”`, "info");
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

  const resolvedDetails = selectedKey
    ? details?.key === selectedKey
      ? details
      : detailsCacheRef.current.get(selectedKey) ?? null
    : null;

  return {
    studio,
    selectedKey,
    setSelectedKey,
    details: resolvedDetails,
    loadingDetails,
    openingEditor,
    mediaRev,
    toast,
    notify,
    refreshState,
    preloadNeighbor,
    chooseFolder,
    openFolderByPath,
    removeRecentFolder,
    clearRecentFolders,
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
