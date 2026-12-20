import React, { useEffect, useRef } from 'react';
import { getVisualizerBarSkin } from '../data/skins';
import { sonoraDsp } from '../services/audioEngine';

interface MusicReactiveBarProps {
  skinId?: string;
  enabled?: boolean;
  isPlaying?: boolean;
  height?: number;
  compact?: boolean;
  /** Used in settings picker previews so the skin always animates alive */
  forceAnimate?: boolean;
  className?: string;
}

export const MusicReactiveBar: React.FC<MusicReactiveBarProps> = ({
  skinId,
  enabled = true,
  isPlaying = false,
  height = 64,
  compact = false,
  forceAnimate = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peaksRef = useRef<number[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const skin = getVisualizerBarSkin(skinId);
    const bars = compact ? 32 : 28;
    if (peaksRef.current.length !== bars) {
      peaksRef.current = new Array(bars).fill(0);
    }

    const accent =
      getComputedStyle(document.documentElement).getPropertyValue('--sonora-accent').trim() ||
      '#1DB954';

    const makeGradient = (w: number, h: number, timeSec: number) => {
      if (!enabled) return 'rgba(255,255,255,0.28)';
      if (skin.id === 'accent-bars') return accent;
      if (skin.mode === 'rainbow-flow') {
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        const shift = (timeSec * 0.45) % 1;
        for (let i = 0; i <= 5; i++) {
          const hue = ((i * 68) + shift * 360) % 360;
          grad.addColorStop(i / 5, `hsl(${hue}, 95%, 62%)`);
        }
        return grad;
      }
      const grad =
        skin.mode === 'wave' || skin.mode === 'line' || skin.mode === 'aurora-silk'
          ? ctx.createLinearGradient(0, 0, w, 0)
          : ctx.createLinearGradient(0, h, 0, 0);
      const cols = skin.colors;
      cols.forEach((c, idx) => {
        grad.addColorStop(cols.length === 1 ? 0 : idx / (cols.length - 1), c);
      });
      return grad;
    };

    const sampleLevels = (timeSec: number): number[] => {
      const freq = sonoraDsp.getFrequencyData();
      let maxRaw = 0;
      for (let i = 0; i < Math.min(bars, freq.length); i++) {
        if (freq[i] > maxRaw) maxRaw = freq[i];
      }
      const hasLiveSignal = maxRaw > 4;
      const out: number[] = new Array(bars);
      for (let i = 0; i < bars; i++) {
        if (hasLiveSignal && enabled) {
          const idx = Math.floor((i / bars) * Math.min(freq.length, 48));
          out[i] = Math.min(1, (freq[idx] || 0) / 235);
        } else if (isPlaying || forceAnimate) {
          // Smooth harmonic fallback so CORS-safe streams and previews stay alive
          const phase = i * 0.48;
          const wave1 = Math.sin(timeSec * 4.4 + phase) * 0.5 + 0.5;
          const wave2 = Math.sin(timeSec * 7.2 - phase * 0.7) * 0.5 + 0.5;
          const bassEnv = 0.6 + 0.4 * Math.sin(i / bars * Math.PI);
          out[i] = Math.min(1, (0.14 + (wave1 * 0.52 + wave2 * 0.34) * bassEnv) * (enabled ? 0.92 : 0.4));
        } else {
          out[i] = 0.08 + 0.04 * Math.sin(timeSec * 1.4 + i * 0.45);
        }
      }
      return out;
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastDrawMs = 0;
    let stopped = false;

    const render = (nowMs: number) => {
      if (stopped || document.hidden) {
        rafId = 0;
        return;
      }
      // Throttle compact/preview canvases to ~30fps so budget Android WebViews stay silky smooth
      const minInterval = compact || forceAnimate ? 33 : 16;
      if (nowMs - lastDrawMs < minInterval) {
        rafId = requestAnimationFrame(render);
        return;
      }
      lastDrawMs = nowMs;

      const timeSec = nowMs / 1000;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const levels = sampleLevels(timeSec);
      const fill = makeGradient(w, h, timeSec);
      const gap = compact ? 3 : 4;
      const barW = Math.max(2, (w - gap * (bars - 1)) / bars);

      ctx.save();
      // Only apply GPU-heavy shadowBlur on the full Equalizer canvas (never on compact/preview tiles)
      if (!compact && !forceAnimate && enabled && skin.glowColor && (isPlaying || skin.category === 'special')) {
        ctx.shadowColor = skin.id === 'accent-bars' ? accent : skin.glowColor;
        ctx.shadowBlur = 8;
      }

      if (skin.mode === 'wave' || skin.mode === 'aurora-silk') {
        const layers = skin.mode === 'aurora-silk' ? 2 : 1;
        for (let l = 0; l < layers; l++) {
          ctx.beginPath();
          const phaseOff = l * 1.7 + timeSec * (l === 0 ? 2.4 : -1.8);
          const amp = (h * (l === 0 ? 0.44 : 0.32));
          ctx.moveTo(0, h);
          for (let i = 0; i < bars; i++) {
            const x = (i / (bars - 1)) * w;
            const mod = Math.sin(i * 0.45 + phaseOff) * 0.25 + 0.75;
            const y = h - Math.max(4, levels[i] * amp * 1.75 * mod) - 2;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.globalAlpha = l === 0 ? (skin.mode === 'aurora-silk' ? 0.52 : 0.65) : 0.34;
          ctx.fill();

          ctx.beginPath();
          for (let i = 0; i < bars; i++) {
            const x = (i / (bars - 1)) * w;
            const mod = Math.sin(i * 0.45 + phaseOff) * 0.25 + 0.75;
            const y = h - Math.max(4, levels[i] * amp * 1.75 * mod) - 2;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = fill;
          ctx.lineWidth = compact ? 2 : 2.5;
          ctx.globalAlpha = l === 0 ? 0.95 : 0.68;
          ctx.stroke();
        }
      } else if (skin.mode === 'line') {
        ctx.beginPath();
        const mid = h / 2;
        for (let i = 0; i < bars; i++) {
          const x = (i / (bars - 1)) * w;
          const sign = i % 2 === 0 ? 1 : -1;
          const y = mid + sign * levels[i] * (h * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = fill;
        ctx.lineWidth = compact ? 2.2 : 3;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.95;
        ctx.stroke();
      } else if (skin.mode === 'mirror' || skin.mode === 'cyber-pulse') {
        const mid = h / 2;
        for (let i = 0; i < bars; i++) {
          const val = levels[i];
          const halfH = Math.max(2, val * (h * 0.45));
          const x = i * (barW + gap);
          ctx.fillStyle = fill;
          ctx.globalAlpha = 0.42 + val * 0.58;
          ctx.beginPath();
          ctx.roundRect(x, mid - halfH, barW, halfH * 2, Math.min(3, barW / 2));
          ctx.fill();

          if (skin.mode === 'cyber-pulse') {
            const sweep = ((timeSec * 14) % bars);
            const dist = Math.abs(i - sweep);
            if (dist < 2.2) {
              ctx.fillStyle = '#FFFFFF';
              ctx.globalAlpha = (1 - dist / 2.2) * 0.65;
              ctx.beginPath();
              ctx.roundRect(x, mid - halfH, barW, halfH * 2, Math.min(3, barW / 2));
              ctx.fill();
            }
          }
        }
      } else if (skin.mode === 'dots') {
        const segH = compact ? 3 : 4;
        const segGap = 2;
        const maxSegs = Math.max(3, Math.floor(h / (segH + segGap)));
        for (let i = 0; i < bars; i++) {
          const val = levels[i];
          const count = Math.max(1, Math.round(val * maxSegs));
          const x = i * (barW + gap);
          for (let s = 0; s < count; s++) {
            const y = h - (s + 1) * (segH + segGap) + segGap;
            ctx.fillStyle = fill;
            ctx.globalAlpha = 0.45 + (s / maxSegs) * 0.55;
            ctx.beginPath();
            ctx.roundRect(x, y, barW, segH, 1.5);
            ctx.fill();
          }
        }
      } else {
        // 'bars', 'rainbow-flow', 'shock-peaks'
        for (let i = 0; i < bars; i++) {
          const val = levels[i];
          const barH = Math.max(3, val * (h - (skin.mode === 'shock-peaks' ? 10 : 6)));
          const x = i * (barW + gap);
          ctx.fillStyle = fill;
          ctx.globalAlpha = 0.38 + val * 0.62;
          ctx.beginPath();
          ctx.roundRect(x, h - barH, barW, barH, Math.min(3, barW / 2));
          ctx.fill();

          if (skin.mode === 'shock-peaks') {
            const prevPeak = peaksRef.current[i] || 0;
            const nextPeak = barH > prevPeak ? barH : Math.max(3, prevPeak - (compact ? 0.8 : 1.0));
            peaksRef.current[i] = nextPeak;
            ctx.fillStyle = '#FFFFFF';
            ctx.globalAlpha = 0.92;
            ctx.beginPath();
            ctx.roundRect(x, Math.max(1, h - nextPeak - 4), barW, 2.5, 1.5);
            ctx.fill();
          }
        }
      }

      ctx.restore();
      if (!reducedMotion && !stopped && !document.hidden) {
        rafId = requestAnimationFrame(render);
      } else {
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (stopped || document.hidden || rafId !== 0) return;
      rafId = requestAnimationFrame(render);
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        lastDrawMs = 0;
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    startLoop();
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId !== 0) cancelAnimationFrame(rafId);
    };
  }, [skinId, enabled, isPlaying, compact, forceAnimate]);

  return (
    <canvas
      ref={canvasRef}
      width={compact ? 360 : 560}
      height={height}
      style={{ height: `${height}px` }}
      aria-hidden="true"
      className={`w-full block pointer-events-none ${className}`}
    />
  );
};
