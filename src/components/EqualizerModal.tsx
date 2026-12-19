import React, { useEffect, useRef } from 'react';
import { Sliders, RotateCcw, X, Volume2, Disc3 } from 'lucide-react';
import { EQ_FREQ_LABELS, EQ_PRESETS } from '../data/catalog';
import { sonoraDsp } from '../services/audioEngine';
import { EqPresetName, EqualizerSettings } from '../types/media';

interface EqualizerModalProps {
  open: boolean;
  settings: EqualizerSettings;
  onChange: (next: EqualizerSettings) => void;
  onClose: () => void;
}

const PRESET_NAMES = Object.keys(EQ_PRESETS) as EqPresetName[];

export const EqualizerModal: React.FC<EqualizerModalProps> = ({ open, settings, onChange, onClose }) => {
  const spectrumRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    const canvas = spectrumRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const accent = getComputedStyle(document.documentElement).getPropertyValue('--sonora-accent').trim() || '#1DB954';

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const data = sonoraDsp.getFrequencyData();
      const bars = 28;
      const gap = 4;
      const barW = (w - gap * (bars - 1)) / bars;

      for (let i = 0; i < bars; i++) {
        const val = (data[i] || 0) / 255;
        const barH = Math.max(4, val * (h - 8));
        ctx.fillStyle = settings.enabled ? accent : 'rgba(255,255,255,0.28)';
        ctx.globalAlpha = 0.35 + val * 0.65;
        ctx.beginPath();
        ctx.roundRect(i * (barW + gap), h - barH, barW, barH, 3);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(rafId);
  }, [open, settings.enabled]);

  if (!open) return null;

  const handleBandChange = (idx: number, val: number) => {
    const nextBands = [...settings.bands];
    nextBands[idx] = val;
    onChange({
      ...settings,
      preset: 'Personalizado',
      bands: nextBands,
    });
  };

  const handlePreset = (preset: EqPresetName) => {
    onChange({
      ...settings,
      preset,
      bands: [...EQ_PRESETS[preset]],
    });
  };

  const handleReset = () => {
    onChange({
      ...settings,
      enabled: true,
      preset: 'Normal',
      bands: [...EQ_PRESETS.Normal],
      bassBoost: 0,
      virtualizer: 0,
      replayGain: true,
      crossfadeSeconds: 4,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-2xl max-h-[92vh] overflow-y-auto bg-[#181818] border-t md:border border-white/10 rounded-t-3xl md:rounded-2xl p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-white/20 rounded-full mx-auto mb-4 md:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#242424] flex items-center justify-center text-[var(--sonora-accent)]">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Ecualizador de Estudio</h2>
              <p className="text-xs text-zinc-400">Procesamiento DSP de 10 bandas en tiempo real</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...settings, enabled: !settings.enabled })}
              className={`min-h-[40px] px-4 rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                settings.enabled
                  ? 'bg-[var(--sonora-accent)] text-black'
                  : 'bg-[#242424] text-zinc-300 hover:bg-[#303030]'
              }`}
            >
              {settings.enabled ? 'Activo' : 'Desactivado'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Restablecer ecualizador"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-[#242424] text-zinc-300 hover:text-white hover:bg-[#303030] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ecualizador"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Live Spectrum Canvas */}
        <div className="rounded-xl bg-[#121212] border border-white/5 p-3 mb-5">
          <canvas ref={spectrumRef} width={560} height={64} className="w-full h-16 block" />
        </div>

        {/* Presets */}
        <div className="mb-6">
          <p className="text-xs font-medium text-zinc-400 mb-2">Perfiles acústicos</p>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {PRESET_NAMES.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handlePreset(preset)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  settings.preset === preset
                    ? 'bg-white text-black'
                    : 'bg-[#242424] text-zinc-300 hover:bg-[#303030] hover:text-white'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* 10-Band Equalizer Sliders */}
        <div className="rounded-2xl bg-[#121212] border border-white/5 p-4 mb-5">
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-3">
            {EQ_FREQ_LABELS.map((label, idx) => {
              const db = settings.bands[idx] ?? 0;
              return (
                <div key={label} className="flex flex-col items-center gap-2">
                  <span className="text-[11px] font-mono tabular-nums text-zinc-300">
                    {db > 0 ? `+${db}` : db}dB
                  </span>
                  <div className="h-32 flex items-center justify-center">
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={1}
                      value={db}
                      disabled={!settings.enabled}
                      onChange={(e) => handleBandChange(idx, Number(e.target.value))}
                      aria-label={`Banda ${label}`}
                      className="sonora-range w-28 -rotate-90 accent-[var(--sonora-accent)] disabled:opacity-40"
                    />
                  </div>
                  <span className="text-[11px] font-mono text-zinc-400">{label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Extra DSP Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#121212] border border-white/5 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-white">Refuerzo de graves (Bass Boost)</span>
              <span className="font-mono text-xs tabular-nums text-zinc-400">{settings.bassBoost}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={settings.bassBoost}
              disabled={!settings.enabled}
              onChange={(e) => onChange({ ...settings, bassBoost: Number(e.target.value) })}
              className="sonora-range w-full"
            />
          </div>

          <div className="p-4 rounded-xl bg-[#121212] border border-white/5 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-white">Virtualizador 3D Espacial</span>
              <span className="font-mono text-xs tabular-nums text-zinc-400">{settings.virtualizer}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={settings.virtualizer}
              disabled={!settings.enabled}
              onChange={(e) => onChange({ ...settings, virtualizer: Number(e.target.value) })}
              className="sonora-range w-full"
            />
          </div>

          <div className="p-4 rounded-xl bg-[#121212] border border-white/5 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-white flex items-center gap-2">
                <Disc3 className="w-4 h-4 text-zinc-400" />
                Crossfade entre pistas
              </span>
              <span className="font-mono text-xs tabular-nums text-zinc-400">{settings.crossfadeSeconds}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              value={settings.crossfadeSeconds}
              onChange={(e) => onChange({ ...settings, crossfadeSeconds: Number(e.target.value) })}
              className="sonora-range w-full"
            />
          </div>

          <label className="p-4 rounded-xl bg-[#121212] border border-white/5 flex items-center justify-between gap-3 cursor-pointer">
            <div className="min-w-0">
              <p className="text-sm font-medium text-white flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-zinc-400" />
                Normalizador (ReplayGain)
              </p>
              <p className="text-xs text-zinc-400 mt-0.5">Equilibra el volumen entre pistas</p>
            </div>
            <input
              type="checkbox"
              checked={settings.replayGain}
              onChange={(e) => onChange({ ...settings, replayGain: e.target.checked })}
              className="w-5 h-5 accent-[var(--sonora-accent)] cursor-pointer shrink-0"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
