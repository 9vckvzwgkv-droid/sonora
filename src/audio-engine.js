import { INSTRUMENTS, DRUMS } from "./model.js";
import { connectPluckedString } from "./string-voice.js";
import { loadSampleBank, startSampleVoice } from "./sample-bank.js";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const midiToFrequency = (note) => 440 * 2 ** ((note - 69) / 12);

function createNoiseBuffer(context) {
  const length = context.sampleRate * 2;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) channel[index] = Math.random() * 2 - 1;
  return buffer;
}

function createImpulse(context, seconds = 2.5) {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channelIndex = 0; channelIndex < 2; channelIndex += 1) {
    const channel = buffer.getChannelData(channelIndex);
    for (let index = 0; index < length; index += 1) {
      const decay = (1 - index / length) ** 2.4;
      channel[index] = (Math.random() * 2 - 1) * decay;
    }
  }
  return buffer;
}

export class AudioEngine {
  constructor() {
    this.context = null;
    this.inputBuses = new Map();
    this.muted = {};
    this.volumes = {};
    this.pans = {};
    this.solo = null;
    this.voices = new Map();
    this.sampleBanks = new Map();
    this.startPromise = null;
    this.noiseBuffer = null;
    this.master = null;
    this.compressor = null;
    this.filter = null;
    this.delay = null;
    this.delayFeedback = null;
    this.delayReturn = null;
    this.reverbReturn = null;
    this.fx = { filter: 12000, delay: 0.14, reverb: 0.18, master: 0.72 };
    this.fxEnabled = true;
  }

  async start() {
    if (!this.context) this.createGraph();
    if (this.context.state === "running") return this.context;
    if (this.startPromise) return this.startPromise;
    const context = this.context;
    try {
      const resume = context.resume();
      this.startPromise = resume.then(() => {
        if (context.state !== "running") throw new Error("Le moteur audio est resté suspendu. Touche à nouveau le bouton pour l’activer.");
        return context;
      }).finally(() => {
        this.startPromise = null;
      });
      return await this.startPromise;
    } catch (error) {
      this.startPromise = null;
      throw error;
    }
  }

  createGraph() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error("Ce navigateur ne prend pas en charge l'audio Web.");
    try {
      this.context = new AudioContextClass({ latencyHint: "interactive" });
    } catch {
      this.context = new AudioContextClass();
    }
    const context = this.context;
    this.master = context.createGain();
    this.master.gain.value = this.fx.master;
    this.compressor = context.createDynamicsCompressor();
    this.compressor.threshold.value = -7;
    this.compressor.knee.value = 8;
    this.compressor.ratio.value = 3;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.16;
    this.master.connect(this.compressor);
    this.compressor.connect(context.destination);
    this.filter = context.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = this.fx.filter;
    this.filter.Q.value = 0.35;
    const dry = context.createGain();
    dry.gain.value = 1;
    this.filter.connect(dry);
    dry.connect(this.master);

    this.delay = context.createDelay(1.5);
    this.delay.delayTime.value = 0.32;
    this.delayFeedback = context.createGain();
    this.delayFeedback.gain.value = 0.24;
    this.delayReturn = context.createGain();
    this.delayReturn.gain.value = this.fx.delay;
    this.filter.connect(this.delay);
    this.delay.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delay);
    this.delay.connect(this.delayReturn);
    this.delayReturn.connect(this.master);

    const convolver = context.createConvolver();
    convolver.buffer = createImpulse(context);
    this.reverbReturn = context.createGain();
    this.reverbReturn.gain.value = this.fx.reverb;
    this.filter.connect(convolver);
    convolver.connect(this.reverbReturn);
    this.reverbReturn.connect(this.master);
    this.noiseBuffer = createNoiseBuffer(context);
    Object.keys(INSTRUMENTS).forEach((id) => this.createBus(id));
    this.applyBusLevels();
    this.applyFx();
  }

  createBus(id) {
    const gain = this.context.createGain();
    const pan = this.context.createStereoPanner();
    gain.connect(pan);
    pan.connect(this.filter);
    this.inputBuses.set(id, { gain, pan });
    this.volumes[id] = this.volumes[id] ?? 0.84;
    this.muted[id] = this.muted[id] ?? false;
    this.pans[id] = this.pans[id] ?? 0;
  }

  busFor(instrument) {
    const busId = DRUMS.some(({ id }) => id === instrument) ? "drums" : instrument;
    if (!this.inputBuses.has(busId)) this.createBus(busId);
    return this.inputBuses.get(busId).gain;
  }

  async preloadInstrument(instrument) {
    if (!this.context || !INSTRUMENTS[instrument]) return null;
    if (this.sampleBanks.has(instrument)) return this.sampleBanks.get(instrument);
    const bank = await loadSampleBank(this.context, instrument);
    this.sampleBanks.set(instrument, bank);
    return bank;
  }

  applyBusLevels() {
    this.inputBuses.forEach((bus, id) => {
      const soloedOut = this.solo && this.solo !== id;
      bus.gain.gain.setTargetAtTime(this.muted[id] || soloedOut ? 0 : (this.volumes[id] ?? 0.84), this.context.currentTime, 0.015);
      bus.pan.pan.setTargetAtTime(this.pans[id] ?? 0, this.context.currentTime, 0.015);
    });
  }

  setTrackVolume(id, value) {
    this.volumes[id] = clamp(Number(value), 0, 1);
    if (this.context) this.applyBusLevels();
  }

  setTrackPan(id, value) {
    this.pans[id] = clamp(Number(value), -1, 1);
    if (this.context) this.applyBusLevels();
  }

  setTrackMute(id, muted) {
    this.muted[id] = Boolean(muted);
    if (this.context) this.applyBusLevels();
  }

  setSolo(id) {
    this.solo = id || null;
    if (this.context) this.applyBusLevels();
  }

  setFx(fx, enabled = this.fxEnabled) {
    this.fx = { ...this.fx, ...fx };
    this.fxEnabled = enabled;
    if (!this.context) return;
    this.applyFx();
  }

  applyFx() {
    const now = this.context.currentTime;
    const enabled = this.fxEnabled;
    this.master.gain.setTargetAtTime(this.fx.master, now, 0.015);
    this.filter.frequency.setTargetAtTime(enabled ? this.fx.filter : 20000, now, 0.04);
    this.delay.delayTime.setTargetAtTime(clamp(Number(this.fx.delayTime) || 0.32, 0.05, 1.4), now, 0.025);
    this.delayReturn.gain.setTargetAtTime(enabled ? this.fx.delay : 0, now, 0.04);
    this.reverbReturn.gain.setTargetAtTime(enabled ? this.fx.reverb : 0, now, 0.04);
  }

  noteOn(id, note, instrument = "piano", velocity = 0.76) {
    if (!this.context) return;
    this.noteOff(id);
    const context = this.context;
    const time = context.currentTime + 0.004;
    const output = this.busFor(instrument);
    const sampled = this.sampleBanks.get(instrument);
    if (sampled) {
      const voice = startSampleVoice(context, output, sampled, note, velocity, time, {
        attack: instrument === "accordion" ? 0.025 : instrument === "piano" ? 0.006 : 0.008,
        release: instrument === "bass" ? 0.085 : instrument === "accordion" ? 0.22 : 0.16,
      });
      if (voice) {
        this.voices.set(id, { envelope: voice.envelope, oscillators: [voice.source], release: voice.release });
        return;
      }
    }
    if (["guitar", "bass", "ukulele"].includes(instrument)) {
      const { source, envelope } = connectPluckedString(context, note, output, velocity, time, instrument, this.noiseBuffer);
      this.voices.set(id, { envelope, oscillators: [source], release: instrument === "bass" ? 0.085 : 0.11 });
      return;
    }
    const envelope = context.createGain();
    const oscList = [];
    const frequency = midiToFrequency(note);
    const profile = instrument === "accordion"
      ? { waves: [["sawtooth", 1, 0.34], ["square", 1.004, 0.22], ["sawtooth", 2.01, 0.12]], attack: 0.025, sustain: 0.72, release: 0.22 }
      : instrument === "synth"
        ? { waves: [["sawtooth", 1, 0.65], ["triangle", 0.5, 0.2]], attack: 0.012, sustain: 0.72, release: 0.16 }
        : instrument === "bass"
          ? { waves: [["triangle", 1, 0.8], ["sine", 0.5, 0.18]], attack: 0.012, sustain: 0.76, release: 0.14 }
          : { waves: [["sine", 1, 0.74, 2.3], ["triangle", 2.015, 0.2, 1.15], ["sine", 3.04, 0.08, 0.72], ["triangle", 4.08, 0.035, 0.48]], attack: 0.012, sustain: 0.76, release: 0.22 };
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(clamp(velocity, 0.05, 1), time + profile.attack);
    envelope.gain.setTargetAtTime(profile.sustain * clamp(velocity, 0.05, 1), time + profile.attack, 0.18);
    envelope.connect(output);
    profile.waves.forEach(([type, ratio, level, decay]) => {
      const oscillator = context.createOscillator();
      const partialGain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency * ratio, time);
      partialGain.gain.setValueAtTime(level, time);
      if (decay) partialGain.gain.setTargetAtTime(0.0001, time + 0.025, decay);
      oscillator.connect(partialGain);
      partialGain.connect(envelope);
      oscillator.start(time);
      oscList.push(oscillator);
    });
    this.voices.set(id, { envelope, oscillators: oscList, release: profile.release });
  }

  noteOff(id) {
    const voice = this.voices.get(id);
    if (!voice || !this.context) return;
    const time = this.context.currentTime;
    const gain = voice.envelope.gain;
    try {
      if (typeof gain.cancelAndHoldAtTime === "function") gain.cancelAndHoldAtTime(time);
      else gain.cancelScheduledValues(time);
    } catch {
      gain.cancelScheduledValues(time);
    }
    gain.setTargetAtTime(0.0001, time, voice.release);
    voice.oscillators.forEach((oscillator) => {
      try { oscillator.stop(time + voice.release * 5); } catch { /* déjà arrêté */ }
    });
    this.voices.delete(id);
  }

  releaseAll() {
    Array.from(this.voices.keys()).forEach((id) => this.noteOff(id));
  }

  triggerNote(note, instrument = "piano", velocity = 0.76, duration = 0.24, time = this.context?.currentTime || 0) {
    if (!this.context) return;
    const context = this.context;
    const output = this.busFor(instrument);
    const sampled = this.sampleBanks.get(instrument);
    if (sampled) {
      const voice = startSampleVoice(context, output, sampled, note, velocity, time, {
        attack: instrument === "accordion" ? 0.025 : instrument === "piano" ? 0.006 : 0.008,
        release: instrument === "bass" ? 0.11 : instrument === "accordion" ? 0.22 : 0.16,
        duration,
      });
      if (voice) return;
    }
    if (["guitar", "bass", "ukulele"].includes(instrument)) {
      const { source, envelope } = connectPluckedString(context, note, output, velocity, time, instrument, this.noiseBuffer);
      const end = time + Math.max(0.08, duration);
      envelope.gain.setValueAtTime(clamp(velocity, 0.05, 1), end);
      envelope.gain.exponentialRampToValueAtTime(0.0001, end + 0.16);
      source.stop(end + 0.2);
      return;
    }
    const envelope = context.createGain();
    const oscList = [];
    const frequency = midiToFrequency(note);
    const profile = instrument === "accordion"
      ? { waves: [["sawtooth", 1, 0.34], ["square", 1.004, 0.2], ["sawtooth", 2.01, 0.12]], attack: 0.025, release: 0.22 }
      : instrument === "synth"
        ? { waves: [["sawtooth", 1, 0.66], ["triangle", 0.5, 0.18]], attack: 0.01, release: 0.16 }
        : instrument === "bass"
          ? { waves: [["triangle", 1, 0.8], ["sine", 0.5, 0.18]], attack: 0.01, release: 0.14 }
          : { waves: [["sine", 1, 0.74, 2.3], ["triangle", 2.015, 0.2, 1.15], ["sine", 3.04, 0.08, 0.72], ["triangle", 4.08, 0.035, 0.48]], attack: 0.01, release: 0.2 };
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(clamp(velocity, 0.05, 1), time + profile.attack);
    envelope.gain.setValueAtTime(clamp(velocity, 0.05, 1) * 0.7, time + duration);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration + profile.release);
    envelope.connect(output);
    profile.waves.forEach(([type, ratio, level, decay]) => {
      const oscillator = context.createOscillator();
      const partialGain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency * ratio, time);
      partialGain.gain.value = level;
      if (decay) partialGain.gain.setTargetAtTime(0.0001, time + 0.025, decay);
      oscillator.connect(partialGain);
      partialGain.connect(envelope);
      oscillator.start(time);
      oscillator.stop(time + duration + profile.release * 6);
      oscList.push(oscillator);
    });
  }

  triggerDrum(type, velocity = 0.82, time = this.context?.currentTime || 0) {
    if (!this.context) return;
    const context = this.context;
    const output = this.busFor("drums");
    const strength = clamp(velocity, 0.05, 1);
    const sampleNote = DRUMS.find((drum) => drum.id === type)?.sampleNote;
    const sampled = this.sampleBanks.get("drums");
    if (sampled && sampleNote) {
      const voice = startSampleVoice(context, output, sampled, sampleNote, strength, time, { attack: 0.002, release: 0.04, oneShot: true });
      if (voice) return;
    }
    if (type === "kick") {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(152, time);
      oscillator.frequency.exponentialRampToValueAtTime(48, time + 0.16);
      envelope.gain.setValueAtTime(0.0001, time);
      envelope.gain.linearRampToValueAtTime(strength, time + 0.004);
      envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.38);
      oscillator.connect(envelope);
      envelope.connect(output);
      oscillator.start(time);
      oscillator.stop(time + 0.4);
      return;
    }
    if (type === "snare") {
      const noise = context.createBufferSource();
      const highpass = context.createBiquadFilter();
      const noiseEnvelope = context.createGain();
      noise.buffer = this.noiseBuffer;
      highpass.type = "highpass";
      highpass.frequency.value = 1200;
      noiseEnvelope.gain.setValueAtTime(0.0001, time);
      noiseEnvelope.gain.linearRampToValueAtTime(strength * 0.55, time + 0.003);
      noiseEnvelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
      noise.connect(highpass);
      highpass.connect(noiseEnvelope);
      noiseEnvelope.connect(output);
      noise.start(time);
      noise.stop(time + 0.24);
      const body = context.createOscillator();
      const bodyEnvelope = context.createGain();
      body.type = "triangle";
      body.frequency.setValueAtTime(190, time);
      body.frequency.exponentialRampToValueAtTime(132, time + 0.08);
      bodyEnvelope.gain.setValueAtTime(strength * 0.3, time);
      bodyEnvelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);
      body.connect(bodyEnvelope);
      bodyEnvelope.connect(output);
      body.start(time);
      body.stop(time + 0.15);
      return;
    }
    const tomFrequencies = { tomHigh: 230, tomMid: 165, tomLow: 112 };
    if (tomFrequencies[type]) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(tomFrequencies[type] * 1.65, time);
      oscillator.frequency.exponentialRampToValueAtTime(tomFrequencies[type], time + 0.13);
      envelope.gain.setValueAtTime(0.0001, time);
      envelope.gain.linearRampToValueAtTime(strength * 0.74, time + 0.004);
      envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.34);
      oscillator.connect(envelope);
      envelope.connect(output);
      oscillator.start(time);
      oscillator.stop(time + 0.36);
      return;
    }
    const noise = context.createBufferSource();
    const highpass = context.createBiquadFilter();
    const envelope = context.createGain();
    const duration = type === "crash" ? 0.86 : type === "openhat" ? 0.42 : type === "ride" ? 0.27 : 0.095;
    noise.buffer = this.noiseBuffer;
    highpass.type = "highpass";
    highpass.frequency.value = type === "crash" ? 3600 : type === "ride" ? 4700 : type === "openhat" ? 5300 : 6800;
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(strength * (type === "crash" ? 0.34 : type === "ride" ? 0.31 : 0.42), time + 0.002);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    noise.connect(highpass);
    highpass.connect(envelope);
    envelope.connect(output);
    noise.start(time);
    noise.stop(time + duration + 0.02);
  }

  click(accent = false, time = this.context?.currentTime || 0) {
    if (!this.context) return;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = "sine";
    osc.frequency.value = accent ? 1320 : 920;
    gain.gain.setValueAtTime(accent ? 0.15 : 0.095, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(time);
    osc.stop(time + 0.06);
  }

  triggerError(time = this.context?.currentTime + 0.004) {
    if (!this.context || !this.master) return;
    const oscillator = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();
    const envelope = this.context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(170, time);
    filter.type = "lowpass";
    filter.frequency.value = 280;
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(0.045, time + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
    oscillator.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(time);
    oscillator.stop(time + 0.12);
  }
}
