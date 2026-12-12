"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser, Pencil, RotateCcw } from "lucide-react";

interface Props {
  value: string;
  onChange: (data: string) => void;
}

const COLORS = ["#000000", "#ef4444", "#3b82f6", "#10b981", "#f59e0b"];

export function TeethDrawingCanvas({ value, onChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [drawing, setDrawing] = useState(false);
  const [color, setColor] = useState("#000000");
  const [size, setSize] = useState(2);
  const [tool, setTool] = useState<"pen" | "eraser">("pen");

  // Initialize canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Set white background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // If we have a saved drawing, load it
    if (value) {
      const img = new window.Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
      };
      img.src = value;
    } else {
      // Load the teeth marking background
      const bgImg = new window.Image();
      bgImg.onload = () => {
        ctx.drawImage(bgImg, 0, 0, canvas.width, canvas.height);
      };
      bgImg.src = "/images/teeth_marking_canvas_background.png";
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    setDrawing(true);
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (tool === "eraser") {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = size * 4;
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!drawing) return;
    setDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      onChange(canvas.toDataURL("image/png"));
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Reload the background image
    const bgImg = new window.Image();
    bgImg.onload = () => {
      ctx.drawImage(bgImg, 0, 0, canvas.width, canvas.height);
    };
    bgImg.src = "/images/teeth_marking_canvas_background.png";
    onChange("");
  };

  return (
    <div>
      {/* Toolbar */}
      <div className="flex items-center gap-2 mb-3 p-2 bg-slate-50 rounded">
        <button
          onClick={() => setTool("pen")}
          className={`p-1.5 rounded ${
            tool === "pen" ? "bg-primary-600 text-white" : "bg-white"
          }`}
          title="Pen"
        >
          <Pencil size={14} />
        </button>
        <button
          onClick={() => setTool("eraser")}
          className={`p-1.5 rounded ${
            tool === "eraser" ? "bg-primary-600 text-white" : "bg-white"
          }`}
          title="Eraser"
        >
          <Eraser size={14} />
        </button>
        <div className="w-px h-6 bg-slate-300"></div>
        <div className="flex items-center gap-1">
          {COLORS.map((c) => (
            <button
              key={c}
              onClick={() => {
                setColor(c);
                setTool("pen");
              }}
              className={`w-6 h-6 rounded-full border-2 ${
                color === c && tool === "pen"
                  ? "border-slate-800"
                  : "border-slate-300"
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
        <div className="w-px h-6 bg-slate-300"></div>
        <input
          type="range"
          min="1"
          max="8"
          value={size}
          onChange={(e) => setSize(parseInt(e.target.value))}
          className="w-20"
        />
        <span className="text-xs text-slate-500 w-4">{size}</span>
        <button
          onClick={handleClear}
          className="ml-auto p-1.5 bg-white rounded text-red-500 hover:bg-red-50"
          title="Clear"
        >
          <RotateCcw size={14} />
        </button>
      </div>

      <canvas
        ref={canvasRef}
        width={500}
        height={300}
        onMouseDown={startDrawing}
        onMouseMove={draw}
        onMouseUp={stopDrawing}
        onMouseLeave={stopDrawing}
        className="border border-slate-300 rounded cursor-crosshair bg-white w-full"
      />
    </div>
  );
}
