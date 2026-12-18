import React, { useEffect, useRef } from 'react';
import { sonoraDsp } from '../services/audioEngine';

interface CanvasMusicVideoProps {
  coverUrl: string;
  title: string;
  artist: string;
  accentColor: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
}

export const CanvasMusicVideo: React.FC<CanvasMusicVideoProps> = ({
  coverUrl,
  title,
  artist,
  accentColor,
  isPlaying,
  currentTime,
  duration,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = coverUrl;
    img.onload = () => {
      imgRef.current = img;
    };
  }, [coverUrl]);

  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      const freq = sonoraDsp.getFrequencyData();
      let bassEnergy = 0;
      for (let i = 0; i < 6; i++) bassEnergy += freq[i] || 0;
      bassEnergy = bassEnergy / (6 * 255);

      const t = performance.now() * 0.001;
      const zoom = 1.04 + Math.sin(t * 0.4) * 0.03 + (isPlaying ? bassEnergy * 0.05 : 0);

      ctx.fillStyle = '#0B0B0B';
      ctx.fillRect(0, 0, w, h);

      // Background cover artwork with subtle cinematic Ken Burns drift
      if (imgRef.current) {
        const img = imgRef.current;
        const imgAspect = img.width / img.height || 1;
        const canvasAspect = w / h;
        let drawW = w * zoom;
        let drawH = h * zoom;
        if (imgAspect > canvasAspect) {
          drawH = h * zoom;
          drawW = drawH * imgAspect;
        } else {
          drawW = w * zoom;
          drawH = drawW / imgAspect;
        }
        const panX = Math.sin(t * 0.25) * 14;
        const panY = Math.cos(t * 0.2) * 8;
        ctx.save();
        ctx.globalAlpha = 0.84;
        ctx.drawImage(img, (w - drawW) / 2 + panX, (h - drawH) / 2 + panY, drawW, drawH);
        ctx.restore();
      }

      // Vignette & letterbox gradient
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(0,0,0,0.55)');
      grad.addColorStop(0.3, 'rgba(0,0,0,0.12)');
      grad.addColorStop(0.7, 'rgba(0,0,0,0.22)');
      grad.addColorStop(1, 'rgba(0,0,0,0.88)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle audio-reactive spectrum bars along bottom
      const barCount = 32;
      const barAreaWidth = w - 64;
      const barStep = barAreaWidth / barCount;
      for (let i = 0; i < barCount; i++) {
        const val = isPlaying ? (freq[i % freq.length] || 0) / 255 : 0.08;
        const barH = Math.max(3, val * 44);
        ctx.fillStyle = i % 3 === 0 ? accentColor : 'rgba(255,255,255,0.65)';
        ctx.globalAlpha = 0.75;
        ctx.fillRect(32 + i * barStep, h - 22 - barH, Math.max(2, barStep - 4), barH);
      }
      ctx.globalAlpha = 1;

      // Clean film title overlay in bottom-left
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(title, 32, h - 84);
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.font = '400 13px "DM Sans", sans-serif';
      ctx.fillText(artist, 32, h - 64);

      if (isPlaying) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [accentColor, artist, currentTime, duration, isPlaying, title]);

  return (
    <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black shadow-2xl border border-white/10">
      <canvas ref={canvasRef} width={854} height={480} className="w-full h-full object-cover block" />
    </div>
  );
};
