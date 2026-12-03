const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const midiToFrequency = (note) => 440 * 2 ** ((note - 69) / 12);
const buffersByContext = new WeakMap();

export function pluckedStringBuffer(context, note, instrument = "guitar") {
  let cache = buffersByContext.get(context);
  if (!cache) {
    cache = new Map();
    buffersByContext.set(context, cache);
  }
  const cacheKey = `${instrument}:${note}:${context.sampleRate}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  const sampleRate = context.sampleRate;
  const period = Math.max(2, Math.round(sampleRate / midiToFrequency(note)));
  const duration = instrument === "bass" ? 2.4 : instrument === "ukulele" ? 1.45 : 1.9;
  const loop = new Float32Array(period);
  const pickPosition = instrument === "bass" ? 0.22 : instrument === "ukulele" ? 0.15 : 0.19;
  for (let index = 0; index < period; index += 1) {
    const position = index / period;
    const triangle = position < pickPosition
      ? position / pickPosition
      : (1 - position) / (1 - pickPosition);
    loop[index] = (triangle * 0.68 + (Math.random() * 2 - 1) * 0.32) * 0.72;
  }

  const buffer = context.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
  const output = buffer.getChannelData(0);
  const damping = instrument === "bass" ? 0.4988 : instrument === "ukulele" ? 0.4958 : 0.4972;
  for (let index = 0; index < output.length; index += 1) {
    const position = index % period;
    const current = loop[position];
    const next = loop[(position + 1) % period];
    output[index] = current;
    loop[position] = (current + next) * damping;
  }

  cache.set(cacheKey, buffer);
  if (cache.size > 144) cache.delete(cache.keys().next().value);
  return buffer;
}

export function connectPluckedString(context, note, output, velocity, time, instrument, noiseBuffer) {
  const source = context.createBufferSource();
  source.buffer = pluckedStringBuffer(context, note, instrument);

  const body = context.createBiquadFilter();
  body.type = "lowshelf";
  body.frequency.setValueAtTime(instrument === "bass" ? 110 : instrument === "ukulele" ? 245 : 165, time);
  body.gain.setValueAtTime(instrument === "bass" ? 1.8 : instrument === "ukulele" ? 1.1 : 3.2, time);
  const warmth = context.createBiquadFilter();
  warmth.type = "peaking";
  warmth.frequency.setValueAtTime(instrument === "bass" ? 330 : instrument === "ukulele" ? 1150 : 720, time);
  warmth.Q.setValueAtTime(instrument === "bass" ? 0.7 : 0.82, time);
  warmth.gain.setValueAtTime(instrument === "bass" ? 0.8 : instrument === "ukulele" ? 0.7 : 1.8, time);
  const lowpass = context.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.setValueAtTime(instrument === "bass" ? 2100 : instrument === "ukulele" ? 9200 : 7600, time);
  lowpass.Q.value = 0.45;

  const envelope = context.createGain();
  const strength = clamp(velocity, 0.05, 1);
  envelope.gain.setValueAtTime(0.0001, time);
  envelope.gain.linearRampToValueAtTime(strength, time + 0.004);
  source.connect(body);
  body.connect(warmth);
  warmth.connect(lowpass);
  lowpass.connect(envelope);
  envelope.connect(output);
  source.start(time);

  if (noiseBuffer) {
    const pick = context.createBufferSource();
    const pickFilter = context.createBiquadFilter();
    const pickEnvelope = context.createGain();
    pick.buffer = noiseBuffer;
    pickFilter.type = "highpass";
    pickFilter.frequency.setValueAtTime(instrument === "bass" ? 1500 : 2300, time);
    pickEnvelope.gain.setValueAtTime(0.0001, time);
    pickEnvelope.gain.linearRampToValueAtTime(strength * (instrument === "bass" ? 0.018 : 0.032), time + 0.0015);
    pickEnvelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.014);
    pick.connect(pickFilter);
    pickFilter.connect(pickEnvelope);
    pickEnvelope.connect(output);
    pick.start(time);
    pick.stop(time + 0.018);
  }

  return { source, envelope };
}
