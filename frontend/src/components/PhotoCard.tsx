import React, { useState } from "react";
import { Check, Lock, Star, X } from "lucide-react";
import { thumbUrl } from "../api/client";
import type { PhotoItem } from "../types/nfview";

export interface PhotoCardProps {
  readonly photo: PhotoItem;
  readonly selected: boolean;
  readonly isCompareRef: boolean;
  readonly isPicked: boolean;
  readonly isRejected: boolean;
  readonly isLocked: boolean;
  readonly listNames: string[];
  readonly rotation?: number;
  readonly mediaRev?: number;
  readonly onSelect: (key: string) => void;
  readonly onDoubleClick: (key: string) => void;
}

const PhotoCardInner: React.FC<PhotoCardProps> = ({
  photo,
  selected,
  isCompareRef,
  isPicked,
  isRejected,
  isLocked,
  listNames,
  rotation = 0,
  mediaRev = 0,
  onSelect,
  onDoubleClick,
}) => {
  const [loaded, setLoaded] = useState(false);

  return (
    <button
      data-grid-key={photo.key}
      type="button"
      onClick={() => onSelect(photo.key)}
      onDoubleClick={() => onDoubleClick(photo.key)}
      className={`grid-photo-card group relative w-full text-left rounded-2xl p-2 transition-[transform,background-color,box-shadow] duration-200 ease-studio active:scale-[0.985] ${
        selected
          ? "bg-surface-container-high/90 ring-2 ring-primary-container shadow-lg"
          : "bg-surface-container/65 hover:bg-surface-container-high/75 hover:-translate-y-0.5"
      }`}
    >
      <div className="relative aspect-[3/2] w-full rounded-xl bg-surface-container-lowest overflow-hidden flex items-center justify-center">
        {!loaded && <div className="absolute inset-0 skeleton-shimmer" />}
        <img
          src={thumbUrl(photo.key, rotation, mediaRev)}
          alt={photo.name}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          className={`max-w-full max-h-full object-contain w-full h-full transition-opacity duration-200 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />

        <div className="absolute top-2 left-2 flex items-center gap-1">
          {isLocked && (
            <span
              aria-label="Locked"
              className="h-5 px-1.5 rounded-full bg-black/70 backdrop-blur-md text-on-surface flex items-center justify-center"
            >
              <Lock className="w-2.5 h-2.5" aria-hidden="true" />
            </span>
          )}
          {isCompareRef && (
            <span className="h-5 px-2 rounded-full bg-primary-container text-on-primary-fixed text-[11px] font-semibold flex items-center">
              REF A
            </span>
          )}
          {listNames.length > 0 && (
            <span
              title={`In list: ${listNames.join(", ")}`}
              className="h-5 px-1.5 rounded-full bg-amber-300 text-amber-950 text-[11px] font-semibold flex items-center gap-1"
            >
              <Star className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
              <span className="max-w-24 truncate">{listNames[0]}{listNames.length > 1 ? ` +${listNames.length - 1}` : ""}</span>
            </span>
          )}
        </div>

        <div className="absolute top-2 right-2">
          {isPicked ? (
            <span className="h-5 px-2 rounded-full bg-tertiary/20 backdrop-blur-md text-tertiary text-[11px] font-semibold flex items-center gap-1">
              <Check className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Favourite</span>
            </span>
          ) : isRejected ? (
            <span className="h-5 px-2 rounded-full bg-error/20 backdrop-blur-md text-error text-[11px] font-semibold flex items-center gap-1">
              <X className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Reject</span>
            </span>
          ) : photo.recommended ? (
            <span className="h-5 px-2 rounded-full bg-black/65 backdrop-blur-md text-on-surface-variant text-[11px] font-semibold tracking-wider flex items-center">
              REC
            </span>
          ) : null}
        </div>
      </div>

      <div className="pt-2 px-1 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-on-surface truncate" title={photo.name}>
          {photo.name}
        </span>
        <span className="font-mono tabular-nums text-[11px] text-on-surface-variant shrink-0">
          {photo.scoreLabel}
        </span>
      </div>
    </button>
  );
};

export const PhotoCard = React.memo(PhotoCardInner);
