import { EQ_FREQUENCIES } from '../data/catalog';
import { EqualizerSettings } from '../types/media';

/**
 * Web Audio API 10-band Graphic Equalizer, Bass Boost, 3D Virtualizer,
 * ReplayGain Compressor, and Real-Time Spectrum Analyser.
 */
export class SonoraAudioDSP {
  private ctx: AudioContext | null = null;
  private mediaNodes = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private activeSource: MediaElementAudioSourceNode | null = null;
  private inputGain: GainNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private bassFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private splitter: ChannelSplitterNode | null = null;
  private merger: ChannelMergerNode | null = null;
  private delayL: DelayNode | null = null;
  private delayR: DelayNode | null = null;
  private widthGainL: GainNode | null = null;
  private widthGainR: GainNode | null = null;
  private masterGain: GainNode | null = null;
  public analyser: AnalyserNode | null = null;

  private ensureContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.buildGraph(this.ctx);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private buildGraph(ctx: AudioContext) {
    this.inputGain = ctx.createGain();
    this.masterGain = ctx.createGain();

    // 10-Band Graphic Equalizer (peaking filters, lowshelf/highshelf ends)
    this.filters = EQ_FREQUENCIES.map((freq, index) => {
      const filter = ctx.createBiquadFilter();
      if (index === 0) filter.type = 'lowshelf';
      else if (index === EQ_FREQUENCIES.length - 1) filter.type = 'highshelf';
      else filter.type = 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = 1.25;
      filter.gain.value = 0;
      return filter;
    });

    // Dedicated Bass Boost shelf at 85Hz
    this.bassFilter = ctx.createBiquadFilter();
    this.bassFilter.type = 'lowshelf';
    this.bassFilter.frequency.value = 85;
    this.bassFilter.gain.value = 0;

    // ReplayGain / Loudness Normalization Compressor
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -18;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 3.5;
    this.compressor.attack.value = 0.006;
    this.compressor.release.value = 0.22;

    // 3D Virtualizer (subtle stereo cross-delay widening)
    this.splitter = ctx.createChannelSplitter(2);
    this.merger = ctx.createChannelMerger(2);
    this.delayL = ctx.createDelay(0.05);
    this.delayR = ctx.createDelay(0.05);
    this.delayL.delayTime.value = 0.012;
    this.delayR.delayTime.value = 0.018;
    this.widthGainL = ctx.createGain();
    this.widthGainR = ctx.createGain();
    this.widthGainL.gain.value = 0;
    this.widthGainR.gain.value = 0;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.78;

    // Chain: input -> EQ[0..9] -> bassFilter -> compressor -> stereo split/merge -> analyser -> masterGain -> dest
    let head: AudioNode = this.inputGain;
    for (const f of this.filters) {
      head.connect(f);
      head = f;
    }
    head.connect(this.bassFilter);
    this.bassFilter.connect(this.compressor);

    // Direct stereo path
    this.compressor.connect(this.splitter);
    this.splitter.connect(this.merger, 0, 0);
    this.splitter.connect(this.merger, 1, 1);

    // Cross-delayed spatial 3D virtualizer path
    this.splitter.connect(this.delayL, 0);
    this.splitter.connect(this.delayR, 1);
    this.delayL.connect(this.widthGainL);
    this.delayR.connect(this.widthGainR);
    this.widthGainL.connect(this.merger, 0, 1);
    this.widthGainR.connect(this.merger, 0, 0);

    this.merger.connect(this.analyser);
    this.analyser.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);
  }

  public attachElement(el: HTMLMediaElement): boolean {
    const existing = this.mediaNodes.get(el);
    const ctx = this.ensureContext();
    if (!ctx || !this.inputGain) return false;

    // Avoid trapping audio inside a suspended AudioContext before first running state
    if (!existing && ctx.state !== 'running') {
      return false;
    }

    let source = existing;
    if (!source) {
      try {
        source = ctx.createMediaElementSource(el);
        this.mediaNodes.set(el, source);
      } catch {
        return false;
      }
    }

    if (this.activeSource && this.activeSource !== source) {
      try {
        this.activeSource.disconnect();
      } catch {
        // Ignore disconnect error
      }
    }
    if (this.activeSource !== source) {
      source.connect(this.inputGain);
      this.activeSource = source;
    }
    return true;
  }

  public isAttached(el: HTMLMediaElement): boolean {
    return this.mediaNodes.has(el);
  }

  public applySettings(settings: EqualizerSettings): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    this.filters.forEach((filter, idx) => {
      const target = settings.enabled ? settings.bands[idx] ?? 0 : 0;
      filter.gain.setTargetAtTime(target, now, 0.03);
    });

    if (this.bassFilter) {
      const bassDb = settings.enabled ? (settings.bassBoost / 100) * 10 : 0;
      this.bassFilter.gain.setTargetAtTime(bassDb, now, 0.03);
    }

    if (this.widthGainL && this.widthGainR) {
      const wet = settings.enabled ? (settings.virtualizer / 100) * 0.38 : 0;
      this.widthGainL.gain.setTargetAtTime(wet, now, 0.04);
      this.widthGainR.gain.setTargetAtTime(wet, now, 0.04);
    }

    if (this.compressor) {
      const ratio = settings.enabled && settings.replayGain ? 4.0 : 1.0;
      const threshold = settings.enabled && settings.replayGain ? -18 : 0;
      this.compressor.ratio.setTargetAtTime(ratio, now, 0.05);
      this.compressor.threshold.setTargetAtTime(threshold, now, 0.05);
    }
  }

  public setDucking(ducked: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(ducked ? 0.25 : 1.0, this.ctx.currentTime, 0.08);
  }

  public getFrequencyData(): Uint8Array {
    if (!this.analyser) return new Uint8Array(32);
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    return data;
  }

  public resume(): void {
    try {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore AudioContext resume errors
    }
  }
}

export const sonoraDsp = new SonoraAudioDSP();
