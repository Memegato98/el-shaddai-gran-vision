import { NOISE_GATE_WORKLET_CODE } from './noise-gate-worklet';

export type AudioSourceKind = 'microphone' | 'desktop' | 'media' | 'master';
export type AudioMonitoringMode = 'none' | 'monitor-only' | 'monitor-and-output';

export interface AudioChannelConfig {
  id: string;
  label: string;
  sourceKind: AudioSourceKind;
  deviceId?: string;
  gainDb: number;
  muted: boolean;
  mono: boolean;
  pan: number;
  monitoringMode: AudioMonitoringMode;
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
    label: 'Mic / Consola',
    sourceKind: 'microphone',
    gainDb: 0,
    muted: false,
    mono: false,
    pan: 0,
    monitoringMode: 'none',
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
    id: 'desktop-audio',
    label: 'Audio Escritorio',
    sourceKind: 'desktop',
    gainDb: -4,
    muted: false,
    mono: false,
    pan: 0,
    monitoringMode: 'none',
    eqLowDb: 0,
    eqMidDb: 0,
    eqHighDb: 0.5,
    compressorEnabled: true,
    noiseGateDb: -70,
    duckingEnabled: true,
    syncOffsetMs: 0,
  },
  {
    id: 'youtube-tracks',
    label: 'Pistas / Media',
    sourceKind: 'media',
    gainDb: -4,
    muted: false,
    mono: false,
    pan: 0,
    monitoringMode: 'monitor-and-output',
    eqLowDb: 0,
    eqMidDb: 0,
    eqHighDb: 0.5,
    compressorEnabled: true,
    noiseGateDb: -70,
    duckingEnabled: true,
    syncOffsetMs: 0,
  },
  {
    id: 'master-out',
    label: 'Master Stream',
    sourceKind: 'master',
    gainDb: 0,
    muted: false,
    mono: false,
    pan: 0,
    monitoringMode: 'none',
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
  inputGain: GainNode;
  gain: GainNode;
  duckGain: GainNode;
  panner: StereoPannerNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  compressor: DynamicsCompressorNode;
  delay: DelayNode;
  analyser: AnalyserNode;
  streamSend: GainNode;
  monitorSend: GainNode;
  worklet?: AudioWorkletNode;
  sourceNode?: MediaStreamAudioSourceNode;
  mediaStream?: MediaStream;
}

function dbToGain(db: number): number {
  if (db <= -60) return 0;
  return Math.pow(10, db / 20);
}

export class AudioMixerEngine {
  private ctx: AudioContext | null = null;
  private workletLoaded = false;
  private channels = new Map<string, AudioChannelConfig>();
  private nodes = new Map<string, ChannelNodes>();
  private meters = new Map<string, number>();
  private masterGain: GainNode | null = null;
  private masterDest: MediaStreamAudioDestinationNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private pcmProcessor: ScriptProcessorNode | null = null;
  private pcmCallback: ((interleavedF32: ArrayBuffer) => void) | null = null;
  private analyserBuf = new Float32Array(512);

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

    if (!this.masterGain) {
      this.masterGain = this.ctx.createGain();
      this.masterDest = this.ctx.createMediaStreamDestination();
      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 512;
      this.masterGain.connect(this.masterAnalyser);
      this.masterGain.connect(this.masterDest);

      // Keep silent oscillator alive so PCM tap outputs continuous 48kHz stereo frames
      const keepAliveOsc = this.ctx.createOscillator();
      const keepAliveGain = this.ctx.createGain();
      keepAliveGain.gain.value = 0;
      keepAliveOsc.connect(keepAliveGain);
      keepAliveGain.connect(this.masterGain);
      keepAliveOsc.start();
    }

    if (!this.workletLoaded && this.ctx.audioWorklet) {
      const blob = new Blob([NOISE_GATE_WORKLET_CODE], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      try {
        await this.ctx.audioWorklet.addModule(url);
        this.workletLoaded = true;
      } catch {
        this.workletLoaded = false;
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
    if (!this.ctx || !this.masterGain) return;
    const inputGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    const duckGain = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner();
    const eqLow = this.ctx.createBiquadFilter();
    const eqMid = this.ctx.createBiquadFilter();
    const eqHigh = this.ctx.createBiquadFilter();
    const compressor = this.ctx.createDynamicsCompressor();
    const delay = this.ctx.createDelay(1.0);
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 512;
    const streamSend = this.ctx.createGain();
    const monitorSend = this.ctx.createGain();

    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 100;
    eqMid.type = 'peaking';
    eqMid.frequency.value = 1000;
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 8000;

    inputGain.connect(gain);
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
    duckGain.connect(panner);
    panner.connect(analyser);
    analyser.connect(streamSend);
    analyser.connect(monitorSend);

    if (cfg.sourceKind !== 'master') {
      streamSend.connect(this.masterGain);
    }
    monitorSend.connect(this.ctx.destination);

    this.nodes.set(cfg.id, {
      inputGain,
      gain,
      duckGain,
      panner,
      eqLow,
      eqMid,
      eqHigh,
      compressor,
      delay,
      analyser,
      streamSend,
      monitorSend,
      worklet,
    });
    this.syncNodes(cfg);
  }

  public async connectInputDevice(channelId: string, deviceId?: string): Promise<void> {
    await this.initialize();
    if (!navigator.mediaDevices?.getUserMedia) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: deviceId
        ? {
            deviceId: { exact: deviceId },
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          }
        : {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
      video: false,
    });
    this.connectMediaStream(channelId, stream);
    this.updateChannel(channelId, { deviceId });
  }

  public connectMediaStream(channelId: string, stream: MediaStream): void {
    if (!this.ctx) return;
    const nodeSet = this.nodes.get(channelId);
    if (!nodeSet) return;

    if (nodeSet.sourceNode) {
      try {
        nodeSet.sourceNode.disconnect();
      } catch {
        // Ignore
      }
    }
    if (nodeSet.mediaStream) {
      nodeSet.mediaStream.getTracks().forEach((t) => t.stop());
    }

    const src = this.ctx.createMediaStreamSource(stream);
    src.connect(nodeSet.inputGain);
    nodeSet.sourceNode = src;
    nodeSet.mediaStream = stream;
  }

  public addChannel(cfg: AudioChannelConfig): AudioChannelConfig {
    this.channels.set(cfg.id, { ...cfg });
    this.meters.set(cfg.id, 0);
    if (this.ctx && !this.nodes.has(cfg.id)) {
      this.buildChannelGraph(cfg);
    }
    return cfg;
  }

  public removeChannel(id: string): void {
    const nodeSet = this.nodes.get(id);
    if (nodeSet) {
      nodeSet.sourceNode?.disconnect();
      nodeSet.mediaStream?.getTracks().forEach((t) => t.stop());
      nodeSet.streamSend.disconnect();
      nodeSet.monitorSend.disconnect();
      this.nodes.delete(id);
    }
    this.channels.delete(id);
    this.meters.delete(id);
  }

  public startPcmTap(callback: (interleavedF32: ArrayBuffer) => void): void {
    if (!this.ctx || !this.masterGain) return;
    this.stopPcmTap();
    this.pcmCallback = callback;
    const proc = this.ctx.createScriptProcessor(2048, 2, 2);
    const silentOut = this.ctx.createGain();
    silentOut.gain.value = 0;

    proc.onaudioprocess = (ev) => {
      if (!this.pcmCallback) return;
      const left = ev.inputBuffer.getChannelData(0);
      const right = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : left;
      const len = left.length;
      const interleaved = new Float32Array(len * 2);
      for (let i = 0; i < len; i++) {
        interleaved[i * 2] = left[i]!;
        interleaved[i * 2 + 1] = right[i]!;
      }
      this.pcmCallback(interleaved.buffer);
    };

    this.masterGain.connect(proc);
    proc.connect(silentOut);
    silentOut.connect(this.ctx.destination);
    this.pcmProcessor = proc;
  }

  public stopPcmTap(): void {
    this.pcmCallback = null;
    if (this.pcmProcessor) {
      try {
        this.pcmProcessor.disconnect();
      } catch {
        // Ignore
      }
      this.pcmProcessor = null;
    }
  }

  public getOutputStream(): MediaStream | null {
    return this.masterDest?.stream ?? null;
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
    if (!this.ctx) return;
    if (cfg.sourceKind === 'master' && this.masterGain) {
      const target = cfg.muted ? 0 : dbToGain(cfg.gainDb);
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    }

    const nodeSet = this.nodes.get(cfg.id);
    if (!nodeSet) return;

    const now = this.ctx.currentTime;
    const targetGain = cfg.muted ? 0 : dbToGain(cfg.gainDb);
    nodeSet.gain.gain.setTargetAtTime(targetGain, now, 0.02);
    nodeSet.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, cfg.pan)), now, 0.02);
    nodeSet.panner.channelCount = cfg.mono ? 1 : 2;
    nodeSet.panner.channelCountMode = cfg.mono ? 'explicit' : 'max';

    nodeSet.eqLow.gain.setTargetAtTime(cfg.eqLowDb, now, 0.02);
    nodeSet.eqMid.gain.setTargetAtTime(cfg.eqMidDb, now, 0.02);
    nodeSet.eqHigh.gain.setTargetAtTime(cfg.eqHighDb, now, 0.02);
    nodeSet.compressor.threshold.setTargetAtTime(cfg.compressorEnabled ? -18 : 0, now, 0.02);
    nodeSet.delay.delayTime.setTargetAtTime(
      Math.max(0, Math.min(0.5, cfg.syncOffsetMs / 1000)),
      now,
      0.02
    );

    const sendToStream = cfg.monitoringMode !== 'monitor-only' ? 1 : 0;
    const sendToMonitor = cfg.monitoringMode !== 'none' ? 1 : 0;
    nodeSet.streamSend.gain.setTargetAtTime(sendToStream, now, 0.02);
    nodeSet.monitorSend.gain.setTargetAtTime(sendToMonitor, now, 0.02);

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
    const cfg = this.channels.get(id);
    const analyser =
      cfg?.sourceKind === 'master' ? this.masterAnalyser : this.nodes.get(id)?.analyser;
    if (analyser) {
      analyser.getFloatTimeDomainData(this.analyserBuf);
      let peak = 0;
      for (let i = 0; i < this.analyserBuf.length; i++) {
        const abs = Math.abs(this.analyserBuf[i]!);
        if (abs > peak) peak = abs;
      }
      if (peak > 0.0001) {
        const db = 20 * Math.log10(peak);
        const norm = Math.max(0, Math.min(1, (db + 60) / 60));
        this.meters.set(id, norm);
        return norm;
      }
    }
    return this.meters.get(id) ?? 0;
  }

  public async dispose(): Promise<void> {
    this.stopPcmTap();
    for (const nodeSet of this.nodes.values()) {
      nodeSet.sourceNode?.disconnect();
      nodeSet.mediaStream?.getTracks().forEach((t) => t.stop());
    }
    if (this.ctx) {
      await this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.masterDest = null;
    this.masterAnalyser = null;
    this.nodes.clear();
    this.workletLoaded = false;
  }
}
