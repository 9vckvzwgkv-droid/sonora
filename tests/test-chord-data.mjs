import assert from "node:assert/strict";
import { CHORDS, getChordNotes } from "../src/chord-data.js";
import { INSTRUMENTS } from "../src/model.js";

const expectedPitchClasses = {
  c: [0, 4, 7], dm: [2, 5, 9], em: [4, 7, 11], f: [0, 5, 9],
  g: [2, 7, 11], am: [0, 4, 9], bdim: [2, 5, 11],
};

for (const family of ["keyboard", "guitar", "ukulele"]) {
  assert.equal(CHORDS[family].length, 7, `${family}: sept accords accessibles`);
  for (const [id, expected] of Object.entries(expectedPitchClasses)) {
    const notes = getChordNotes(id, family === "keyboard" ? "piano" : family);
    assert.deepEqual([...new Set(notes.map((note) => note % 12))].sort((a, b) => a - b), expected, `${family} ${id}: notes de l’accord correctes`);
  }
}

assert.deepEqual(getChordNotes("c", "guitar"), [48, 52, 55, 60, 64], "Do guitare sans note étrangère à l’accord.");
assert.deepEqual(getChordNotes("c", "accordion"), [60, 64, 67], "L’accordéon reprend les triades clavier.");
assert.equal(INSTRUMENTS.bass.chords, null, "La basse n’affiche pas d’accords.");
assert.equal(INSTRUMENTS.drums.chords, null, "La batterie n’affiche pas d’accords.");
console.log("✓ Accords mélodiquement cohérents et voicings unifiés pour les surfaces et le mode de jeu.");
