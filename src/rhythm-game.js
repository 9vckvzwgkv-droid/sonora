import { CHORD_RUSH_SEQUENCE, getChordNotes } from "./chord-data.js";
import { GAME_DIFFICULTY_PROFILES } from "./game-data.js";
import { DRUMS, INSTRUMENTS } from "./model.js";

const MODES = new Set(["rhythm", "memory", "fallingDuel", "trapNotes", "chordRush", "melodyGap", "grooveMirror"]);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export class RhythmGame {
  constructor({ song, engine, tempoScale = 1, difficulty = "standard", mode = "rhythm", vsFriend = false, onChange = () => {} }) {
    this.song = song;
    this.engine = engine;
    this.tempoScale = clamp(tempoScale, 0.5, 1.25);
    this.difficulty = GAME_DIFFICULTY_PROFILES[difficulty] ? difficulty : "standard";
    this.mode = MODES.has(mode) ? mode : "rhythm";
    this.vsFriend = Boolean(vsFriend && this.mode === "fallingDuel");
    const difficultyProfile = GAME_DIFFICULTY_PROFILES[this.difficulty];
    this.timingWindows = difficultyProfile.timingWindows;
    this.onChange = onChange;
    this.beatSeconds = 60 / (song.bpm * this.tempoScale);
    this.maxWindow = this.timingWindows.at(-1).limit;
    this.sourceNotes = [...song.notes];
    if (this.mode === "memory" || this.mode === "grooveMirror") {
      const count = difficultyProfile.memoryNotes === "all" ? song.notes.length : difficultyProfile.memoryNotes;
      this.sourceNotes = this.sourceNotes.slice(0, count);
    }
    this.autoEvents = this.mode === "melodyGap" ? this.sourceNotes.filter((_, index) => index % 2 === 0) : [];
    let activeNotes = this.mode === "melodyGap" ? this.sourceNotes.filter((_, index) => index % 2 === 1) : this.sourceNotes;
    if (this.mode === "chordRush") {
      activeNotes = this.sourceNotes.filter((_, index) => index % 2 === 0).map((event, index) => {
        const chordId = CHORD_RUSH_SEQUENCE[index % CHORD_RUSH_SEQUENCE.length];
        const notes = getChordNotes(chordId, song.instrument);
        const shift = ["guitar", "ukulele"].includes(song.instrument) ? 0 : (Math.floor((event.note - 60) / 12) * 12);
        return { ...event, chordId, chordNotes: notes.map((note) => note + shift) };
      });
    }
    this.events = activeNotes.map((event, index) => ({ ...event, index, time: 0, resolved: false, botResolved: false, botCueScheduled: false }));
    this.traps = this.mode === "trapNotes" ? this.makeTraps() : [];
    this.autoEvents = this.autoEvents.map((event) => ({ ...event, time: 0 }));
    this.state = {
      status: "ready", countdown: 3, score: 0, accuracy: 0, hits: 0, misses: 0,
      wrongInputs: 0, faults: 0, combo: 0, maxCombo: 0, activeIndex: -1,
      targetIndex: -1, lastGrade: "", rank: "C", stars: 0, lives: 5,
      botHits: 0, botMisses: 0, botScore: 0, opponentScore: 0, opponentHits: 0,
      speedLevel: 0, gunTarget: "",
    };
    this.startAt = 0;
    this.gameOrigin = 0;
    this.memoryStartsAt = 0;
    this.cues = [];
    this.nextCue = 0;
    this.timer = null;
    this.lastCountdown = null;
    this.memoryIndex = 0;
    this.opponentEvents = new Map();
  }

  makeTraps() {
    const instrument = INSTRUMENTS[this.song.instrument];
    const positions = instrument.kind === "drums"
      ? DRUMS.map(({ id }) => ({ pad: id }))
      : instrument.surface === "fretboard"
        ? instrument.tuning.flatMap((openNote, string) => Array.from({ length: 13 }, (_, fret) => ({
          note: openNote + fret,
          string,
          fret,
        })))
        : instrument.surface === "buttons"
          ? Array.from({ length: 24 }, (_, offset) => ({ note: 60 + offset }))
          : Array.from({ length: 13 }, (_, offset) => ({ note: 60 + offset }));
    const used = new Set(this.song.notes.map((event) => instrument.kind === "drums" ? event.pad : event.note));
    const safePositions = positions.filter((position) => !used.has(instrument.kind === "drums" ? position.pad : position.note));
    if (!safePositions.length) return [];
    return this.song.notes.filter((_, index) => index % 2 === 1).map((event, index) => ({
      ...event,
      ...safePositions[index % safePositions.length],
      beat: event.beat - 0.45,
      time: 0,
      warned: false,
      resolved: false,
    }));
  }

  start(startAtAudioTime = null) {
    const context = this.engine.context;
    if (!context) throw new Error("Le moteur audio doit être activé avant de lancer un mini-jeu.");
    this.stop();
    this.startAt = startAtAudioTime == null
      ? context.currentTime + this.beatSeconds * 3 + 0.025
      : Math.max(context.currentTime + 0.1, startAtAudioTime);
    const lastBeat = this.song.notes.at(-1)?.beat ?? 0;
    this.gameOrigin = this.mode === "trapNotes"
      ? this.startAt + (lastBeat + 2.2) * this.beatSeconds
      : this.startAt;
    this.events.forEach((event) => { event.time = this.gameOrigin + event.beat * this.beatSeconds; });
    this.autoEvents.forEach((event) => { event.time = this.startAt + event.beat * this.beatSeconds; });
    this.traps.forEach((event) => { event.time = this.gameOrigin + event.beat * this.beatSeconds; });
    this.memoryStartsAt = (this.events.at(-1)?.time ?? this.startAt) + this.beatSeconds * 0.85;
    this.makeCues();
    this.state.status = "countdown";
    this.state.countdown = 3;
    this.state.activeIndex = 0;
    this.state.targetIndex = -1;
    this.emit("start");
    this.timer = window.setInterval(() => {
      this.scheduleAhead();
      this.advance();
    }, 25);
    this.scheduleAhead();
    this.advance();
  }

  makeCues() {
    this.cues = [];
    for (let count = 3; count > 0; count -= 1) this.cues.push({ time: this.startAt - count * this.beatSeconds, kind: "count", accent: count === 3 });
    if (this.mode === "memory" || this.mode === "grooveMirror") {
      this.sourceNotes.forEach((event) => this.cues.push({ time: this.startAt + event.beat * this.beatSeconds, kind: "memory-note", event }));
      this.memoryStartsAt = (this.sourceNotes.at(-1)?.beat || 0) * this.beatSeconds + this.startAt + this.beatSeconds * 0.85;
    } else if (this.mode === "trapNotes") {
      this.song.notes.forEach((event) => this.cues.push({ time: this.startAt + event.beat * this.beatSeconds, kind: "preview-note", event }));
    } else {
      this.autoEvents.forEach((event) => this.cues.push({ time: event.time, kind: "auto-note", event }));
      if (this.mode !== "fallingDuel" && this.mode !== "chordRush") {
        for (let beat = 0, index = 0; beat <= (this.song.notes.at(-1)?.beat ?? 0) + 0.001; beat += 2.5, index += 1) {
          const root = this.song.harmonyRoots?.[index % (this.song.harmonyRoots?.length || 1)];
          if (Number.isFinite(root)) this.cues.push({ time: this.mode === "trapNotes" ? this.gameOrigin + beat * this.beatSeconds : this.startAt + beat * this.beatSeconds, kind: "backing", root, index });
        }
      }
    }
    this.cues.sort((left, right) => left.time - right.time);
    this.nextCue = 0;
  }

  scheduleAhead() {
    const context = this.engine.context;
    if (!context || this.state.status === "complete") return;
    const horizon = context.currentTime + 0.12;
    while (this.nextCue < this.cues.length && this.cues[this.nextCue].time <= horizon) {
      const cue = this.cues[this.nextCue++];
      if (cue.kind === "count") {
        this.engine.click(cue.accent, cue.time);
      } else if (["memory-note", "preview-note", "auto-note"].includes(cue.kind)) {
        this.playEvent(cue.event, cue.time, 0.64);
      } else if (cue.kind === "backing") {
        this.engine.triggerNote(cue.root, "bass", 0.2, this.beatSeconds * 0.76, cue.time);
        if (cue.index % 2 === 0) [cue.root + 12, cue.root + 16, cue.root + 19].forEach((note) => this.engine.triggerNote(note, "synth", 0.12, this.beatSeconds * 2.1, cue.time));
      }
    }
  }

  playEvent(event, time, velocity = 0.78) {
    if (event?.pad) this.engine.triggerDrum(event.pad, velocity, time);
    else if (event?.chordNotes) event.chordNotes.forEach((note, index) => this.engine.triggerNote(note, this.song.instrument, velocity * 0.7, Math.min(0.52, this.beatSeconds * 1.15), time + index * 0.012));
    else if (Number.isFinite(event?.note)) this.engine.triggerNote(event.note, this.song.instrument, velocity, Math.min(0.42, this.beatSeconds * 0.72), time);
  }

  advance() {
    const now = this.engine.context?.currentTime;
    if (now == null || this.state.status === "complete" || this.state.status === "ready") return;
    if (this.state.status === "countdown") {
      const remaining = this.startAt - now;
      if (remaining <= 0) {
        this.state.status = this.mode === "memory" || this.mode === "grooveMirror" ? "demo" : this.mode === "trapNotes" ? "preview" : "playing";
        this.state.countdown = 0;
        this.emit(this.mode === "trapNotes" ? "preview" : this.mode === "memory" || this.mode === "grooveMirror" ? "memory-demo" : "playing");
      } else {
        const countdown = Math.min(3, Math.ceil(remaining / this.beatSeconds));
        if (countdown !== this.lastCountdown) {
          this.lastCountdown = countdown;
          this.state.countdown = countdown;
          this.emit("countdown");
        }
      }
    }
    if (this.mode === "memory") {
      if (this.state.status === "demo" && now >= this.memoryStartsAt) {
        this.state.status = "memorizing";
        this.memoryIndex = 0;
        this.state.activeIndex = 0;
        this.emit("memory-start");
      }
      return;
    }
    if (this.mode === "grooveMirror") {
      if (this.state.status === "demo" && now >= this.memoryStartsAt) {
        this.state.status = "memorizing";
        this.state.activeIndex = 0;
        const playStart = now + this.beatSeconds * 0.65;
        this.events.forEach((event) => { event.time = playStart + event.beat * this.beatSeconds; });
        this.emit("groove-start");
      }
      if (this.state.status === "demo") return;
    }
    if (this.mode === "trapNotes" && this.state.status === "preview" && now >= this.gameOrigin) {
      this.state.status = "playing";
      this.state.activeIndex = 0;
      this.emit("trap-start");
    }
    if (this.mode === "fallingDuel") this.advanceDuel(now);
    for (const trap of this.traps) {
      if (!trap.warned && now >= trap.time - 0.32 && now <= trap.time + this.maxWindow) {
        trap.warned = true;
        this.emit("trap-warning", { trap });
      }
      if (!trap.resolved && now > trap.time + this.maxWindow) trap.resolved = true;
    }
    for (const event of this.events) {
      if (!event.resolved && now > event.time + this.maxWindow) this.resolveMiss(event);
    }
    const next = this.events.find((event) => !event.resolved);
    const activeStatus = this.mode === "trapNotes" ? this.state.status === "playing" : this.state.status === "playing";
    const targetIndex = activeStatus && next && now >= next.time - 0.34 && now <= next.time + this.maxWindow ? next.index : -1;
    if (targetIndex !== this.state.targetIndex) {
      this.state.targetIndex = targetIndex;
      this.state.activeIndex = next?.index ?? -1;
      this.emit("target");
    }
    const last = this.events.at(-1);
    if (!next && last && now >= last.time + this.maxWindow + 0.18) this.finish();
  }

  advanceDuel(now) {
    this.events.forEach((event) => {
      if (!this.vsFriend) this.setBotResult(event);
      if (!this.vsFriend && event.botHit && !event.botCueScheduled && event.time <= now + 0.12) {
        event.botCueScheduled = true;
        this.playEvent(event, event.time, 0.46);
      }
      if (!event.botResolved && now >= event.time) {
        event.botResolved = true;
        if (this.vsFriend) return;
        if (event.botHit) {
          this.state.botHits += 1;
          this.state.botScore = Math.min(100, this.state.botScore + 100 / this.events.length);
          this.emit("bot-hit", { event });
          if (event.playerHit) this.speedUp(event);
        } else {
          this.state.botMisses += 1;
          this.state.gunTarget = "bot";
          this.emit("bot-miss", { event });
        }
      }
    });
  }

  setBotResult(event) {
    if (event.botHit !== undefined) return;
    const quality = GAME_DIFFICULTY_PROFILES[this.difficulty].botAccuracy;
    event.botHit = ((event.index * 37 + this.song.id.length * 11) % 100) < quality;
  }

  speedUp(event) {
    if (this.mode !== "fallingDuel" || event.speedApplied) return;
    event.speedApplied = true;
    this.state.speedLevel = Math.min(8, this.state.speedLevel + 1);
    const factor = 1 + this.state.speedLevel * 0.055;
    let priorBeat = event.beat;
    let nextTime = event.time;
    this.events.filter((candidate) => !candidate.resolved && candidate.index > event.index).forEach((candidate) => {
      nextTime += Math.max(0.12, candidate.beat - priorBeat) * this.beatSeconds / factor;
      candidate.time = nextTime;
      priorBeat = candidate.beat;
    });
    this.emit("speed-up", { event, factor });
  }

  handleInput(input) {
    if (this.state.status === "complete" || this.state.status === "ready") return;
    if (this.mode === "memory") {
      this.handleMemoryInput(input);
      return;
    }
    this.advance();
    if (this.state.status === "complete") return;
    const now = this.engine.context?.currentTime;
    if (now == null) return;
    if (this.mode === "trapNotes") {
      const trap = this.traps.find((event) => !event.resolved && this.matches(event, input) && Math.abs(now - event.time) <= this.maxWindow);
      if (trap) {
        trap.resolved = true;
        this.state.lives -= 1;
        this.state.faults += 1;
        this.state.wrongInputs += 1;
        this.state.combo = 0;
        this.engine.triggerError?.();
        this.emit("trap-hit", { trap, lives: this.state.lives });
        if (this.state.lives <= 0) this.finish("lost");
        return;
      }
    }
    const matches = (event) => this.mode === "chordRush" ? input.chordId === event.chordId : this.matches(event, input);
    const matching = this.events.filter((event) => !event.resolved && matches(event)).map((event) => ({ event, offset: now - event.time })).sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset));
    const candidate = matching.find(({ offset }) => Math.abs(offset) <= this.maxWindow);
    if (!candidate) {
      this.state.wrongInputs += 1;
      this.state.faults += 1;
      this.state.combo = 0;
      this.engine.triggerError?.();
      const tooEarly = matching.find(({ offset }) => offset < -this.maxWindow);
      this.emit("fault", { input, timing: tooEarly ? "early" : "wrong", event: tooEarly?.event });
      return;
    }
    const { event, offset } = candidate;
    const timing = this.timingWindows.find((window) => Math.abs(offset) <= window.limit) ?? this.timingWindows.at(-1);
    const grade = timing.grade === "close" ? offset < 0 ? "early" : "late" : timing.grade;
    event.resolved = true;
    event.playerHit = true;
    this.state.hits += 1;
    this.state.combo += 1;
    this.state.maxCombo = Math.max(this.state.maxCombo, this.state.combo);
    this.state.score = clamp(this.state.score + 100 / this.events.length * timing.weight, 0, 100);
    this.state.accuracy = Math.round(this.state.score);
    this.state.lastGrade = grade;
    if (event.chordNotes) event.chordNotes.forEach((note, index) => this.engine.triggerNote(note, this.song.instrument, 0.78, Math.min(0.62, this.beatSeconds), now + 0.006 + index * 0.012));
    else this.playEvent(event, now + 0.006, 0.82);
    if (this.mode === "fallingDuel") {
      if (this.vsFriend) {
        if (event.opponentHit) this.speedUp(event);
      } else {
        this.setBotResult(event);
        if (!event.botResolved && event.botHit) {
          event.botResolved = true;
          this.state.botHits += 1;
          this.state.botScore = Math.min(100, this.state.botScore + 100 / this.events.length);
          this.speedUp(event);
        } else if (event.botResolved && event.botHit) this.speedUp(event);
      }
      this.state.gunTarget = "";
    }
    this.state.activeIndex = this.events.find((entry) => !entry.resolved)?.index ?? -1;
    this.state.targetIndex = -1;
    this.emit("hit", { event, grade, offset, points: 100 / this.events.length * timing.weight });
    if (this.vsFriend) this.emit("local-action", { index: event.index, hit: true, score: this.state.score, hits: this.state.hits });
    this.advance();
  }

  registerOpponentAction(action = {}) {
    if (this.mode !== "fallingDuel" || !Number.isInteger(action.index)) return;
    const event = this.events[action.index];
    if (!event) return;
    event.opponentResolved = true;
    event.opponentHit = Boolean(action.hit);
    this.state.opponentScore = Math.max(0, Math.min(100, Number(action.score) || 0));
    this.state.opponentHits = Math.max(0, Number(action.hits) || 0);
    if (!event.opponentHit) {
      this.state.gunTarget = "opponent";
      this.emit("opponent-miss", { event });
    } else if (event.playerHit) this.speedUp(event);
    this.emit("opponent-score", { event });
  }

  matches(event, input) {
    return event.pad ? input.pad === event.pad : input.note === event.note;
  }

  handleMemoryInput(input) {
    this.advance();
    if (this.state.status !== "memorizing") return;
    const event = this.events[this.memoryIndex];
    if (!event) return;
    if (!this.matches(event, input)) {
      this.state.wrongInputs += 1;
      this.state.faults += 1;
      this.state.combo = 0;
      this.state.accuracy = Math.round(this.state.hits / (this.state.hits + this.state.wrongInputs) * 100);
      this.state.score = this.state.accuracy;
      this.engine.triggerError?.();
      this.emit("memory-fault", { event, input, position: this.memoryIndex + 1 });
      return;
    }
    event.resolved = true;
    this.state.hits += 1;
    this.state.combo += 1;
    this.state.maxCombo = Math.max(this.state.maxCombo, this.state.combo);
    this.state.accuracy = Math.round(this.state.hits / (this.state.hits + this.state.wrongInputs) * 100);
    this.state.score = this.state.accuracy;
    this.state.lastGrade = "perfect";
    this.playEvent(event, this.engine.context.currentTime + 0.006, 0.82);
    this.memoryIndex += 1;
    if (this.memoryIndex >= this.events.length) {
      this.state.accuracy = Math.round(this.state.hits / (this.state.hits + this.state.wrongInputs) * 100);
      this.finish();
      return;
    }
    this.state.activeIndex = this.memoryIndex;
    this.emit("memory-hit", { event, position: this.memoryIndex });
  }

  resolveMiss(event) {
    if (event.resolved) return;
    event.resolved = true;
    event.missed = true;
    this.state.misses += 1;
    this.state.faults += 1;
    this.state.combo = 0;
    this.state.activeIndex = this.events.find((entry) => !entry.resolved)?.index ?? -1;
    this.state.targetIndex = -1;
    if (this.mode === "fallingDuel") {
      this.state.gunTarget = "player";
      if (this.vsFriend) this.onChange(this, "local-action", { index: event.index, hit: false, score: this.state.score, hits: this.state.hits });
    }
    this.emit("miss", { event });
  }

  finish(outcome = "complete") {
    if (this.state.status === "complete") return;
    this.state.status = "complete";
    this.state.outcome = outcome;
    if (this.mode !== "memory" && this.mode !== "grooveMirror") this.state.accuracy = Math.round(this.state.score);
    if (outcome === "lost") this.state.accuracy = Math.round(this.state.score);
    this.state.rank = this.state.accuracy >= 96 && this.state.faults === 0 ? "S"
      : this.state.accuracy >= 85 ? "A" : this.state.accuracy >= 65 ? "B" : "C";
    this.state.stars = this.state.faults === 0 && outcome !== "lost" ? 3 : this.state.accuracy >= 75 ? 2 : this.state.accuracy >= 50 ? 1 : 0;
    this.state.targetIndex = -1;
    this.state.activeIndex = -1;
    this.stop();
    this.emit("finish");
  }

  emit(reason, detail = {}) {
    this.onChange(this, reason, detail);
  }

  stop() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }
}
