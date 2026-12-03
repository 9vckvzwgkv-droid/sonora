const manifestUrl = new URL("../assets/samples/sample-map.json", import.meta.url);
let manifestPromise = null;
const contextBanks = new WeakMap();

export async function getSampleManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch(manifestUrl, { cache: "force-cache" }).then((response) => {
      if (!response.ok) throw new Error("Les banques audio locales sont indisponibles.");
      return response.json();
    }).catch((error) => {
      manifestPromise = null;
      throw error;
    });
  }
  return manifestPromise;
}

export async function loadSampleBank(context, instrument) {
  if (!context) throw new Error("Le moteur audio doit être activé pour charger un instrument.");
  let banks = contextBanks.get(context);
  if (!banks) {
    banks = new Map();
    contextBanks.set(context, banks);
  }
  if (!banks.has(instrument)) {
    const loading = (async () => {
      const manifest = await getSampleManifest();
      const entry = manifest[instrument];
      if (!entry?.sprite || !Array.isArray(entry.regions)) throw new Error(`Banque audio manquante : ${instrument}.`);
      const url = new URL(entry.sprite.replaceAll("#", "%23"), import.meta.url);
      const response = await fetch(url, { cache: "force-cache" });
      if (!response.ok) throw new Error(`Impossible de charger le son ${instrument}.`);
      const encoded = await response.arrayBuffer();
      const buffer = await context.decodeAudioData(encoded.slice(0));
      return { ...entry, buffer };
    })();
    banks.set(instrument, loading);
    loading.catch(() => banks.delete(instrument));
  }
  return banks.get(instrument);
}

export function getSampleRegion(bank, note) {
  if (!bank?.regions?.length) return null;
  const midi = Number(note);
  return bank.regions.find((region) => midi >= region.lo && midi <= region.hi)
    || bank.regions.reduce((nearest, region) => {
      const distance = Math.abs(midi - region.root);
      return distance < nearest.distance ? { region, distance } : nearest;
    }, { region: bank.regions[0], distance: Infinity }).region;
}

export function startSampleVoice(context, output, bank, note, velocity, time, options = {}) {
  const region = getSampleRegion(bank, note);
  if (!region || !bank.buffer) return null;
  const source = context.createBufferSource();
  const envelope = context.createGain();
  const strength = Math.min(1, Math.max(0.04, Number(velocity) || 0.75));
  const attack = options.attack ?? 0.008;
  const release = options.release ?? 0.14;
  const pitch = 2 ** ((Number(note) - region.root + region.tune / 100) / 12);
  source.buffer = bank.buffer;
  source.playbackRate.setValueAtTime(pitch, time);
  if (region.loop && options.loop !== false && region.loopStart < region.loopEnd) {
    source.loop = true;
    source.loopStart = region.loopStart;
    source.loopEnd = region.loopEnd;
  }
  envelope.gain.setValueAtTime(0.0001, time);
  envelope.gain.linearRampToValueAtTime(strength, time + attack);
  source.connect(envelope);
  envelope.connect(output);
  source.start(time, region.offset);

  // Drum banks are concatenated sprites. Stop each voice at its own region
  // boundary so the next sample in the sprite cannot leak into the mix.
  if (options.oneShot) {
    source.stop(time + region.duration / pitch + 0.02);
    return { source, envelope, release };
  }

  if (Number.isFinite(options.duration)) {
    const end = time + Math.max(0.06, options.duration);
    envelope.gain.setValueAtTime(strength * 0.72, end);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end + release);
    source.stop(end + release * 5);
  }
  return { source, envelope, release };
}
