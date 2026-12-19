"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Eraser, PenTool } from "lucide-react";

interface SignatureCanvasProps {
  initialPreviewUrl?: string | null;
  onSave?: (dataUrl: string) => void | Promise<void>;
  saving?: boolean;
  saveLabel?: string;
  height?: number;
}

export function SignatureCanvas({
  initialPreviewUrl,
  onSave,
  saving = false,
  saveLabel = "Handtekening opslaan",
  height = 180,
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
    ctx.lineWidth = 2.4;
    // Crisp dark ink on print-friendly white canvas (matches --pdf-bg #FFFFFF for CMR & authorization PDFs)
    ctx.strokeStyle = "#0B1220";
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
    await onSave(dataUrl);
    setSavedFeedback(true);
  };

  return (
    <div className="space-y-3">
      {initialPreviewUrl && !hasStroke && (
        <div className="rounded-[10px] border border-[#263554] bg-[#0B1220] p-3">
          <div className="mb-2 flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Huidige opgeslagen standaardhandtekening</span>
            <span className="inline-flex items-center gap-1 text-[#10B981]">
              <Check className="h-3.5 w-3.5" /> Actief
            </span>
          </div>
          <div className="flex items-center justify-center rounded-[8px] bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialPreviewUrl}
              alt="Opgeslagen standaardhandtekening"
              className="max-h-24 object-contain"
            />
          </div>
        </div>
      )}

      <div className="relative overflow-hidden rounded-[10px] border-2 border-dashed border-[#263554] bg-white">
        {!hasStroke && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-[#64748B]">
            <PenTool className="h-5 w-5 opacity-60" />
            <span className="text-xs font-medium">
              Teken hier je handtekening (muis of vinger)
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
        <div className="pointer-events-none absolute bottom-3 inset-x-6 border-b border-slate-300" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleClear}
          disabled={!hasStroke}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] border border-[#263554] bg-[#1A2742] px-4 text-sm font-medium text-[#F8FAFC] transition-colors hover:bg-[#223254] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Eraser className="h-4 w-4 text-[#94A3B8]" />
          Wissen
        </button>

        {onSave && (
          <button
            type="button"
            onClick={handleSaveClick}
            disabled={!hasStroke || saving}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] bg-[#F97316] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#EA580C] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Check className="h-4 w-4" />
            {saving
              ? "Opslaan..."
              : savedFeedback
              ? "Handtekening opgeslagen"
              : saveLabel}
          </button>
        )}
      </div>
    </div>
  );
}
