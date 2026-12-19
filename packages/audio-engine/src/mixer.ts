import { NOISE_GATE_WORKLET_CODE } from './noise-gate-worklet';

export interface AudioChannelConfig {
  id: string;
  label: string;
  gainDb: number;
  muted: boolean;
  eqLowDb: number;
  eqMidDb: number;
  eqHighDb: number;
  compressorEnabled: boolean;
  noiseGateDb: number;
  duckingEnabled: boolean;
  isDuckingTrigger?: boolean;
  syncOffsetMs: number;
}

export const DEFAULT_SAMPLE_RATE = 48000;

export const DEFAULT_MIXER_CHANNELS: AudioChannelConfig[] = [
  {
    id: 'mic-pulpit',
    label: 'Mic Púlpito',
    gainDb: 0,
    muted: false,
    eqLowDb: -2,
    eqMidDb: 2,
    eqHighDb: 1.5,
    compressorEnabled: true,
    noiseGateDb: -48,
    duckingEnabled: false,
    isDuckingTrigger: true,
    syncOffsetMs: 0,
  },
  {
    id: 'youtube-tracks',
    label: 'Pistas / YouTube',
    gainDb: -4,
    muted: false,
    eqLowDb: 0,
    eqMidDb: 0,
    eqHighDb: 0.5,
    compressorEnabled: true,
    noiseGateDb: -70,
    duckingEnabled: true,
    syncOffsetMs: 20,
  },
  {
    id: 'band-console',
    label: 'Consola Alabanza',
    gainDb: -2,
    muted: false,
    eqLowDb: 1,
    eqMidDb: 0,
    eqHighDb: 1,
    compressorEnabled: true,
    noiseGateDb: -60,
    duckingEnabled: true,
    syncOffsetMs: 15,
  },
  {
    id: 'master-out',
    label: 'Master Stream',
    gainDb: 0,
    muted: false,
    eqLowDb: 0,
    eqMidDb: 0,
    eqHighDb: 0,
    compressorEnabled: true,
    noiseGateDb: -80,
    duckingEnabled: false,
    syncOffsetMs: 0,
  },
];

interface ChannelNodes {
  gain: GainNode;
  duckGain: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  compressor: DynamicsCompressorNode;
  delay: DelayNode;
  worklet?: AudioWorkletNode;
}

function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

export class AudioMixerEngine {
  private ctx: AudioContext | null = null;
  private workletLoaded = false;
  private channels = new Map<string, AudioChannelConfig>();
  private nodes = new Map<string, ChannelNodes>();
  private meters = new Map<string, number>();

  constructor(initialChannels: AudioChannelConfig[] = DEFAULT_MIXER_CHANNELS) {
    for (const ch of initialChannels) {
      this.channels.set(ch.id, { ...ch });
      this.meters.set(ch.id, 0);
    }
  }

  public async initialize(): Promise<void> {
    if (!this.ctx) {
      this.ctx = new AudioContext({ sampleRate: DEFAULT_SAMPLE_RATE });
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    if (!this.workletLoaded && this.ctx.audioWorklet) {
      const blob = new Blob([NOISE_GATE_WORKLET_CODE], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      try {
        await this.ctx.audioWorklet.addModule(url);
        this.workletLoaded = true;
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    for (const ch of this.channels.values()) {
      if (!this.nodes.has(ch.id)) {
        this.buildChannelGraph(ch);
      }
    }
  }

  private buildChannelGraph(cfg: AudioChannelConfig): void {
    if (!this.ctx) return;
    const gain = this.ctx.createGain();
    const duckGain = this.ctx.createGain();
    const eqLow = this.ctx.createBiquadFilter();
    const eqMid = this.ctx.createBiquadFilter();
    const eqHigh = this.ctx.createBiquadFilter();
    const compressor = this.ctx.createDynamicsCompressor();
    const delay = this.ctx.createDelay(1.0);

    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 100;
    eqMid.type = 'peaking';
    eqMid.frequency.value = 1000;
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 8000;

    gain.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(compressor);

    let worklet: AudioWorkletNode | undefined;
    if (this.workletLoaded) {
      worklet = new AudioWorkletNode(this.ctx, 'el-shaddai-noise-gate');
      worklet.port.onmessage = (e: MessageEvent<{ rms?: number }>) => {
        const rms = e.data?.rms ?? 0;
        this.meters.set(cfg.id, Math.min(1, rms * 3.5));
        if (cfg.isDuckingTrigger) {
          this.applyAutoDucking(rms > 0.04);
        }
      };
      compressor.connect(worklet);
      worklet.connect(delay);
    } else {
      compressor.connect(delay);
    }

    delay.connect(duckGain);
    duckGain.connect(this.ctx.destination);

    this.nodes.set(cfg.id, {
      gain,
      duckGain,
      eqLow,
      eqMid,
      eqHigh,
      compressor,
      delay,
      worklet,
    });
    this.syncNodes(cfg);
  }

  public updateChannel(id: string, patch: Partial<AudioChannelConfig>): AudioChannelConfig | null {
    const current = this.channels.get(id);
    if (!current) return null;
    const next = { ...current, ...patch };
    this.channels.set(id, next);
    this.syncNodes(next);
    return next;
  }

  private syncNodes(cfg: AudioChannelConfig): void {
    const nodeSet = this.nodes.get(cfg.id);
    if (!nodeSet || !this.ctx) return;

    const now = this.ctx.currentTime;
    const targetGain = cfg.muted ? 0 : dbToGain(cfg.gainDb);
    nodeSet.gain.gain.setTargetAtTime(targetGain, now, 0.02);
    nodeSet.eqLow.gain.setTargetAtTime(cfg.eqLowDb, now, 0.02);
    nodeSet.eqMid.gain.setTargetAtTime(cfg.eqMidDb, now, 0.02);
    nodeSet.eqHigh.gain.setTargetAtTime(cfg.eqHighDb, now, 0.02);
    nodeSet.compressor.threshold.setTargetAtTime(cfg.compressorEnabled ? -18 : 0, now, 0.02);
    nodeSet.delay.delayTime.setTargetAtTime(
      Math.max(0, Math.min(0.5, cfg.syncOffsetMs / 1000)),
      now,
      0.02
    );

    if (nodeSet.worklet) {
      const paramMap = nodeSet.worklet.parameters as unknown as Map<string, AudioParam>;
      const param = paramMap.get('thresholdDb');
      param?.setTargetAtTime(cfg.noiseGateDb, now, 0.02);
    }
  }

  private applyAutoDucking(speechActive: boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const [id, cfg] of this.channels.entries()) {
      if (!cfg.duckingEnabled) continue;
      const nodeSet = this.nodes.get(id);
      if (!nodeSet) continue;
      nodeSet.duckGain.gain.setTargetAtTime(speechActive ? 0.28 : 1.0, now, 0.12);
    }
  }

  public getChannels(): AudioChannelConfig[] {
    return Array.from(this.channels.values());
  }

  public getMeterLevel(id: string): number {
    return this.meters.get(id) ?? 0;
  }

  public async dispose(): Promise<void> {
    if (this.ctx) {
      await this.ctx.close();
      this.ctx = null;
    }
    this.nodes.clear();
    this.workletLoaded = false;
  }
}
