import assert from "node:assert/strict";
import { GAME_SONGS } from "../src/game-data.js";
import { RhythmGame } from "../src/rhythm-game.js";
import { DRUMS, INSTRUMENTS } from "../src/model.js";

let timerId = 0;
globalThis.window = {
  setInterval: () => ++timerId,
  clearInterval: () => {},
};

function createEngine() {
  const calls = [];
  return {
    context: { currentTime: 0, state: "running" },
    calls,
    click: (...args) => calls.push(["click", ...args]),
    triggerNote: (...args) => calls.push(["note", ...args]),
    triggerDrum: (...args) => calls.push(["drum", ...args]),
    triggerError: (...args) => calls.push(["error", ...args]),
  };
}

function createGame(mode, { song = GAME_SONGS[0], difficulty = "standard", vsFriend = false } = {}) {
  const engine = createEngine();
  const changes = [];
  const game = new RhythmGame({ song, engine, mode, difficulty, vsFriend, onChange: (_game, reason, detail) => changes.push({ reason, detail }) });
  return { game, engine, changes };
}

function eventInput(event) {
  if (event.chordId) return { chordId: event.chordId };
  if (event.pad) return { pad: event.pad };
  return { note: event.note };
}

function advanceToInput(game, engine) {
  game.start();
  engine.context.currentTime = game.startAt;
  game.scheduleAhead();
  game.advance();
  if (game.mode === "trapNotes") {
    engine.context.currentTime = game.gameOrigin;
    game.scheduleAhead();
    game.advance();
  } else if (game.mode === "memory" || game.mode === "grooveMirror") {
    engine.context.currentTime = game.memoryStartsAt;
    game.scheduleAhead();
    game.advance();
  }
}

function playAllEvents(game, engine) {
  for (const event of game.events) {
    if (game.state.status === "complete") break;
    engine.context.currentTime = event.time;
    game.scheduleAhead();
    game.handleInput(eventInput(event));
    assert.equal(event.resolved, true, `${game.mode} accepte la bonne note ${event.index + 1}`);
  }
  if (game.state.status !== "complete") {
    const last = game.events.at(-1);
    engine.context.currentTime = last.time + game.maxWindow + 0.19;
    game.advance();
  }
}

for (const mode of ["rhythm", "memory", "fallingDuel", "trapNotes", "chordRush", "melodyGap", "grooveMirror"]) {
  const song = mode === "fallingDuel" ? { ...GAME_SONGS[0], id: "1234567" } : GAME_SONGS[0];
  const { game, engine } = createGame(mode, { song });
  advanceToInput(game, engine);
  playAllEvents(game, engine);
  assert.equal(game.state.status, "complete", `${mode} termine une phrase jouée sans erreur`);
  assert.equal(game.state.faults, 0, `${mode} ne pénalise pas une entrée correcte`);
  assert.equal(game.state.score, 100, `${mode} attribue la totalité des points à une partie parfaite`);
  assert.equal(game.state.stars, 3, `${mode} accorde trois étoiles sans faute`);
  assert.ok(engine.calls.some(([kind]) => kind === "note" || kind === "drum"), `${mode} joue les notes validées`);
}

for (const song of GAME_SONGS) {
  const { game } = createGame("trapNotes", { song });
  const instrument = INSTRUMENTS[song.instrument];
  const used = new Set(song.notes.map((event) => instrument.kind === "drums" ? event.pad : event.note));
  const expectedTrapCount = song.notes.filter((_, index) => index % 2 === 1).length;
  assert.equal(game.traps.length, expectedTrapCount, `${song.title} prépare ses notes pièges`);
  for (const trap of game.traps) {
    if (instrument.kind === "drums") {
      assert.ok(DRUMS.some(({ id }) => id === trap.pad), `${song.title}: le piège est un pad existant`);
      assert.ok(!used.has(trap.pad), `${song.title}: le piège ne ressemble à aucun pad de la mélodie`);
    } else {
      assert.ok(Number.isInteger(trap.note) && !used.has(trap.note), `${song.title}: le piège a une note distincte de la mélodie`);
      if (instrument.surface === "fretboard") {
        assert.ok(Number.isInteger(trap.string) && Number.isInteger(trap.fret), `${song.title}: le piège pointe vers une case jouable`);
        assert.equal(instrument.tuning[trap.string] + trap.fret, trap.note, `${song.title}: la case produit la note piège affichée`);
        assert.ok(trap.fret >= 0 && trap.fret <= 12, `${song.title}: la case est dans le manche visible`);
      } else if (instrument.surface === "buttons") {
        assert.ok(trap.note >= 60 && trap.note <= 83, `${song.title}: le piège est sur le clavier d’accordéon visible`);
      } else {
        assert.ok(trap.note >= 60 && trap.note <= 72, `${song.title}: le piège est sur le clavier de jeu visible`);
      }
    }
  }
}

const trapSong = GAME_SONGS.find((song) => song.instrument === "piano" && song.notes.length >= 12);
const trapRun = createGame("trapNotes", { song: trapSong });
advanceToInput(trapRun.game, trapRun.engine);
for (const [index, trap] of trapRun.game.traps.slice(0, 5).entries()) {
  trapRun.engine.context.currentTime = trap.time;
  trapRun.game.scheduleAhead();
  trapRun.game.handleInput(eventInput(trap));
  assert.equal(trapRun.game.state.lives, 4 - index, "Chaque piège retiré enlève une vie");
  if (trapRun.game.state.status === "complete") break;
}
assert.equal(trapRun.game.state.lives, 0, "Les cinq vies sont retirées après cinq pièges");
assert.equal(trapRun.game.state.status, "complete", "La partie se termine après la cinquième erreur");
assert.equal(trapRun.game.state.outcome, "lost", "Toucher cinq pièges fait perdre la partie");

const friendRun = createGame("fallingDuel", { song: { ...GAME_SONGS[0], id: "friend" }, vsFriend: true });
advanceToInput(friendRun.game, friendRun.engine);
const firstFriendEvent = friendRun.game.events[0];
friendRun.engine.context.currentTime = firstFriendEvent.time;
friendRun.game.handleInput(eventInput(firstFriendEvent));
friendRun.game.registerOpponentAction({ index: firstFriendEvent.index, hit: true, score: 100, hits: 1 });
assert.ok(friendRun.changes.some(({ reason }) => reason === "local-action"), "Le duel relaie les actions du joueur au partenaire");
assert.equal(friendRun.game.state.speedLevel, 1, "Deux réussites sur la même note accélèrent le duel");

const timingRun = createGame("rhythm");
advanceToInput(timingRun.game, timingRun.engine);
const first = timingRun.game.events[0];
timingRun.engine.context.currentTime = first.time + 0.1;
timingRun.game.handleInput(eventInput(first));
assert.equal(timingRun.game.state.lastGrade, "good", "La fenêtre intermédiaire reconnaît Bien joué");
const second = timingRun.game.events[1];
timingRun.engine.context.currentTime = second.time;
timingRun.game.handleInput({ note: 99 });
assert.equal(timingRun.game.state.combo, 0, "Une fausse note remet le combo à zéro");
assert.ok(timingRun.engine.calls.some(([kind]) => kind === "error"), "Une fausse note déclenche le retour sonore discret");
timingRun.game.handleInput(eventInput(second));
assert.equal(timingRun.game.state.hits, 2, "Une fausse note ne bloque pas la suite de la mélodie");

console.log(`✓ Les sept modes terminent une partie parfaite et notent leurs entrées.`);
console.log(`✓ Notes pièges jouables, hors mélodie, testées pour les ${GAME_SONGS.length} morceaux.`);
console.log(`✓ Vies, combo, duel à deux, accélération et fenêtres de précision vérifiés.`);
