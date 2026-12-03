export const INSTRUMENTS = {
  piano: { name: "Piano acoustique", short: "Piano", kind: "keys", midi: 60, surface: "keys", chords: "keyboard" },
  guitar: { name: "Guitare classique", short: "Guitare", kind: "keys", midi: 60, surface: "fretboard", tuning: [64, 59, 55, 50, 45, 40], chords: "guitar" },
  drums: { name: "Batterie Studio", short: "Batterie", kind: "drums", surface: "pads", chords: null },
  synth: { name: "Synthé Warm", short: "Synthé", kind: "keys", midi: 60, surface: "keys", chords: "keyboard" },
  bass: { name: "Basse électrique", short: "Basse", kind: "keys", midi: 36, surface: "fretboard", tuning: [43, 38, 33, 28], chords: null },
  ukulele: { name: "Ukulélé ténor", short: "Ukulélé", kind: "keys", midi: 60, surface: "fretboard", tuning: [69, 64, 60, 67], chords: "ukulele" },
  accordion: { name: "Accordéon boutons", short: "Accordéon", kind: "keys", midi: 60, surface: "buttons", chords: "keyboard" },
};

export const DRUMS = [
  { id: "kick", label: "KICK", tone: "kick", sampleNote: 48 },
  { id: "snare", label: "SNARE", tone: "snare", sampleNote: 50 },
  { id: "hat", label: "CLOSED HAT", tone: "hat", sampleNote: 52 },
  { id: "openhat", label: "OPEN HAT", tone: "openhat", sampleNote: 54 },
  { id: "tomHigh", label: "HIGH TOM", tone: "tom", sampleNote: 61 },
  { id: "tomMid", label: "MID TOM", tone: "tom", sampleNote: 59 },
  { id: "tomLow", label: "FLOOR TOM", tone: "tom", sampleNote: 57 },
  { id: "crash", label: "CRASH", tone: "cymbal", sampleNote: 55 },
  { id: "ride", label: "RIDE", tone: "cymbal", sampleNote: 56 },
];

const emptySteps = () => Array.from({ length: 16 }, () => false);
const emptyClips = (count = 4) => Array.from({ length: count }, () => false);

export function createEmptyPattern() {
  return {
    drums: Object.fromEntries(DRUMS.map(({ id }) => [id, emptySteps()])),
    notes: [],
  };
}

function createDefaultPattern() {
  const pattern = createEmptyPattern();
  [0, 8].forEach((step) => (pattern.drums.kick[step] = true));
  [4, 12].forEach((step) => (pattern.drums.snare[step] = true));
  [0, 2, 4, 6, 8, 10, 12, 14].forEach((step) => (pattern.drums.hat[step] = true));
  pattern.drums.openhat[14] = true;
  pattern.notes = [
    { step: 0, note: 60, velocity: 0.76, duration: 2, instrument: "piano" },
    { step: 8, note: 67, velocity: 0.68, duration: 2, instrument: "piano" },
  ];
  return pattern;
}

function normalizePattern(value, fallback) {
  const drums = {};
  DRUMS.forEach(({ id }) => {
    const saved = value?.drums?.[id];
    const fallbackSteps = fallback?.drums?.[id] || emptySteps();
    drums[id] = Array.from({ length: 16 }, (_, index) => Boolean(Array.isArray(saved) ? saved[index] : fallbackSteps[index]));
  });
  const savedNotes = Array.isArray(value?.notes) ? value.notes : fallback?.notes || [];
  const notes = savedNotes
    .filter((note) => note && INSTRUMENTS[note.instrument]?.kind === "keys")
    .map((note) => ({
      step: Math.round(finiteInRange(note.step, 0, 0, 15)),
      note: Math.round(finiteInRange(note.note, 60, 24, 96)),
      velocity: finiteInRange(note.velocity, 0.75, 0.05, 1),
      duration: finiteInRange(note.duration, 2, 1, 16),
      instrument: note.instrument,
    }))
    .slice(0, 512);
  return { drums, notes };
}

export function createDefaultProject() {
  const patterns = Array.from({ length: 4 }, () => JSON.parse(JSON.stringify(createDefaultPattern())));

  return {
    schemaVersion: 1,
    name: "Nouvelle session",
    tempo: 112,
    instrument: "piano",
    metronome: false,
    production: { quantize: 1, swing: 0, scale: "major", root: 0, snapToScale: false },
    fxEnabled: true,
    fx: { filter: 12000, delay: 0.14, delaySync: "eighth", delayTime: 0.32, reverb: 0.18, master: 0.72 },
    mixer: {
      trackVolumes: { piano: 0.84, guitar: 0.84, drums: 0.82, synth: 0.84, bass: 0.84, ukulele: 0.84, accordion: 0.84 },
      trackMuted: { piano: false, guitar: false, drums: false, synth: false, bass: false, ukulele: false, accordion: false },
      trackPans: { piano: 0, guitar: 0, drums: 0, synth: 0, bass: 0, ukulele: 0, accordion: 0 },
    },
    patterns,
    drums: patterns[0].drums,
    notes: patterns[0].notes,
    arrangement: {
      barCount: 4,
      clips: {
        piano: [true, true, true, true],
        guitar: emptyClips(),
        drums: [true, true, true, true],
        synth: emptyClips(),
        bass: emptyClips(),
        ukulele: emptyClips(),
        accordion: emptyClips(),
      },
    },
  };
}

function finiteInRange(value, fallback, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

export function normalizeProject(value) {
  const fallback = createDefaultProject();
  if (!value || typeof value !== "object") return fallback;
  const project = { ...fallback, ...value };
  project.schemaVersion = 1;
  project.name = String(value.name || fallback.name).slice(0, 48);
  project.tempo = Math.round(finiteInRange(value.tempo, 112, 40, 240));
  project.instrument = INSTRUMENTS[value.instrument] ? value.instrument : "piano";
  project.metronome = Boolean(value.metronome);
  const production = value.production || {};
  project.production = {
    quantize: [1, 2, 4, 8].includes(Number(production.quantize)) ? Number(production.quantize) : 1,
    swing: finiteInRange(production.swing, 0, 0, 1),
    scale: ["chromatic", "major", "minor", "pentatonic"].includes(production.scale) ? production.scale : "major",
    root: Math.round(finiteInRange(production.root, 0, 0, 11)),
    snapToScale: Boolean(production.snapToScale),
  };
  project.fxEnabled = value.fxEnabled !== false;
  project.fx = {
    filter: finiteInRange(value.fx?.filter, fallback.fx.filter, 250, 16000),
    delay: finiteInRange(value.fx?.delay, fallback.fx.delay, 0, 0.65),
    delaySync: ["quarter", "eighth", "dotted-eighth", "sixteenth", "free"].includes(value.fx?.delaySync) ? value.fx.delaySync : "eighth",
    delayTime: finiteInRange(value.fx?.delayTime, fallback.fx.delayTime, 0.05, 1.4),
    reverb: finiteInRange(value.fx?.reverb, fallback.fx.reverb, 0, 0.7),
    master: finiteInRange(value.fx?.master, fallback.fx.master, 0, 1),
  };
  const oldMixer = value.mixer || {};
  project.mixer = { trackVolumes: {}, trackMuted: {}, trackPans: {} };
  Object.keys(INSTRUMENTS).forEach((id) => {
    project.mixer.trackVolumes[id] = finiteInRange(oldMixer.trackVolumes?.[id], fallback.mixer.trackVolumes[id], 0, 1);
    project.mixer.trackMuted[id] = Boolean(oldMixer.trackMuted?.[id]);
    project.mixer.trackPans[id] = finiteInRange(oldMixer.trackPans?.[id], 0, -1, 1);
  });
  const barCount = Math.round(finiteInRange(value.arrangement?.barCount, fallback.arrangement.barCount, 1, 16));
  project.arrangement = { barCount, clips: {} };
  Object.keys(INSTRUMENTS).forEach((id) => {
    const saved = value.arrangement?.clips?.[id];
    const defaultClips = fallback.arrangement.clips[id];
    project.arrangement.clips[id] = Array.from({ length: barCount }, (_, index) => {
      if (Array.isArray(saved)) return Boolean(saved[index]);
      return Boolean(defaultClips[index]);
    });
  });
  if (Array.isArray(value.patterns)) {
    const fallbackPattern = normalizePattern({ drums: value.drums, notes: value.notes }, createDefaultPattern());
    project.patterns = Array.from({ length: barCount }, (_, index) => {
      if (!value.patterns[index]) return createEmptyPattern();
      return normalizePattern(value.patterns[index], index === 0 ? fallbackPattern : createEmptyPattern());
    });
  } else {
    const legacyPattern = normalizePattern({ drums: value.drums, notes: value.notes }, createDefaultPattern());
    project.patterns = Array.from({ length: barCount }, () => JSON.parse(JSON.stringify(legacyPattern)));
  }
  project.drums = project.patterns[0].drums;
  project.notes = project.patterns[0].notes;
  return project;
}

export function cloneProject(project) {
  return normalizeProject(JSON.parse(JSON.stringify(project)));
}

export function formatNote(midi) {
  const names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  return `${names[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}
