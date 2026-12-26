import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { previewUrl, thumbUrl } from "../api/client";
import type { OverlaySettings, PhotoDetails, PhotoItem, ToolMode } from "../types/nfview";
import { clipGuideLine, computeDragZoomTarget, hexToRgb } from "../utils/geometry";

export interface SafeInsets {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface ViewportCanvasProps {
  readonly photo: PhotoItem | null;
  readonly details: PhotoDetails | null;
  readonly comparePhoto: PhotoItem | null;
  readonly rotation?: number;
  readonly compareRotation?: number;
  readonly mediaRev?: number;
  readonly settings: OverlaySettings;
  readonly safeInsets: SafeInsets;
  readonly navInsets?: { readonly left: number; readonly right: number };
  readonly showAf: boolean;
  readonly showPeaking: boolean;
  readonly showClipping: boolean;
  readonly showGrid: boolean;
  readonly toolMode: ToolMode;
  readonly zoom: number;
  readonly pan: { x: number; y: number };
  readonly compareSplit: number;
  readonly hasPrev: boolean;
  readonly hasNext: boolean;
  readonly emptyFilterLabel?: string | null;
  readonly onResetFilters?: () => void;
  readonly onZoomChange: (zoom: number, pan?: { x: number; y: number }) => void;
  readonly onPanChange: (pan: { x: number; y: number }) => void;
  readonly onResetView: () => void;
  readonly onStageClick?: () => void;
  readonly onCompareSplitChange: (split: number) => void;
  readonly onCloseCompare: () => void;
  readonly onPrev: () => void;
  readonly onNext: () => void;
}

export const ViewportCanvas: React.FC<ViewportCanvasProps> = ({
  photo,
  details,
  comparePhoto,
  rotation = 0,
  compareRotation = 0,
  mediaRev = 0,
  settings,
  safeInsets,
  navInsets,
  showAf,
  showPeaking,
  showClipping,
  showGrid,
  toolMode,
  zoom,
  pan,
  compareSplit,
  hasPrev,
  hasNext,
  emptyFilterLabel = null,
  onResetFilters,
  onZoomChange,
  onPanChange,
  onResetView,
  onStageClick,
  onCompareSplitChange,
  onCloseCompare,
  onPrev,
  onNext,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const thumbImgRef = useRef<HTMLImageElement | null>(null);
  const minimapRef = useRef<HTMLDivElement | null>(null);
  const minimapDraggingRef = useRef(false);
  const anchorTimerRef = useRef<number | null>(null);
  const paintedPoseRef = useRef<{
    photoKey: string | undefined;
    left: number;
    top: number;
    drawW: number;
    drawH: number;
    visLeft: number;
    visTop: number;
  } | null>(null);

  const [stageSize, setStageSize] = useState({ w: 1440, h: 900 });
  const [loadedInfo, setLoadedInfo] = useState<{ key: string; w: number; h: number } | null>(null);
  const [thumbInfo, setThumbInfo] = useState<{ key: string; w: number; h: number } | null>(null);
  const [zoomAnchor, setZoomAnchor] = useState<{ x: number; y: number; id: number } | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    direction: "in" | "out";
    valid: boolean;
    nextZoom: number;
    snapToFit: boolean;
  } | null>(null);

  const flashZoomAnchor = useCallback((x: number, y: number) => {
    setZoomAnchor({ x, y, id: Date.now() });
    if (anchorTimerRef.current) window.clearTimeout(anchorTimerRef.current);
    anchorTimerRef.current = window.setTimeout(() => {
      setZoomAnchor(null);
    }, 520);
  }, []);

  useEffect(() => {
    return () => {
      if (anchorTimerRef.current) window.clearTimeout(anchorTimerRef.current);
    };
  }, []);

  const dragRef = useRef<{
    mode: "boxZoom" | "pan" | "compare" | "rightPan" | null;
    startX: number;
    startY: number;
    startStageX: number;
    startStageY: number;
    startZoom: number;
    startPan: { x: number; y: number };
    moved: boolean;
  }>({
    mode: null,
    startX: 0,
    startY: 0,
    startStageX: 0,
    startStageY: 0,
    startZoom: 1,
    startPan: { x: 0, y: 0 },
    moved: false,
  });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setStageSize({
          w: Math.max(1, Math.round(entry.contentRect.width)),
          h: Math.max(1, Math.round(entry.contentRect.height)),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const photoMediaKey = photo ? `${photo.key}:${rotation}:${mediaRev}` : "";
  const compareMediaKey = comparePhoto ? `${comparePhoto.key}:${compareRotation}:${mediaRev}` : "";
  const imgLoaded = Boolean(
    photo && loadedInfo && loadedInfo.key === photoMediaKey && loadedInfo.w > 0 && loadedInfo.h > 0
  );
  const thumbLoaded = Boolean(
    photo && thumbInfo && thumbInfo.key === photoMediaKey && thumbInfo.w > 0 && thumbInfo.h > 0
  );
  const matchingDetails = photo && details && details.key === photo.key ? details : null;

  useLayoutEffect(() => {
    if (!photo) return;
    const img = loadedImgRef.current;
    if (
      img &&
      img.complete &&
      img.naturalWidth > 0 &&
      img.naturalHeight > 0 &&
      img.getAttribute("src") === previewUrl(photo.key, rotation, mediaRev)
    ) {
      setLoadedInfo({ key: photoMediaKey, w: img.naturalWidth, h: img.naturalHeight });
      return;
    }
    const thumb = thumbImgRef.current;
    if (
      thumb &&
      thumb.complete &&
      thumb.naturalWidth > 0 &&
      thumb.naturalHeight > 0 &&
      thumb.getAttribute("src") === thumbUrl(photo.key, rotation, mediaRev)
    ) {
      setThumbInfo({ key: photoMediaKey, w: thumb.naturalWidth, h: thumb.naturalHeight });
    }
  }, [photo?.key, photoMediaKey, rotation, mediaRev]);

  const rect = useMemo(() => {
    const fullW = (imgLoaded && loadedInfo ? loadedInfo.w : 0) || matchingDetails?.width || 0;
    const fullH = (imgLoaded && loadedInfo ? loadedInfo.h : 0) || matchingDetails?.height || 0;
    const hasFullDims = fullW > 0 && fullH > 0;
    const hasThumbDims = !hasFullDims && thumbLoaded && thumbInfo !== null;
    const iw = hasFullDims ? fullW : hasThumbDims ? thumbInfo.w : 1600;
    const ih = hasFullDims ? fullH : hasThumbDims ? thumbInfo.h : 1066;
    const availW = Math.max(120, stageSize.w - safeInsets.left - safeInsets.right);
    const availH = Math.max(120, stageSize.h - safeInsets.top - safeInsets.bottom);
    const thumbWasDownscaled = hasThumbDims && Math.max(iw, ih) >= 359;
    const fitScale = thumbWasDownscaled
      ? Math.min(availW / iw, availH / ih)
      : Math.min(availW / iw, availH / ih, 1.0);
    const fitW = iw * fitScale;
    const minCenterX = safeInsets.left + fitW / 2;
    const maxCenterX = stageSize.w - safeInsets.right - fitW / 2;
    const centerX =
      minCenterX <= maxCenterX
        ? Math.max(minCenterX, Math.min(maxCenterX, stageSize.w / 2))
        : safeInsets.left + availW / 2;
    const centerY = safeInsets.top + availH / 2;
    const scale = fitScale * zoom;
    const drawW = iw * scale;
    const drawH = ih * scale;
    const left = centerX + pan.x - drawW / 2;
    const top = centerY + pan.y - drawH / 2;
    return { left, top, drawW, drawH, fitScale, scale, centerX, centerY, iw, ih };
  }, [
    stageSize,
    safeInsets,
    imgLoaded,
    loadedInfo,
    thumbLoaded,
    thumbInfo,
    matchingDetails?.width,
    matchingDetails?.height,
    zoom,
    pan,
  ]);

  const visRect = useMemo(() => {
    const visLeft = Math.max(0, Math.floor(rect.left));
    const visTop = Math.max(0, Math.floor(rect.top));
    const visRight = Math.min(stageSize.w, Math.ceil(rect.left + rect.drawW));
    const visBottom = Math.min(stageSize.h, Math.ceil(rect.top + rect.drawH));
    return {
      left: visLeft,
      top: visTop,
      w: Math.max(0, visRight - visLeft),
      h: Math.max(0, visBottom - visTop),
    };
  }, [rect.left, rect.top, rect.drawW, rect.drawH, stageSize.w, stageSize.h]);

  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const img = loadedImgRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    if ((!showPeaking && !showClipping) || !img || !imgLoaded || rect.drawW < 8 || rect.drawH < 8 || visRect.w < 2 || visRect.h < 2) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      paintedPoseRef.current = null;
      canvas.style.transform = "";
      return;
    }

    const rafId = window.requestAnimationFrame(() => {
      const cw = visRect.w;
      const ch = visRect.h;
      const nw = img.naturalWidth;
      const nh = img.naturalHeight;
      if (cw < 2 || ch < 2 || nw < 2 || nh < 2) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        paintedPoseRef.current = null;
        canvas.style.transform = "";
        return;
      }

      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      const clipLeft = Math.max(visRect.left, rect.left);
      const clipTop = Math.max(visRect.top, rect.top);
      const clipRight = Math.min(visRect.left + cw, rect.left + rect.drawW);
      const clipBottom = Math.min(visRect.top + ch, rect.top + rect.drawH);
      const dw = Math.max(1, clipRight - clipLeft);
      const dh = Math.max(1, clipBottom - clipTop);
      const sx = Math.max(0, ((clipLeft - rect.left) / rect.drawW) * nw);
      const sy = Math.max(0, ((clipTop - rect.top) / rect.drawH) * nh);
      const ex = Math.min(nw, ((clipRight - rect.left) / rect.drawW) * nw);
      const ey = Math.min(nh, ((clipBottom - rect.top) / rect.drawH) * nh);
      const sw = Math.max(0.5, ex - sx);
      const sh = Math.max(0.5, ey - sy);
      const dx = clipLeft - visRect.left;
      const dy = clipTop - visRect.top;

      ctx.clearRect(0, 0, cw, ch);
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      const frame = ctx.getImageData(0, 0, cw, ch);
      const src = frame.data;
      const out = ctx.createImageData(cw, ch);
      const dst = out.data;

      const [pr, pg, pb] = hexToRgb(settings.peaking_color, [230, 185, 76]);

      if (showPeaking) {
        const gray = new Uint8Array(cw * ch);
        const alpha = new Uint8Array(cw * ch);
        for (let i = 0, p = 0; i < src.length; i += 4, p += 1) {
          alpha[p] = src[i + 3];
          gray[p] = (src[i] * 77 + src[i + 1] * 150 + src[i + 2] * 29) >> 8;
        }
        for (let y = 1; y < ch - 1; y += 1) {
          const row = y * cw;
          for (let x = 1; x < cw - 1; x += 1) {
            const idx = row + x;
            if (
              alpha[idx] === 0 ||
              alpha[idx - cw - 1] === 0 ||
              alpha[idx - cw + 1] === 0 ||
              alpha[idx + cw - 1] === 0 ||
              alpha[idx + cw + 1] === 0
            ) {
              continue;
            }
            const gx =
              -gray[idx - cw - 1] +
              gray[idx - cw + 1] -
              2 * gray[idx - 1] +
              2 * gray[idx + 1] -
              gray[idx + cw - 1] +
              gray[idx + cw + 1];
            const gy =
              -gray[idx - cw - 1] -
              2 * gray[idx - cw] -
              gray[idx - cw + 1] +
              gray[idx + cw - 1] +
              2 * gray[idx + cw] +
              gray[idx + cw + 1];
            if (Math.abs(gx) + Math.abs(gy) > 155) {
              const p4 = idx * 4;
              dst[p4] = pr;
              dst[p4 + 1] = pg;
              dst[p4 + 2] = pb;
              dst[p4 + 3] = 235;
            }
          }
        }
      }

      if (showClipping) {
        for (let i = 0; i < src.length; i += 4) {
          if (src[i + 3] === 0) continue;
          const r = src[i];
          const g = src[i + 1];
          const b = src[i + 2];
          if (r >= 250 && g >= 250 && b >= 250) {
            dst[i] = 225;
            dst[i + 1] = 65;
            dst[i + 2] = 60;
            dst[i + 3] = 220;
          } else if (r <= 4 && g <= 4 && b <= 4) {
            dst[i] = 55;
            dst[i + 1] = 130;
            dst[i + 2] = 230;
            dst[i + 3] = 220;
          }
        }
      }

      ctx.putImageData(out, 0, 0);
      canvas.style.left = `${visRect.left}px`;
      canvas.style.top = `${visRect.top}px`;
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;
      canvas.style.transform = "translate3d(0px, 0px, 0)";
      paintedPoseRef.current = {
        photoKey: photoMediaKey || undefined,
        left: rect.left,
        top: rect.top,
        drawW: rect.drawW,
        drawH: rect.drawH,
        visLeft: visRect.left,
        visTop: visRect.top,
      };
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [
    showPeaking,
    showClipping,
    settings.peaking_color,
    imgLoaded,
    rect.left,
    rect.top,
    rect.drawW,
    rect.drawH,
    visRect.left,
    visRect.top,
    visRect.w,
    visRect.h,
    photoMediaKey,
  ]);

  useLayoutEffect(() => {
    const canvas = overlayCanvasRef.current;
    const pose = paintedPoseRef.current;
    if (!canvas || !pose || pose.photoKey !== (photoMediaKey || undefined) || (!showPeaking && !showClipping) || pose.drawW < 1 || pose.drawH < 1) {
      if (canvas) {
        const ctx = canvas.getContext("2d");
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
        canvas.style.transform = "";
      }
      return;
    }
    const scaleX = rect.drawW / pose.drawW;
    const scaleY = rect.drawH / pose.drawH;
    const dx = rect.left + (pose.visLeft - pose.left) * scaleX - pose.visLeft;
    const dy = rect.top + (pose.visTop - pose.top) * scaleY - pose.visTop;
    canvas.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scaleX}, ${scaleY})`;
  }, [photo?.key, rect.left, rect.top, rect.drawW, rect.drawH, showPeaking, showClipping]);

  const wheelStateRef = useRef({
    photo,
    zoom,
    pan,
    centerX: rect.centerX,
    centerY: rect.centerY,
    onResetView,
    onZoomChange,
    flashZoomAnchor,
  });
  wheelStateRef.current = {
    photo,
    zoom,
    pan,
    centerX: rect.centerX,
    centerY: rect.centerY,
    onResetView,
    onZoomChange,
    flashZoomAnchor,
  };

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      const s = wheelStateRef.current;
      if (!s.photo) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      const nextZoom = Math.max(0.25, Math.min(8, s.zoom * factor));
      const bounds = el.getBoundingClientRect();
      const cx = e.clientX - bounds.left;
      const cy = e.clientY - bounds.top;
      s.flashZoomAnchor(cx, cy);
      if (Math.abs(nextZoom - 1) < 0.02) {
        s.onResetView();
        return;
      }
      const ax = cx - s.centerX;
      const ay = cy - s.centerY;
      const ratio = nextZoom / s.zoom;
      s.onZoomChange(nextZoom, {
        x: ax - (ax - s.pan.x) * ratio,
        y: ay - (ay - s.pan.y) * ratio,
      });
    };
    el.addEventListener("wheel", onNativeWheel, { passive: false });
    return () => el.removeEventListener("wheel", onNativeWheel);
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!photo) return;
    if (comparePhoto) {
      const splitX = stageSize.w * compareSplit;
      const bounds = stageRef.current?.getBoundingClientRect();
      if (bounds && Math.abs(e.clientX - bounds.left - splitX) < 18) {
        dragRef.current = {
          mode: "compare",
          startX: e.clientX,
          startY: e.clientY,
          startStageX: e.clientX - bounds.left,
          startStageY: e.clientY - bounds.top,
          startZoom: zoom,
          startPan: pan,
          moved: false,
        };
        return;
      }
    }
    if (e.button === 1 || e.button === 2) {
      e.preventDefault();
      dragRef.current = {
        mode: "rightPan",
        startX: e.clientX,
        startY: e.clientY,
        startStageX: 0,
        startStageY: 0,
        startZoom: zoom,
        startPan: pan,
        moved: false,
      };
      return;
    }
    if (e.button === 0) {
      const bounds = stageRef.current?.getBoundingClientRect();
      dragRef.current = {
        mode: toolMode === "pan" ? "pan" : "boxZoom",
        startX: e.clientX,
        startY: e.clientY,
        startStageX: bounds ? e.clientX - bounds.left : 0,
        startStageY: bounds ? e.clientY - bounds.top : 0,
        startZoom: zoom,
        startPan: pan,
        moved: false,
      };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const d = dragRef.current;
    if (!d.mode) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 3) d.moved = true;

    if (d.mode === "compare" && stageRef.current) {
      const bounds = stageRef.current.getBoundingClientRect();
      const nextSplit = Math.max(0.03, Math.min(0.97, (e.clientX - bounds.left) / Math.max(1, stageSize.w)));
      onCompareSplitChange(nextSplit);
    } else if (d.mode === "pan" || d.mode === "rightPan") {
      onPanChange({ x: d.startPan.x + dx, y: d.startPan.y + dy });
    } else if (d.mode === "boxZoom" && stageRef.current && d.moved) {
      const bounds = stageRef.current.getBoundingClientRect();
      const curX = Math.max(0, Math.min(stageSize.w, e.clientX - bounds.left));
      const curY = Math.max(0, Math.min(stageSize.h, e.clientY - bounds.top));
      const availW = Math.max(120, stageSize.w - safeInsets.left - safeInsets.right);
      const availH = Math.max(120, stageSize.h - safeInsets.top - safeInsets.bottom);
      const result = computeDragZoomTarget({
        startX: d.startStageX,
        startY: d.startStageY,
        curX,
        curY,
        altKey: e.altKey,
        zoom,
        availW,
        availH,
      });
      setMarqueeBox({
        x0: Math.max(0, Math.min(d.startStageX, curX)),
        y0: Math.max(0, Math.min(d.startStageY, curY)),
        x1: Math.min(stageSize.w, Math.max(d.startStageX, curX)),
        y1: Math.min(stageSize.h, Math.max(d.startStageY, curY)),
        ...result,
      });
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    const d = dragRef.current;
    if (d.mode === "boxZoom") {
      setMarqueeBox(null);
      if (e.button === 0 && stageRef.current && d.moved) {
        const bounds = stageRef.current.getBoundingClientRect();
        const curX = Math.max(0, Math.min(stageSize.w, e.clientX - bounds.left));
        const curY = Math.max(0, Math.min(stageSize.h, e.clientY - bounds.top));
        const x0 = Math.max(0, Math.min(d.startStageX, curX));
        const y0 = Math.max(0, Math.min(d.startStageY, curY));
        const x1 = Math.min(stageSize.w, Math.max(d.startStageX, curX));
        const y1 = Math.min(stageSize.h, Math.max(d.startStageY, curY));
        const availW = Math.max(120, stageSize.w - safeInsets.left - safeInsets.right);
        const availH = Math.max(120, stageSize.h - safeInsets.top - safeInsets.bottom);
        const result = computeDragZoomTarget({
          startX: d.startStageX,
          startY: d.startStageY,
          curX,
          curY,
          altKey: e.altKey,
          zoom,
          availW,
          availH,
        });
        if (!result.valid || rect.drawW < 8 || rect.drawH < 8) {
          onStageClick?.();
        } else if (result.direction === "out") {
          if (result.snapToFit) {
            onResetView();
          } else if (zoom <= 1.02) {
            onZoomChange(result.nextZoom, { x: 0, y: 0 });
          } else {
            const ax = d.startStageX - rect.centerX;
            const ay = d.startStageY - rect.centerY;
            const ratio = result.nextZoom / zoom;
            onZoomChange(result.nextZoom, {
              x: ax - (ax - pan.x) * ratio,
              y: ay - (ay - pan.y) * ratio,
            });
          }
        } else {
          const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
          const bx = (x0 + x1) / 2;
          const by = (y0 + y1) / 2;
          const nx = clamp01((bx - rect.left) / rect.drawW);
          const ny = clamp01((by - rect.top) / rect.drawH);
          const nextDrawW = rect.iw * rect.fitScale * result.nextZoom;
          const nextDrawH = rect.ih * rect.fitScale * result.nextZoom;
          onZoomChange(result.nextZoom, {
            x: (0.5 - nx) * nextDrawW,
            y: (0.5 - ny) * nextDrawH,
          });
        }
      } else if (e.button === 0 && !d.moved) {
        onStageClick?.();
      }
    } else if (e.button === 0 && !d.moved) {
      onStageClick?.();
    } else if (e.button === 2 && !d.moved) {
      onResetView();
    }
    dragRef.current.mode = null;
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (!photo || !stageRef.current) return;
    const bounds = stageRef.current.getBoundingClientRect();
    const nextZoom = Math.min(8, zoom * 1.5);
    const cx = e.clientX - bounds.left;
    const cy = e.clientY - bounds.top;
    flashZoomAnchor(cx, cy);
    const ax = cx - rect.centerX;
    const ay = cy - rect.centerY;
    const ratio = nextZoom / zoom;
    onZoomChange(nextZoom, {
      x: ax - (ax - pan.x) * ratio,
      y: ay - (ay - pan.y) * ratio,
    });
  };

  const minimapPoi = useMemo(() => {
    if (!photo || zoom <= 1.05 || rect.drawW < 10 || rect.drawH < 10) return null;
    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
    const viewMinX = Math.max(0, safeInsets.left);
    const viewMinY = Math.max(0, safeInsets.top);
    const viewMaxX = Math.max(viewMinX + 20, stageSize.w - safeInsets.right);
    const viewMaxY = Math.max(viewMinY + 20, stageSize.h - safeInsets.bottom);
    const vx0 = clamp01((viewMinX - rect.left) / rect.drawW);
    const vy0 = clamp01((viewMinY - rect.top) / rect.drawH);
    const vx1 = clamp01((viewMaxX - rect.left) / rect.drawW);
    const vy1 = clamp01((viewMaxY - rect.top) / rect.drawH);
    const scale = Math.min(160 / Math.max(1, rect.iw), 128 / Math.max(1, rect.ih));
    const boxW = Math.max(54, Math.round(rect.iw * scale));
    const boxH = Math.max(54, Math.round(rect.ih * scale));
    return {
      vx0,
      vy0,
      vw: Math.max(0.05, vx1 - vx0),
      vh: Math.max(0.05, vy1 - vy0),
      cx: (vx0 + vx1) / 2,
      cy: (vy0 + vy1) / 2,
      boxW,
      boxH,
    };
  }, [photo, zoom, rect, safeInsets, stageSize]);

  const panToMinimapEvent = useCallback(
    (clientX: number, clientY: number) => {
      const box = minimapRef.current?.getBoundingClientRect();
      if (!box || box.width < 1 || box.height < 1) return;
      const nx = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
      const ny = Math.max(0, Math.min(1, (clientY - box.top) / box.height));
      onPanChange({
        x: (0.5 - nx) * rect.drawW,
        y: (0.5 - ny) * rect.drawH,
      });
    },
    [onPanChange, rect.drawW, rect.drawH]
  );

  const gridLines = useMemo(() => {
    if (!showGrid || rect.drawW < 10 || rect.drawH < 10) return [];
    const out: Array<{ x1: number; y1: number; x2: number; y2: number; color: string }> = [];
    const cols = Math.max(2, Math.min(20, settings.grid_cols));
    const rows = Math.max(2, Math.min(20, settings.grid_rows));
    const gx0 = rect.left;
    const gy0 = rect.top;
    const gx1 = rect.left + rect.drawW;
    const gy1 = rect.top + rect.drawH;

    for (let i = 1; i < cols; i += 1) {
      const x = gx0 + (rect.drawW * i) / cols;
      out.push({ x1: x, y1: gy0, x2: x, y2: gy1, color: settings.grid_color });
    }
    for (let j = 1; j < rows; j += 1) {
      const y = gy0 + (rect.drawH * j) / rows;
      out.push({ x1: gx0, y1: y, x2: gx1, y2: y, color: settings.grid_color });
    }
    for (const g of settings.custom_guides) {
      const cx = gx0 + (g.x / 100) * rect.drawW;
      const cy = gy0 + (g.y / 100) * rect.drawH;
      const seg = clipGuideLine(cx, cy, g.angle, gx0, gy0, gx1, gy1);
      if (seg) {
        out.push({ x1: seg[0], y1: seg[1], x2: seg[2], y2: seg[3], color: g.color || settings.grid_color });
      }
    }
    return out;
  }, [showGrid, rect, settings.grid_cols, settings.grid_rows, settings.grid_color, settings.custom_guides]);

  const navLeft = navInsets?.left ?? safeInsets.left;
  const navRight = navInsets?.right ?? safeInsets.right;

  return (
    <main
      ref={stageRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={() => {
        dragRef.current.mode = null;
        setMarqueeBox(null);
      }}
      onDoubleClick={handleDoubleClick}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed inset-0 w-screen h-screen overflow-hidden bg-surface-container-lowest ${
        toolMode === "pan" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"
      }`}
    >
      {!photo ? (
        <div className="h-full w-full flex flex-col items-center justify-center text-on-surface-variant gap-3 px-6 text-center">
          {emptyFilterLabel ? (
            <>
              <span className="text-base font-medium text-on-surface">
                No photos in {emptyFilterLabel}
              </span>
              <span className="text-xs text-outline">
                Switch collections or reset filters to return to your photos
              </span>
              {onResetFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="mt-1 px-4 py-2 rounded-full bg-surface-container/80 liquid-glass text-xs text-on-surface font-medium hover:bg-surface-bright/60 transition-[transform,background-color] active:scale-95"
                >
                  Show All Photos
                </button>
              )}
            </>
          ) : (
            <>
              <span className="text-base font-medium text-on-surface">Open a photo folder to start</span>
              <span className="text-xs text-outline">Use the folder button above or press Ctrl+O</span>
            </>
          )}
        </div>
      ) : (
        <>
          {!imgLoaded && (
            <img
              key={`thumb:${photoMediaKey}`}
              ref={thumbImgRef}
              src={thumbUrl(photo.key, rotation, mediaRev)}
              alt=""
              aria-hidden="true"
              draggable={false}
              onLoad={(e) => {
                const t = e.currentTarget;
                setThumbInfo({ key: photoMediaKey, w: t.naturalWidth, h: t.naturalHeight });
              }}
              style={{
                left: `${rect.left}px`,
                top: `${rect.top}px`,
                width: `${rect.drawW}px`,
                height: `${rect.drawH}px`,
              }}
              className={`absolute max-w-none max-h-none object-contain select-none pointer-events-none ${
                thumbLoaded ? "opacity-95" : "opacity-0"
              }`}
            />
          )}

          <img
            key={photoMediaKey}
            ref={loadedImgRef}
            src={previewUrl(photo.key, rotation, mediaRev)}
            alt={photo.name}
            crossOrigin="anonymous"
            draggable={false}
            onLoad={(e) => {
              const t = e.currentTarget;
              setLoadedInfo({ key: photoMediaKey, w: t.naturalWidth, h: t.naturalHeight });
            }}
            style={{
              left: `${rect.left}px`,
              top: `${rect.top}px`,
              width: `${rect.drawW}px`,
              height: `${rect.drawH}px`,
            }}
            className={`absolute max-w-none max-h-none object-contain select-none pointer-events-none transition-opacity duration-200 ${
              imgLoaded ? "opacity-100" : "opacity-0"
            }`}
          />

          <canvas
            ref={overlayCanvasRef}
            style={{
              left: 0,
              top: 0,
              transformOrigin: "0 0",
            }}
            className="absolute max-w-none max-h-none pointer-events-none"
          />

          {/* Subtle top/bottom vignette for floating glass contrast */}
          <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-surface-container-lowest/45 via-transparent to-surface-container-lowest/70" />

          {comparePhoto && (
            <div
              style={{ clipPath: `inset(0 ${Math.max(0, (1 - compareSplit) * 100)}% 0 0)` }}
              className="absolute inset-0 pointer-events-none overflow-hidden"
            >
              <img
                key={compareMediaKey}
                src={previewUrl(comparePhoto.key, compareRotation, mediaRev)}
                alt={comparePhoto.name}
                draggable={false}
                style={{
                  left: `${rect.left}px`,
                  top: `${rect.top}px`,
                  width: `${rect.drawW}px`,
                  height: `${rect.drawH}px`,
                }}
                className="absolute max-w-none max-h-none object-contain select-none pointer-events-none"
              />
            </div>
          )}

          {/* Vector Nikon AF Rectangles & Custom Grids */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none">
            {showAf &&
              imgLoaded &&
              matchingDetails?.focusBoxes.map(([x0, y0, x1, y1], i) => {
                const bx = rect.left + x0 * rect.drawW;
                const by = rect.top + y0 * rect.drawH;
                const bw = Math.max(8, (x1 - x0) * rect.drawW);
                const bh = Math.max(8, (y1 - y0) * rect.drawH);
                return (
                  <rect
                    key={i}
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    fill="none"
                    stroke={settings.af_color || "#30d158"}
                    strokeWidth={1.75}
                    shapeRendering="crispEdges"
                  />
                );
              })}

            {imgLoaded &&
              showGrid &&
              gridLines.map((line, idx) => (
                <g key={idx}>
                  <line
                    x1={line.x1}
                    y1={line.y1}
                    x2={line.x2}
                    y2={line.y2}
                    stroke="rgba(13, 14, 18, 0.72)"
                    strokeWidth={settings.grid_width + 2}
                  />
                  <line
                    x1={line.x1}
                    y1={line.y1}
                    x2={line.x2}
                    y2={line.y2}
                    stroke={line.color}
                    strokeWidth={settings.grid_width}
                  />
                </g>
              ))}
          </svg>

          {showAf && imgLoaded && matchingDetails && matchingDetails.focusBoxes.length === 0 && (
            <div className="fixed top-20 left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 rounded-full bg-surface-container/75 liquid-glass text-xs text-secondary pointer-events-none">
              {matchingDetails.focusNote}
            </div>
          )}

          {comparePhoto && (
            <>
              <div
                style={{ left: `${compareSplit * 100}%` }}
                className="absolute top-0 bottom-0 w-0.5 bg-white/85 -translate-x-1/2 pointer-events-none z-20"
              >
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-10 rounded-full bg-surface-container/85 liquid-glass flex items-center justify-center">
                  <div className="w-0.5 h-4 bg-white/80 rounded-full" />
                </div>
              </div>
              <div className="fixed top-20 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 pointer-events-none">
                <div className="px-3 py-1 rounded-full bg-surface-container/75 liquid-glass text-xs font-mono text-on-surface">
                  A · {comparePhoto.name}
                </div>
                <div className="px-3 py-1 rounded-full bg-surface-container/75 liquid-glass text-xs font-mono text-on-surface">
                  B · {photo.name}
                </div>
              </div>
              <div className="fixed right-6 bottom-6 z-30 w-40 rounded-2xl bg-surface-container/75 liquid-glass p-2">
                <div className="flex items-center justify-between px-1 pb-1.5">
                  <span className="text-[11px] font-mono text-on-surface-variant truncate">
                    A · {comparePhoto.name}
                  </span>
                  <button
                    type="button"
                    onClick={onCloseCompare}
                    aria-label="Close comparison"
                    className="text-on-surface-variant hover:text-on-surface transition-colors"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                <img
                  src={previewUrl(comparePhoto.key, compareRotation, mediaRev)}
                  alt={comparePhoto.name}
                  onDoubleClick={() => onCompareSplitChange(0.5)}
                  title="Double-click to reset split"
                  className="w-full h-24 object-contain bg-surface-container-lowest/80 rounded-xl cursor-pointer"
                />
              </div>
            </>
          )}

          {!imgLoaded && (
            <div className="fixed top-20 left-1/2 -translate-x-1/2 pointer-events-none z-20">
              <div className="px-3 py-1 rounded-full bg-surface-container/80 liquid-glass text-[11px] text-on-surface-variant">
                Loading full preview…
              </div>
            </div>
          )}

          {/* Live Drag-to-Zoom POI Marquee Box (↘ Zoom In / ↖ or Alt+Drag Zoom Out) */}
          {marqueeBox && (
            <div
              style={{
                left: `${marqueeBox.x0}px`,
                top: `${marqueeBox.y0}px`,
                width: `${Math.max(2, marqueeBox.x1 - marqueeBox.x0)}px`,
                height: `${Math.max(2, marqueeBox.y1 - marqueeBox.y0)}px`,
                ...(marqueeBox.direction === "in"
                  ? { boxShadow: "0 0 0 9999px rgba(10, 12, 16, 0.28)" }
                  : {}),
              }}
              className={`fixed outline outline-1 outline-black/60 pointer-events-none z-20 ${
                marqueeBox.direction === "out"
                  ? "border border-dashed border-amber-300/90 bg-amber-400/10"
                  : "border border-white/90"
              }`}
            >
              {marqueeBox.valid && (
                <span
                  className={`absolute -top-6 left-0 px-1.5 py-0.5 rounded bg-surface-container/85 liquid-glass text-[11px] font-mono tabular-nums whitespace-nowrap ${
                    marqueeBox.direction === "out" ? "text-amber-300" : "text-primary"
                  }`}
                >
                  {marqueeBox.direction === "out"
                    ? `Zoom Out · ${marqueeBox.snapToFit ? "Fit" : `${Math.round(marqueeBox.nextZoom * 100)}%`}`
                    : `Zoom In · ${Math.round(marqueeBox.nextZoom * 100)}%`}
                </span>
              )}
            </div>
          )}

          {/* Transient Zoom Point-of-Interest Reticle */}
          {zoomAnchor && (
            <div
              key={zoomAnchor.id}
              style={{ left: `${zoomAnchor.x}px`, top: `${zoomAnchor.y}px` }}
              className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20"
            >
              <div className="relative w-9 h-9 rounded-full border border-primary/90 bg-primary/10 shadow-[0_0_16px_rgba(62,144,255,0.45)] flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-white shadow" />
              </div>
            </div>
          )}

          {/* On-Preview Previous / Next Navigation Buttons */}
          <button
            type="button"
            disabled={!hasPrev}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (hasPrev) onPrev();
            }}
            style={{ left: `${navLeft + 14}px`, top: `${rect.centerY}px` }}
            title="Previous photo (←)"
            aria-label="Previous photo"
            className="fixed -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-surface-container/60 liquid-glass text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/55 disabled:opacity-20 disabled:pointer-events-none flex items-center justify-center transition-[transform,background-color,color,opacity] active:scale-95"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={!hasNext}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (hasNext) onNext();
            }}
            style={{ right: `${navRight + 14}px`, top: `${rect.centerY}px` }}
            title="Next photo (→)"
            aria-label="Next photo"
            className="fixed -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-surface-container/60 liquid-glass text-on-surface-variant hover:text-on-surface hover:bg-surface-bright/55 disabled:opacity-20 disabled:pointer-events-none flex items-center justify-center transition-[transform,background-color,color,opacity] active:scale-95"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>

          {/* Interactive Zoom POI Navigator Minimap */}
          {minimapPoi && !comparePhoto && (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              onMouseMove={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onWheel={(e) => e.stopPropagation()}
              className="fixed right-6 bottom-5 z-30 rounded-2xl bg-surface-container/80 liquid-glass p-2 flex flex-col gap-1.5 select-none"
            >
              <div className="flex items-center justify-between px-0.5 text-[11px] font-medium">
                <span className="text-on-surface-variant uppercase tracking-wider">Navigator</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono tabular-nums text-primary font-semibold">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={onResetView}
                    title="Reset zoom to Fit (0)"
                    className="px-1.5 py-0.5 rounded bg-surface-bright/45 hover:bg-surface-bright/75 text-on-surface"
                  >
                    Fit
                  </button>
                </div>
              </div>

              <div
                ref={minimapRef}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  minimapDraggingRef.current = true;
                  panToMinimapEvent(e.clientX, e.clientY);
                }}
                onMouseMove={(e) => {
                  if (minimapDraggingRef.current) {
                    e.stopPropagation();
                    panToMinimapEvent(e.clientX, e.clientY);
                  }
                }}
                onMouseUp={(e) => {
                  e.stopPropagation();
                  minimapDraggingRef.current = false;
                }}
                onMouseLeave={() => {
                  minimapDraggingRef.current = false;
                }}
                style={{ width: `${minimapPoi.boxW}px`, height: `${minimapPoi.boxH}px` }}
                title="Click or drag to pan Point of Interest"
                className="relative rounded-lg overflow-hidden bg-surface-container-lowest/90 cursor-crosshair border border-white/10"
              >
                <img
                  src={thumbUrl(photo.key, rotation, mediaRev)}
                  alt={`${photo.name} navigator`}
                  draggable={false}
                  className="w-full h-full object-fill opacity-55 pointer-events-none"
                />
                {/* Dim surrounding unviewed mask + highlighted POI viewport frame */}
                <div
                  style={{
                    left: `${minimapPoi.vx0 * 100}%`,
                    top: `${minimapPoi.vy0 * 100}%`,
                    width: `${minimapPoi.vw * 100}%`,
                    height: `${minimapPoi.vh * 100}%`,
                    boxShadow: "0 0 0 9999px rgba(10, 12, 16, 0.55)",
                  }}
                  className="absolute border-2 border-primary-container rounded-[2px] pointer-events-none flex items-center justify-center"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white/90 shadow" />
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
};
