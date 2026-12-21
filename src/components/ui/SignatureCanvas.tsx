"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Eraser, PenTool } from "lucide-react";

interface SignatureCanvasProps {
  initialPreviewUrl?: string | null;
  onSave?: (dataUrl: string) => void | boolean | Promise<void | boolean>;
  saving?: boolean;
  saveLabel?: string;
  height?: number;
}

export function SignatureCanvas({
  initialPreviewUrl,
  onSave,
  saving = false,
  saveLabel = "Handtekening opslaan",
  height = 176,
}: SignatureCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const setupCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(Math.floor(rect.width * dpr), 300);
    canvas.height = Math.floor(height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "#18181B";
  }, [height]);

  useEffect(() => {
    setupCanvas();
  }, [setupCanvas]);

  const getPoint = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): { x: number; y: number } => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPoint(e);
    isDrawingRef.current = true;
    setSavedFeedback(false);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasStroke(true);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
    setSavedFeedback(false);
  };

  const handleSaveClick = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke || !onSave) return;
    const dataUrl = canvas.toDataURL("image/png");
    try {
      const result = await onSave(dataUrl);
      if (result !== false) {
        setSavedFeedback(true);
      }
    } catch {
      setSavedFeedback(false);
    }
  };

  return (
    <div className="space-y-3">
      {initialPreviewUrl && !hasStroke && (
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
          <div className="mb-2 flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
            <span>Opgeslagen standaardhandtekening</span>
            <span className="inline-flex items-center gap-1 text-[var(--status-available)] font-medium">
              <Check className="h-3.5 w-3.5" /> Actief
            </span>
          </div>
          <div className="flex items-center justify-center rounded-[8px] border border-[#E4E4E7] bg-[var(--pdf-paper)] p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialPreviewUrl}
              alt="Opgeslagen handtekening"
              className="max-h-20 object-contain"
            />
          </div>
        </div>
      )}

      {/* Always pure white paper canvas so PNG renders sharply on A4 PDF */}
      <div className="relative overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--pdf-paper)]">
        {!hasStroke && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-[#71717A]">
            <PenTool className="h-4 w-4 opacity-70" />
            <span className="text-[12px] font-medium">
              Teken hier uw handtekening
            </span>
          </div>
        )}
        <canvas
          ref={canvasRef}
          style={{ height: `${height}px` }}
          className="block w-full touch-none cursor-crosshair"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
        <div className="pointer-events-none absolute bottom-3.5 inset-x-5 border-b border-[#D4D4D8]" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleClear}
          disabled={!hasStroke}
          className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-canvas)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Eraser className="h-4 w-4 text-[var(--text-secondary)]" />
          Wissen
        </button>

        {onSave && (
          <button
            type="button"
            onClick={handleSaveClick}
            disabled={!hasStroke || saving}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Check className="h-4 w-4" />
            {saving
              ? "Opslaan..."
              : savedFeedback
              ? "Opgeslagen"
              : saveLabel}
          </button>
        )}
      </div>
    </div>
  );
}
