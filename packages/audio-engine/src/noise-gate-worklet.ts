export const NOISE_GATE_WORKLET_CODE = `
class ElShaddaiNoiseGateProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: 'thresholdDb',
        defaultValue: -50,
        minValue: -90,
        maxValue: 0,
        automationRate: 'k-rate',
      },
    ];
  }

  constructor() {
    super();
    this._envelope = 0;
    this._frameCounter = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || input.length === 0) return true;

    const thresholdDb = parameters.thresholdDb[0] ?? -50;
    const thresholdLin = Math.pow(10, thresholdDb / 20);
    let sumSq = 0;
    let sampleCount = 0;

    for (let ch = 0; ch < input.length; ch++) {
      const inCh = input[ch];
      const outCh = output[ch];
      if (!inCh || !outCh) continue;

      for (let i = 0; i < inCh.length; i++) {
        const s = inCh[i];
        sumSq += s * s;
        sampleCount++;
        const abs = Math.abs(s);
        this._envelope = abs > this._envelope
          ? 0.9 * this._envelope + 0.1 * abs
          : 0.999 * this._envelope;
        const gateGain = this._envelope >= thresholdLin ? 1.0 : 0.05;
        outCh[i] = s * gateGain;
      }
    }

    this._frameCounter++;
    if (this._frameCounter % 4 === 0 && sampleCount > 0) {
      const rms = Math.sqrt(sumSq / sampleCount);
      this.port.postMessage({ rms });
    }

    return true;
  }
}

registerProcessor('el-shaddai-noise-gate', ElShaddaiNoiseGateProcessor);
`;
