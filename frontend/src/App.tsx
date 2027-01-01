import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfirmModal } from "./components/ConfirmModal";
import { CopyExportModal } from "./components/CopyExportModal";
import { CustomizeModal } from "./components/CustomizeModal";
import { CustomRangeModal } from "./components/CustomRangeModal";
import { Filmstrip } from "./components/Filmstrip";
import { FilterPopover } from "./components/FilterPopover";
import { HelpModal } from "./components/HelpModal";
import { InspectorPanel } from "./components/InspectorPanel";
import { LeftPanel } from "./components/LeftPanel";
import { TopBar } from "./components/TopBar";
import { ViewportCanvas } from "./components/ViewportCanvas";
import { usePhotoFilter } from "./hooks/usePhotoFilter";
import { useStudioState } from "./hooks/useStudioState";
import { useViewportControls } from "./hooks/useViewportControls";
import { formatMinutes } from "./utils/geometry";

export function App() {
  const {
    studio,
    selectedKey,
    setSelectedKey,
    details,
    loadingDetails,
    openingEditor,
    mediaRev,
    toast,
    notify,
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
  } = useStudioState();

  const photos = studio?.photos ?? [];
  const review = studio?.review ?? { favourites: [], rejected: [], locked: [], lists: {} };
  const settings = studio?.settings ?? {
    af_color: "#30d158",
    peaking_color: "#e6b94c",
    grid_cols: 3,
    grid_rows: 3,
    grid_width: 1,
    grid_color: "#d4d4d4",
    custom_guides: [],
    editor_path: "",
    auto_scan: true,
  };

  const {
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
    hasPendingOrderUpdate,
    applyLatestOrder,
    resetAllFilters,
  } = usePhotoFilter(photos, review, { busy: studio?.busy ?? false, folder: studio?.folder ?? "" });

  const vp = useViewportControls();
  const [folderMenuOpen, setFolderMenuOpen] = useState(false);
  const [listMenuOpen, setListMenuOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [rangeModalMode, setRangeModalMode] = useState<"date" | "time" | null>(null);
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    | { kind: "delete-photo"; key: string; name: string }
    | { kind: "delete-list"; listName: string }
    | null
  >(null);
  const skipDeleteConfirmRef = useRef(false);
  const lastValidKeyRef = useRef<string | null>(null);

  const selectedPhoto = useMemo(
    () => (filteredPhotos.length > 0 ? filteredPhotos.find((p) => p.key === selectedKey) ?? null : null),
    [filteredPhotos, selectedKey]
  );

  const comparePhoto = useMemo(
    () => (vp.compareKey ? photos.find((p) => p.key === vp.compareKey) ?? null : null),
    [photos, vp.compareKey]
  );

  const currentIndex = useMemo(
    () => (selectedPhoto ? filteredPhotos.findIndex((p) => p.key === selectedPhoto.key) : -1),
    [filteredPhotos, selectedPhoto]
  );

  const selectedPhotoLists = useMemo(
    () => selectedPhoto
      ? Object.entries(review.lists)
          .filter(([, keys]) => keys.includes(selectedPhoto.key))
          .map(([name]) => name)
          .sort()
      : [],
    [review.lists, selectedPhoto]
  );

  useEffect(() => {
    if (!studio) return;
    if (filteredPhotos.length === 0) return;
    if (selectedKey && filteredPhotos.some((p) => p.key === selectedKey)) {
      lastValidKeyRef.current = selectedKey;
      return;
    }
    const restored =
      lastValidKeyRef.current && filteredPhotos.some((p) => p.key === lastValidKeyRef.current)
        ? lastValidKeyRef.current
        : filteredPhotos[0].key;
    setSelectedKey(restored);
  }, [filteredPhotos, selectedKey, setSelectedKey, studio]);

  useEffect(() => {
    if (currentIndex < 0) return;
    const nextKey = filteredPhotos[currentIndex + 1]?.key ?? null;
    const prevKey = filteredPhotos[currentIndex - 1]?.key ?? null;
    const timer = window.setTimeout(() => {
      preloadNeighbor(nextKey);
      preloadNeighbor(prevKey);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [currentIndex, filteredPhotos, preloadNeighbor]);

  const selectByKey = useCallback(
    (key: string) => {
      setSelectedKey(key);
      vp.resetView();
    },
    [setSelectedKey, vp]
  );

  const stepSelection = useCallback(
    (delta: number) => {
      if (filteredPhotos.length === 0) return;
      const idx = currentIndex < 0 ? 0 : Math.max(0, Math.min(filteredPhotos.length - 1, currentIndex + delta));
      selectByKey(filteredPhotos[idx].key);
    },
    [filteredPhotos, currentIndex, selectByKey]
  );

  // Jump to the first photo of the previous/next burst group
  // (Shift+Left / Shift+Right). No-op when burst grouping is off or
  // there are no bursts. A selection on a lone photo jumps to the
  // nearest burst in that direction.
  const stepGroup = useCallback(
    (delta: number) => {
      if (burstGroupStartKeys.length === 0 || filteredPhotos.length === 0) return;
      const startIndexes = burstGroupStartKeys
        .map((key) => filteredPhotos.findIndex((p) => p.key === key))
        .filter((idx) => idx >= 0);
      if (startIndexes.length === 0) return;
      let groupIdx = -1;
      for (let i = 0; i < startIndexes.length; i += 1) {
        if (startIndexes[i] <= currentIndex) groupIdx = i;
      }
      const target = groupIdx + delta;
      if (target < 0 || target >= startIndexes.length) return;
      selectByKey(filteredPhotos[startIndexes[target]].key);
    },
    [burstGroupStartKeys, filteredPhotos, currentIndex, selectByKey]
  );

  const burstGroupCount = useMemo(
    () => burstRows?.filter((row) => row.kind === "group").length ?? 0,
    [burstRows]
  );
  const burstPhotoCount = useMemo(
    () => burstRows?.reduce((n, row) => (row.kind === "group" ? n + row.group.photos.length : n), 0) ?? 0,
    [burstRows]
  );

  const toggleCompare = useCallback(() => {
    if (vp.compareKey) {
      vp.setCompareKey(null);
      return;
    }
    if (!selectedPhoto) return;
    vp.setCompareKey(selectedPhoto.key);
    vp.setCompareSplit(0.5);
    if (vp.viewMode === "grid") vp.setViewMode("loupe");
    if (filteredPhotos.length > 1) {
      const nextIdx = (Math.max(0, currentIndex) + 1) % filteredPhotos.length;
      selectByKey(filteredPhotos[nextIdx].key);
    }
  }, [vp, selectedPhoto, filteredPhotos, currentIndex, selectByKey]);

  const handleDeleteCurrent = useCallback(() => {
    if (!selectedPhoto) return;
    if (review.locked.includes(selectedPhoto.key)) {
      notify("Unlock this photo before moving it to the Recycle Bin.", "error");
      return;
    }
    if (skipDeleteConfirmRef.current) {
      deletePhoto(selectedPhoto.key);
      return;
    }
    setConfirmAction({ kind: "delete-photo", key: selectedPhoto.key, name: selectedPhoto.name });
  }, [selectedPhoto, review.locked, notify, deletePhoto]);

  const handleRotate = useCallback(
    (action: "rotate_left" | "rotate_right") => {
      if (!selectedPhoto) return;
      vp.resetView();
      runReviewAction({ action, key: selectedPhoto.key });
    },
    [selectedPhoto, vp, runReviewAction]
  );

  const handleTogglePhotoInList = useCallback(
    (listName: string, currentlyInList: boolean) => {
      if (!selectedPhoto) return;
      runReviewAction({
        action: currentlyInList ? "remove_from_list" : "add_to_list",
        key: selectedPhoto.key,
        listName,
      });
    },
    [selectedPhoto, runReviewAction]
  );

  const handleCreateListWithPhoto = useCallback(
    async (listName: string) => {
      if (!selectedPhoto) return false;
      return runReviewAction({ action: "create_list", listName, key: selectedPhoto.key });
    },
    [selectedPhoto, runReviewAction]
  );

  const handleRenameList = useCallback(
    async (oldName: string, newName: string) => {
      const ok = await runReviewAction({ action: "rename_list", listName: oldName, newName });
      if (ok && collection === `List: ${oldName}`) {
        setCollection(`List: ${newName}`);
      }
    },
    [runReviewAction, collection, setCollection]
  );

  const handleDeleteList = useCallback(
    async (listName: string) => {
      const ok = await runReviewAction({ action: "delete_list", listName });
      if (ok && collection === `List: ${listName}`) {
        setCollection("All photos");
      }
    },
    [runReviewAction, collection, setCollection]
  );

  const handleChooseFolder = useCallback(async () => {
    const ok = await chooseFolder();
    if (ok) {
      vp.resetView();
      vp.setCompareKey(null);
    }
  }, [chooseFolder, vp]);

  const handleOpenFolderByPath = useCallback(
    async (path: string) => {
      const ok = await openFolderByPath(path);
      if (ok) {
        vp.resetView();
        vp.setCompareKey(null);
      }
      return ok;
    },
    [openFolderByPath, vp]
  );

  const handleRequestDeleteList = useCallback((listName: string) => {
    setConfirmAction({ kind: "delete-list", listName });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmAction) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA")) {
        if (e.key === "Escape") target.blur();
        return;
      }

      if (e.ctrlKey && (e.key === "o" || e.key === "O")) {
        e.preventDefault();
        setFolderMenuOpen(false);
        handleChooseFolder();
      } else if (e.ctrlKey && (e.key === "e" || e.key === "E")) {
        e.preventDefault();
        if (selectedPhoto) revealInExplorer(selectedPhoto.key);
      } else if (e.shiftKey && e.key === "ArrowLeft") {
        e.preventDefault();
        stepGroup(-1);
      } else if (e.shiftKey && e.key === "ArrowRight") {
        e.preventDefault();
        stepGroup(1);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        stepSelection(-1);
      } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        stepSelection(1);
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        vp.zoomBy(1.25);
      } else if (e.key === "-") {
        e.preventDefault();
        vp.zoomBy(1 / 1.25);
      } else if (e.key === "0") {
        e.preventDefault();
        vp.resetView();
      } else if (e.key === "[" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleRotate("rotate_left");
      } else if (e.key === "]" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleRotate("rotate_right");
      } else if (e.key === "?") {
        e.preventDefault();
        setHelpOpen((o) => !o);
      } else if (e.key === "Escape") {
        if (folderMenuOpen) setFolderMenuOpen(false);
        else if (listMenuOpen) setListMenuOpen(false);
        else if (filterOpen) setFilterOpen(false);
        else if (customizeOpen) setCustomizeOpen(false);
        else if (rangeModalMode) setRangeModalMode(null);
        else if (copyModalOpen) setCopyModalOpen(false);
        else if (helpOpen) setHelpOpen(false);
        else if (!vp.collapseUnpinnedPanels()) setSelectedKey(null);
      } else if (e.key === "Delete") {
        e.preventDefault();
        handleDeleteCurrent();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === "p" && selectedPhoto) {
          runReviewAction({ action: "pick", key: selectedPhoto.key });
          if (e.shiftKey) stepSelection(1);
        } else if (lower === "x" && selectedPhoto) {
          runReviewAction({ action: "reject", key: selectedPhoto.key });
          if (e.shiftKey) stepSelection(1);
        } else if (lower === "l" && selectedPhoto) runReviewAction({ action: "lock", key: selectedPhoto.key });
        else if (lower === "m" && selectedPhoto) {
          e.preventDefault();
          setListMenuOpen((o) => !o);
        }
        else if (lower === "a") vp.setShowAf((v) => !v);
        else if (lower === "k") vp.setShowPeaking((v) => !v);
        else if (lower === "j") vp.setShowClipping((v) => !v);
        else if (lower === "t") vp.setShowGrid((v) => !v);
        else if (lower === "i") vp.toggleRightOpen();
        else if (lower === "b") vp.toggleLeftOpen();
        else if (lower === "h") vp.toggleFilmstrip();
        else if (lower === "c") toggleCompare();
        else if (lower === "g") vp.setViewMode((m) => (m === "loupe" ? "grid" : "loupe"));
        else if (lower === "s") rescan(false);
        else if (lower === "f") setCollection((c) => (c === "Recommended" ? "All photos" : "Recommended"));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleChooseFolder,
    revealInExplorer,
    selectedPhoto,
    stepSelection,
    stepGroup,
    vp,
    folderMenuOpen,
    listMenuOpen,
    filterOpen,
    customizeOpen,
    rangeModalMode,
    copyModalOpen,
    helpOpen,
    confirmAction,
    setSelectedKey,
    handleDeleteCurrent,
    handleRotate,
    runReviewAction,
    toggleCompare,
    rescan,
    setCollection,
  ]);

  const recommendedCount = useMemo(() => photos.filter((p) => p.recommended).length, [photos]);
  const exportCounts = useMemo(() => {
    const present = new Set(photos.map((p) => p.key));
    const countPresent = (keys: string[]) => keys.reduce((n, k) => (present.has(k) ? n + 1 : n), 0);
    const lists = Object.keys(review.lists)
      .sort()
      .map((name) => ({ name, count: review.listTotals?.[name] ?? countPresent(review.lists[name]) }));
    const favourites = countPresent(review.favourites);
    const any = recommendedCount + favourites + lists.reduce((n, l) => n + l.count, 0);
    const listCountMap: Record<string, number> = {};
    for (const l of lists) listCountMap[l.name] = l.count;
    return { favourites, lists, listCountMap, any };
  }, [photos, review.favourites, review.lists, review.listTotals, recommendedCount]);
  const hasActiveFilters =
    collection !== "All photos" ||
    dateFilter !== "All dates" ||
    timeFilter !== "Any time" ||
    burstEnabled ||
    bestPerGroupOnly;
  const editorLabel = settings.editor_path
    ? settings.editor_path.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, "") || "Editor"
    : "Photoshop";
  const zoomLabel = Math.abs(vp.zoom - 1) < 0.02 ? "Fit" : `${Math.round(vp.zoom * 100)}%`;

  const safeInsets = useMemo(
    () => ({
      left: vp.leftOpen && vp.leftPinned ? 296 : 12,
      right: vp.rightOpen && vp.rightPinned ? 324 : 12,
      top: 76,
      bottom: vp.showFilmstrip ? 88 : 16,
    }),
    [vp.leftOpen, vp.leftPinned, vp.rightOpen, vp.rightPinned, vp.showFilmstrip]
  );

  const navInsets = useMemo(
    () => ({
      left: vp.leftOpen ? 296 : 16,
      right: vp.rightOpen ? 324 : 16,
    }),
    [vp.leftOpen, vp.rightOpen]
  );

  const inspectorBottomClearance = vp.zoom > 1.05 || Boolean(comparePhoto) ? 228 : 136;

  return (
    <div className="fixed inset-0 w-screen h-screen bg-surface-container-lowest text-on-surface overflow-hidden">
      {/* 1. Non-Blocking Inset-Aware Photo Stage */}
      {vp.viewMode === "loupe" && (
        <ViewportCanvas
          photo={selectedPhoto}
          details={details}
          comparePhoto={comparePhoto}
          rotation={selectedPhoto ? review.rotations?.[selectedPhoto.key] ?? 0 : 0}
          compareRotation={comparePhoto ? review.rotations?.[comparePhoto.key] ?? 0 : 0}
          mediaRev={mediaRev}
          settings={settings}
          safeInsets={safeInsets}
          navInsets={navInsets}
          showAf={vp.showAf}
          showPeaking={vp.showPeaking}
          showClipping={vp.showClipping}
          showGrid={vp.showGrid}
          toolMode={vp.toolMode}
          zoom={vp.zoom}
          pan={vp.pan}
          compareSplit={vp.compareSplit}
          hasPrev={currentIndex > 0}
          hasNext={currentIndex >= 0 && currentIndex < filteredPhotos.length - 1}
          emptyFilterLabel={photos.length > 0 && filteredPhotos.length === 0 ? collection : null}
          onResetFilters={resetAllFilters}
          onZoomChange={(z, p) => {
            vp.setZoom(z);
            if (p) vp.setPan(p);
          }}
          onPanChange={vp.setPan}
          onResetView={vp.resetView}
          onStageClick={vp.collapseUnpinnedPanels}
          onCompareSplitChange={vp.setCompareSplit}
          onCloseCompare={() => vp.setCompareKey(null)}
          onPrev={() => stepSelection(-1)}
          onNext={() => stepSelection(1)}
        />
      )}

      {/* 2. Floating Top Liquid Glass Bar */}
      <TopBar
        folderName={studio?.folderName ?? "NFView"}
        folderPath={studio?.folder ?? ""}
        recentFolders={studio?.recentFolders ?? []}
        folderMenuOpen={folderMenuOpen}
        onFolderMenuOpenChange={setFolderMenuOpen}
        busy={studio?.busy ?? false}
        scanDone={studio?.scanDone ?? 0}
        scanTotal={studio?.scanTotal ?? 0}
        totalCount={photos.length}
        recommendedCount={recommendedCount}
        canExport={exportCounts.any > 0}
        viewMode={vp.viewMode}
        hasSelection={Boolean(selectedPhoto)}
        customListNames={Object.keys(review.lists).sort()}
        listCounts={exportCounts.listCountMap}
        photoListNames={selectedPhotoLists}
        listMenuOpen={listMenuOpen}
        onListMenuOpenChange={setListMenuOpen}
        inspectorOpen={vp.rightOpen}
        onToggleInspector={vp.toggleRightOpen}
        filterOpen={vp.viewMode === "loupe" ? vp.leftOpen : filterOpen}
        hasActiveFilters={hasActiveFilters}
        editorLabel={editorLabel}
        editorPathHint={settings.editor_path || studio?.detectedEditor || ""}
        openingEditor={openingEditor}
        onChooseFolder={handleChooseFolder}
        onOpenFolderByPath={handleOpenFolderByPath}
        onRemoveRecentFolder={removeRecentFolder}
        onClearRecentFolders={clearRecentFolders}
        onRescan={() => rescan(false)}
        onCancelScan={cancelScan}
        onViewModeChange={vp.setViewMode}
        onToggleFilterPopover={() => {
          if (vp.viewMode === "loupe") {
            vp.toggleLeftOpen();
          } else {
            setFilterOpen((o) => !o);
          }
        }}
        onRevealExplorer={() => selectedPhoto && revealInExplorer(selectedPhoto.key)}
        onOpenEditor={() => selectedPhoto && openInEditor(selectedPhoto.key, editorLabel)}
        onOpenCustomize={() => setCustomizeOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenCopyModal={() => setCopyModalOpen(true)}
        onTogglePhotoInList={handleTogglePhotoInList}
        onCreateListWithPhoto={handleCreateListWithPhoto}
      />

      {vp.viewMode === "loupe" && (
        <LeftPanel
          open={vp.leftOpen}
          pinned={vp.leftPinned}
          currentFolder={studio?.folder ?? ""}
          recentFolders={studio?.recentFolders ?? []}
          keepPercent={studio?.keepPercent ?? 60}
          recommendedCount={recommendedCount}
          totalCount={photos.length}
          shownCount={filteredPhotos.length}
          busy={studio?.busy ?? false}
          autoScan={settings.auto_scan ?? true}
          mode={studio?.mode ?? "sharpness"}
          collection={collection}
          collectionOptions={collectionOptions}
          collectionLabels={collectionLabels}
          dateFilter={dateFilter}
          dateOptions={dateOptions}
          timeFilter={timeFilter}
          timeOptions={timeOptions}
          sortBy={sortBy}
          sortOrder={sortOrder}
          burstEnabled={burstEnabled}
          burstThresholdSeconds={burstThresholdSeconds}
          bestPerGroupOnly={bestPerGroupOnly}
          burstGroupCount={burstGroupCount}
          burstPhotoCount={burstPhotoCount}
          hasSelection={Boolean(selectedPhoto)}
          hasActiveFilters={hasActiveFilters}
          customListNames={Object.keys(review.lists).sort()}
          photoListNames={selectedPhotoLists}
          showAf={vp.showAf}
          showPeaking={vp.showPeaking}
          showClipping={vp.showClipping}
          showGrid={vp.showGrid}
          compareActive={Boolean(vp.compareKey)}
          toolMode={vp.toolMode}
          zoomLabel={zoomLabel}
          showFilmstrip={vp.showFilmstrip}
          onTogglePin={vp.toggleLeftPin}
          onCollapse={() => vp.setLeftOpen(false)}
          onExpand={() => vp.setLeftOpen(true)}
          onChooseFolder={handleChooseFolder}
          onOpenFolderByPath={handleOpenFolderByPath}
          onRemoveRecentFolder={removeRecentFolder}
          onClearRecentFolders={clearRecentFolders}
          onKeepPercentChange={setKeepPercent}
          onModeChange={setMode}
          onToggleAutoScan={() => updateSettings({ auto_scan: !(settings.auto_scan ?? true) })}
          onRescan={() => rescan(false)}
          onCollectionChange={setCollection}
          onDateSelect={setDateFilter}
          onTimeSelect={setTimeFilter}
          onSortByChange={setSortBy}
          onToggleSortOrder={() => setSortOrder((o) => (o === "Descending" ? "Ascending" : "Descending"))}
          onToggleBurst={() => setBurstEnabled((v) => !v)}
          onBurstThresholdChange={setBurstThresholdSeconds}
          onToggleBestPerGroupOnly={() => setBestPerGroupOnly((v) => !v)}
          onOpenCustomDate={() => setRangeModalMode("date")}
          onOpenCustomTime={() => setRangeModalMode("time")}
          onResetFilters={resetAllFilters}
          onCreateList={async (name) => {
            await runReviewAction({ action: "create_list", listName: name });
          }}
          onTogglePhotoInList={handleTogglePhotoInList}
          onRenameList={handleRenameList}
          onRequestDeleteList={handleRequestDeleteList}
          onToggleAf={() => vp.setShowAf((v) => !v)}
          onTogglePeaking={() => vp.setShowPeaking((v) => !v)}
          onToggleClipping={() => vp.setShowClipping((v) => !v)}
          onToggleGrid={() => vp.setShowGrid((v) => !v)}
          onToggleCompare={toggleCompare}
          onToggleToolMode={() => vp.setToolMode((t) => (t === "zoom" ? "pan" : "zoom"))}
          onResetZoom={vp.resetView}
          onOpenCustomize={() => setCustomizeOpen(true)}
          onToggleFilmstrip={vp.toggleFilmstrip}
        />
      )}

      <FilterPopover
        open={vp.viewMode === "grid" && filterOpen}
        keepPercent={studio?.keepPercent ?? 60}
        recommendedCount={recommendedCount}
        totalCount={photos.length}
        shownCount={filteredPhotos.length}
        busy={studio?.busy ?? false}
        autoScan={settings.auto_scan ?? true}
        collection={collection}
        collectionOptions={collectionOptions}
        collectionLabels={collectionLabels}
        dateFilter={dateFilter}
        dateOptions={dateOptions}
        timeFilter={timeFilter}
        timeOptions={timeOptions}
        sortBy={sortBy}
        sortOrder={sortOrder}
        burstEnabled={burstEnabled}
        burstThresholdSeconds={burstThresholdSeconds}
        bestPerGroupOnly={bestPerGroupOnly}
        burstGroupCount={burstGroupCount}
        burstPhotoCount={burstPhotoCount}
        hasSelection={Boolean(selectedPhoto)}
        customListNames={Object.keys(review.lists).sort()}
        photoListNames={selectedPhotoLists}
        onKeepPercentChange={setKeepPercent}
        onToggleAutoScan={() => updateSettings({ auto_scan: !(settings.auto_scan ?? true) })}
        onRescan={() => rescan(false)}
        onCollectionChange={setCollection}
        onDateSelect={setDateFilter}
        onTimeSelect={setTimeFilter}
        onSortByChange={setSortBy}
        onToggleSortOrder={() => setSortOrder((o) => (o === "Descending" ? "Ascending" : "Descending"))}
        onToggleBurst={() => setBurstEnabled((v) => !v)}
        onBurstThresholdChange={setBurstThresholdSeconds}
        onToggleBestPerGroupOnly={() => setBestPerGroupOnly((v) => !v)}
        onOpenCustomDate={() => {
          setFilterOpen(false);
          setRangeModalMode("date");
        }}
        onOpenCustomTime={() => {
          setFilterOpen(false);
          setRangeModalMode("time");
        }}
        onResetFilters={resetAllFilters}
        onCreateList={async (name) => {
          await runReviewAction({ action: "create_list", listName: name });
        }}
        onTogglePhotoInList={handleTogglePhotoInList}
        onRenameList={handleRenameList}
        onRequestDeleteList={handleRequestDeleteList}
        onClose={() => setFilterOpen(false)}
      />

      {/* 3. Detached Floating Right Glass Inspector */}
      {vp.viewMode === "loupe" && (
        <InspectorPanel
          open={vp.rightOpen}
          pinned={vp.rightPinned}
          photo={selectedPhoto}
          details={details}
          loadingDetails={loadingDetails}
          isPicked={Boolean(selectedPhoto && review.favourites.includes(selectedPhoto.key))}
          isRejected={Boolean(selectedPhoto && review.rejected.includes(selectedPhoto.key))}
          isLocked={Boolean(selectedPhoto && review.locked.includes(selectedPhoto.key))}
          photoListNames={selectedPhotoLists}
          bottomClearance={inspectorBottomClearance}
          onTogglePin={vp.toggleRightPin}
          onCollapse={() => vp.setRightOpen(false)}
          onExpand={() => vp.setRightOpen(true)}
          onTogglePick={() => selectedPhoto && runReviewAction({ action: "pick", key: selectedPhoto.key })}
          onToggleReject={() => selectedPhoto && runReviewAction({ action: "reject", key: selectedPhoto.key })}
          onToggleLock={() => selectedPhoto && runReviewAction({ action: "lock", key: selectedPhoto.key })}
          onRotateLeft={() => handleRotate("rotate_left")}
          onRotateRight={() => handleRotate("rotate_right")}
          onRemoveFromList={(name) => handleTogglePhotoInList(name, true)}
          onDeletePhoto={handleDeleteCurrent}
        />
      )}

      {/* 4. Floating Bottom Horizontal Filmstrip (or Fullscreen Grid) */}
      <Filmstrip
        photos={filteredPhotos}
        selectedKey={selectedPhoto?.key ?? null}
        compareKey={vp.compareKey}
        review={review}
        viewMode={vp.viewMode}
        showFilmstrip={vp.showFilmstrip}
        filterKey={`${collection}|${dateFilter}|${timeFilter}|${sortBy}|${sortOrder}|${burstEnabled}|${burstThresholdSeconds}|${bestPerGroupOnly}`}
        mediaRev={mediaRev}
        burstRows={burstRows}
        onSelect={selectByKey}
        onDoubleClickPhoto={(key) => {
          selectByKey(key);
          vp.setViewMode("loupe");
        }}
        onToggleFilmstrip={vp.toggleFilmstrip}
        onResetFilters={resetAllFilters}
      />

      {/* Stable Sort Order Pill (prevents cards shifting during background scan) */}
      {hasPendingOrderUpdate && (vp.viewMode === "grid" || !toast) && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 pl-3.5 pr-1.5 py-1.5 rounded-full bg-surface-container/90 liquid-glass border border-white/[0.10] shadow-xl text-[11px] font-medium text-on-surface whitespace-nowrap transition-[opacity,transform] ${
            vp.viewMode === "grid" ? "bottom-6" : vp.showFilmstrip ? "bottom-20" : "bottom-12"
          }`}
        >
          <span className="text-on-surface-variant tabular-nums">
            {studio?.busy
              ? `Order locked while scanning (${studio.scanDone}/${Math.max(studio.scanTotal, photos.length)})`
              : `Scan complete · Sort by ${sortBy} ready`}
          </span>
          <button
            type="button"
            onClick={applyLatestOrder}
            className="h-6 px-3 rounded-full bg-primary-container text-on-primary-fixed text-[11px] font-semibold hover:brightness-110 transition-[transform,filter] active:scale-95"
          >
            {studio?.busy ? "Re-sort now" : "Apply sort"}
          </button>
        </div>
      )}

      {/* Toast Notification (top-center so bottom-right stays clear for Zoom Navigator / Compare card) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-20 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 py-2 rounded-full liquid-glass text-xs font-medium transition-[opacity,transform] ${
            toast.kind === "error"
              ? "bg-error/20 text-error"
              : "bg-surface-container/85 text-on-surface"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Modals */}
      <ConfirmModal
        open={confirmAction !== null}
        title={
          confirmAction?.kind === "delete-list"
            ? `Delete list “${confirmAction.listName}”?`
            : confirmAction
              ? `Move “${confirmAction.name}” to Recycle Bin?`
              : ""
        }
        description={
          confirmAction?.kind === "delete-list"
            ? "Only the custom list grouping will be removed. Your original photos and edits stay untouched."
            : "The file will be moved to the Windows Recycle Bin where you can restore it later."
        }
        confirmLabel={confirmAction?.kind === "delete-list" ? "Delete List" : "Move to Recycle Bin"}
        suppressOptionLabel={confirmAction?.kind === "delete-photo" ? "Don’t ask again this session" : undefined}
        onCancel={() => setConfirmAction(null)}
        onConfirm={(suppressed) => {
          const pending = confirmAction;
          setConfirmAction(null);
          if (!pending) return;
          if (pending.kind === "delete-photo") {
            if (suppressed) skipDeleteConfirmRef.current = true;
            deletePhoto(pending.key);
          } else {
            handleDeleteList(pending.listName);
          }
        }}
      />

      <CustomizeModal
        open={customizeOpen}
        settings={settings}
        detectedEditor={studio?.detectedEditor ?? ""}
        onClose={() => setCustomizeOpen(false)}
        onSave={updateSettings}
      />

      <CustomRangeModal
        mode={rangeModalMode}
        initialDateRange={customDateRange}
        initialTimeRange={customTimeRange}
        onClose={() => setRangeModalMode(null)}
        onApplyDate={(range) => {
          setCustomDateRange(range);
          setDateFilter(`Custom: ${range.from}..${range.to}`);
        }}
        onApplyTime={(range) => {
          setCustomTimeRange(range);
          setTimeFilter(`Custom: ${formatMinutes(range.fromMin)}–${formatMinutes(range.toMin)}`);
        }}
      />

      <CopyExportModal
        open={copyModalOpen}
        sourceFolder={studio?.folder ?? ""}
        folderName={studio?.folderName ?? "photos"}
        recommendedCount={recommendedCount}
        favouritesCount={exportCounts.favourites}
        listCounts={exportCounts.lists}
        activeCollection={collection}
        mode={studio?.mode ?? "sharpness"}
        onClose={() => setCopyModalOpen(false)}
        onCopied={(msg) => notify(msg, "info")}
      />

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}

export default App;
