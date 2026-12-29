import { useEffect, useRef, useState } from 'react';
import { Loader2, Move, X, ZoomIn } from 'lucide-react';

interface CoverBannerCropModalProps {
  open: boolean;
  file: File | null;
  uploading: boolean;
  uploadProgress: number;
  error: string | null;
  onCancel: () => void;
  onSave: (croppedFile: File) => void;
}

const TARGET_WIDTH = 1280;
const TARGET_HEIGHT = 560; // 16:7 matching the profile cover banner header

export function CoverBannerCropModal({
  open,
  file,
  uploading,
  uploadProgress,
  error,
  onCancel,
  onSave,
}: CoverBannerCropModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [preparing, setPreparing] = useState(false);

  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
  } | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!open || !file) {
      setPreviewUrl('');
      setNaturalSize(null);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [open, file]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploading && !preparing) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, uploading, preparing, onCancel]);

  if (!open || !file) return null;

  const getMaxOffsets = (currentZoom: number) => {
    const frame = frameRef.current;
    if (!frame || !naturalSize) return { maxX: 0, maxY: 0 };
    const frameW = frame.clientWidth || 1;
    const frameH = frame.clientHeight || 1;
    const frameRatio = frameW / frameH;
    const imgRatio = naturalSize.w / naturalSize.h;

    let renderedW = frameW;
    let renderedH = frameH;
    if (imgRatio > frameRatio) {
      renderedH = frameH * currentZoom;
      renderedW = renderedH * imgRatio;
    } else {
      renderedW = frameW * currentZoom;
      renderedH = renderedW / imgRatio;
    }
    return {
      maxX: Math.max(0, (renderedW - frameW) / 2),
      maxY: Math.max(0, (renderedH - frameH) / 2),
    };
  };

  const clampOffset = (x: number, y: number, currentZoom: number) => {
    const { maxX, maxY } = getMaxOffsets(currentZoom);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (uploading || preparing) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.clientX;
    const dy = e.clientY - dragStartRef.current.clientY;
    setOffset(
      clampOffset(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy, zoom)
    );
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleZoomChange = (nextZoom: number) => {
    setZoom(nextZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextZoom));
  };

  const handleConfirmSave = async () => {
    if (uploading || preparing) return;
    const frame = frameRef.current;
    const img = imgRef.current;
    if (!frame || !img || !naturalSize) {
      onSave(file);
      return;
    }
    setPreparing(true);
    try {
      const frameW = frame.clientWidth || TARGET_WIDTH;
      const frameH = frame.clientHeight || TARGET_HEIGHT;
      const frameRatio = frameW / frameH;
      const imgRatio = naturalSize.w / naturalSize.h;

      let renderedW = frameW;
      let renderedH = frameH;
      if (imgRatio > frameRatio) {
        renderedH = frameH * zoom;
        renderedW = renderedH * imgRatio;
      } else {
        renderedW = frameW * zoom;
        renderedH = renderedW / imgRatio;
      }

      const scaleX = naturalSize.w / renderedW;
      const scaleY = naturalSize.h / renderedH;

      const leftInRendered = (renderedW - frameW) / 2 - offset.x;
      const topInRendered = (renderedH - frameH) / 2 - offset.y;

      const sx = Math.max(0, leftInRendered * scaleX);
      const sy = Math.max(0, topInRendered * scaleY);
      const sWidth = Math.min(naturalSize.w - sx, frameW * scaleX);
      const sHeight = Math.min(naturalSize.h - sy, frameH * scaleY);

      const canvas = document.createElement('canvas');
      canvas.width = TARGET_WIDTH;
      canvas.height = TARGET_HEIGHT;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        onSave(file);
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, TARGET_WIDTH, TARGET_HEIGHT);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.9)
      );
      if (!blob) {
        onSave(file);
        return;
      }
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'cover-banner';
      const croppedFile = new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
      onSave(croppedFile);
    } catch {
      onSave(file);
    } finally {
      setPreparing(false);
    }
  };

  const imgRatio = naturalSize ? naturalSize.w / naturalSize.h : 16 / 7;
  const isWiderThanFrame = imgRatio > 16 / 7;

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/85 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Preview cover banner"
    >
      <div className="w-full h-full sm:h-auto sm:max-w-xl bg-[#111318] sm:rounded-3xl border border-white/10 overflow-hidden flex flex-col shadow-2xl">
        {/* Header */}
        <div className="h-14 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <button
            type="button"
            disabled={uploading || preparing}
            onClick={onCancel}
            className="px-3 h-9 rounded-xl text-sm font-semibold text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <h3 className="text-[16px] font-semibold text-white">Preview cover photo</h3>
          <button
            type="button"
            disabled={uploading || preparing}
            onClick={() => void handleConfirmSave()}
            className="px-4 h-9 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] disabled:opacity-60 text-sm font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            {uploading || preparing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{uploading ? `${uploadProgress}%` : 'Saving...'}</span>
              </>
            ) : (
              'Save'
            )}
          </button>
        </div>

        {/* Crop-Fit Banner Frame */}
        <div className="flex-1 sm:flex-none flex flex-col justify-center p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-center gap-2 text-xs text-white/70">
            <Move className="w-3.5 h-3.5" />
            <span>Drag to reposition &amp; adjust zoom to fit your banner</span>
          </div>

          <div
            ref={frameRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`relative w-full aspect-[16/7] rounded-2xl overflow-hidden bg-slate-900 ring-2 ring-white/25 touch-none select-none ${
              dragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {previewUrl && (
              <img
                ref={imgRef}
                src={previewUrl}
                alt="Cover banner preview"
                draggable={false}
                onLoad={(e) => {
                  const target = e.currentTarget;
                  if (target.naturalWidth && target.naturalHeight) {
                    setNaturalSize({ w: target.naturalWidth, h: target.naturalHeight });
                  }
                }}
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  maxWidth: 'none',
                  maxHeight: 'none',
                  width: isWiderThanFrame ? 'auto' : `${zoom * 100}%`,
                  height: isWiderThanFrame ? `${zoom * 100}%` : 'auto',
                  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                }}
                className="pointer-events-none select-none"
              />
            )}

            {/* Subtle rule-of-thirds frame lines */}
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              <div className="border-r border-b border-white/15" />
              <div className="border-r border-b border-white/15" />
              <div className="border-b border-white/15" />
              <div className="border-r border-b border-white/15" />
              <div className="border-r border-b border-white/15" />
              <div className="border-b border-white/15" />
              <div className="border-r border-white/15" />
              <div className="border-r border-white/15" />
              <div />
            </div>

            {/* Simulated avatar overlap guide at bottom center */}
            <div className="pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 w-16 h-16 rounded-full border-2 border-dashed border-white/50 bg-black/25" />

            {uploading && (
              <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2.5 text-white">
                <Loader2 className="w-7 h-7 animate-spin" />
                <p className="text-sm font-semibold">
                  Uploading banner... {uploadProgress}%
                </p>
                <div className="w-44 h-1.5 rounded-full bg-white/25 overflow-hidden">
                  <div
                    className="h-full bg-[#3B82F6] transition-all duration-150"
                    style={{ width: `${Math.max(4, uploadProgress)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Zoom Slider */}
          <div className="flex items-center gap-3 px-1">
            <ZoomIn className="w-4 h-4 text-white/70 shrink-0" />
            <input
              type="range"
              min={1}
              max={2.4}
              step={0.02}
              value={zoom}
              disabled={uploading || preparing}
              onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
              aria-label="Zoom cover photo"
              className="flex-1 accent-[#0866FF]"
            />
            <span className="text-xs font-medium text-white/75 w-10 text-right tabular-nums">
              {zoom.toFixed(1)}×
            </span>
          </div>

          {error && (
            <div className="rounded-xl bg-red-500/15 border border-red-400/35 px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs text-red-200">
              <span>{error}</span>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Dismiss"
                className="text-red-200/80 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
