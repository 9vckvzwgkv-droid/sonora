import { AudioEngine } from "./audio-engine.js";
import { createDefaultProject, createEmptyPattern, normalizeProject, INSTRUMENTS, DRUMS, formatNote } from "./model.js";
import { ProjectStore } from "./store.js";
import { renderProjectAudio, renderProjectWav } from "./render-wav.js";
import { encodeAudioBufferMp3 } from "./render-mp3.js";
import { GAME_DIFFICULTY_PROFILES, GAME_INSTRUMENTS, GAME_SONGS } from "./game-data.js";
import { RhythmGame } from "./rhythm-game.js";
import { CHORDS } from "./chord-data.js";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));
const engine = new AudioEngine();
const store = new ProjectStore();
const keyMap = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12 };
const drumKeyMap = { q: "kick", w: "snare", e: "hat", r: "openhat", a: "tomHigh", s: "tomMid", d: "tomLow", f: "crash", g: "ride" };
const chordKeyMap = { "1": "c", "2": "dm", "3": "em", "4": "f", "5": "g", "6": "am", "7": "bdim" };
const chordsForInstrument = (id) => INSTRUMENTS[id]?.chords ? CHORDS[INSTRUMENTS[id].chords] : [];
const GAME_DIFFICULTIES = GAME_DIFFICULTY_PROFILES;
const MISSION_PROGRESS_KEY = "sonora-mission-progress-v1";
const GAME_MODES = {
  rhythm: { label: "Rythme", description: "Suis les notes qui s’allument" },
  memory: { label: "Mémoire", description: "Écoute la phrase, puis rejoue-la" },
  fallingDuel: { label: "Chute & duel", description: "Rattrape les notes qui tombent, en solo contre un bot ou en duel local" },
  trapNotes: { label: "Notes piégées", description: "Joue la mélodie sûre, évite les pièges et garde tes cinq vies" },
  chordRush: { label: "Accords express", description: "Trouve le bon accord sur chaque pulsation" },
  melodyGap: { label: "Mélodie à trous", description: "Complète les notes laissées en silence par l’accompagnement" },
  grooveMirror: { label: "Groove miroir", description: "Écoute le motif rythmique puis rejoue-le sur ta surface" },
};
const GAME_MODE_GUIDES = {
  rhythm: { eyebrow: "PRÉCISION", subtitle: "Joue dans le halo", rule: "Joue les notes quand elles brillent. Chaque réussite prolonge ton combo; une erreur le remet à zéro.", accent: "#f2a366", secondary: "#e45e7d", art: "rhythm" },
  memory: { eyebrow: "MÉMOIRE", subtitle: "Écoute, puis rejoue", rule: "Écoute la séquence, puis rejoue les notes dans le même ordre. En détente et standard, tu réponds à ton rythme.", accent: "#a493f0", secondary: "#59c5cf", art: "memory" },
  fallingDuel: { eyebrow: "RÉFLEXES", subtitle: "Rattrape les notes", rule: "Rattrape chaque note sur la ligne. Les erreurs orientent le pistolet vers le joueur fautif; les réussites communes accélèrent le duel. Affronte le bot ou un ami.", accent: "#6cd4b1", secondary: "#e8c178", art: "falling" },
  trapNotes: { eyebrow: "ATTENTION", subtitle: "Évite les notes pièges", rule: "Écoute d’abord l’extrait sûr. Joue sa mélodie et évite les halos rouges silencieux. Tu disposes de cinq vies.", accent: "#ef8290", secondary: "#82d6ad", art: "traps" },
  chordRush: { eyebrow: "HARMONIE", subtitle: "Trouve le bon accord", rule: "Lis l’accord demandé, puis joue-le sur ton instrument. Les positions et voicings suivent l’instrument choisi.", accent: "#d39ac4", secondary: "#f2c56f", art: "chords" },
  melodyGap: { eyebrow: "ÉCOUTE", subtitle: "Complète la mélodie", rule: "L’accompagnement joue la phrase avec des silences. Complète chaque note manquante sur le temps.", accent: "#e6c46e", secondary: "#85bce5", art: "gaps" },
  grooveMirror: { eyebrow: "GROOVE", subtitle: "Reproduis le motif", rule: "Écoute le motif, puis reproduis-le sur ton instrument. La longueur de la phrase suit la difficulté.", accent: "#85bce5", secondary: "#c387b3", art: "groove" },
};
const GAME_MODE_ART = {
  rhythm: '<path d="M22 96h33l15-33 21 66 23-48 18 29 18-56 22 42 17-17h39"/><circle cx="70" cy="63" r="5"/><circle cx="112" cy="81" r="5"/><circle cx="150" cy="54" r="5"/><path d="M45 145h174" opacity=".28"/>',
  memory: '<path d="M133 36c-30 0-54 21-54 49 0 17 9 29 24 38v19h61v-19c15-9 24-21 24-38 0-28-24-49-55-49Z"/><path d="M103 145h60m-53 13h46"/><circle cx="111" cy="83" r="7"/><circle cx="151" cy="67" r="7"/><circle cx="169" cy="96" r="7"/><path d="m118 80 27-11m12 4 9 17"/>',
  falling: '<path d="M81 40v112m52-112v112m52-112v112" opacity=".35"/><path d="M81 53h104M81 92h104M81 131h104" opacity=".22"/><circle cx="106" cy="69" r="9"/><circle cx="158" cy="108" r="9"/><path d="M117 147h68l10 12h-88z"/><path d="m141 146 16-18 17 18"/>',
  traps: '<path d="M133 34 203 71v53l-70 37-70-37V71z"/><path d="M88 96h29l12-24 19 51 15-31h25"/><path d="m188 44 14 14m0-14-14 14" stroke-width="4"/><circle cx="83" cy="59" r="7"/>',
  chords: '<rect x="49" y="51" width="44" height="88" rx="8"/><rect x="104" y="38" width="44" height="101" rx="8"/><rect x="159" y="61" width="44" height="78" rx="8"/><path d="M71 75v20m55-37v24m55 2v22" stroke-width="5"/><path d="m71 108 55-32 55 38" opacity=".6"/><circle cx="71" cy="108" r="7"/><circle cx="126" cy="76" r="7"/><circle cx="181" cy="114" r="7"/>',
  gaps: '<path d="M23 95h38l17-27 21 55 20-40 18 27"/><path d="M169 110h20l17-31 19 42h20"/><path d="M141 78v42m8-42v42" stroke-dasharray="3 7" opacity=".55"/><circle cx="141" cy="98" r="24" opacity=".2"/>',
  groove: '<path d="M31 101h31l13-42 17 78 19-58 18 44 18-44 19 58 17-78 13 42h31"/><path d="M50 43v18m32-31v20m32 3v18m38-18v18m32-41v20m32 11v18" opacity=".48"/><path d="M31 153h203" opacity=".25"/>',
};
const SCALE_INTERVALS = { chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], pentatonic: [0, 2, 4, 7, 9] };
const playingKeys = new Set();
const keyboardVoices = new Map();
const pointerVoices = new Map();

let project = createDefaultProject();
let selectedInstrument = "piano";
let selectedBar = 0;
let currentOctave = 4;
let keyboardFullRange = false;
let lastPlayedNote = 60;
let keyboardEnabled = true;
let audioReady = false;
let isPlaying = false;
let isRecording = false;
let currentStep = 0;
let scheduledStep = 0;
let transportStartStep = 0;
let pausedStep = 0;
let renderedStep = -1;
let nextStepTime = 0;
let playbackStartTime = 0;
let transportRun = 0;
let schedulerId = null;
let visualFrame = null;
let soloInstrument = null;
let toastId = null;
let saveTimer = null;
let saveGeneration = 0;
let selectedGameInstrument = "piano";
let selectedGameDifficulty = "standard";
let selectedGameMode = "rhythm";
let activeMiniGame = null;
let activeLibraryId = null;
let deferredInstallPrompt = null;
let gameFocusMode = false;
let localRoom = null;
let localRoomOpponentOnline = false;
let localRoomEvents = null;
const localPlayerId = globalThis.crypto?.randomUUID?.() || `sonora-${Math.random().toString(36).slice(2, 10)}`;

const ui = {
  appShell: $(".app-shell"),
  studioView: $("#studio-view"),
  gamesView: $("#games-view"),
  gameCatalog: $("#game-catalog"),
  gameModePicker: $("#game-mode-picker"),
  gameSongGrid: $("#game-song-grid"),
  gamePlayPanel: $("#game-play-panel"),
  gameFocusToggle: $("#game-focus-toggle"),
  gameSurface: $("#game-surface"),
  gameScore: $("#game-score"),
  gameProgressFill: $("#game-progress-fill"),
  gameProgressLabel: $("#game-progress-label"),
  gameNoteCount: $("#game-note-count"),
  gameCombo: $("#game-combo"),
  gameGrade: $("#game-grade"),
  gameStars: $("#game-stars"),
  gameMisses: $("#game-misses"),
  gamePromptState: $("#game-prompt-state"),
  gamePromptNote: $("#game-prompt-note"),
  gamePromptDetail: $("#game-prompt-detail"),
  gameResult: $("#game-result"),
  gameResultOverlay: $("#game-result-overlay"),
  gameResultModal: $(".game-result-modal"),
  gameResultRank: $("#game-result-rank"),
  gameResultAccuracy: $("#game-result-accuracy"),
  gameResultCombo: $("#game-result-combo"),
  gameResultFaults: $("#game-result-faults"),
  gameResultBest: $("#game-result-best"),
  projectName: $("#project-name"),
  saveState: $("#save-state"),
  statusMessage: $("#status-message"),
  tempo: $("#tempo-input"),
  play: $("#play-button"),
  record: $("#record-button"),
  metronome: $("#metronome-button"),
  barPosition: $("#bar-position"),
  barTotal: $("#bar-total"),
  beatPosition: $("#beat-position"),
  stageTitle: $("#stage-title"),
  stageEyebrow: $("#stage-eyebrow"),
  instrumentStage: $(".instrument-stage"),
  octaveLabel: $("#octave-label"),
  readout: $("#playing-readout"),
  soundName: $("#sound-name"),
  piano: $("#piano-panel"),
  chordStrip: $("#chord-strip"),
  drumPanel: $("#drum-panel"),
  keyboardViewport: $("#keyboard-viewport"),
  keyboard: $("#piano-keyboard"),
  sequencer: $("#sequencer-grid"),
  arrangement: $("#arrangement-grid"),
  toast: $("#toast"),
  gate: $("#audio-gate"),
  trackName: $("#track-name"),
  trackIcon: $("#track-icon"),
  trackSlider: $("#track-slider"),
  trackValue: $("#track-value"),
  trackMute: $("#mute-button"),
  trackSolo: $("#solo-button"),
  trackPan: $("#pan-slider"),
  panValue: $("#pan-value"),
  masterSlider: $("#master-slider"),
  masterValue: $("#master-value"),
  filterSlider: $("#filter-slider"),
  filterValue: $("#filter-value"),
  delaySlider: $("#delay-slider"),
  delayValue: $("#delay-value"),
  delaySync: $("#delay-sync-select"),
  delayTimeValue: $("#delay-time-value"),
  delayFree: $("#delay-free-slider"),
  reverbSlider: $("#reverb-slider"),
  reverbValue: $("#reverb-value"),
  fxPower: $("#fx-power"),
  appMenu: $("#app-menu-panel"),
  appMenuBackdrop: $("#app-menu-backdrop"),
  savedProjectList: $("#saved-project-list"),
  savedScoreList: $("#saved-score-list"),
  savedBadgeList: $("#saved-badge-list"),
  badgeOverview: $("#badge-overview"),
  missionList: $("#mission-list"),
  mixerChannelStrips: $("#mixer-channel-strips"),
  quantize: $("#quantize-select"),
  scale: $("#scale-select"),
  root: $("#root-select"),
  swing: $("#swing-slider"),
  swingValue: $("#swing-value"),
  snapScale: $("#snap-scale-checkbox"),
};

$("#game-result-card-content").append(ui.gameResult);

function showToast(message) {
  ui.toast.textContent = message;
  ui.toast.classList.add("show");
  window.clearTimeout(toastId);
  toastId = window.setTimeout(() => ui.toast.classList.remove("show"), 2500);
}

function setStatus(message) {
  ui.statusMessage.textContent = message;
}

function setSaveStatus(text, saved = false) {
  ui.saveState.textContent = text;
  const dot = document.querySelector(".saved-dot");
  dot.style.background = saved ? "#a2b95f" : "#d8a16c";
  dot.style.boxShadow = saved ? "0 0 8px #a2b95f66" : "0 0 8px #d8a16c66";
}

function updateProjectName() {
  project.name = ui.projectName.value.trim().slice(0, 48) || "Nouvelle session";
  if (!ui.projectName.value.trim()) ui.projectName.value = project.name;
  markChanged();
}

function syncLegacyPatternAliases() {
  if (!project.patterns?.[0]) return;
  project.drums = project.patterns[0].drums;
  project.notes = project.patterns[0].notes;
}

function markChanged() {
  saveGeneration += 1;
  setSaveStatus("Modifications…");
  window.clearTimeout(saveTimer);
  const generation = saveGeneration;
  saveTimer = window.setTimeout(async () => {
    try {
      await store.save(project);
      if (generation === saveGeneration) setSaveStatus("Enregistré", true);
    } catch (error) {
      console.error(error);
      if (generation === saveGeneration) setSaveStatus("Non enregistré");
    }
  }, 450);
}

async function loadProject() {
  const fromLink = readSharedProject();
  const saved = fromLink || await store.load();
  if (saved) project = normalizeProject(saved);
  activeLibraryId = project.libraryId || null;
  selectedInstrument = project.instrument;
  ui.projectName.value = project.name;
  syncProjectToUI();
  if (fromLink) {
    setStatus("Projet partagé chargé depuis le lien.");
    markChanged();
  }
}

function syncProjectToUI() {
  ui.tempo.value = project.tempo;
  ui.metronome.setAttribute("aria-pressed", String(project.metronome));
  ui.quantize.value = String(project.production.quantize);
  ui.scale.value = project.production.scale;
  ui.root.value = String(project.production.root);
  ui.swing.value = String(Math.round(project.production.swing * 100));
  ui.swingValue.value = `${ui.swing.value}%`;
  ui.snapScale.checked = project.production.snapToScale;
  ui.masterSlider.value = project.fx.master;
  ui.filterSlider.value = project.fx.filter;
  ui.delaySlider.value = project.fx.delay;
  ui.delaySync.value = project.fx.delaySync || "eighth";
  ui.delayFree.value = project.fx.delayTime || 0.32;
  ui.reverbSlider.value = project.fx.reverb;
  ui.fxPower.classList.toggle("active", project.fxEnabled);
  ui.fxPower.setAttribute("aria-pressed", String(project.fxEnabled));
  $$(".instrument-item").forEach((button) => {
    const active = button.dataset.instrument === selectedInstrument;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  renderInstrument();
  renderKeyboard();
  renderSequencer();
  renderArrangement();
  syncMixerUI();
  updateEffectLabels();
}

function renderInstrument() {
  const instrument = INSTRUMENTS[selectedInstrument];
  const isDrums = instrument.kind === "drums";
  const isFretboard = instrument.surface === "fretboard";
  const hasPianoRange = instrument.surface === "keys";
  ui.piano.classList.toggle("hidden", isDrums);
  ui.chordStrip.classList.toggle("hidden", !chordsForInstrument(selectedInstrument).length);
  ui.drumPanel.classList.toggle("hidden", !isDrums);
  ui.instrumentStage.dataset.instrument = selectedInstrument;
  $(".sequencer-panel").classList.toggle("drum-mode", isDrums);
  $("#octave-down").classList.toggle("hidden", keyboardFullRange || isFretboard || isDrums);
  $("#octave-up").classList.toggle("hidden", keyboardFullRange || isFretboard || isDrums);
  $("#full-keyboard-toggle").classList.toggle("hidden", !hasPianoRange);
  $("#full-keyboard-toggle").setAttribute("aria-pressed", String(keyboardFullRange && hasPianoRange));
  $("#full-keyboard-toggle").classList.toggle("active", keyboardFullRange && hasPianoRange);
  ui.octaveLabel.classList.toggle("hidden", isDrums);
  ui.stageEyebrow.textContent = `INSTRUMENT · ${String(Object.keys(INSTRUMENTS).indexOf(selectedInstrument) + 1).padStart(2, "0")}`;
  const subtitles = { piano: "Acoustique", guitar: "Classique", drums: "Kit", synth: "Warm", bass: "Électrique", ukulele: "Ténor", accordion: "Boutons" };
  ui.stageTitle.innerHTML = `${instrument.short} <span>${subtitles[selectedInstrument]}</span>`;
  const baseNote = (currentOctave + 1) * 12;
  const low = formatNote(baseNote);
  const high = formatNote(baseNote + 24);
  ui.octaveLabel.textContent = isFretboard ? selectedInstrument === "ukulele" ? "GCEA · TÉNOR" : selectedInstrument === "bass" ? "EADG · 4 CORDES" : "EADGBE · STANDARD"
    : keyboardFullRange && hasPianoRange ? "A0 — C8 · 88 TOUCHES" : `${low} — ${high}`;
  ui.soundName.textContent = instrument.name;
  ui.trackName.textContent = instrument.name;
  ui.trackIcon.textContent = ({ drums: "◉", guitar: "♬", synth: "∿", bass: "≋", ukulele: "♪", accordion: "▦" })[selectedInstrument] || "♬";
  ui.trackIcon.className = `track-icon track-icon-${selectedInstrument}`;
  ui.readout.textContent = isDrums ? "Choisis un pad pour jouer" : "Prêt à jouer";
  $(".playing-indicator").classList.remove("active");
  const base = (currentOctave + 1) * 12;
  ui.piano.dataset.base = String(base);
  renderChordStrip();
  syncMixerUI();
}

function renderChordStrip() {
  const chords = chordsForInstrument(selectedInstrument);
  ui.chordStrip.setAttribute("aria-label", `Accords de ${INSTRUMENTS[selectedInstrument].short}`);
  ui.chordStrip.innerHTML = `<div class="chord-strip-heading"><span>ACCORDS</span><small>${selectedInstrument === "guitar" ? "voicings guitare" : selectedInstrument === "ukulele" ? "positions ukulélé" : "triades en Do majeur"}</small></div><div class="chord-button-list">${chords.map((chord, index) => {
    const [root, quality = ""] = chord.name.split(" ");
    const suffix = quality === "majeur" ? "maj" : quality === "mineur" ? "min" : "dim";
    return `<button class="chord-button" type="button" data-chord-id="${chord.id}" aria-label="Jouer l’accord ${chord.name}, raccourci ${index + 1}"><strong>${root}</strong><small>${suffix}</small><kbd>${index + 1}</kbd></button>`;
  }).join("")}</div>`;
}

function renderKeyboard() {
  const instrument = INSTRUMENTS[selectedInstrument];
  const isFretboard = instrument.surface === "fretboard";
  ui.keyboardViewport.classList.toggle("is-guitar", isFretboard);
  ui.keyboardViewport.classList.toggle("is-accordion", instrument.surface === "buttons");
  $(".keyboard-help").textContent = instrument.surface === "fretboard"
    ? `${instrument.tuning.length} cordes · 12 frettes · ${selectedInstrument === "ukulele" ? "sol-do-mi-la" : selectedInstrument === "bass" ? "mi-la-ré-sol" : "accordage standard"}`
    : instrument.surface === "buttons" ? "Clavier chromatique à boutons · toucher ou clavier"
      : keyboardFullRange ? "Piano complet · 88 touches · fais défiler le clavier" : "Clavier mélodique · 2 octaves";
  if (isFretboard) {
    const tuning = instrument.tuning;
    const aria = selectedInstrument === "ukulele" ? "Manche d’ukulélé virtuel, quatre cordes et douze frettes" : selectedInstrument === "bass" ? "Manche de basse virtuel, quatre cordes et douze frettes" : "Manche de guitare virtuel, six cordes et douze frettes";
    ui.keyboard.className = `guitar-fretboard instrument-fretboard ${selectedInstrument}-fretboard`;
    ui.keyboard.setAttribute("aria-label", aria);
    ui.keyboard.replaceChildren();
    tuning.forEach((midi, stringIndex) => {
      const row = document.createElement("div");
      row.className = "guitar-string-row";
      const label = document.createElement("span");
      label.className = "guitar-string-label";
      label.textContent = formatNote(midi);
      row.append(label);
      const frets = document.createElement("div");
      frets.className = "guitar-frets";
      for (let fret = 0; fret <= 12; fret += 1) {
        const note = midi + fret;
        const position = document.createElement("button");
        position.type = "button";
        position.className = `guitar-fret${fret === 0 ? " open" : ""}${[3, 5, 7, 9, 12].includes(fret) ? " marker-fret" : ""}`;
        position.dataset.note = String(note);
        position.setAttribute("aria-label", `${formatNote(note)}, corde ${stringIndex + 1}, case ${fret}`);
        if (fret === 0) position.innerHTML = '<span>0</span>';
        else if ([3, 5, 7, 9, 12].includes(fret)) position.innerHTML = "<i aria-hidden=\"true\"></i>";
        frets.append(position);
      }
      row.append(frets);
      ui.keyboard.append(row);
    });
    updateScaleHints();
    return;
  }

  if (instrument.surface === "buttons") {
    ui.keyboard.className = "accordion-button-board";
    ui.keyboard.setAttribute("aria-label", "Clavier chromatique à boutons, trois rangées");
    ui.keyboard.replaceChildren();
    const base = (currentOctave + 1) * 12;
    for (let row = 0; row < 3; row += 1) {
      const line = document.createElement("div");
      line.className = `accordion-button-row row-${row + 1}`;
      for (let column = 0; column < 8; column += 1) {
        const note = base + column * 3 + row;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "accordion-note-button";
        button.dataset.note = String(note);
        button.setAttribute("aria-label", `${formatNote(note)}, bouton rangée ${row + 1} colonne ${column + 1}`);
        button.innerHTML = `<span>${formatNote(note)}</span><small>${row + 1}.${column + 1}</small>`;
        line.append(button);
      }
      ui.keyboard.append(line);
    }
    updateScaleHints();
    return;
  }

  ui.keyboard.className = `piano-keyboard${keyboardFullRange ? " is-full-range" : ""}`;
  ui.keyboardViewport.classList.toggle("is-full-range", keyboardFullRange);
  ui.keyboard.setAttribute("aria-label", keyboardFullRange
    ? selectedInstrument === "synth" ? "Clavier complet de synthétiseur virtuel, 88 touches de A0 à C8" : "Clavier complet de piano virtuel, 88 touches de A0 à C8"
    : selectedInstrument === "synth" ? "Clavier de synthétiseur virtuel, deux octaves" : "Clavier de piano virtuel, deux octaves");
  const base = (currentOctave + 1) * 12;
  const whitePitchClasses = new Set([0, 2, 4, 5, 7, 9, 11]);
  const blackPitchClasses = new Set([1, 3, 6, 8, 10]);
  const whiteNotes = keyboardFullRange
    ? Array.from({ length: 88 }, (_, index) => 21 + index).filter((note) => whitePitchClasses.has(note % 12))
    : [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24].map((semitone) => base + semitone);
  const blackNotes = keyboardFullRange
    ? Array.from({ length: 88 }, (_, index) => 21 + index).filter((note) => blackPitchClasses.has(note % 12))
    : [1, 3, 6, 8, 10, 13, 15, 18, 20, 22].map((semitone) => base + semitone);
  const labelBySemitone = { 0: "A", 1: "W", 2: "S", 3: "E", 4: "D", 5: "F", 6: "T", 7: "G", 8: "Y", 9: "H", 10: "U", 11: "J", 12: "K" };
  ui.keyboard.replaceChildren();
  whiteNotes.forEach((note) => {
    const offset = note - base;
    const keyLabel = labelBySemitone[offset] || "";
    const key = document.createElement("button");
    key.type = "button";
    key.className = "piano-white-key";
    key.dataset.note = String(note);
    key.dataset.key = Object.keys(keyMap).find((keyName) => keyMap[keyName] === offset) || "";
    key.setAttribute("aria-label", `${formatNote(note)}${keyLabel ? `, touche ${keyLabel}` : ""}`);
    key.innerHTML = `<span class="note-label">${note % 12 === 0 ? formatNote(note) : ""}</span><span class="key-label">${keyLabel}</span>`;
    ui.keyboard.append(key);
  });
  blackNotes.forEach((note) => {
    const offset = note - base;
    const keyLabel = labelBySemitone[offset] || "";
    const key = document.createElement("button");
    key.type = "button";
    key.className = "piano-black-key";
    key.dataset.note = String(note);
    key.dataset.key = Object.keys(keyMap).find((keyName) => keyMap[keyName] === offset) || "";
    const whiteIndex = whiteNotes.findIndex((whiteNote) => whiteNote > note);
    key.style.left = `${((whiteIndex - 0.81) / whiteNotes.length) * 100}%`;
    key.style.width = `${(0.62 / whiteNotes.length) * 100}%`;
    key.setAttribute("aria-label", `${formatNote(note)}${keyLabel ? `, touche ${keyLabel}` : ""}`);
    key.innerHTML = `<span class="key-label">${keyLabel}</span>`;
    ui.keyboard.append(key);
  });
  updateScaleHints();
}

function updateScaleHints() {
  const allowed = new Set((SCALE_INTERVALS[project.production.scale] || SCALE_INTERVALS.major).map((interval) => (interval + project.production.root) % 12));
  ui.keyboard.querySelectorAll("[data-note]").forEach((key) => {
    const active = allowed.has(Number(key.dataset.note) % 12);
    key.classList.toggle("is-scale-note", active && project.production.scale !== "chromatic");
  });
}

function renderSequencer() {
  ui.sequencer.replaceChildren();
  const pattern = project.patterns[selectedBar];
  const drumRows = DRUMS.map(({ id, label, tone }) => ({ id, label, tone, type: "drum" }));
  const melodyRows = selectedInstrument === "drums" ? [] : [{ id: "melody", label: `${INSTRUMENTS[selectedInstrument].short.toUpperCase()} · NOTES`, tone: "melody", type: "melody" }];
  [...drumRows, ...melodyRows].forEach((row) => {
    const line = document.createElement("div");
    line.className = "sequencer-row";
    const label = document.createElement("div");
    label.className = "sequencer-label";
    label.innerHTML = `<span class="track-color ${row.tone}"></span><span>${row.label}</span>`;
    line.append(label);
    for (let step = 0; step < 16; step += 1) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = `step-cell ${row.tone}`;
      cell.dataset.row = row.id;
      cell.dataset.step = String(step);
      if (row.type === "drum") {
        const active = pattern.drums[row.id][step];
        cell.classList.toggle("active", active);
        cell.setAttribute("aria-pressed", String(active));
        cell.setAttribute("aria-label", `${row.label}, pas ${step + 1}${active ? ", actif" : ", vide"}`);
      } else {
        const notes = pattern.notes.filter((note) => note.step === step && note.instrument === selectedInstrument);
        cell.classList.toggle("active", notes.length > 0);
        cell.setAttribute("aria-pressed", String(notes.length > 0));
        cell.setAttribute("aria-label", `${row.label}, pas ${step + 1}${notes.length ? `, ${notes.map((note) => formatNote(note.note)).join(", ")}` : ", vide"}`);
        if (notes.length) cell.title = notes.map((note) => formatNote(note.note)).join(" · ");
      }
      line.append(cell);
    }
    ui.sequencer.append(line);
  });
  $("#pattern-summary").textContent = `${DRUMS.length + (melodyRows.length ? 1 : 0)} pistes · 16 pas`;
  $("#sequencer-subtitle").textContent = `Boucle · mesure ${String(selectedBar + 1).padStart(2, "0")}`;
}

function renderArrangement() {
  const tracks = [
    { id: "piano", label: "PIANO" },
    { id: "guitar", label: "GUITARE" },
    { id: "drums", label: "BATTERIE" },
    { id: "synth", label: "SYNTHÉ" },
    { id: "bass", label: "BASSE" },
    { id: "ukulele", label: "UKULÉLÉ" },
    { id: "accordion", label: "ACCORDÉON" },
  ];
  const barCount = project.arrangement.barCount;
  ui.arrangement.style.setProperty("--bar-count", String(barCount));
  ui.arrangement.replaceChildren();
  const ruler = document.createElement("div");
  ruler.className = "arrangement-ruler";
  ruler.append(document.createElement("span"));
  for (let bar = 0; bar < barCount; bar += 1) {
    const number = document.createElement("button");
    number.type = "button";
    number.className = `arrangement-bar-select${selectedBar === bar ? " selected" : ""}`;
    number.dataset.selectBar = String(bar);
    number.textContent = String(bar + 1).padStart(2, "0");
    number.setAttribute("aria-label", `Éditer la mesure ${bar + 1}`);
    number.setAttribute("aria-pressed", String(selectedBar === bar));
    ruler.append(number);
  }
  ui.arrangement.append(ruler);
  tracks.forEach(({ id, label }) => {
    const row = document.createElement("div");
    row.className = "arrangement-track-row";
    const trackLabel = document.createElement("div");
    trackLabel.className = "arrangement-track-label";
    trackLabel.innerHTML = `<span class="track-color ${id}"></span><span>${label}</span>`;
    row.append(trackLabel);
    for (let bar = 0; bar < barCount; bar += 1) {
      const clip = document.createElement("button");
      const active = Boolean(project.arrangement.clips[id][bar]);
      clip.type = "button";
      clip.className = `arrangement-clip ${id}${active ? " active" : ""}${selectedBar === bar ? " selected" : ""}`;
      clip.dataset.track = id;
      clip.dataset.bar = String(bar);
      clip.setAttribute("aria-pressed", String(active));
      clip.setAttribute("aria-label", `${label}, mesure ${bar + 1}, ${active ? "clip actif" : "clip vide"}`);
      row.append(clip);
    }
    ui.arrangement.append(row);
  });
  $("#arrangement-summary").textContent = `Structure · ${barCount} ${barCount > 1 ? "mesures" : "mesure"}`;
  ui.barTotal.textContent = String(barCount).padStart(2, "0");
  $("#remove-bar").disabled = barCount <= 1;
  $("#add-bar").disabled = barCount >= 16;
}

function syncMixerUI() {
  const id = selectedInstrument;
  const volume = project.mixer.trackVolumes[id] ?? 0.84;
  const pan = project.mixer.trackPans[id] ?? 0;
  ui.trackSlider.value = volume;
  ui.trackValue.textContent = `${Math.round(volume * 100)}%`;
  ui.trackPan.value = pan;
  ui.panValue.textContent = Math.abs(pan) < 0.04 ? "C" : `${Math.round(Math.abs(pan) * 100)}% ${pan < 0 ? "L" : "R"}`;
  const muted = Boolean(project.mixer.trackMuted[id]);
  ui.trackMute.setAttribute("aria-pressed", String(muted));
  ui.trackSolo.setAttribute("aria-pressed", String(soloInstrument === id));
  engine.setTrackVolume(id, volume);
  engine.setTrackPan(id, pan);
  engine.setTrackMute(id, muted);
  engine.setSolo(soloInstrument);
  renderMixerChannels();
}

function renderMixerChannels() {
  if (!ui.mixerChannelStrips) return;
  ui.mixerChannelStrips.innerHTML = Object.entries(INSTRUMENTS).map(([id, instrument]) => {
    const volume = project.mixer.trackVolumes[id] ?? 0.84;
    const pan = project.mixer.trackPans[id] ?? 0;
    const panLabel = Math.abs(pan) < 0.04 ? "C" : `${Math.round(Math.abs(pan) * 100)}% ${pan < 0 ? "L" : "R"}`;
    const muted = Boolean(project.mixer.trackMuted[id]);
    const soloed = soloInstrument === id;
    const active = selectedInstrument === id;
    return `<div class="mixer-channel-row${active ? " is-active" : ""}${muted ? " is-muted" : ""}" data-mixer-channel="${id}">
      <button type="button" class="mixer-channel-select" data-mixer-track-select="${id}" aria-pressed="${active}">${instrument.short}</button>
      <input type="range" min="0" max="1" step="0.01" value="${volume}" data-mixer-track-volume="${id}" aria-label="Volume ${instrument.short}" title="Volume ${instrument.short}" />
      <output data-channel-volume-value>${Math.round(volume * 100)}%</output>
      <button type="button" class="mixer-channel-toggle mute-button${muted ? " active" : ""}" data-mixer-track-mute="${id}" aria-pressed="${muted}" aria-label="${muted ? "Réactiver" : "Couper"} ${instrument.short}" title="Mute">M</button>
      <button type="button" class="mixer-channel-toggle solo-button${soloed ? " active" : ""}" data-mixer-track-solo="${id}" aria-pressed="${soloed}" aria-label="${soloed ? "Désactiver le solo de" : "Écouter seulement"} ${instrument.short}" title="Solo">S</button>
      <span class="mixer-channel-pan-label">PAN</span><label class="mixer-channel-pan"><span>L</span><input type="range" min="-1" max="1" step="0.01" value="${pan}" data-mixer-track-pan="${id}" aria-label="Panoramique ${instrument.short}" /><span>R</span><output>${panLabel}</output></label>
    </div>`;
  }).join("");
}

function setRangeFill(input, color = "#e59a65") {
  const min = Number(input.min) || 0;
  const max = Number(input.max) || 100;
  const value = Number(input.value);
  const percent = ((value - min) / (max - min)) * 100;
  input.style.setProperty("--range-progress", `${percent}%`);
  input.style.background = `linear-gradient(90deg,${color} ${percent}%,#45464d ${percent}%)`;
}

function updateEffectLabels() {
  const db = project.fx.master > 0 ? 20 * Math.log10(project.fx.master) : -Infinity;
  ui.masterValue.textContent = Number.isFinite(db) ? `${db < 0 ? "−" : ""}${Math.abs(db).toFixed(1)} dB` : "−∞ dB";
  ui.filterValue.textContent = project.fx.filter >= 1000 ? `${(project.fx.filter / 1000).toFixed(1)} kHz` : `${Math.round(project.fx.filter)} Hz`;
  ui.delayValue.textContent = `${Math.round(project.fx.delay / 0.65 * 100)}%`;
  const delayBeat = 60 / project.tempo;
  const delaySeconds = project.fx.delaySync === "free" ? project.fx.delayTime
    : project.fx.delaySync === "quarter" ? delayBeat
      : project.fx.delaySync === "dotted-eighth" ? delayBeat * 0.75
        : project.fx.delaySync === "sixteenth" ? delayBeat * 0.25 : delayBeat * 0.5;
  project.fx.delayTime = Math.min(1.4, Math.max(0.05, delaySeconds));
  ui.delayFree.value = String(project.fx.delayTime);
  ui.delaySync.closest(".effect-card")?.classList.toggle("delay-free", project.fx.delaySync === "free");
  ui.delayTimeValue.textContent = project.fx.delaySync === "free"
    ? `${Math.round(project.fx.delayTime * 1000)} ms libre`
    : `${({ quarter: "1/4", eighth: "1/8", "dotted-eighth": "3/16", sixteenth: "1/16" })[project.fx.delaySync]} · ${Math.round(project.fx.delayTime * 1000)} ms`;
  ui.reverbValue.textContent = `${Math.round(project.fx.reverb / 0.7 * 100)}%`;
  setRangeFill(ui.masterSlider, "#819673");
  setRangeFill(ui.filterSlider);
  setRangeFill(ui.delaySlider);
  setRangeFill(ui.reverbSlider);
}

function applyProjectFx() {
  const beat = 60 / project.tempo;
  const delayTime = project.fx.delaySync === "free" ? project.fx.delayTime
    : project.fx.delaySync === "quarter" ? beat
      : project.fx.delaySync === "dotted-eighth" ? beat * 0.75
        : project.fx.delaySync === "sixteenth" ? beat * 0.25 : beat * 0.5;
  engine.setFx({ ...project.fx, delayTime: Math.min(1.4, Math.max(0.05, delayTime)) }, project.fxEnabled);
}

async function ensureAudio() {
  try {
    await engine.start();
    if (!engine.sampleBanks.has(selectedInstrument)) {
      engine.preloadInstrument(selectedInstrument).catch(() => {});
    }
    if (!audioReady) {
      audioReady = true;
      applyProjectFx();
      Object.keys(INSTRUMENTS).forEach((id) => {
        engine.setTrackVolume(id, project.mixer.trackVolumes[id]);
        engine.setTrackPan(id, project.mixer.trackPans[id]);
        engine.setTrackMute(id, project.mixer.trackMuted[id]);
      });
      engine.setSolo(soloInstrument);
      ui.gate.classList.add("hidden");
      setStatus("Moteur audio actif · joue librement.");
    }
  } catch (error) {
    audioReady = false;
    ui.gate.classList.remove("hidden");
    setStatus("L’audio attend un toucher pour reprendre.");
    showToast(error.message || "Impossible d'activer l'audio.");
    return false;
  }
  return true;
}

function frequencyText(note) {
  const frequency = 440 * 2 ** ((note - 69) / 12);
  return `${frequency < 1000 ? frequency.toFixed(1) : (frequency / 1000).toFixed(2) + " k"} Hz`;
}

function recordPosition() {
  if (!isPlaying || !engine.context) return { bar: selectedBar, step: currentStep % 16 };
  const stepDuration = 60 / project.tempo / 4;
  const elapsed = Math.max(0, engine.context.currentTime - playbackStartTime);
  const totalSteps = project.arrangement.barCount * 16;
  const songStep = (transportStartStep + Math.floor(elapsed / stepDuration)) % totalSteps;
  return { bar: Math.floor(songStep / 16), step: songStep % 16 };
}

function addRecordedNotes(notes, instrument, position = null) {
  if (!isRecording || instrument === "drums") return;
  let { bar, step } = position || recordPosition();
  const grid = project.production.quantize;
  step = Math.round(step / grid) * grid;
  if (step >= 16) { step = 0; bar = (bar + 1) % project.patterns.length; }
  const pattern = project.patterns[bar];
  let changed = false;
  notes.forEach((rawNote) => {
    const note = snapRecordedNote(rawNote);
    const existing = pattern.notes.some((event) => event.step === step && event.note === note && event.instrument === instrument);
    if (!existing) {
      pattern.notes.push({ step, note, velocity: 0.76, duration: 2, instrument });
      changed = true;
    }
  });
  if (!changed) return;
  project.arrangement.clips[instrument][bar] = true;
  recordMissionActivity("arrangement");
  syncLegacyPatternAliases();
  renderSequencer();
  renderArrangement();
  markChanged();
}

function snapRecordedNote(note) {
  if (!project.production.snapToScale || project.production.scale === "chromatic") return note;
  const allowed = new Set((SCALE_INTERVALS[project.production.scale] || SCALE_INTERVALS.major).map((interval) => (interval + project.production.root) % 12));
  for (let distance = 1; distance <= 6; distance += 1) {
    const lower = note - distance;
    const upper = note + distance;
    if (allowed.has(((lower % 12) + 12) % 12)) return lower;
    if (allowed.has(upper % 12)) return upper;
  }
  return note;
}

function addRecordedNote(note, instrument) {
  addRecordedNotes([note], instrument);
}

async function playNote(note, sourceId, instrument = selectedInstrument, isStillPressed = () => true) {
  if (instrument === "drums") return;
  if (!await ensureAudio()) return;
  if (!isStillPressed()) return;
  const voiceId = `${sourceId}:${note}`;
  engine.noteOn(voiceId, note, instrument, 0.76);
  lastPlayedNote = note;
  $(".playing-indicator").classList.add("active");
  ui.readout.textContent = `${formatNote(note)}  ·  ${frequencyText(note)}`;
  addRecordedNote(note, instrument);
  recordMissionActivity("note", { instrument });
  return voiceId;
}

async function playChord(chord) {
  if (!chord || !chordsForInstrument(selectedInstrument).length || !await ensureAudio()) return;
  const transpose = INSTRUMENTS[selectedInstrument].surface === "keys" ? (currentOctave - 4) * 12 : 0;
  const notes = chord.notes.map((note) => note + transpose);
  const startTime = engine.context.currentTime + 0.006;
  const duration = Math.min(0.9, 60 / project.tempo * 0.95);
  const recordAt = isRecording ? recordPosition() : null;
  notes.forEach((note, index) => {
    engine.triggerNote(note, selectedInstrument, 0.68, duration, startTime + index * 0.012);
    ui.keyboard.querySelectorAll(`[data-note="${note}"]`).forEach((key) => key.classList.add("chord-flash"));
  });
  recordMissionActivity("note", { instrument: selectedInstrument, count: notes.length });
  addRecordedNotes(notes, selectedInstrument, recordAt);
  lastPlayedNote = notes[0];
  ui.readout.textContent = `${chord.name}  ·  ${notes.map(formatNote).join(" · ")}`;
  $(".playing-indicator").classList.add("active");
  window.setTimeout(() => {
    ui.keyboard.querySelectorAll(".chord-flash").forEach((key) => key.classList.remove("chord-flash"));
    if (!playingKeys.size) $(".playing-indicator").classList.remove("active");
  }, 420);
}

function releaseNote(voiceId) {
  if (voiceId) {
    engine.noteOff(voiceId);
    playingKeys.delete(voiceId);
  }
  if (!playingKeys.size) $(".playing-indicator").classList.remove("active");
}

function releasePointerVoice(pointerId) {
  const press = pointerVoices.get(pointerId);
  if (!press) return;
  press.released = true;
  pointerVoices.delete(pointerId);
  if (press.voiceId) releaseNote(press.voiceId);
  else playingKeys.delete(press.token);
  const sameKeyStillHeld = Array.from(pointerVoices.values()).some((other) => other.key === press.key);
  if (!sameKeyStillHeld) press.key.classList.remove("is-active");
  if (!playingKeys.size) $(".playing-indicator").classList.remove("active");
}

function releaseAllHeldNotes() {
  Array.from(pointerVoices.keys()).forEach(releasePointerVoice);
  engine.releaseAll();
  keyboardVoices.clear();
  playingKeys.clear();
  ui.keyboard.querySelectorAll(".is-active").forEach((key) => key.classList.remove("is-active"));
  ui.drumPanel.querySelectorAll(".is-active").forEach((pad) => pad.classList.remove("is-active"));
  $(".playing-indicator").classList.remove("active");
}

async function playDrum(type, shouldRecord = true) {
  if (!await ensureAudio()) return;
  const pad = $(`[data-drum="${type}"]`);
  pad?.classList.add("is-active");
  window.setTimeout(() => pad?.classList.remove("is-active"), 110);
  engine.triggerDrum(type, 0.84);
  ui.readout.textContent = `${type === "openhat" ? "Open hat" : type.charAt(0).toUpperCase() + type.slice(1)} · joué`;
  recordMissionActivity("note", { instrument: "drums" });
  $(".playing-indicator").classList.add("active");
  window.setTimeout(() => $(".playing-indicator").classList.remove("active"), 140);
  if (shouldRecord && isRecording) {
    const { bar, step } = recordPosition();
    project.patterns[bar].drums[type][step] = true;
    project.arrangement.clips.drums[bar] = true;
    syncLegacyPatternAliases();
    renderSequencer();
    renderArrangement();
    markChanged();
  }
}

function scheduleStep(step, time, run) {
  const bar = Math.floor(step / 16);
  const patternStep = step % 16;
  const pattern = project.patterns[bar];
  if (project.arrangement.clips.drums[bar]) {
    DRUMS.forEach(({ id }) => {
      if (pattern.drums[id][patternStep]) engine.triggerDrum(id, 0.82, time);
    });
  }
  pattern.notes.forEach((note) => {
    if (note.step !== patternStep || !project.arrangement.clips[note.instrument][bar]) return;
    const stepDuration = 60 / project.tempo / 4;
    engine.triggerNote(note.note, note.instrument, note.velocity, Math.max(0.06, note.duration * stepDuration * 0.82), time);
  });
  if (project.metronome && patternStep % 4 === 0) engine.click(patternStep === 0, time);
  const delay = Math.max(0, (time - engine.context.currentTime) * 1000);
  window.setTimeout(() => {
    if (isPlaying && run === transportRun) setPlayhead(step);
  }, delay);
}

function setPlayhead(step) {
  if (renderedStep === step) return;
  renderedStep = step;
  currentStep = step;
  const patternStep = step % 16;
  const bar = Math.floor(step / 16);
  $$(".step-cell").forEach((cell) => cell.classList.toggle("playhead", Number(cell.dataset.step) === patternStep));
  $$(".arrangement-clip").forEach((clip) => clip.classList.toggle("playing", Number(clip.dataset.bar) === bar));
  ui.barPosition.textContent = String(bar + 1).padStart(2, "0");
  ui.barTotal.textContent = String(project.arrangement.barCount).padStart(2, "0");
  ui.beatPosition.textContent = `· ${Math.floor(patternStep / 4) + 1}.${(patternStep % 4) + 1}`;
}

function startTransport(fromStep = pausedStep) {
  if (!engine.context) return;
  window.clearInterval(schedulerId);
  transportRun += 1;
  const run = transportRun;
  const totalSteps = project.arrangement.barCount * 16;
  transportStartStep = ((fromStep % totalSteps) + totalSteps) % totalSteps;
  pausedStep = transportStartStep;
  isPlaying = true;
  currentStep = transportStartStep;
  scheduledStep = transportStartStep;
  renderedStep = -1;
  playbackStartTime = engine.context.currentTime + 0.055;
  nextStepTime = playbackStartTime;
  ui.play.classList.add("is-playing");
  ui.play.setAttribute("aria-label", "Mettre en pause · Espace");
  ui.play.title = "Mettre en pause · Espace";
  setPlayhead(transportStartStep);
  setStatus(isRecording ? "Enregistrement en cours · joue au clavier ou sur les pads." : `Lecture en cours · morceau de ${project.arrangement.barCount} mesures.`);
  const scheduleAhead = () => {
    if (!isPlaying || !engine.context || run !== transportRun) return;
    const horizon = engine.context.currentTime + 0.12;
    while (nextStepTime < horizon) {
      const stepDuration = 60 / project.tempo / 4;
      const swingOffset = scheduledStep % 4 === 2 ? stepDuration * 0.6 * project.production.swing : 0;
      scheduleStep(scheduledStep, nextStepTime + swingOffset, run);
      scheduledStep = (scheduledStep + 1) % (project.arrangement.barCount * 16);
      nextStepTime += 60 / project.tempo / 4;
    }
  };
  scheduleAhead();
  schedulerId = window.setInterval(scheduleAhead, 25);
  const drawPosition = () => {
    if (!isPlaying || !engine.context) return;
    if (engine.context.currentTime >= playbackStartTime) {
      const stepDuration = 60 / project.tempo / 4;
      const elapsed = engine.context.currentTime - playbackStartTime;
      const step = (transportStartStep + Math.floor(elapsed / stepDuration)) % (project.arrangement.barCount * 16);
      setPlayhead(step);
    }
    visualFrame = window.requestAnimationFrame(drawPosition);
  };
  visualFrame = window.requestAnimationFrame(drawPosition);
}

function stopTransport() {
  isPlaying = false;
  transportRun += 1;
  isRecording = false;
  currentStep = 0;
  transportStartStep = 0;
  pausedStep = 0;
  window.clearInterval(schedulerId);
  window.cancelAnimationFrame(visualFrame);
  $$(".step-cell").forEach((cell) => cell.classList.remove("playhead"));
  $$(".arrangement-clip").forEach((clip) => clip.classList.remove("playing"));
  ui.play.classList.remove("is-playing");
  ui.play.setAttribute("aria-label", "Lire");
  ui.play.title = "Lire la boucle · Espace";
  ui.record.classList.remove("active");
  ui.record.setAttribute("aria-pressed", "false");
  ui.barPosition.textContent = "01";
  ui.barTotal.textContent = String(project.arrangement.barCount).padStart(2, "0");
  ui.beatPosition.textContent = "· 1.1";
  renderedStep = -1;
  setStatus("Lecture arrêtée.");
  releaseAllHeldNotes();
}

async function togglePlay() {
  if (!await ensureAudio()) return;
  if (isPlaying) {
    const stepDuration = 60 / project.tempo / 4;
    const elapsed = Math.max(0, engine.context.currentTime - playbackStartTime);
    pausedStep = (transportStartStep + Math.floor(elapsed / stepDuration)) % (project.arrangement.barCount * 16);
    isPlaying = false;
    isRecording = false;
    transportRun += 1;
    window.clearInterval(schedulerId);
    window.cancelAnimationFrame(visualFrame);
    ui.play.classList.remove("is-playing");
    ui.play.setAttribute("aria-label", "Lire");
    ui.play.title = "Reprendre · Espace";
    ui.record.classList.remove("active");
    ui.record.setAttribute("aria-pressed", "false");
    $$(".step-cell").forEach((cell) => cell.classList.remove("playhead"));
    $$(".arrangement-clip").forEach((clip) => clip.classList.remove("playing"));
    releaseAllHeldNotes();
    renderedStep = -1;
    setPlayhead(pausedStep);
    setStatus("Lecture en pause.");
  } else {
    startTransport(pausedStep);
  }
}

async function toggleRecord() {
  if (!await ensureAudio()) return;
  isRecording = !isRecording;
  ui.record.classList.toggle("active", isRecording);
  ui.record.setAttribute("aria-pressed", String(isRecording));
  if (isRecording && !isPlaying) startTransport(pausedStep);
  setStatus(isRecording ? "Enregistrement en cours · joue au clavier ou sur les pads." : "Enregistrement terminé · ta performance est dans la boucle.");
}

function toggleInstrument(id) {
  if (!INSTRUMENTS[id]) return;
  releaseAllHeldNotes();
  selectedInstrument = id;
  currentOctave = id === "bass" ? 2 : 4;
  project.instrument = id;
  if (audioReady) engine.preloadInstrument(id).catch(() => showToast(`Le son de ${INSTRUMENTS[id].short} sera synthétisé si la banque locale ne peut pas se charger.`));
  $$(".instrument-item").forEach((button) => {
    const active = button.dataset.instrument === id;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  renderInstrument();
  renderKeyboard();
  renderSequencer();
  syncMixerUI();
  markChanged();
}

function toggleStep(row, step) {
  const pattern = project.patterns[selectedBar];
  if (row === "melody") {
    const matches = pattern.notes.filter((note) => note.step === step && note.instrument === selectedInstrument);
    if (matches.length) pattern.notes = pattern.notes.filter((note) => !(note.step === step && note.instrument === selectedInstrument));
    else pattern.notes.push({ step, note: lastPlayedNote, velocity: 0.72, duration: 2, instrument: selectedInstrument });
    if (!matches.length) project.arrangement.clips[selectedInstrument][selectedBar] = true;
  } else {
    pattern.drums[row][step] = !pattern.drums[row][step];
    if (pattern.drums[row][step]) {
      project.arrangement.clips.drums[selectedBar] = true;
      if (audioReady) engine.triggerDrum(row, 0.72);
    }
  }
  syncLegacyPatternAliases();
  renderSequencer();
  renderArrangement();
  markChanged();
}

function clearPattern() {
  project.patterns[selectedBar] = createEmptyPattern();
  syncLegacyPatternAliases();
  renderSequencer();
  markChanged();
  setStatus(`Mesure ${selectedBar + 1} effacée · ajoute tes premières notes.`);
  showToast(`La mesure ${selectedBar + 1} a été effacée.`);
}

function restoreStarterGroove() {
  const fresh = createDefaultProject();
  project.patterns = fresh.patterns;
  syncLegacyPatternAliases();
  project.arrangement = fresh.arrangement;
  selectedBar = 0;
  renderSequencer();
  renderArrangement();
  markChanged();
  showToast("Groove de départ restauré.");
}

function toggleArrangementClip(track, bar) {
  selectedBar = bar;
  project.arrangement.clips[track][bar] = !project.arrangement.clips[track][bar];
  recordMissionActivity("arrangement");
  renderArrangement();
  renderSequencer();
  markChanged();
}

function selectArrangementBar(bar) {
  if (bar < 0 || bar >= project.arrangement.barCount || bar === selectedBar) return;
  selectedBar = bar;
  renderArrangement();
  renderSequencer();
  setStatus(`Édition de la mesure ${bar + 1} · les notes et les pas s'appliquent à cette mesure.`);
}

function addArrangementBar() {
  if (project.arrangement.barCount >= 16) return;
  project.arrangement.barCount += 1;
  Object.keys(INSTRUMENTS).forEach((id) => project.arrangement.clips[id].push(false));
  project.patterns.push(createEmptyPattern());
  selectedBar = project.arrangement.barCount - 1;
  renderArrangement();
  renderSequencer();
  markChanged();
}

function removeArrangementBar() {
  if (project.arrangement.barCount <= 1) return;
  project.arrangement.barCount -= 1;
  Object.keys(INSTRUMENTS).forEach((id) => project.arrangement.clips[id].pop());
  project.patterns.pop();
  selectedBar = Math.min(selectedBar, project.arrangement.barCount - 1);
  syncLegacyPatternAliases();
  scheduledStep %= project.arrangement.barCount * 16;
  renderArrangement();
  renderSequencer();
  markChanged();
}

function encodeProject(projectToShare) {
  const bytes = new TextEncoder().encode(JSON.stringify(projectToShare));
  let binary = "";
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}

function decodeProject(encoded) {
  const base64 = encoded.replaceAll("-", "+").replaceAll("_", "/");
  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function readSharedProject() {
  const match = window.location.hash.match(/(?:^#|&)project=([^&]+)/);
  if (!match) return null;
  try {
    return normalizeProject(decodeProject(decodeURIComponent(match[1])));
  } catch (error) {
    console.warn("Lien de partage invalide.", error);
    return null;
  }
}

async function shareProject() {
  const url = new URL(window.location.href);
  url.hash = `project=${encodeProject(project)}`;
  try {
    await navigator.clipboard.writeText(url.toString());
    showToast("Lien de partage copié dans le presse-papiers.");
    setStatus("Lien prêt · toute personne avec le lien retrouvera cette boucle.");
  } catch {
    window.prompt("Copie ce lien pour partager ton projet :", url.toString());
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeFilename(name) {
  return (name || "sonora-session").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "sonora-session";
}

async function exportAudio(format = "wav") {
  const isMp3 = format === "mp3";
  const button = $(isMp3 ? "#export-mp3-button" : "#export-button");
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = `<span>${isMp3 ? "Encodage MP3…" : "Rendu WAV…"}</span>`;
  setStatus(`Préparation du fichier ${isMp3 ? "MP3" : "WAV"}…`);
  try {
    const blob = isMp3
      ? await encodeAudioBufferMp3(await renderProjectAudio(project), 192, (progress) => {
        setStatus(`Encodage MP3 · ${Math.round(progress * 100)}%`);
      })
      : await renderProjectWav(project);
    const extension = isMp3 ? "mp3" : "wav";
    downloadBlob(blob, `${safeFilename(project.name)}.${extension}`);
    recordMissionActivity("export");
    setStatus(`Export ${extension.toUpperCase()} prêt · ${project.arrangement.barCount} mesures avec effets.`);
    showToast(`Ton fichier ${extension.toUpperCase()} est prêt.`);
  } catch (error) {
    console.error(error);
    showToast(error.message || "L'export n'a pas abouti.");
    setStatus("Export audio indisponible.");
  } finally {
    button.disabled = false;
    button.innerHTML = original;
  }
}

function exportWav() {
  return exportAudio("wav");
}

function exportMp3() {
  return exportAudio("mp3");
}

function bindPianoPointerEvents() {
  ui.keyboard.addEventListener("pointerdown", async (event) => {
    const key = event.target.closest("[data-note]");
    if (!key) return;
    event.preventDefault();
    if (pointerVoices.has(event.pointerId)) releasePointerVoice(event.pointerId);
    key.setPointerCapture?.(event.pointerId);
    key.classList.add("is-active");
    const press = {
      key,
      token: `pointer:${event.pointerId}`,
      released: false,
      voiceId: null,
    };
    pointerVoices.set(event.pointerId, press);
    playingKeys.add(press.token);
    try {
      const voiceId = await playNote(Number(key.dataset.note), `pointer-${event.pointerId}`, selectedInstrument, () => !press.released && pointerVoices.get(event.pointerId) === press);
      if (!voiceId) {
        if (pointerVoices.get(event.pointerId) === press) releasePointerVoice(event.pointerId);
        return;
      }
      press.voiceId = voiceId;
      if (press.released || pointerVoices.get(event.pointerId) !== press) engine.noteOff(voiceId);
      else {
        playingKeys.delete(press.token);
        playingKeys.add(voiceId);
      }
    } catch (error) {
      releasePointerVoice(event.pointerId);
      showToast(error.message || "La note n’a pas pu être jouée.");
    }
  });
  window.addEventListener("pointerup", (event) => releasePointerVoice(event.pointerId));
  window.addEventListener("pointercancel", (event) => releasePointerVoice(event.pointerId));
  window.addEventListener("blur", releaseAllHeldNotes);
}

function ignoreKeyboardTarget(target) {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName));
}

function bindKeyboardShortcuts() {
  window.addEventListener("keydown", async (event) => {
    const key = event.key.toLowerCase();
    if (ui.appShell.dataset.view === "games") {
      if (event.repeat || !activeMiniGame) return;
      if (activeMiniGame.mode === "chordRush" && /^[1-7]$/.test(key)) {
        event.preventDefault();
        const chord = chordsForInstrument(activeMiniGame.song.instrument)[Number(key) - 1];
        if (chord) handleMiniGameInput({ chordId: chord.id });
      } else if (activeMiniGame.song.instrument === "drums" && drumKeyMap[key]) {
        event.preventDefault();
        handleMiniGameInput({ pad: drumKeyMap[key] });
      } else if (activeMiniGame.song.instrument !== "drums" && key in keyMap) {
        event.preventDefault();
        handleMiniGameInput({ note: 60 + keyMap[key] });
      }
      return;
    }
    if (key === " " && !event.repeat && !ignoreKeyboardTarget(event.target)) {
      event.preventDefault();
      togglePlay();
      return;
    }
    if (event.repeat || ignoreKeyboardTarget(event.target)) return;
    if (keyboardEnabled && selectedInstrument !== "drums" && chordKeyMap[key]) {
      event.preventDefault();
      playChord(chordsForInstrument(selectedInstrument).find((chord) => chord.id === chordKeyMap[key]));
      return;
    }
    if (selectedInstrument === "drums" && drumKeyMap[key]) {
      event.preventDefault();
      playingKeys.add(`drum:${key}`);
      await playDrum(drumKeyMap[key]);
      return;
    }
    if (!keyboardEnabled || !(key in keyMap) || selectedInstrument === "drums") return;
    event.preventDefault();
    const instrument = selectedInstrument;
    const note = (currentOctave + 1) * 12 + keyMap[key];
    const keyToken = `computer-key:${key}`;
    const pianoKey = ui.keyboard.querySelector(`[data-key="${key}"]`);
    pianoKey?.classList.add("is-active");
    playingKeys.add(keyToken);
    const voiceId = await playNote(note, `computer-${key}`, instrument, () => playingKeys.has(keyToken));
    if (!voiceId) return;
    if (playingKeys.has(keyToken)) {
      playingKeys.delete(keyToken);
      playingKeys.add(voiceId);
      keyboardVoices.set(key, voiceId);
    } else {
      engine.noteOff(voiceId);
    }
  });
  window.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    if (key in keyMap) {
      playingKeys.delete(`computer-key:${key}`);
      const voiceId = keyboardVoices.get(key);
      if (voiceId) engine.noteOff(voiceId);
      if (voiceId) playingKeys.delete(voiceId);
      keyboardVoices.delete(key);
      if (!playingKeys.size) $(".playing-indicator").classList.remove("active");
      ui.keyboard.querySelector(`[data-key="${key}"]`)?.classList.remove("is-active");
    }
    if (key in drumKeyMap) playingKeys.delete(`drum:${key}`);
  });
}

function miniGameCover(song) {
  const instrumentArt = song.instrument === "piano"
    ? `<g transform="translate(26 72) rotate(-8 134 54)" stroke="${song.accent}" stroke-width="2" fill="none"><rect x="0" y="0" width="230" height="104" rx="8"/><path d="M28 0v104m28-104v104m28-104v104m28-104v104m28-104v104m28-104v104m28-104v104" opacity=".8"/><path d="M43 0v59m28-59v59m56-59v59m28-59v59m28-59v59" stroke="${song.secondary}" stroke-width="9" opacity=".8"/></g>`
    : song.instrument === "guitar"
      ? `<g transform="translate(140 104) rotate(25)" stroke="${song.accent}" fill="none"><path d="M0-102v68m0 43v90" stroke-width="24" stroke-linecap="round"/><path d="M-34-10c-34-23-56 13-38 39 15 22 45 16 53 5 9 10 39 15 54-7 18-27-5-61-39-38" stroke-width="4"/><circle cy="12" r="10" stroke="${song.secondary}" stroke-width="3"/><path d="M-9-85h18m-18 17h18m-18 17h18m-18 17h18m-18 60h18m-18 17h18m-18 17h18m-18 17h18" stroke-width="2" opacity=".8"/></g>`
      : song.instrument === "ukulele"
        ? `<g transform="translate(151 112) rotate(28)" fill="none" stroke="${song.accent}" stroke-width="3"><path d="M0-92v43m0 27v77" stroke-width="17" stroke-linecap="round"/><path d="M-26-26c-28-20-45 8-31 31 12 19 34 17 42 8 8 9 30 11 42-7 14-22-3-52-30-32"/><circle cy="-2" r="8" stroke="${song.secondary}"/><path d="M-7-78h14m-14 14h14m-14 14h14m-18 38v48m7-55v55m7-55v55m7-48v48" stroke-width="1.3"/><circle cy="-2" r="19" stroke="${song.secondary}" stroke-opacity=".6"/></g>`
        : song.instrument === "accordion"
          ? `<g transform="translate(160 109) rotate(-7)" fill="none" stroke="${song.accent}" stroke-width="3"><path d="M-91-55h39v112h-39zM52-55h39v112h-39z"/><path d="M-52-48l12-10h80l12 10v96l-12 10h-80l-12-10z" stroke="${song.secondary}"/><path d="M-38-48v96m14-96v96m14-96v96m14-96v96" opacity=".75"/><path d="M-82-35v70m-7-63h23m-23 13h23m-23 13h23m-23 13h23m-23 13h23" stroke-width="2"/><circle cx="70" cy="-34" r="3"/><circle cx="82" cy="-34" r="3"/><circle cx="70" cy="-18" r="3"/><circle cx="82" cy="-18" r="3"/><circle cx="70" cy="-2" r="3"/><circle cx="82" cy="-2" r="3"/><circle cx="70" cy="14" r="3"/><circle cx="82" cy="14" r="3"/><circle cx="70" cy="30" r="3"/><circle cx="82" cy="30" r="3"/></g>`
          : `<g fill="none" stroke="${song.accent}" stroke-width="3"><ellipse cx="94" cy="112" rx="48" ry="22"/><path d="M46 112v48c0 12 96 12 96 0v-48m-87 2v46m78-46v46"/><ellipse cx="208" cy="91" rx="36" ry="15"/><path d="M172 91v32c0 10 72 10 72 0V91" stroke="${song.secondary}"/><path d="M37 48h72m-36-17v77M173 34h70m-35-16v74" stroke="${song.secondary}" opacity=".9"/><ellipse cx="73" cy="48" rx="38" ry="8" stroke="${song.secondary}"/><ellipse cx="208" cy="34" rx="36" ry="8" stroke="${song.secondary}"/><path d="m94 113 20-34m-37 34 8-38" stroke="${song.secondary}" opacity=".7"/></g>`;
  return `<svg viewBox="0 0 320 210" role="img" aria-label="Illustration originale de ${song.title}"><defs><linearGradient id="cover-${song.id}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${song.accent}" stop-opacity=".32"/><stop offset="1" stop-color="${song.secondary}" stop-opacity=".08"/></linearGradient><radialGradient id="glow-${song.id}"><stop stop-color="${song.accent}" stop-opacity=".55"/><stop offset="1" stop-color="${song.accent}" stop-opacity="0"/></radialGradient></defs><rect width="320" height="210" fill="#15171b"/><rect width="320" height="210" fill="url(#cover-${song.id})"/><circle cx="246" cy="45" r="104" fill="url(#glow-${song.id})"/><circle cx="56" cy="168" r="74" fill="url(#glow-${song.id})" opacity=".5"/><path d="M0 178c68-45 116-17 176-45s90-50 144-39" stroke="${song.secondary}" stroke-opacity=".48" fill="none"/><path d="M0 190c68-45 116-17 176-45s90-50 144-39" stroke="${song.accent}" stroke-opacity=".55" fill="none"/>${instrumentArt}<text x="19" y="27" fill="#f4eee8" font-family="DM Mono,monospace" font-size="8" letter-spacing="2.3">SONORA  /  PLAY SESSION</text><text x="292" y="194" fill="#f4eee8" fill-opacity=".55" font-family="DM Mono,monospace" font-size="7" text-anchor="end">ORIGINAL Nº 0${GAME_SONGS.indexOf(song)+1}</text></svg>`;
}

function modeDifficultyExplanation(mode, difficulty) {
  const settings = GAME_DIFFICULTIES[difficulty];
  const tempo = settings.tempoLabel === "Tempo normal" ? "Tempo normal" : `Tempo ${settings.tempoLabel.toLowerCase()}`;
  const timing = `±${settings.timingMs} ms`;
  const sequenceLength = settings.memoryNotes === "all" ? "Phrase complète" : `${settings.memoryNotes} notes`;
  if (mode === "memory") return `${sequenceLength} à retenir · écoute ${tempo.toLowerCase()}.`;
  if (mode === "grooveMirror") return `${sequenceLength} · ${tempo.toLowerCase()} · ${timing}.`;
  if (mode === "fallingDuel") return `${tempo} · ${timing} · bot ${settings.botAccuracy} %.`;
  if (mode === "trapNotes") return `${tempo} · ${timing} · 5 vies.`;
  if (mode === "chordRush") return `${tempo} · ${timing} · 7 accords.`;
  if (mode === "melodyGap") return `${tempo} · ${timing} · 1 note sur 2.`;
  return `${tempo} · fenêtre ${timing}.`;
}

function gameModeArtwork(mode, guide, number) {
  return `<div class="game-mode-cover" data-mode-cover="${mode}" style="--mode-accent:${guide.accent};--mode-secondary:${guide.secondary}">
    <div class="game-mode-screen">
    <svg viewBox="0 0 260 190" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="mode-bg-${mode}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${guide.accent}" stop-opacity=".22"/><stop offset="1" stop-color="${guide.secondary}" stop-opacity=".06"/></linearGradient>
        <radialGradient id="mode-glow-${mode}"><stop stop-color="${guide.accent}" stop-opacity=".42"/><stop offset="1" stop-color="${guide.accent}" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="260" height="190" fill="#15171b"/><rect width="260" height="190" fill="url(#mode-bg-${mode})"/>
      <circle cx="206" cy="44" r="86" fill="url(#mode-glow-${mode})"/><circle cx="38" cy="163" r="64" fill="url(#mode-glow-${mode})" opacity=".55"/>
      <g fill="none" stroke="${guide.accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${GAME_MODE_ART[guide.art]}</g>
      <path d="M0 168c55-24 90 8 142-18s82-38 118-24" fill="none" stroke="${guide.secondary}" stroke-opacity=".38"/>
      <text x="18" y="23" fill="#f4eee8" font-family="DM Mono,monospace" font-size="8" letter-spacing="2">SONORA · PLAY</text>
      <text x="241" y="174" fill="#f4eee8" fill-opacity=".58" font-family="DM Mono,monospace" font-size="8" text-anchor="end">MODE 0${number} / 07</text>
    </svg>
    </div>
    <div class="game-mode-screen-status" aria-hidden="true"><span><i></i> PRÊT À JOUER</span><b>${guide.eyebrow}</b></div>
  </div>`;
}

function renderGameModeCards() {
  const flippedMode = ui.gameModePicker.querySelector(".game-mode-card.is-flipped")?.dataset.modeCard;
  const modes = Object.entries(GAME_MODES);
  ui.gameModePicker.innerHTML = modes.map(([mode, metadata], index) => {
    const guide = GAME_MODE_GUIDES[mode];
    const selected = mode === selectedGameMode;
    const flipped = mode === flippedMode;
    const cardState = `${selected ? " is-selected" : ""}${flipped ? " is-flipped" : ""}`;
    const levelRows = Object.entries(GAME_DIFFICULTIES).map(([difficulty, settings]) => `
      <div class="mode-difficulty-row${difficulty === selectedGameDifficulty ? " is-current" : ""}" data-mode-difficulty="${difficulty}">
        <span class="mode-difficulty-name">${settings.label}</span>
        <span class="mode-difficulty-copy">${modeDifficultyExplanation(mode, difficulty)}</span>
      </div>`).join("");
    return `<article class="game-mode-card${cardState}" data-mode-card="${mode}" style="--mode-accent:${guide.accent};--mode-secondary:${guide.secondary}" role="listitem" aria-labelledby="mode-title-${mode}">
      <div class="game-mode-card-flipper">
        <div class="game-mode-face game-mode-front" ${flipped ? "inert" : ""}>
          ${gameModeArtwork(mode, guide, index + 1)}
          <div class="game-mode-front-copy"><span class="game-mode-eyebrow">${guide.eyebrow} · MODE 0${index + 1}</span><h3 id="mode-title-${mode}">${metadata.label}</h3><p>${guide.subtitle}</p></div>
          <div class="game-mode-front-actions">
            <button type="button" class="mode-flip-button" data-flip-game-mode aria-expanded="${flipped}" aria-label="Découvrir les règles de ${metadata.label}">Voir les règles <span aria-hidden="true">↗</span></button>
            <button type="button" class="mode-select-button${selected ? " is-selected" : ""}" data-game-mode="${mode}" aria-pressed="${selected}">${selected ? "Mode choisi" : "Choisir"}</button>
          </div>
        </div>
        <div class="game-mode-face game-mode-back" ${flipped ? "" : "inert"}>
          <div class="game-mode-back-heading"><span class="eyebrow">COMMENT JOUER</span><span class="game-mode-number">0${index + 1} / 07</span></div>
          <h3>${metadata.label}</h3><p class="game-mode-rule">${guide.rule}</p>
          ${mode === "chordRush" ? `<p class="game-mode-compatibility">Accords disponibles au piano, à la guitare, à l’ukulélé et à l’accordéon.</p>` : ""}
          <div class="mode-difficulty-heading"><span>CE QUI CHANGE PAR NIVEAU</span><span>ACTUEL · ${GAME_DIFFICULTIES[selectedGameDifficulty].label.toUpperCase()}</span></div>
          <div class="mode-difficulty-list">${levelRows}</div>
          <div class="game-mode-back-actions">
            <button type="button" class="mode-flip-button mode-return-button" data-flip-game-mode aria-expanded="${flipped}">↶ Revoir la pochette</button>
            <button type="button" class="mode-select-button${selected ? " is-selected" : ""}" data-mode-select="${mode}" aria-pressed="${selected}">${selected ? "Mode choisi" : "Choisir ce mode"}</button>
          </div>
        </div>
      </div>
    </article>`;
  }).join("");
  const current = GAME_MODES[selectedGameMode];
  $("#game-mode-summary").textContent = `${current.label} · ${GAME_DIFFICULTIES[selectedGameDifficulty].label} — ouvre une pochette pour découvrir les règles et les niveaux.`;
}

function renderGameCatalog() {
  renderGameModeCards();
  const songs = GAME_SONGS.filter((song) => song.instrument === selectedGameInstrument
    && (selectedGameMode !== "chordRush" || chordsForInstrument(song.instrument).length > 0));
  $("#game-catalog-count").textContent = `${String(songs.length).padStart(2, "0")} morceaux`;
  if (!songs.length) {
    ui.gameSongGrid.innerHTML = `<div class="game-catalog-empty"><b>Les accords express demandent un instrument harmonique.</b><small>Choisis le piano, la guitare, l’ukulélé ou l’accordéon. La batterie et la basse restent disponibles dans les autres modes.</small></div>`;
    return;
  }
  ui.gameSongGrid.innerHTML = songs.map((song) => {
    const best = readMiniGameBest(song.id, selectedGameDifficulty, selectedGameMode);
    const bestLabel = best ? `${best.score}/100 · rang ${best.rank}` : "à établir";
    return `
    <article class="song-card" data-song-card="${song.id}" style="--game-accent:${song.accent || "#f2a366"};--game-secondary:${song.secondary || "#7ad5d4"}">
      <div class="song-card-flipper">
        <button class="song-card-face song-card-front" type="button" data-flip-card aria-expanded="false" aria-controls="song-card-back-${song.id}" aria-label="Retourner la carte ${song.title}">
          <span class="song-cover">${miniGameCover(song)}</span>
          <span class="song-card-front-meta"><span>${song.style}</span><span>${song.duration}</span></span>
          <span class="song-card-title">${song.title}</span><span class="song-card-summary">${song.description}</span>
          <span class="song-card-flip-hint">↻ Voir le mini-cours</span>
        </button>
        <div class="song-card-face song-card-back" id="song-card-back-${song.id}" inert>
          <span class="song-card-back-top"><span class="eyebrow">LE MINI-COURS</span><span class="song-level">${song.level}</span></span>
          <h3>${song.title}</h3><p>${song.lesson}</p>
          <div class="song-card-facts"><span><b>♪</b> ${song.style}</span><span><b>◷</b> ${song.bpm} BPM</span><span><b>✦</b> jusqu’à 100 pts</span><span class="game-song-record"><b>★</b> record local · ${bestLabel}</span></div>
          <button class="song-card-return" type="button" data-flip-card>↶ Revoir la pochette</button>
        </div>
      </div>
          <button class="song-play-button" type="button" data-play-song="${song.id}">Jouer · ${GAME_MODES[selectedGameMode].label} · ${GAME_DIFFICULTIES[selectedGameDifficulty].label} <span aria-hidden="true">↗</span></button>
    </article>`;
  }).join("");
}

function setActiveView(view) {
  closeAppMenu();
  if (view !== "games" && gameFocusMode) void setGameFocusMode(false);
  const previousView = ui.appShell.dataset.view;
  if (view === "studio" && previousView === "games") {
    stopMiniGame();
    ui.gamePlayPanel.classList.add("hidden");
    ui.gameCatalog.classList.remove("hidden");
  }
  if (view === "games" && previousView !== "games" && !activeMiniGame) {
    ui.gamePlayPanel.classList.add("hidden");
    ui.gameCatalog.classList.remove("hidden");
  }
  if (view === "games" && isPlaying) stopTransport();
  ui.appShell.dataset.view = view;
  ui.studioView.classList.toggle("hidden", view !== "studio");
  ui.gamesView.classList.toggle("hidden", view !== "games");
  $$(".site-nav-button").forEach((button) => {
    const active = button.dataset.view === view;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  if (view === "games") renderGameCatalog();
}

function showGameCatalog() {
  stopMiniGame();
  ui.gamePlayPanel.classList.add("hidden");
  ui.gameCatalog.classList.remove("hidden");
  renderGameCatalog();
}

function makeMiniGameSurface(song, gameMode = selectedGameMode) {
  if (gameMode === "chordRush") {
    const board = document.createElement("div");
    board.className = "game-chord-board";
    board.setAttribute("aria-label", `Accords jouables pour ${INSTRUMENTS[song.instrument].short}`);
    chordsForInstrument(song.instrument).forEach((chord, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "game-chord-button";
      button.dataset.gameChord = chord.id;
      button.innerHTML = `<span>${chord.name.split(" ")[0]}</span><small>${chord.name.split(" ")[1] || ""}</small><kbd>${index + 1}</kbd>`;
      button.setAttribute("aria-label", `Jouer l’accord ${chord.name}`);
      board.append(button);
    });
    return board;
  }
  let surface;
  if (song.instrument === "drums") {
    surface = $("#drum-panel .drum-pad-grid").cloneNode(true);
    surface.classList.add("game-drum-grid");
    surface.setAttribute("aria-label", "Kit de batterie jouable du mini-jeu");
  } else if (INSTRUMENTS[song.instrument].surface === "fretboard") {
    const instrument = INSTRUMENTS[song.instrument];
    const board = document.createElement("div");
    board.className = `guitar-fretboard instrument-fretboard game-guitar-board game-${song.instrument}-board`;
    board.setAttribute("aria-label", `${instrument.short}, ${instrument.tuning.length} cordes et douze frettes`);
    instrument.tuning.forEach((midi, stringIndex) => {
      const row = document.createElement("div");
      row.className = "guitar-string-row";
      const label = document.createElement("span");
      label.className = "guitar-string-label";
      label.textContent = formatNote(midi);
      row.append(label);
      const frets = document.createElement("div");
      frets.className = "guitar-frets";
      for (let fret = 0; fret <= 12; fret += 1) {
        const key = document.createElement("button");
        key.type = "button";
        key.className = `guitar-fret${fret === 0 ? " open" : ""}${[3, 5, 7, 9, 12].includes(fret) ? " marker-fret" : ""}`;
        key.dataset.gameNote = String(midi + fret);
        key.dataset.gameString = String(stringIndex);
        key.dataset.gameFret = String(fret);
        key.setAttribute("aria-label", `${formatNote(midi + fret)}, corde ${stringIndex + 1}, case ${fret}`);
        if (fret === 0) key.innerHTML = "<span>0</span>";
        else if ([3, 5, 7, 9, 12].includes(fret)) key.innerHTML = "<i aria-hidden=\"true\"></i>";
        frets.append(key);
      }
      row.append(frets);
      board.append(row);
    });
    surface = board;
  } else if (INSTRUMENTS[song.instrument].surface === "buttons") {
    const board = document.createElement("div");
    board.className = "accordion-button-board game-accordion-board";
    board.setAttribute("aria-label", "Clavier chromatique à boutons du mini-jeu");
    for (let row = 0; row < 3; row += 1) {
      const line = document.createElement("div");
      line.className = `accordion-button-row row-${row + 1}`;
      for (let column = 0; column < 8; column += 1) {
        const note = 60 + column * 3 + row;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "accordion-note-button game-key";
        button.dataset.gameNote = String(note);
        button.setAttribute("aria-label", `${formatNote(note)}, bouton rangée ${row + 1} colonne ${column + 1}`);
        button.innerHTML = `<span>${formatNote(note)}</span><small>${row + 1}.${column + 1}</small>`;
        line.append(button);
      }
      board.append(line);
    }
    surface = board;
  } else surface = makePianoMiniGameSurface(song);
  if (gameMode !== "fallingDuel") return surface;
  const arena = document.createElement("div");
  arena.className = "falling-duel-stage";
  arena.innerHTML = '<div class="falling-duel-ribbon"><div class="duel-score"><small>TOI</small><b data-duel-player-score>0</b></div><div class="duel-blaster" data-duel-blaster aria-label="Pistolet à eau du joueur"><i></i><b></b><span>✦</span></div><div class="duel-score opponent"><small data-duel-opponent-label>BOT</small><b data-duel-opponent-score>0</b></div></div><div class="falling-note-field" aria-hidden="true"></div>';
  arena.append(surface);
  return arena;
}

/*
 * Piano and button surfaces share the same MIDI interaction contract so the
 * rhythm engine remains independent from the way each instrument is drawn.
 */
function makePianoMiniGameSurface(song) {
  const keyboard = document.createElement("div");
  keyboard.className = "piano-keyboard game-piano-keyboard";
  keyboard.setAttribute("aria-label", "Clavier de piano, une octave jouable");
  const whiteOffsets = [0, 2, 4, 5, 7, 9, 11, 12];
  whiteOffsets.forEach((offset, index) => {
    const note = 60 + offset;
    const key = document.createElement("button");
    key.type = "button";
    key.className = "piano-white-key game-key";
    key.dataset.gameNote = String(note);
    key.setAttribute("aria-label", `${formatNote(note)}${Object.keys(keyMap).find((shortcut) => keyMap[shortcut] === offset) ? `, touche ${Object.keys(keyMap).find((shortcut) => keyMap[shortcut] === offset).toUpperCase()}` : ""}`);
    const shortcut = Object.keys(keyMap).find((name) => keyMap[name] === offset);
    key.innerHTML = `<span class="key-label">${shortcut ? shortcut.toUpperCase() : ""}</span><span class="note-label">${formatNote(note)}</span>`;
    keyboard.append(key);
  });
  [
    { offset: 1, whiteBefore: 1 }, { offset: 3, whiteBefore: 2 }, { offset: 6, whiteBefore: 4 },
    { offset: 8, whiteBefore: 5 }, { offset: 10, whiteBefore: 6 },
  ].forEach(({ offset, whiteBefore }) => {
    const note = 60 + offset;
    const key = document.createElement("button");
    key.type = "button";
    key.className = "piano-black-key game-key";
    key.dataset.gameNote = String(note);
    key.style.left = `${whiteBefore * 12.5 - 4}%`;
    const shortcut = Object.keys(keyMap).find((name) => keyMap[name] === offset);
    key.setAttribute("aria-label", `${formatNote(note)}${shortcut ? `, touche ${shortcut.toUpperCase()}` : ""}`);
    key.innerHTML = `<span class="key-label">${shortcut ? shortcut.toUpperCase() : ""}</span>`;
    keyboard.append(key);
  });
  return keyboard;
}

function stopMiniGame() {
  activeMiniGame?.stop();
  activeMiniGame = null;
  clearMiniGameTarget();
  ui.gameGrade.textContent = "";
  delete ui.gameGrade.dataset.grade;
}

function miniGameEventLabel(song, event) {
  if (song.instrument !== "drums") return formatNote(event.note);
  return DRUMS.find((drum) => drum.id === event.pad)?.label.toLowerCase() || event.pad;
}

function readMiniGameBestScores() {
  try {
    const saved = JSON.parse(window.localStorage.getItem("sonora-mini-game-bests") || "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

function miniGameRecordKey(songId, difficulty = "standard", mode = "rhythm") {
  return `${songId}:${mode}:${difficulty}`;
}

function legacyMiniGameRecordKey(songId, difficulty = "standard") {
  return `${songId}:${difficulty}`;
}

function readMiniGameBest(songId, difficulty = "standard", mode = "rhythm") {
  const scores = readMiniGameBestScores();
  const record = scores[miniGameRecordKey(songId, difficulty, mode)]
    || (mode === "rhythm" ? scores[legacyMiniGameRecordKey(songId, difficulty)] || (difficulty === "standard" ? scores[songId] : null) : null);
  if (!record || !Number.isFinite(Number(record.score))) return null;
  const ranks = ["S", "A", "B", "C"];
  return {
    score: Math.max(0, Math.min(100, Math.round(Number(record.score)))),
    rank: ranks.includes(record.rank) ? record.rank : "C",
  };
}

function saveMiniGameBest(game) {
  const scores = readMiniGameBestScores();
  const candidate = {
    score: Math.round(game.state.score),
    accuracy: game.state.accuracy,
    rank: game.state.rank,
    maxCombo: game.state.maxCombo,
    faults: game.state.faults,
  };
  const recordKey = miniGameRecordKey(game.song.id, game.difficulty, game.mode);
  const previous = scores[recordKey] || (game.mode === "rhythm" ? scores[legacyMiniGameRecordKey(game.song.id, game.difficulty)] || (game.difficulty === "standard" ? scores[game.song.id] : null) : null);
  const previousAccuracy = Number(previous?.accuracy);
  const previousFaults = Number.isFinite(Number(previous?.faults)) ? Number(previous.faults) : Infinity;
  const previousCombo = Number.isFinite(Number(previous?.maxCombo)) ? Number(previous.maxCombo) : 0;
  const isBetter = !previous || !Number.isFinite(previousAccuracy)
    || candidate.accuracy > previousAccuracy
    || (candidate.accuracy === previousAccuracy && candidate.faults < previousFaults)
    || (candidate.accuracy === previousAccuracy && candidate.faults === previousFaults && candidate.maxCombo > previousCombo);
  if (isBetter) {
    scores[recordKey] = candidate;
    try {
      window.localStorage.setItem("sonora-mini-game-bests", JSON.stringify(scores));
    } catch (error) {
      console.info("Le record local n’a pas pu être sauvegardé.", error);
    }
  }
  return readMiniGameBest(game.song.id, game.difficulty, game.mode) || candidate;
}

function readMiniGameCompletions() {
  try {
    const saved = JSON.parse(window.localStorage.getItem("sonora-mini-game-completions") || "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}

function recordMiniGameCompletion(game) {
  if (game.state.outcome === "lost") return;
  const completions = readMiniGameCompletions();
  completions[miniGameRecordKey(game.song.id, game.difficulty, game.mode)] = true;
  try { window.localStorage.setItem("sonora-mini-game-completions", JSON.stringify(completions)); }
  catch (error) { console.info("La progression des badges n’a pas pu être sauvegardée.", error); }
  recordMissionActivity("game", { perfect: game.state.stars === 3 });
}

function readMissionStats() {
  const defaults = { notesPlayed: 0, instrumentsPlayed: [], savedSessions: 0, exports: 0, completedGames: 0, perfectGames: 0, maxArrangementTracks: 0 };
  try {
    const saved = JSON.parse(window.localStorage.getItem(MISSION_PROGRESS_KEY) || "{}");
    return {
      ...defaults,
      ...saved,
      notesPlayed: Math.max(0, Math.round(Number(saved?.notesPlayed) || 0)),
      instrumentsPlayed: Array.isArray(saved?.instrumentsPlayed) ? [...new Set(saved.instrumentsPlayed.filter((id) => INSTRUMENTS[id]))] : [],
      savedSessions: Math.max(0, Math.round(Number(saved?.savedSessions) || 0)),
      exports: Math.max(0, Math.round(Number(saved?.exports) || 0)),
      completedGames: Math.max(0, Math.round(Number(saved?.completedGames) || 0)),
      perfectGames: Math.max(0, Math.round(Number(saved?.perfectGames) || 0)),
      maxArrangementTracks: Math.max(0, Math.round(Number(saved?.maxArrangementTracks) || 0)),
    };
  } catch { return defaults; }
}

function activeArrangementTrackCount() {
  return Object.values(project.arrangement.clips).filter((bars) => bars.some(Boolean)).length;
}

function recordMissionActivity(type, details = {}) {
  const stats = readMissionStats();
  if (type === "note") {
    stats.notesPlayed += Math.max(1, Math.round(Number(details.count) || 1));
    if (INSTRUMENTS[details.instrument] && !stats.instrumentsPlayed.includes(details.instrument)) stats.instrumentsPlayed.push(details.instrument);
  } else if (type === "session") stats.savedSessions += 1;
  else if (type === "export") stats.exports += 1;
  else if (type === "game") {
    stats.completedGames += 1;
    if (details.perfect) stats.perfectGames += 1;
  } else if (type === "arrangement") stats.maxArrangementTracks = Math.max(stats.maxArrangementTracks, activeArrangementTrackCount());
  try { window.localStorage.setItem(MISSION_PROGRESS_KEY, JSON.stringify(stats)); }
  catch (error) { console.info("La progression des missions n’a pas pu être sauvegardée.", error); }
}

function instrumentBadgeProgress(instrumentId, completions = readMiniGameCompletions()) {
  const songs = GAME_SONGS.filter((song) => song.instrument === instrumentId);
  const runs = songs.flatMap((song) => Object.keys(GAME_MODES).filter((mode) => mode !== "chordRush" || chordsForInstrument(song.instrument).length > 0)
    .flatMap((mode) => Object.keys(GAME_DIFFICULTIES).map((difficulty) => ({ song, mode, difficulty }))));
  const total = runs.length;
  const completed = runs.filter(({ song, mode, difficulty }) => completions[miniGameRecordKey(song.id, difficulty, mode)]
    || (mode === "rhythm" && completions[legacyMiniGameRecordKey(song.id, difficulty)])).length;
  return { completed, total, earned: total > 0 && completed === total };
}

function multiLevelMissionProgress(completions) {
  let best = 0;
  GAME_SONGS.forEach((song) => Object.keys(GAME_MODES)
    .filter((mode) => mode !== "chordRush" || chordsForInstrument(song.instrument).length > 0)
    .forEach((mode) => {
      const completed = Object.keys(GAME_DIFFICULTIES).filter((difficulty) => completions[miniGameRecordKey(song.id, difficulty, mode)]
        || (mode === "rhythm" && completions[legacyMiniGameRecordKey(song.id, difficulty)])).length;
      best = Math.max(best, completed);
    }));
  return Math.min(3, best);
}

function renderSavedBadges() {
  const completions = readMiniGameCompletions();
  recordMissionActivity("arrangement");
  const stats = readMissionStats();
  const multiLevelProgress = multiLevelMissionProgress(completions);
  const missions = [
    { title: "Premier son", detail: "Joue ta première note ou un premier pad dans le studio.", icon: "♪", progress: stats.notesPlayed, goal: 1 },
    { title: "Poly-instrumentiste", detail: "Joue sur quatre instruments différents.", icon: "♬", progress: stats.instrumentsPlayed.length, goal: 4 },
    { title: "Arrangeur", detail: "Active trois pistes dans l’arrangement multipiste.", icon: "▥", progress: stats.maxArrangementTracks, goal: 3 },
    { title: "Session sauvegardée", detail: "Garde une création dans ta bibliothèque locale.", icon: "▤", progress: stats.savedSessions, goal: 1 },
    { title: "Prêt pour le mastering", detail: "Exporte une création au format WAV ou MP3.", icon: "↗", progress: stats.exports, goal: 1 },
    { title: "Première victoire", detail: "Termine un mini-jeu sans perdre toutes tes vies.", icon: "✦", progress: stats.completedGames, goal: 1 },
    { title: "Sans faute", detail: "Obtiens les trois étoiles sur un morceau.", icon: "★", progress: stats.perfectGames, goal: 1 },
    { title: "Tous les niveaux", detail: "Termine un même défi en détente, standard et expert.", icon: "⚡", progress: multiLevelProgress, goal: 3 },
  ];
  const earnedMissions = missions.filter((mission) => mission.progress >= mission.goal).length;
  const missionMarkup = missions.map((mission) => {
    const progress = Math.min(mission.goal, mission.progress);
    const earned = progress >= mission.goal;
    return `<article class="mission-card${earned ? " earned" : ""}"><span class="mission-icon">${mission.icon}</span><div class="mission-copy"><b>${mission.title}</b><small>${mission.detail}</small><div class="badge-progress"><i style="width:${Math.round(progress / mission.goal * 100)}%"></i></div></div><strong>${progress}/${mission.goal}</strong></article>`;
  }).join("");
  ui.missionList.innerHTML = missionMarkup;
  const rows = GAME_INSTRUMENTS.map((instrument) => {
    const progress = instrumentBadgeProgress(instrument.id, completions);
    const label = `${instrument.label} · Maîtrise complète`;
    return `<article class="saved-badge-card${progress.earned ? " earned" : ""}"><span class="saved-badge-icon">${progress.earned ? "✦" : "◇"}</span><div><b>${label}</b><small>${progress.earned ? "Tous les morceaux, modes et niveaux terminés" : "Termine chaque morceau, mode et difficulté"}</small><div class="badge-progress"><i style="width:${Math.round(progress.completed / Math.max(1, progress.total) * 100)}%"></i></div></div><strong>${progress.completed}/${progress.total}</strong></article>`;
  });
  const totalRuns = GAME_INSTRUMENTS.reduce((sum, instrument) => sum + instrumentBadgeProgress(instrument.id, completions).completed, 0);
  const totalPossible = GAME_INSTRUMENTS.reduce((sum, instrument) => sum + instrumentBadgeProgress(instrument.id, completions).total, 0);
  const masterEarned = GAME_INSTRUMENTS.every((instrument) => instrumentBadgeProgress(instrument.id, completions).earned);
  rows.push(`<article class="saved-badge-card master-badge${masterEarned ? " earned" : ""}"><span class="saved-badge-icon">★</span><div><b>Virtuose Sonora</b><small>${masterEarned ? "Tous les instruments maîtrisés !" : `Obtiens les ${GAME_INSTRUMENTS.length} badges instrument`}</small><div class="badge-progress"><i style="width:${Math.round(totalRuns / Math.max(1, totalPossible) * 100)}%"></i></div></div><strong>${GAME_INSTRUMENTS.filter((instrument) => instrumentBadgeProgress(instrument.id, completions).earned).length}/${GAME_INSTRUMENTS.length}</strong></article>`);
  ui.savedBadgeList.innerHTML = rows.join("");
  const earnedInstrumentBadges = GAME_INSTRUMENTS.filter((instrument) => instrumentBadgeProgress(instrument.id, completions).earned).length;
  const earnedTotal = earnedMissions + earnedInstrumentBadges + Number(masterEarned);
  const totalBadges = missions.length + GAME_INSTRUMENTS.length + 1;
  ui.badgeOverview.innerHTML = `<div><span class="eyebrow">TA PROGRESSION</span><strong>${earnedTotal}<small> / ${totalBadges}</small></strong><span>badges débloqués</span></div><div class="badge-overview-track"><i style="width:${Math.round(earnedTotal / totalBadges * 100)}%"></i></div><small>${earnedMissions} missions terminées · ${earnedInstrumentBadges} instrument${earnedInstrumentBadges === 1 ? "" : "s"} maîtrisé${earnedInstrumentBadges === 1 ? "" : "s"}</small>`;
}

function updateMiniGameStats(game = activeMiniGame) {
  if (!game) return;
  const state = game.state;
  const total = game.events.length;
  const resolved = state.hits + state.misses;
  ui.gameScore.textContent = String(Math.round(state.score));
  ui.gameProgressFill.style.width = `${Math.round(resolved / total * 100)}%`;
  ui.gameNoteCount.textContent = `${resolved} / ${total} notes`;
  ui.gameProgressLabel.textContent = state.status === "complete" ? "Morceau terminé"
    : (game.mode === "memory" || game.mode === "grooveMirror") && state.status === "demo" ? game.mode === "grooveMirror" ? "Écoute le groove" : "Écoute et mémorise"
      : (game.mode === "memory" || game.mode === "grooveMirror") && state.status === "memorizing" ? game.mode === "grooveMirror" ? "Rejoue le rythme" : "Rejoue la séquence"
        : state.status === "countdown" ? "La musique commence…"
          : `${resolved} note${resolved > 1 ? "s" : ""} évaluée${resolved > 1 ? "s" : ""}`;
  ui.gameMisses.textContent = `${state.faults} faute${state.faults > 1 ? "s" : ""}`;
  ui.gameCombo.textContent = String(state.combo);
  ui.gameCombo.classList.toggle("is-active", state.combo >= 3);
  ui.gameStars.querySelectorAll("span").forEach((star, index) => star.classList.toggle("earned", state.status === "complete" && index < state.stars));
  ui.gameStars.setAttribute("aria-label", `${state.status === "complete" ? state.stars : 0} étoile${state.stars > 1 ? "s" : ""}`);
  renderGameModeHud(game);
}

function renderGameModeHud(game) {
  const hud = $("#game-mode-hud");
  if (!hud) return;
  const mode = game.mode;
  hud.classList.toggle("hidden", !["fallingDuel", "trapNotes", "chordRush", "melodyGap", "grooveMirror"].includes(mode));
  if (mode === "fallingDuel") {
    const opponent = game.vsFriend ? "AMI" : "BOT";
    hud.innerHTML = `<span>TOI <b>${game.state.hits} réussites</b></span><i>VITESSE ×${(1 + game.state.speedLevel * 0.055).toFixed(2)}</i><span>${opponent} <b>${game.vsFriend ? game.state.opponentHits : game.state.botHits} réussites</b></span>`;
    const arena = ui.gameSurface.querySelector(".falling-duel-stage");
    if (arena) {
      arena.querySelector("[data-duel-player-score]").textContent = String(game.state.hits);
      arena.querySelector("[data-duel-opponent-score]").textContent = String(game.vsFriend ? game.state.opponentHits : game.state.botHits);
      arena.querySelector("[data-duel-opponent-label]").textContent = opponent;
      arena.querySelector("[data-duel-blaster]").dataset.target = game.state.gunTarget;
    }
  } else if (mode === "trapNotes") {
    hud.innerHTML = `<span>VIES</span><b class="life-hearts" aria-label="${game.state.lives} vies restantes">${"♥".repeat(game.state.lives)}<i>${"♡".repeat(5 - game.state.lives)}</i></b><small>La mélodie sûre vient de jouer; laisse passer les halos rouges.</small>`;
  } else if (mode === "chordRush") {
    hud.innerHTML = `<span>ACCORDS EXPRESS</span><b>Utilise les cartes ou les touches 1–7</b><small>Chaque pulsation attend un accord précis.</small>`;
  } else if (mode === "melodyGap") {
    hud.innerHTML = `<span>MÉLODIE À TROUS</span><b>Les notes silencieuses sont pour toi</b><small>Le reste de la phrase continue dans l’accompagnement.</small>`;
  } else {
    hud.innerHTML = `<span>GROOVE MIROIR</span><b>Écoute, puis copie le rythme dans l’ordre</b><small>La première phrase est jouée sans aide visuelle.</small>`;
  }
}

function clearMiniGameTarget() {
  ui.gameSurface.querySelectorAll(".is-target,.is-trap").forEach((target) => target.classList.remove("is-target", "is-trap"));
}

function miniGameTargetFor(game, event) {
  if (!event) return null;
  if (event.chordId) return ui.gameSurface.querySelector(`[data-game-chord="${event.chordId}"]`);
  if (game.song.instrument === "drums") return ui.gameSurface.querySelector(`[data-drum="${event.pad}"]`);
  if (Number.isInteger(event.string) && Number.isInteger(event.fret)) return ui.gameSurface.querySelector(`[data-game-string="${event.string}"][data-game-fret="${event.fret}"]`);
  return ui.gameSurface.querySelector(`[data-game-note="${event.note}"]`);
}

function lightMiniGameTarget(game, index) {
  clearMiniGameTarget();
  if (game.mode === "trapNotes") {
    game.traps.filter((trap) => !trap.resolved && trap.warned).forEach((trap) => miniGameTargetFor(game, trap)?.classList.add("is-trap"));
  }
  const event = game.events[index];
  miniGameTargetFor(game, event)?.classList.add("is-target");
}

function gradeLabel(grade) {
  return ({ perfect: "Parfait !", good: "Bien joué", early: "Un peu trop tôt", late: "Un peu tard" })[grade] || "";
}

function renderMiniGameUpdate(game, reason, detail = {}) {
  if (activeMiniGame !== game) return;
  updateMiniGameStats(game);
  if (reason === "local-action") {
    relayRoomEvent("game-action", { ...detail, mode: game.mode }).catch(() => {});
    return;
  }
  if (reason === "start") {
    ui.gamePromptState.textContent = "Écoute le compte, prépare-toi";
    ui.gamePromptNote.textContent = "3";
    ui.gamePromptDetail.textContent = "La première note s’allumera juste avant le départ.";
    return;
  }
  if (reason === "countdown") {
    ui.gamePromptState.textContent = "Écoute le compte, prépare-toi";
    ui.gamePromptNote.textContent = String(game.state.countdown);
    ui.gamePromptDetail.textContent = `${Math.round(game.song.bpm * game.tempoScale)} BPM · suis la pulsation.`;
    return;
  }
  if (reason === "playing") {
    ui.gamePromptState.textContent = "La musique démarre · suis la lumière";
    ui.gamePromptNote.textContent = "À toi";
    ui.gamePromptDetail.textContent = "Les notes justes rejoignent l’accompagnement.";
    return;
  }
  if (reason === "preview") {
    ui.gamePromptState.textContent = "Écoute la mélodie sûre";
    ui.gamePromptNote.textContent = "♪";
    ui.gamePromptDetail.textContent = "La phrase va se rejouer avec des halos rouges silencieux : évite-les.";
    return;
  }
  if (reason === "trap-start") {
    ui.gamePromptState.textContent = "À toi · garde tes cinq vies";
    ui.gamePromptNote.textContent = "♥ ♥ ♥ ♥ ♥";
    ui.gamePromptDetail.textContent = "Joue les notes de la mélodie et ne touche pas aux halos rouges.";
    return;
  }
  if (reason === "memory-demo") {
    ui.gamePromptState.textContent = "Écoute bien la phrase";
    ui.gamePromptNote.textContent = "♪";
    ui.gamePromptDetail.textContent = `${game.events.length} notes à mémoriser · elles seront jouables après l’écoute.`;
    return;
  }
  if (reason === "memory-start") {
    ui.gamePromptState.textContent = "À toi de rejouer";
    ui.gamePromptNote.textContent = `1 / ${game.events.length}`;
    ui.gamePromptDetail.textContent = "Reproduis la séquence de mémoire, dans le bon ordre.";
    return;
  }
  if (reason === "groove-start") {
    ui.gamePromptState.textContent = "Le groove revient · suis le tempo";
    ui.gamePromptNote.textContent = "À toi";
    ui.gamePromptDetail.textContent = "Cette fois, chaque frappe doit tomber dans la fenêtre rythmique.";
    return;
  }
  if (reason === "memory-hit") {
    ui.gameGrade.textContent = "Bonne note !";
    ui.gameGrade.dataset.grade = "perfect";
    ui.gamePromptState.textContent = "Bonne note · continue";
    ui.gamePromptNote.textContent = `${detail.position + 1} / ${game.events.length}`;
    ui.gamePromptDetail.textContent = `Combo ${game.state.combo} · garde la phrase en mémoire.`;
    return;
  }
  if (reason === "memory-fault") {
    ui.gameGrade.textContent = "Pas tout à fait";
    ui.gameGrade.dataset.grade = "miss";
    ui.gamePromptState.textContent = "Pas tout à fait · combo interrompu";
    ui.gamePromptNote.textContent = `${detail.position} / ${game.events.length}`;
    ui.gamePromptDetail.textContent = "Réécoute le motif dans ta tête et essaie encore.";
    return;
  }
  if (reason === "target") {
    if (game.state.targetIndex >= 0) {
      lightMiniGameTarget(game, game.state.targetIndex);
      if (game.mode === "fallingDuel") {
        const event = game.events[game.state.targetIndex];
        const field = ui.gameSurface.querySelector(".falling-note-field");
        if (field && event) {
          const note = document.createElement("span");
          const lane = event.pad ? Math.max(0, ["kick", "snare", "hat", "openhat", "tomHigh", "tomMid", "tomLow", "crash", "ride"].indexOf(event.pad)) : Math.abs((event.note || 60) - 48) % 18;
          note.className = "falling-note-token";
          note.textContent = event.pad ? event.pad.replace("tom", "T") : formatNote(event.note);
          note.style.setProperty("--lane-x", `${(lane + 0.5) / (event.pad ? 9 : 18) * 100}%`);
          note.style.setProperty("--fall-duration", `${Math.max(0.08, event.time - game.engine.context.currentTime)}s`);
          field.append(note);
          window.setTimeout(() => note.remove(), 1000);
        }
      }
      if (game.state.status === "playing") {
        const event = game.events[game.state.targetIndex];
        ui.gamePromptState.textContent = "Prépare-toi · la note arrive";
        ui.gamePromptNote.textContent = miniGameEventLabel(game.song, event);
        ui.gamePromptDetail.textContent = game.mode === "fallingDuel" ? `${game.vsFriend ? "Duel contre ton ami" : "Le bot joue aussi"} · le rythme accélère si vous réussissez tous les deux.` : "Le halo annonce le temps : joue quand la note tombe.";
      }
    } else clearMiniGameTarget();
    return;
  }
  if (reason === "hit") {
    const target = miniGameTargetFor(game, detail.event);
    target?.classList.remove("is-target", "is-missed");
    target?.classList.add("is-hit", `is-${detail.grade}`);
    ui.gameGrade.textContent = gradeLabel(detail.grade);
    ui.gameGrade.dataset.grade = detail.grade;
    ui.gamePromptState.textContent = gradeLabel(detail.grade);
    ui.gamePromptNote.textContent = detail.event.chordId ? detail.event.chordId.toUpperCase() : miniGameEventLabel(game.song, detail.event);
    ui.gamePromptDetail.textContent = `+${(100 / game.events.length * (detail.grade === "perfect" ? 1 : detail.grade === "good" ? 0.84 : 0.62)).toFixed(0)} pts · combo ${game.state.combo}`;
    return;
  }
  if (reason === "trap-warning") {
    miniGameTargetFor(game, detail.trap)?.classList.add("is-trap");
    ui.gamePromptState.textContent = "Attention · note piégée";
    ui.gamePromptNote.textContent = miniGameEventLabel(game.song, detail.trap);
    ui.gamePromptDetail.textContent = "Cette note n’était pas dans l’extrait entendu.";
    return;
  }
  if (reason === "trap-hit") {
    miniGameTargetFor(game, detail.trap)?.classList.add("is-trap-hit");
    ui.gameGrade.textContent = "Piège touché";
    ui.gameGrade.dataset.grade = "miss";
    ui.gamePromptState.textContent = `Une vie en moins · ${detail.lives} restante${detail.lives > 1 ? "s" : ""}`;
    ui.gamePromptNote.textContent = `${"♥ ".repeat(detail.lives)}${"♡ ".repeat(5 - detail.lives)}`;
    ui.gamePromptDetail.textContent = "La mélodie continue : évite le prochain halo rouge.";
    return;
  }
  if (reason === "speed-up") {
    ui.gamePromptState.textContent = "Bonne réponse des deux côtés !";
    ui.gamePromptNote.textContent = `×${detail.factor.toFixed(2)}`;
    ui.gamePromptDetail.textContent = "Le tempo grimpe : reste dans la course.";
    return;
  }
  if (reason === "bot-miss" || reason === "opponent-miss") {
    ui.gamePromptState.textContent = reason === "bot-miss" ? "Le bot a raté !" : "Ton ami a raté !";
    ui.gamePromptNote.textContent = "💦";
    ui.gamePromptDetail.textContent = "Le pistolet à eau vise le joueur qui a manqué la note.";
    return;
  }
  if (reason === "bot-hit" || reason === "opponent-score") {
    return;
  }
  if (reason === "late") {
    ui.gameGrade.textContent = "Trop tard · raté";
    ui.gameGrade.dataset.grade = "miss";
    ui.gamePromptState.textContent = "Trop tard · la musique continue";
    ui.gamePromptDetail.textContent = "La note est passée : reprends la pulsation.";
    return;
  }
  if (reason === "fault" || reason === "miss") {
    const event = detail.event || game.events[game.state.activeIndex];
    const target = miniGameTargetFor(game, event);
    if (detail.timing === "early") {
      ui.gameGrade.textContent = "Trop tôt";
      ui.gameGrade.dataset.grade = "early";
      ui.gamePromptState.textContent = "Trop tôt · combo interrompu";
      ui.gamePromptDetail.textContent = "Attends le halo : la phrase continue.";
      return;
    }
    target?.classList.remove("is-target");
    target?.classList.add("is-missed");
    ui.gameGrade.textContent = reason === "fault" ? "Fausse note" : "Raté";
    ui.gameGrade.dataset.grade = "miss";
    ui.gamePromptState.textContent = reason === "fault" ? "Fausse note · combo interrompu" : "Raté · la musique continue";
    ui.gamePromptDetail.textContent = "Reprends la pulsation : la phrase continue.";
    return;
  }
  if (reason === "finish") {
    recordMiniGameCompletion(game);
    const best = saveMiniGameBest(game);
    const state = game.state;
    relayRoomEvent("game-finish", { score: Math.round(state.score), accuracy: state.accuracy, rank: state.rank, instrument: game.song.instrument, mode: game.mode, difficulty: game.difficulty }).catch(() => {});
    ui.gamePromptState.textContent = state.faults === 0 ? "Morceau maîtrisé" : "Morceau terminé";
    ui.gamePromptNote.textContent = `${state.score.toFixed(0)} points`;
    ui.gamePromptDetail.textContent = `${state.accuracy}% de précision · rang ${state.rank}.`;
    $("#game-result-title").textContent = state.outcome === "lost" ? "Plus de vies" : state.faults === 0 ? "Sans faute !" : "Tu as fini le morceau";
    $("#game-result-copy").textContent = `${state.hits} notes réussies · ${state.misses} ratées · ${state.wrongInputs} fausses notes.${game.mode === "fallingDuel" ? ` ${game.vsFriend ? `Ton ami : ${state.opponentScore.toFixed(0)} points.` : `Bot : ${state.botScore.toFixed(0)} points.`}` : game.mode === "trapNotes" ? ` ${state.lives} vie${state.lives > 1 ? "s" : ""} restante${state.lives > 1 ? "s" : ""}.` : ""}`;
    ui.gameResultRank.textContent = state.rank;
    ui.gameResultAccuracy.textContent = `${state.accuracy}%`;
    ui.gameResultCombo.textContent = String(state.maxCombo);
    ui.gameResultFaults.textContent = String(state.faults);
    ui.gameResultBest.textContent = `${best.score}/100 · ${best.rank}`;
    ui.gameResult.dataset.rank = state.rank;
    ui.gameResult.classList.remove("hidden");
    revealGameResult(state.rank);
  }
}

function handleMiniGameInput(input) {
  const game = activeMiniGame;
  if (!game) return;
  if (engine.context?.state === "running") {
    game.handleInput(input);
    return;
  }
  ensureAudio().then((ready) => {
    if (ready && activeMiniGame === game) game.handleInput(input);
  });
}

async function localRoomInfo() {
  const response = await fetch("/api/info", { cache: "no-store" });
  if (!response.ok) throw new Error("Pour héberger un salon, ouvre « Ouvrir Sonora Wi-Fi.command ».");
  return response.json();
}

async function relayRoomEvent(type, data = {}) {
  if (!localRoom) return;
  await fetch("/api/relay", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room: localRoom.code, player: localPlayerId, type, data }),
  });
}

function receiveRoomEvent(event) {
  let packet;
  try { packet = JSON.parse(event.data); } catch { return; }
  if (packet.type === "presence") {
    const present = Boolean(packet.online);
    localRoomOpponentOnline = present;
    $("#local-room-status").textContent = present ? "Ami connecté · choisis un morceau" : "Ami déconnecté · le salon reste ouvert";
    $("#game-room-opponent").classList.toggle("hidden", !present);
    $("#game-room-opponent").textContent = present ? "AMI EN LIGNE" : "";
    return;
  }
  if (packet.player === localPlayerId) return;
  if (packet.type === "game-action" && activeMiniGame?.mode === "fallingDuel") {
    activeMiniGame.registerOpponentAction(packet.data || {});
    updateMiniGameStats(activeMiniGame);
  }
  if (packet.type === "game-start" && packet.data?.songId) {
    const clockOffset = Number(packet.serverNowMs || Date.now()) - Date.now();
    startMiniGame(packet.data.songId, packet.data.tempoScale, packet.data.difficulty, packet.data.startAtEpoch - clockOffset, true, packet.data.mode || "rhythm");
  }
  if (packet.type === "game-finish") {
    const result = packet.data || {};
    $("#local-room-status").textContent = `Ton ami : ${result.score ?? 0}/100 · rang ${result.rank || "—"}`;
    $("#game-room-opponent").textContent = `AMI ${result.score ?? 0} pts`;
    $("#game-room-opponent").classList.remove("hidden");
  }
}

async function connectLocalRoom(code, isHost) {
  const room = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  if (room.length < 4) throw new Error("Le code du salon doit contenir au moins 4 caractères.");
  const info = await localRoomInfo();
  const lanAddress = isHost ? info.lanAddress : `${window.location.origin}/`;
  localRoomEvents?.close();
  localRoom = { code: room, isHost, address: lanAddress };
  $("#local-room-code").value = room;
  $("#local-room-info").classList.remove("hidden");
  $("#local-room-status").textContent = `Connexion au salon ${room}…`;
  const invitation = `${lanAddress}?room=${room}`;
  $("#local-room-invitation").value = invitation;
  localRoomEvents = new EventSource(`/api/events?room=${encodeURIComponent(room)}&player=${encodeURIComponent(localPlayerId)}`);
  localRoomEvents.addEventListener("sonora", receiveRoomEvent);
  localRoomEvents.onopen = () => {
    $("#local-room-status").textContent = `Salon ${room} ouvert · ${isHost ? "en attente d’un ami" : "connecté"}`;
    relayRoomEvent("join", { role: isHost ? "host" : "guest" }).catch(() => {});
  };
  localRoomEvents.onerror = () => { $("#local-room-status").textContent = `Reconnexion au salon ${room}…`; };
}

async function createLocalRoom() {
  try {
    if (!await ensureAudio()) return;
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code;
    if (globalThis.crypto?.getRandomValues) {
      const bytes = new Uint8Array(6);
      globalThis.crypto.getRandomValues(bytes);
      code = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
    } else code = Math.random().toString(36).slice(2, 8).toUpperCase();
    await connectLocalRoom(code, true);
  } catch (error) { showToast(error.message || "Le salon local n’a pas pu être créé."); }
}

async function joinLocalRoom() {
  try { if (!await ensureAudio()) return; await connectLocalRoom($("#local-room-code").value, false); }
  catch (error) { showToast(error.message || "Impossible de rejoindre ce salon."); }
}

async function leaveLocalRoom() {
  if (!localRoom) return;
  const room = localRoom;
  try {
    await fetch("/api/relay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room: room.code, player: localPlayerId, type: "leave", data: {} }),
    });
  } catch { /* La fermeture SSE signale aussi le départ. */ }
  localRoomEvents?.close();
  localRoomEvents = null;
  localRoom = null;
  $("#local-room-info").classList.add("hidden");
  $("#game-room-opponent").classList.add("hidden");
  $("#game-room-opponent").textContent = "";
  showToast("Tu as quitté le salon local.");
}

function setMobileMixerOpen(open) {
  const panel = $("#mixer-panel");
  panel.classList.toggle("mobile-open", open);
  ui.appShell.classList.toggle("settings-open", open);
}

function closeAppMenu({ restoreFocus = false } = {}) {
  if (!ui.appMenu) return;
  const wasOpen = ui.appMenu.classList.contains("is-open");
  ui.appMenu.classList.remove("is-open");
  ui.appMenu.classList.remove("badge-page-open");
  ui.appMenu.setAttribute("aria-hidden", "true");
  ui.appMenu.inert = true;
  ui.appMenuBackdrop.classList.add("hidden");
  const button = $("#mobile-menu");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-label", "Ouvrir le menu Sonora");
  button.title = "Menu Sonora";
  if (restoreFocus && wasOpen) button.focus();
}

function openAppMenu() {
  setMobileMixerOpen(false);
  showMenuPage("home");
  ui.appMenu.classList.add("is-open");
  ui.appMenu.inert = false;
  ui.appMenu.setAttribute("aria-hidden", "false");
  ui.appMenuBackdrop.classList.remove("hidden");
  const button = $("#mobile-menu");
  button.setAttribute("aria-expanded", "true");
  button.setAttribute("aria-label", "Fermer le menu Sonora");
  button.title = "Fermer le menu";
}

function isSonoraInstalled() {
  return window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function updateInstallAction() {
  const button = $("#menu-install-app");
  if (!button) return;
  const installed = isSonoraInstalled();
  button.disabled = installed;
  button.querySelector("b").textContent = installed ? "Sonora est installée" : "Installer Sonora";
  button.querySelector("small").textContent = installed ? "Ouvre-la depuis ton écran d’accueil" : "Ajouter l’app à l’écran d’accueil";
  button.setAttribute("aria-label", installed ? "Sonora est déjà installée sur cet appareil" : "Installer Sonora sur cet appareil");
}

function openInstallDialog() {
  const dialog = $("#install-dialog");
  const action = $("#install-confirm");
  const note = $("#install-dialog-note");
  const instructions = $("#install-instructions");
  const userAgent = navigator.userAgent;
  const appleTouch = /iPhone|iPad|iPod/i.test(userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const safari = /Safari/i.test(userAgent) && !/Chrome|Chromium|CriOS|Edg/i.test(userAgent);

  action.classList.toggle("hidden", !deferredInstallPrompt);
  if (isSonoraInstalled()) {
    instructions.textContent = "Sonora est déjà installée. Ouvre-la depuis son icône pour retrouver ton studio.";
    note.textContent = "Tes projets sont conservés dans le stockage de cette app.";
  } else if (deferredInstallPrompt) {
    instructions.textContent = "Ajoute Sonora à ton appareil pour la retrouver comme une app, avec son icône et une fenêtre dédiée.";
    note.textContent = "Les sons se gardent sur l’appareil après leur premier chargement.";
  } else if (appleTouch && safari) {
    instructions.textContent = "Dans Safari, touche Partager, choisis « Sur l’écran d’accueil », active « Ouvrir comme app web » si l’option apparaît, puis touche Ajouter.";
    note.textContent = "Pour une installation complète sur iPhone ou iPad, Sonora doit être ouverte depuis une adresse HTTPS.";
  } else if (safari) {
    instructions.textContent = "Dans Safari, ouvre le menu Partager puis choisis « Ajouter au Dock ». Cette option nécessite macOS Sonoma ou une version ultérieure.";
    note.textContent = "L’app web Safari a son propre stockage : les projets de Safari classique ne sont pas transférés automatiquement.";
  } else {
    instructions.textContent = "Ouvre le menu de ton navigateur et choisis « Installer Sonora » ou « Ajouter à l’écran d’accueil ».";
    note.textContent = "L’installation complète est disponible depuis une adresse HTTPS ou localhost.";
  }
  if (!dialog.open) {
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }
}

function closeInstallDialog() {
  const dialog = $("#install-dialog");
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
}

async function installSonora() {
  if (!deferredInstallPrompt) return;
  const prompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    closeInstallDialog();
    if (choice?.outcome === "accepted") showToast("Sonora a été ajoutée à ton appareil.");
  } catch (error) {
    console.info("L’installation de Sonora n’a pas pu démarrer.", error);
    showToast("Le menu d’installation du navigateur n’a pas pu s’ouvrir.");
  } finally {
    updateInstallAction();
  }
}

function registerAppServiceWorker() {
  if (!navigator.serviceWorker || !window.isSecureContext || !["http:", "https:"].includes(location.protocol)) return;
  navigator.serviceWorker.register("./service-worker.js", { scope: "./" })
    .catch((error) => console.info("Le mode hors ligne n’a pas pu être activé.", error));
}

function updateGameFocusState(enabled) {
  gameFocusMode = enabled;
  ui.appShell.classList.toggle("game-focus-mode", enabled);
  document.body.classList.toggle("game-focus-mode", enabled);
  ui.gameFocusToggle.setAttribute("aria-pressed", String(enabled));
  ui.gameFocusToggle.setAttribute("aria-label", enabled ? "Quitter le mode concentré" : "Passer en mode concentré");
  ui.gameFocusToggle.title = enabled ? "Quitter le mode concentré · Échap" : "Agrandir le mini-jeu";
  ui.gameFocusToggle.querySelector("span").textContent = enabled ? "Quitter le focus" : "Plein écran";
}

async function setGameFocusMode(enabled) {
  if (enabled === gameFocusMode) return;
  updateGameFocusState(enabled);
  if (!enabled) {
    if (document.fullscreenElement === ui.appShell) {
      try { await document.exitFullscreen(); } catch { /* Le mode CSS est déjà refermé. */ }
    }
    return;
  }
  if (typeof ui.appShell.requestFullscreen === "function") {
    try { await ui.appShell.requestFullscreen({ navigationUI: "hide" }); }
    catch { /* Les navigateurs sans plein écran gardent le mode concentré CSS. */ }
  }
}

function syncGameFocusAfterFullscreenExit() {
  if (gameFocusMode && document.fullscreenElement !== ui.appShell) updateGameFocusState(false);
}

function showMenuPage(page = "home") {
  const home = $("#app-menu-home");
  const library = $("#app-menu-library");
  const scores = $("#app-menu-scores");
  const badges = $("#app-menu-badges");
  home.classList.toggle("hidden", page !== "home");
  library.classList.toggle("hidden", page !== "library");
  scores.classList.toggle("hidden", page !== "scores");
  badges.classList.toggle("hidden", page !== "badges");
  ui.appMenu.classList.toggle("badge-page-open", page === "badges");
  if (page === "library") renderSavedProjects();
  if (page === "scores") renderSavedScores();
  if (page === "badges") renderSavedBadges();
}

function escapeHtml(value) {
  const replacements = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };
  return String(value).replace(/[&<>"']/g, (character) => replacements[character]);
}

async function renderSavedProjects() {
  const records = await store.listSavedProjects();
  if (!records.length) {
    ui.savedProjectList.innerHTML = `<div class="menu-empty-state"><span>♫</span><b>Ta bibliothèque est prête.</b><small>Enregistre une session pour la retrouver ici.</small></div>`;
    return;
  }
  ui.savedProjectList.innerHTML = records.map((record) => {
    const snapshot = record.project || {};
    const savedAt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(record.updatedAt));
    const bars = Math.max(1, Number(snapshot.arrangement?.barCount) || 1);
    const id = escapeHtml(record.id);
    const name = record.name || snapshot.name || "Nouvelle session";
    return `<article class="saved-project-card"><div class="saved-project-art">♫</div><div class="saved-project-copy"><b>${escapeHtml(name)}</b><small>${bars} mesure${bars > 1 ? "s" : ""} · ${Math.round(Number(snapshot.tempo) || 112)} BPM · ${savedAt}</small></div><div class="saved-project-actions"><button type="button" class="saved-project-open" data-open-project="${id}">Ouvrir</button><button type="button" class="saved-project-delete" data-delete-project="${id}" aria-label="Supprimer ${escapeHtml(name)}" title="Supprimer">×</button></div></article>`;
  }).join("");
}

function renderSavedScores() {
  const scores = readMiniGameBestScores();
  const rows = GAME_SONGS.map((song) => {
    const records = Object.keys(GAME_MODES).flatMap((mode) => Object.keys(GAME_DIFFICULTIES).map((difficulty) => ({
      mode,
      difficulty,
      score: scores[miniGameRecordKey(song.id, difficulty, mode)] || (mode === "rhythm" ? scores[legacyMiniGameRecordKey(song.id, difficulty)] || (difficulty === "standard" ? scores[song.id] : null) : null),
    })))
      .filter((entry) => entry.score && Number.isFinite(Number(entry.score.score)))
      .sort((a, b) => Number(b.score.accuracy || b.score.score) - Number(a.score.accuracy || a.score.score));
    return { song, ...(records[0] || {}) };
  })
    .filter((entry) => entry.score && Number.isFinite(Number(entry.score.score)))
    .sort((a, b) => Number(b.score.accuracy || b.score.score) - Number(a.score.accuracy || a.score.score));
  if (!rows.length) {
    ui.savedScoreList.innerHTML = `<div class="menu-empty-state"><span>★</span><b>À toi de jouer ta première note.</b><small>Termine un mini-jeu pour retrouver ici ton rang et tes records.</small></div>`;
    return;
  }
  ui.savedScoreList.innerHTML = rows.map(({ song, score, difficulty, mode }) => {
    const instrument = GAME_INSTRUMENTS.find((entry) => entry.id === song.instrument)?.label || song.instrument;
    const rank = ["S", "A", "B", "C"].includes(score.rank) ? score.rank : "C";
    return `<article class="saved-score-card rank-${rank.toLowerCase()}"><div class="saved-score-rank">${rank}</div><div class="saved-score-copy"><b>${escapeHtml(song.title)}</b><small>${escapeHtml(instrument)} · ${GAME_MODES[mode]?.label || "Rythme"} · ${GAME_DIFFICULTIES[difficulty]?.label || "Standard"} · ${Math.round(Number(score.accuracy) || 0)}% précis · combo ${Math.round(Number(score.maxCombo) || 0)}</small></div><strong>${Math.round(Number(score.score))}<small>/100</small></strong><button type="button" data-score-play="${escapeHtml(song.id)}" data-score-mode="${escapeHtml(mode)}" data-score-difficulty="${escapeHtml(difficulty)}" aria-label="Rejouer ${escapeHtml(song.title)}">↗</button></article>`;
  }).join("");
}

async function saveProjectToLibrary() {
  const existingId = activeLibraryId;
  try {
    const record = await store.saveToLibrary(project, existingId);
    activeLibraryId = record.id;
    project.libraryId = record.id;
    await store.save(project);
    setSaveStatus("Enregistré", true);
    recordMissionActivity("session");
    await renderSavedProjects();
    showToast(existingId ? "Création mise à jour." : "Création ajoutée à ta bibliothèque.");
  } catch (error) {
    console.error(error);
    showToast("La bibliothèque locale est indisponible.");
  }
}

async function openSavedProject(id) {
  const record = await store.loadSavedProject(id);
  if (!record?.project) {
    showToast("Cette création n’est plus disponible.");
    await renderSavedProjects();
    return;
  }
  project = normalizeProject(record.project);
  project.libraryId = record.id;
  activeLibraryId = record.id;
  selectedInstrument = project.instrument;
  ui.projectName.value = project.name;
  syncProjectToUI();
  await store.save(project);
  setSaveStatus("Enregistré", true);
  closeAppMenu();
  setActiveView("studio");
  showToast(`« ${project.name} » ouvert dans le studio.`);
}

function closeGameResult() {
  ui.gameResultOverlay.classList.add("hidden");
  ui.gameResultOverlay.setAttribute("aria-hidden", "true");
  ui.gameResultOverlay.inert = true;
}

function revealGameResult(rank) {
  closeAppMenu();
  ui.gameResultModal.dataset.rank = rank;
  ui.gameResultOverlay.classList.remove("hidden");
  ui.gameResultOverlay.setAttribute("aria-hidden", "false");
  ui.gameResultOverlay.inert = false;
  ui.gameResultModal.classList.remove("score-reveal");
  void ui.gameResultModal.offsetWidth;
  ui.gameResultModal.classList.add("score-reveal");
  window.setTimeout(() => $("#game-replay").focus(), 750);
}

function nextMiniGame() {
  if (!activeMiniGame) return;
  const songs = GAME_SONGS.filter((song) => song.instrument === activeMiniGame.song.instrument);
  const currentIndex = songs.findIndex((song) => song.id === activeMiniGame.song.id);
  const next = songs[(currentIndex + 1) % songs.length];
  startMiniGame(next.id, GAME_DIFFICULTIES[activeMiniGame.difficulty].tempoScale, activeMiniGame.difficulty, null, false, activeMiniGame.mode);
}

async function startMiniGame(songId, tempoScale = GAME_DIFFICULTIES[selectedGameDifficulty].tempoScale, difficulty = selectedGameDifficulty, startAtEpoch = null, remote = false, mode = selectedGameMode) {
  const song = GAME_SONGS.find((entry) => entry.id === songId);
  if (!song || !await ensureAudio()) return;
  if (mode === "chordRush" && !chordsForInstrument(song.instrument).length) {
    showToast("Les accords express se jouent au piano, à la guitare, à l’ukulélé ou à l’accordéon.");
    return;
  }
  try { await engine.preloadInstrument(song.instrument); }
  catch { showToast(`Le timbre ${INSTRUMENTS[song.instrument]?.short || song.instrument} ne s’est pas chargé; le jeu continue avec la voix de secours.`); }
  difficulty = GAME_DIFFICULTIES[difficulty] ? difficulty : "standard";
  mode = GAME_MODES[mode] ? mode : "rhythm";
  tempoScale = Number.isFinite(Number(tempoScale)) ? Math.min(1.25, Math.max(0.5, Number(tempoScale))) : GAME_DIFFICULTIES[difficulty].tempoScale;
  if (localRoom && !remote && startAtEpoch == null) {
    startAtEpoch = Date.now() + 6000;
    relayRoomEvent("game-start", { songId, tempoScale, difficulty, mode, startAtEpoch }).catch(() => {});
  }
  if (isPlaying) stopTransport();
  stopMiniGame();
  const game = new RhythmGame({ song, engine, tempoScale, difficulty, mode, vsFriend: localRoomOpponentOnline, onChange: renderMiniGameUpdate });
  activeMiniGame = game;
  setActiveView("games");
  ui.gameCatalog.classList.add("hidden");
  ui.gamePlayPanel.classList.remove("hidden");
  ui.gamePlayPanel.dataset.gameMode = game.mode;
  ui.gamePlayPanel.dataset.gameInstrument = song.instrument;
  ui.gameResult.classList.add("hidden");
  closeGameResult();
  ui.gameGrade.textContent = "";
  delete ui.gameGrade.dataset.grade;
  $("#game-song-kicker").textContent = `${GAME_INSTRUMENTS.find((instrument) => instrument.id === song.instrument)?.label.toUpperCase()} · ${GAME_MODES[game.mode].label.toUpperCase()} · ${song.level.toUpperCase()} · ${GAME_DIFFICULTIES[difficulty].label.toUpperCase()}`;
  $("#game-song-title").textContent = song.title;
  $("#game-song-style").textContent = song.style;
  $("#game-song-bpm").textContent = `${Math.round(song.bpm * tempoScale)} BPM${tempoScale !== GAME_DIFFICULTIES[difficulty].tempoScale ? " · entraînement" : ""}`;
  $("#game-input-hint").textContent = game.mode === "memory" || game.mode === "grooveMirror"
    ? "Écoute la phrase, puis rejoue-la dans l’ordre"
    : game.mode === "chordRush" ? "Choisis les accords sur la surface ou utilise 1 à 7"
      : song.instrument === "drums" ? "Pads ou clavier : Q W E R A S D F G" : "Touches A W S E D F T G Y H J K ou surface";
  ui.gameSurface.replaceChildren(makeMiniGameSurface(song, game.mode));
  ui.gameSurface.dataset.instrument = song.instrument;
  updateMiniGameStats(game);
  updateGameFocusState(true);
  try {
    const synchronizedStart = startAtEpoch == null
      ? null
      : engine.context.currentTime + Math.max(0.1, (startAtEpoch - Date.now()) / 1000);
    game.start(synchronizedStart);
  } catch (error) {
    stopMiniGame();
    showToast(error.message || "Le morceau n’a pas pu démarrer.");
  }
}

function bindEvents() {
  $("#activate-audio").addEventListener("click", ensureAudio);
  ui.gameFocusToggle.addEventListener("click", () => { void setGameFocusMode(!gameFocusMode); });
  document.addEventListener("fullscreenchange", syncGameFocusAfterFullscreenExit);
  $("#nav-studio").addEventListener("click", () => setActiveView("studio"));
  $("#nav-mini-games").addEventListener("click", () => setActiveView("games"));
  $("#mobile-menu").addEventListener("click", () => {
    if (ui.appMenu.classList.contains("is-open")) closeAppMenu();
    else openAppMenu();
  });
  $("#app-menu-close").addEventListener("click", () => closeAppMenu({ restoreFocus: true }));
  $("#menu-install-app").addEventListener("click", () => {
    closeAppMenu();
    openInstallDialog();
  });
  $("#install-dialog-close").addEventListener("click", closeInstallDialog);
  $("#install-confirm").addEventListener("click", installSonora);
  $("#install-dialog").addEventListener("click", (event) => {
    if (event.target === event.currentTarget) closeInstallDialog();
  });
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    updateInstallAction();
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    updateInstallAction();
  });
  ui.appMenuBackdrop.addEventListener("click", () => closeAppMenu({ restoreFocus: true }));
  ui.appMenu.addEventListener("click", async (event) => {
    const viewButton = event.target.closest("[data-menu-view]");
    if (viewButton) {
      const view = viewButton.dataset.menuView;
      closeAppMenu();
      setActiveView(view);
      return;
    }
    const pageButton = event.target.closest("[data-menu-page]");
    if (pageButton) {
      showMenuPage(pageButton.dataset.menuPage);
      return;
    }
    if (event.target.closest("[data-menu-back]")) {
      showMenuPage("home");
      return;
    }
    const openButton = event.target.closest("[data-open-project]");
    if (openButton) {
      await openSavedProject(openButton.dataset.openProject);
      return;
    }
    const deleteButton = event.target.closest("[data-delete-project]");
    if (deleteButton) {
      const id = deleteButton.dataset.deleteProject;
      const record = await store.loadSavedProject(id);
      const name = record?.name || "cette création";
      if (!window.confirm(`Supprimer « ${name} » de ta bibliothèque ?`)) return;
      await store.deleteSavedProject(id);
      if (activeLibraryId === id) {
        activeLibraryId = null;
        delete project.libraryId;
        await store.save(project);
      }
      await renderSavedProjects();
    }
  });
  $("#menu-open-settings").addEventListener("click", (event) => {
    event.stopPropagation();
    closeAppMenu();
    setMobileMixerOpen(true);
  });
  ui.savedScoreList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-score-play]");
    if (!button) return;
    const songId = button.dataset.scorePlay;
    const mode = button.dataset.scoreMode || "rhythm";
    const difficulty = button.dataset.scoreDifficulty || "standard";
    closeAppMenu();
    startMiniGame(songId, GAME_DIFFICULTIES[difficulty]?.tempoScale || 1, difficulty, null, false, mode);
  });
  $("#menu-save-project").addEventListener("click", saveProjectToLibrary);
  $("#game-result-close").addEventListener("click", closeGameResult);
  $("#game-result-scrim").addEventListener("click", closeGameResult);
  $("#game-filters").addEventListener("click", (event) => {
    const filter = event.target.closest("[data-game-filter]");
    if (!filter) return;
    selectedGameInstrument = filter.dataset.gameFilter;
    $$("[data-game-filter]").forEach((button) => {
      const active = button === filter;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    renderGameCatalog();
  });
  $("#game-difficulty-picker").addEventListener("click", (event) => {
    const button = event.target.closest("[data-game-difficulty]");
    if (!button || !GAME_DIFFICULTIES[button.dataset.gameDifficulty]) return;
    selectedGameDifficulty = button.dataset.gameDifficulty;
    $$("[data-game-difficulty]").forEach((item) => {
      const active = item === button;
      item.classList.toggle("active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    renderGameCatalog();
  });
  $("#game-mode-picker").addEventListener("click", (event) => {
    const flipButton = event.target.closest("[data-flip-game-mode]");
    const face = event.target.closest(".game-mode-face");
    const cardHit = event.target.closest(".game-mode-card");
    const faceTap = (face || cardHit) && !event.target.closest("button");
    const backSelection = event.target.closest(".game-mode-back [data-mode-select]");
    if (flipButton || faceTap || backSelection) {
      const card = (flipButton || face || backSelection || cardHit).closest(".game-mode-card");
      if (backSelection) selectedGameMode = backSelection.dataset.modeSelect;
      const flipped = card.classList.toggle("is-flipped");
      card.querySelector(".game-mode-front").inert = flipped;
      card.querySelector(".game-mode-back").inert = !flipped;
      card.querySelectorAll("[data-flip-game-mode]").forEach((button) => button.setAttribute("aria-expanded", String(flipped)));
      if (backSelection) {
        renderGameCatalog();
        return;
      }
      card.querySelector(flipped ? "[data-mode-select]" : "[data-game-mode]")?.focus({ preventScroll: true });
      return;
    }
    const button = event.target.closest("[data-game-mode], [data-mode-select]");
    const mode = button?.dataset.gameMode || button?.dataset.modeSelect;
    if (!mode || !GAME_MODES[mode]) return;
    selectedGameMode = mode;
    renderGameCatalog();
  });
  ui.gameSongGrid.addEventListener("click", (event) => {
    const flip = event.target.closest("[data-flip-card]");
    const cardHit = event.target.closest(".song-card");
    const backFaceTap = (event.target.closest(".song-card-back") || cardHit?.classList.contains("is-flipped")) && !event.target.closest("button");
    if (flip || backFaceTap) {
      const card = (flip || event.target.closest(".song-card-back") || cardHit).closest(".song-card");
      const flipped = card.classList.toggle("is-flipped");
      card.querySelector(".song-card-front").inert = flipped;
      card.querySelector(".song-card-back").inert = !flipped;
      card.querySelector(".song-card-front").setAttribute("aria-expanded", String(flipped));
      card.querySelector(flipped ? ".song-card-return" : ".song-card-front")?.focus({ preventScroll: true });
      return;
    }
    const playButton = event.target.closest("[data-play-song]");
    if (playButton) startMiniGame(playButton.dataset.playSong, GAME_DIFFICULTIES[selectedGameDifficulty].tempoScale, selectedGameDifficulty, null, false, selectedGameMode);
  });
  $("#game-back-to-catalog").addEventListener("click", async () => {
    await setGameFocusMode(false);
    showGameCatalog();
  });
  $("#game-replay").addEventListener("click", () => activeMiniGame && startMiniGame(activeMiniGame.song.id, activeMiniGame.tempoScale, activeMiniGame.difficulty, null, false, activeMiniGame.mode));
  $("#game-slow").addEventListener("click", () => activeMiniGame && startMiniGame(activeMiniGame.song.id, 0.8, activeMiniGame.difficulty, null, false, activeMiniGame.mode));
  $("#game-next").addEventListener("click", nextMiniGame);
  ui.gameSurface.addEventListener("pointerdown", (event) => {
    const chord = event.target.closest("[data-game-chord]");
    if (chord) {
      event.preventDefault();
      handleMiniGameInput({ chordId: chord.dataset.gameChord });
      return;
    }
    const pad = event.target.closest(".game-drum-grid [data-drum]");
    if (pad) {
      event.preventDefault();
      handleMiniGameInput({ pad: pad.dataset.drum });
      return;
    }
    const note = event.target.closest("[data-game-note]");
    if (note) {
      event.preventDefault();
      handleMiniGameInput({ note: Number(note.dataset.gameNote) });
    }
  });
  ui.chordStrip.addEventListener("click", (event) => {
    const button = event.target.closest("[data-chord-id]");
    if (!button) return;
    const chord = chordsForInstrument(selectedInstrument).find((entry) => entry.id === button.dataset.chordId);
    button.classList.add("is-playing");
    window.setTimeout(() => button.classList.remove("is-playing"), 220);
    button.blur();
    playChord(chord);
  });
  $("#play-button").addEventListener("click", togglePlay);
  $("#stop-button").addEventListener("click", stopTransport);
  $("#restart-button").addEventListener("click", () => {
    if (isPlaying) {
      window.clearInterval(schedulerId);
      window.cancelAnimationFrame(visualFrame);
      startTransport(0);
      pausedStep = 0;
    } else {
      pausedStep = 0;
      transportStartStep = 0;
      setPlayhead(0);
    }
  });
  ui.record.addEventListener("click", toggleRecord);
  ui.metronome.addEventListener("click", () => {
    project.metronome = !project.metronome;
    ui.metronome.setAttribute("aria-pressed", String(project.metronome));
    markChanged();
    showToast(project.metronome ? "Métronome activé." : "Métronome coupé.");
  });
  ui.tempo.addEventListener("change", () => {
    project.tempo = Math.min(240, Math.max(40, Math.round(Number(ui.tempo.value) || 112)));
    ui.tempo.value = project.tempo;
    updateEffectLabels();
    applyProjectFx();
    markChanged();
  });
  $("#tempo-down").addEventListener("click", () => {
    project.tempo = Math.max(40, project.tempo - 1);
    ui.tempo.value = project.tempo;
    updateEffectLabels();
    applyProjectFx();
    markChanged();
  });
  $("#tempo-up").addEventListener("click", () => {
    project.tempo = Math.min(240, project.tempo + 1);
    ui.tempo.value = project.tempo;
    updateEffectLabels();
    applyProjectFx();
    markChanged();
  });
  $$(".instrument-item").forEach((button) => button.addEventListener("click", () => toggleInstrument(button.dataset.instrument)));
  const instrumentPicker = $("#instrument-picker");
  $("#add-instrument").addEventListener("click", () => {
    $("#instrument-picker-bar").textContent = String(selectedBar + 1).padStart(2, "0");
    if (typeof instrumentPicker.showModal === "function") instrumentPicker.showModal();
    else instrumentPicker.classList.add("is-open");
  });
  $("#close-instrument-picker").addEventListener("click", () => {
    if (typeof instrumentPicker.close === "function") instrumentPicker.close();
    else instrumentPicker.classList.remove("is-open");
  });
  instrumentPicker.addEventListener("click", (event) => {
    const option = event.target.closest("[data-add-instrument]");
    if (!option) {
      if (event.target === instrumentPicker && typeof instrumentPicker.close === "function") instrumentPicker.close();
      return;
    }
    const id = option.dataset.addInstrument;
    const wasActive = project.arrangement.clips[id][selectedBar];
    project.arrangement.clips[id][selectedBar] = true;
    toggleInstrument(id);
    renderArrangement();
    if (typeof instrumentPicker.close === "function") instrumentPicker.close();
    else instrumentPicker.classList.remove("is-open");
    showToast(wasActive
      ? `${INSTRUMENTS[id].short} est déjà actif à la mesure ${selectedBar + 1}.`
      : `${INSTRUMENTS[id].short} ajouté à la mesure ${selectedBar + 1}.`);
  });
  $("#octave-down").addEventListener("click", () => {
    currentOctave = Math.max(2, currentOctave - 1);
    renderInstrument();
    renderKeyboard();
  });
  $("#octave-up").addEventListener("click", () => {
    currentOctave = Math.min(6, currentOctave + 1);
    renderInstrument();
    renderKeyboard();
  });
  $("#full-keyboard-toggle").addEventListener("click", () => {
    keyboardFullRange = !keyboardFullRange;
    renderInstrument();
    renderKeyboard();
    if (keyboardFullRange) ui.keyboardViewport.scrollTo({ left: Math.max(0, ui.keyboard.scrollWidth * 0.42), behavior: "smooth" });
  });
  $("#keyboard-toggle").addEventListener("click", (event) => {
    keyboardEnabled = !keyboardEnabled;
    event.currentTarget.classList.toggle("active", keyboardEnabled);
    event.currentTarget.setAttribute("aria-pressed", String(keyboardEnabled));
    event.currentTarget.title = keyboardEnabled ? "Clavier de l'ordinateur activé" : "Clavier de l'ordinateur désactivé";
  });
  ui.sequencer.addEventListener("click", (event) => {
    const cell = event.target.closest(".step-cell");
    if (cell) toggleStep(cell.dataset.row, Number(cell.dataset.step));
  });
  ui.arrangement.addEventListener("click", (event) => {
    const barButton = event.target.closest(".arrangement-bar-select");
    if (barButton) {
      selectArrangementBar(Number(barButton.dataset.selectBar));
      return;
    }
    const clip = event.target.closest(".arrangement-clip");
    if (clip) toggleArrangementClip(clip.dataset.track, Number(clip.dataset.bar));
  });
  $("#add-bar").addEventListener("click", addArrangementBar);
  $("#remove-bar").addEventListener("click", removeArrangementBar);
  $("#clear-button").addEventListener("click", clearPattern);
  $("#pattern-menu").addEventListener("click", restoreStarterGroove);
  ui.projectName.addEventListener("change", updateProjectName);
  ui.projectName.addEventListener("keydown", (event) => {
    if (event.key === "Enter") ui.projectName.blur();
  });
  $("#save-button").addEventListener("click", saveProjectToLibrary);
  $("#share-button").addEventListener("click", shareProject);
  $("#export-button").addEventListener("click", exportWav);
  $("#export-mp3-button").addEventListener("click", exportMp3);
  $("#create-local-room").addEventListener("click", createLocalRoom);
  $("#join-local-room").addEventListener("click", joinLocalRoom);
  $("#leave-local-room").addEventListener("click", leaveLocalRoom);
  $("#local-room-code").addEventListener("keydown", (event) => { if (event.key === "Enter") joinLocalRoom(); });
  $("#copy-room-address").addEventListener("click", async () => {
    const field = $("#local-room-invitation");
    field.select();
    try { await navigator.clipboard.writeText(field.value); }
    catch { document.execCommand("copy"); }
    showToast("Invitation copiée. Envoie-la à ton ami sur le même Wi‑Fi.");
  });

  ui.quantize.addEventListener("change", () => { project.production.quantize = Number(ui.quantize.value); markChanged(); });
  ui.scale.addEventListener("change", () => { project.production.scale = ui.scale.value; updateScaleHints(); markChanged(); });
  ui.root.addEventListener("change", () => { project.production.root = Number(ui.root.value); updateScaleHints(); markChanged(); });
  ui.swing.addEventListener("input", () => {
    project.production.swing = Number(ui.swing.value) / 100;
    ui.swingValue.value = `${ui.swing.value}%`;
    markChanged();
  });
  ui.snapScale.addEventListener("change", () => {
    project.production.snapToScale = ui.snapScale.checked;
    markChanged();
    showToast(project.production.snapToScale ? "Les notes enregistrées suivront la gamme choisie." : "La correction vers la gamme est désactivée.");
  });

  ui.masterSlider.addEventListener("input", () => {
    project.fx.master = Number(ui.masterSlider.value);
    applyProjectFx();
    updateEffectLabels();
  });
  ui.masterSlider.addEventListener("change", markChanged);
  ui.filterSlider.addEventListener("input", () => {
    project.fx.filter = Number(ui.filterSlider.value);
    applyProjectFx();
    updateEffectLabels();
  });
  ui.filterSlider.addEventListener("change", markChanged);
  ui.delaySlider.addEventListener("input", () => {
    project.fx.delay = Number(ui.delaySlider.value);
    applyProjectFx();
    updateEffectLabels();
  });
  ui.delaySlider.addEventListener("change", markChanged);
  ui.delaySync.addEventListener("change", () => {
    project.fx.delaySync = ui.delaySync.value;
    updateEffectLabels();
    applyProjectFx();
    markChanged();
  });
  ui.delayFree.addEventListener("input", () => {
    project.fx.delayTime = Number(ui.delayFree.value);
    applyProjectFx();
    updateEffectLabels();
  });
  ui.delayFree.addEventListener("change", markChanged);
  ui.reverbSlider.addEventListener("input", () => {
    project.fx.reverb = Number(ui.reverbSlider.value);
    applyProjectFx();
    updateEffectLabels();
  });
  ui.reverbSlider.addEventListener("change", markChanged);
  ui.fxPower.addEventListener("click", () => {
    project.fxEnabled = !project.fxEnabled;
    ui.fxPower.classList.toggle("active", project.fxEnabled);
    ui.fxPower.setAttribute("aria-pressed", String(project.fxEnabled));
    applyProjectFx();
    markChanged();
  });
  ui.trackSlider.addEventListener("input", () => {
    project.mixer.trackVolumes[selectedInstrument] = Number(ui.trackSlider.value);
    ui.trackValue.textContent = `${Math.round(Number(ui.trackSlider.value) * 100)}%`;
    engine.setTrackVolume(selectedInstrument, ui.trackSlider.value);
    const channel = ui.mixerChannelStrips.querySelector(`[data-mixer-channel="${selectedInstrument}"]`);
    if (channel) {
      channel.querySelector("[data-mixer-track-volume]").value = ui.trackSlider.value;
      channel.querySelector("[data-channel-volume-value]").textContent = ui.trackValue.textContent;
    }
  });
  ui.trackSlider.addEventListener("change", markChanged);
  ui.trackPan.addEventListener("input", () => {
    const value = Number(ui.trackPan.value);
    project.mixer.trackPans[selectedInstrument] = value;
    ui.panValue.textContent = Math.abs(value) < 0.04 ? "C" : `${Math.round(Math.abs(value) * 100)}% ${value < 0 ? "L" : "R"}`;
    engine.setTrackPan(selectedInstrument, value);
    const channel = ui.mixerChannelStrips.querySelector(`[data-mixer-channel="${selectedInstrument}"]`);
    if (channel) {
      channel.querySelector("[data-mixer-track-pan]").value = String(value);
      channel.querySelector(".mixer-channel-pan output").textContent = ui.panValue.textContent;
    }
  });
  ui.trackPan.addEventListener("change", markChanged);
  $$('input[type="range"]').forEach((range) => {
    range.title = `${range.getAttribute("aria-label") || "Réglage"} · Double-clic pour réinitialiser`;
    range.addEventListener("dblclick", () => {
      range.value = range.defaultValue;
      range.dispatchEvent(new Event("input", { bubbles: true }));
      range.dispatchEvent(new Event("change", { bubbles: true }));
    });
  });
  ui.trackMute.addEventListener("click", () => {
    project.mixer.trackMuted[selectedInstrument] = !project.mixer.trackMuted[selectedInstrument];
    engine.setTrackMute(selectedInstrument, project.mixer.trackMuted[selectedInstrument]);
    syncMixerUI();
    markChanged();
  });
  ui.trackSolo.addEventListener("click", () => {
    soloInstrument = soloInstrument === selectedInstrument ? null : selectedInstrument;
    engine.setSolo(soloInstrument);
    syncMixerUI();
  });
  ui.mixerChannelStrips.addEventListener("input", (event) => {
    const slider = event.target.closest("[data-mixer-track-volume]");
    const panSlider = event.target.closest("[data-mixer-track-pan]");
    if (slider) {
      const id = slider.dataset.mixerTrackVolume;
      const volume = Number(slider.value);
      project.mixer.trackVolumes[id] = volume;
      slider.closest(".mixer-channel-row").querySelector("[data-channel-volume-value]").textContent = `${Math.round(volume * 100)}%`;
      engine.setTrackVolume(id, volume);
      if (id === selectedInstrument) {
        ui.trackSlider.value = String(volume);
        ui.trackValue.textContent = `${Math.round(volume * 100)}%`;
      }
    } else if (panSlider) {
      const id = panSlider.dataset.mixerTrackPan;
      const pan = Number(panSlider.value);
      project.mixer.trackPans[id] = pan;
      const label = Math.abs(pan) < 0.04 ? "C" : `${Math.round(Math.abs(pan) * 100)}% ${pan < 0 ? "L" : "R"}`;
      panSlider.closest(".mixer-channel-pan").querySelector("output").textContent = label;
      engine.setTrackPan(id, pan);
      if (id === selectedInstrument) {
        ui.trackPan.value = String(pan);
        ui.panValue.textContent = label;
      }
    }
  });
  ui.mixerChannelStrips.addEventListener("change", (event) => {
    if (event.target.matches("[data-mixer-track-volume], [data-mixer-track-pan]")) markChanged();
  });
  ui.mixerChannelStrips.addEventListener("click", (event) => {
    const select = event.target.closest("[data-mixer-track-select]");
    const mute = event.target.closest("[data-mixer-track-mute]");
    const solo = event.target.closest("[data-mixer-track-solo]");
    if (select) {
      toggleInstrument(select.dataset.mixerTrackSelect);
      return;
    }
    if (mute) {
      const id = mute.dataset.mixerTrackMute;
      project.mixer.trackMuted[id] = !project.mixer.trackMuted[id];
      engine.setTrackMute(id, project.mixer.trackMuted[id]);
      syncMixerUI();
      markChanged();
    } else if (solo) {
      const id = solo.dataset.mixerTrackSolo;
      soloInstrument = soloInstrument === id ? null : id;
      engine.setSolo(soloInstrument);
      syncMixerUI();
    }
  });
  $$(".drum-pad").forEach((pad) => pad.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    playDrum(pad.dataset.drum);
  }));
  $("#mixer-collapse").addEventListener("click", (event) => {
    const collapsed = $("#mixer-panel").classList.toggle("collapsed");
    event.currentTarget.setAttribute("aria-expanded", String(!collapsed));
    event.currentTarget.setAttribute("aria-label", collapsed ? "Développer le mixeur" : "Réduire le mixeur");
    event.currentTarget.title = collapsed ? "Développer" : "Réduire";
  });
  document.addEventListener("click", (event) => {
    const panel = $("#mixer-panel");
    if (!panel.classList.contains("mobile-open")) return;
    if (panel.contains(event.target) || ui.appMenu.contains(event.target)) return;
    setMobileMixerOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (ui.appMenu.classList.contains("is-open")) closeAppMenu({ restoreFocus: true });
    else if (!ui.gameResultOverlay.classList.contains("hidden")) closeGameResult();
    else if (gameFocusMode) void setGameFocusMode(false);
    else if ($("#mixer-panel").classList.contains("mobile-open")) setMobileMixerOpen(false);
  });
  bindPianoPointerEvents();
  bindKeyboardShortcuts();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && engine.context && engine.context.state !== "running") ensureAudio();
  });
}

bindEvents();
updateInstallAction();
registerAppServiceWorker();
const invitedRoomCode = new URLSearchParams(window.location.search).get("room");
if (invitedRoomCode) {
  $("#local-room-code").value = invitedRoomCode.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}
loadProject();
