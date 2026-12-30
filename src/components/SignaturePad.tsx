import React, { useRef, useState, useEffect } from 'react';
import { Eraser, Check, Upload } from 'lucide-react';
import { readFileAsDataUrl } from '../api';

interface SignaturePadProps {
  onSaveDataUrl: (dataUrl: string) => void;
  onAutoCapture?: (dataUrl: string | null) => void;
  onError?: (msg: string) => void;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({ onSaveDataUrl, onAutoCapture, onError }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0f3c91';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, []);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = e.currentTarget.width / rect.width;
    const scaleY = e.currentTarget.height / rect.height;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDrawing(true);
    setHasStroke(true);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleUp = () => {
    if (drawing && canvasRef.current && onAutoCapture) {
      onAutoCapture(canvasRef.current.toDataURL('image/png'));
    }
    setDrawing(false);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
    onAutoCapture?.(null);
  };

  const handleApply = () => {
    if (!hasStroke || !canvasRef.current) {
      onError?.('Draw your signature first before applying.');
      return;
    }
    onSaveDataUrl(canvasRef.current.toDataURL('image/png'));
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onSaveDataUrl(dataUrl);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Failed to load signature image.');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-3">
      <div className="border-2 border-dashed border-slate-300 rounded-xl overflow-hidden bg-white">
        <canvas
          ref={canvasRef}
          width={520}
          height={160}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerLeave={handleUp}
          className="w-full h-36 touch-none cursor-crosshair block"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleApply}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0057d9] hover:bg-[#0044ad] rounded-lg transition-colors whitespace-nowrap"
        >
          <Check className="w-4 h-4" />
          Use Drawn Signature
        </button>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
        >
          <Eraser className="w-4 h-4" />
          Clear
        </button>
        <label className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#0057d9] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap">
          <Upload className="w-4 h-4" />
          Upload Signature Photo
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUpload} className="hidden" />
        </label>
      </div>
    </div>
  );
};
