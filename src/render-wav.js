import { INSTRUMENTS, DRUMS } from "./model.js";
import { connectPluckedString } from "./string-voice.js";
import { loadSampleBank, startSampleVoice } from "./sample-bank.js";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const midiToFrequency = (note) => 440 * 2 ** ((note - 69) / 12);

function makeNoise(context) {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1;
  return buffer;
}

function makeImpulse(context, seconds = 2.3) {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channelIndex = 0; channelIndex < 2; channelIndex += 1) {
    const channel = buffer.getChannelData(channelIndex);
    for (let index = 0; index < length; index += 1) channel[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 2.5;
  }
  return buffer;
}

function createOfflineGraph(context, project) {
  const master = context.createGain();
  master.gain.value = project.fx.master;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -7;
  compressor.knee.value = 8;
  compressor.ratio.value = 3;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.16;
  master.connect(compressor);
  compressor.connect(context.destination);
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = project.fxEnabled ? project.fx.filter : 20000;
  filter.Q.value = 0.35;
  const dry = context.createGain();
  filter.connect(dry);
  dry.connect(master);

  const delay = context.createDelay(1.5);
  delay.delayTime.value = Math.min(1.4, Math.max(0.05, Number(project.fx.delayTime) || 0.32));
  const feedback = context.createGain();
  feedback.gain.value = 0.24;
  const delayReturn = context.createGain();
  delayReturn.gain.value = project.fxEnabled ? project.fx.delay : 0;
  filter.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(delayReturn);
  delayReturn.connect(master);

  const convolver = context.createConvolver();
  convolver.buffer = makeImpulse(context);
  const reverbReturn = context.createGain();
  reverbReturn.gain.value = project.fxEnabled ? project.fx.reverb : 0;
  filter.connect(convolver);
  convolver.connect(reverbReturn);
  reverbReturn.connect(master);

  const buses = {};
  Object.keys(INSTRUMENTS).forEach((id) => {
    const gain = context.createGain();
    gain.gain.value = project.mixer.trackMuted[id] ? 0 : project.mixer.trackVolumes[id];
    const pan = context.createStereoPanner();
    pan.pan.value = project.mixer.trackPans[id];
    gain.connect(pan);
    pan.connect(filter);
    buses[id] = gain;
  });
  return { buses, noise: makeNoise(context), master };
}

function renderNote(context, output, noise, note, instrument, velocity, duration, time, sampleBank = null) {
  if (sampleBank) {
    const sampled = startSampleVoice(context, output, sampleBank, note, velocity, time, {
      attack: instrument === "accordion" ? 0.025 : instrument === "piano" ? 0.006 : 0.008,
      release: instrument === "bass" ? 0.11 : instrument === "accordion" ? 0.22 : 0.16,
      duration,
    });
    if (sampled) return;
  }
  if (["guitar", "bass", "ukulele"].includes(instrument)) {
    const { source, envelope } = connectPluckedString(context, note, output, velocity, time, instrument, noise);
    const end = time + Math.max(0.08, duration);
    envelope.gain.setValueAtTime(velocity, end);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end + (instrument === "bass" ? 0.22 : 0.19));
    source.stop(end + 0.24);
    return;
  }
  const frequency = midiToFrequency(note);
  const profile = instrument === "accordion"
    ? { waves: [["sawtooth", 1, 0.34], ["square", 1.004, 0.2], ["sawtooth", 2.01, 0.12]], attack: 0.025, release: 0.22 }
    : instrument === "synth"
      ? { waves: [["sawtooth", 1, 0.66], ["triangle", 0.5, 0.18]], attack: 0.01, release: 0.16 }
      : instrument === "bass"
        ? { waves: [["triangle", 1, 0.8], ["sine", 0.5, 0.18]], attack: 0.01, release: 0.14 }
        : { waves: [["sine", 1, 0.72], ["triangle", 2.01, 0.16], ["sine", 3, 0.08]], attack: 0.01, release: 0.2 };
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, time);
  envelope.gain.linearRampToValueAtTime(velocity, time + profile.attack);
  envelope.gain.setValueAtTime(velocity * 0.7, time + duration);
  envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration + profile.release);
  envelope.connect(output);
  profile.waves.forEach(([type, ratio, level]) => {
    const oscillator = context.createOscillator();
    const partial = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency * ratio, time);
    partial.gain.value = level;
    oscillator.connect(partial);
    partial.connect(envelope);
    oscillator.start(time);
    oscillator.stop(time + duration + profile.release * 6);
  });
}

function renderDrum(context, output, noiseBuffer, type, velocity, time, sampleBank = null) {
  if (sampleBank) {
    const sampleNote = DRUMS.find((drum) => drum.id === type)?.sampleNote;
    const sampled = sampleNote ? startSampleVoice(context, output, sampleBank, sampleNote, velocity, time, { attack: 0.002, release: 0.04, oneShot: true }) : null;
    if (sampled) return;
  }
  if (type === "kick") {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(152, time);
    oscillator.frequency.exponentialRampToValueAtTime(48, time + 0.16);
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(velocity, time + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.38);
    oscillator.connect(envelope);
    envelope.connect(output);
    oscillator.start(time);
    oscillator.stop(time + 0.4);
    return;
  }
  if (type === "snare") {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = noiseBuffer;
    filter.type = "highpass";
    filter.frequency.value = 1200;
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(velocity * 0.55, time + 0.003);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(output);
    source.start(time);
    source.stop(time + 0.24);
    const body = context.createOscillator();
    const bodyEnvelope = context.createGain();
    body.type = "triangle";
    body.frequency.setValueAtTime(190, time);
    body.frequency.exponentialRampToValueAtTime(132, time + 0.08);
    bodyEnvelope.gain.setValueAtTime(velocity * 0.3, time);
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
    envelope.gain.linearRampToValueAtTime(velocity * 0.74, time + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.34);
    oscillator.connect(envelope);
    envelope.connect(output);
    oscillator.start(time);
    oscillator.stop(time + 0.36);
    return;
  }
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const envelope = context.createGain();
  const duration = type === "crash" ? 0.86 : type === "openhat" ? 0.42 : type === "ride" ? 0.27 : 0.095;
  source.buffer = noiseBuffer;
  filter.type = "highpass";
  filter.frequency.value = type === "crash" ? 3600 : type === "ride" ? 4700 : type === "openhat" ? 5300 : 6800;
  envelope.gain.setValueAtTime(0.0001, time);
  envelope.gain.linearRampToValueAtTime(velocity * (type === "crash" ? 0.34 : type === "ride" ? 0.31 : 0.42), time + 0.002);
  envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(output);
  source.start(time);
  source.stop(time + duration + 0.02);
}

export async function renderProjectAudio(project) {
  const OfflineContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OfflineContext) throw new Error("L'export audio hors ligne n'est pas disponible dans ce navigateur.");
  const stepDuration = 60 / project.tempo / 4;
  const barDuration = stepDuration * 16;
  const barCount = project.arrangement.barCount;
  const sampleRate = 44100;
  const duration = barDuration * barCount + 2.6;
  const context = new OfflineContext(2, Math.ceil(duration * sampleRate), sampleRate);
  const { buses, noise, master } = createOfflineGraph(context, project);
  const usedInstruments = new Set((project.patterns || []).flatMap((pattern) => pattern.notes || []).map((note) => note.instrument).filter((id) => id !== "drums" && INSTRUMENTS[id]));
  if (project.arrangement.clips.drums.some(Boolean)) usedInstruments.add("drums");
  const sampleBanks = new Map();
  await Promise.all([...usedInstruments].map(async (id) => {
    try { sampleBanks.set(id, await loadSampleBank(context, id)); }
    catch { /* L'export garde la voix synthétique de secours. */ }
  }));
  for (let bar = 0; bar < barCount; bar += 1) {
    const barStart = bar * barDuration;
    const pattern = project.patterns?.[bar] || { drums: project.drums, notes: project.notes };
    if (project.arrangement.clips.drums[bar]) {
      for (const { id } of DRUMS) {
        for (let step = 0; step < 16; step += 1) {
          if (pattern.drums[id][step]) renderDrum(context, buses.drums, noise, id, 0.82, barStart + step * stepDuration, sampleBanks.get("drums"));
        }
      }
    }
    pattern.notes.forEach((note) => {
      const instrument = INSTRUMENTS[note.instrument] ? note.instrument : "piano";
      if (!project.arrangement.clips[instrument][bar]) return;
      const time = barStart + note.step * stepDuration;
      const noteDuration = Math.max(0.07, note.duration * stepDuration * 0.82);
      renderNote(context, buses[instrument], noise, note.note, instrument, note.velocity, noteDuration, time, sampleBanks.get(instrument));
    });
    if (project.metronome) {
      for (let beat = 0; beat < 4; beat += 1) renderClick(context, master, beat === 0, barStart + beat * stepDuration * 4);
    }
  }
  return context.startRendering();
}

export async function renderProjectWav(project) {
  const rendered = await renderProjectAudio(project);
  return encodeWav(rendered);
}

function renderClick(context, output, accent, time) {
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = accent ? 1320 : 920;
  envelope.gain.setValueAtTime(accent ? 0.15 : 0.095, time);
  envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
  oscillator.connect(envelope);
  envelope.connect(output);
  oscillator.start(time);
  oscillator.stop(time + 0.06);
}

function encodeWav(buffer) {
  const channels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const frameCount = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frameCount * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);
  const writeString = (offset, value) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
  };
  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);
  const sourceChannels = Array.from({ length: channels }, (_, index) => buffer.getChannelData(index));
  let peak = 0;
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) peak = Math.max(peak, Math.abs(sourceChannels[channel][frame]));
  }
  const normalize = peak > 0.98 ? 0.98 / peak : 1;
  let offset = 44;
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = clamp(sourceChannels[channel][frame] * normalize, -1, 1);
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += bytesPerSample;
    }
  }
  return new Blob([arrayBuffer], { type: "audio/wav" });
}
