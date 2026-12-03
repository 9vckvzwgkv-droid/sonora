import { INSTRUMENTS } from "./model.js";

export const CHORDS = {
  keyboard: [
    { id: "c", name: "Do majeur", notes: [60, 64, 67] },
    { id: "dm", name: "Ré mineur", notes: [62, 65, 69] },
    { id: "em", name: "Mi mineur", notes: [64, 67, 71] },
    { id: "f", name: "Fa majeur", notes: [65, 69, 72] },
    { id: "g", name: "Sol majeur", notes: [67, 71, 74] },
    { id: "am", name: "La mineur", notes: [69, 72, 76] },
    { id: "bdim", name: "Si diminué", notes: [71, 74, 77] },
  ],
  guitar: [
    { id: "c", name: "Do majeur", notes: [48, 52, 55, 60, 64] },
    { id: "dm", name: "Ré mineur", notes: [50, 57, 62, 65, 69] },
    { id: "em", name: "Mi mineur", notes: [40, 47, 52, 55, 59, 64] },
    { id: "f", name: "Fa majeur", notes: [41, 48, 53, 57, 60, 65] },
    { id: "g", name: "Sol majeur", notes: [43, 50, 55, 59, 62, 67] },
    { id: "am", name: "La mineur", notes: [45, 52, 57, 60, 64] },
    { id: "bdim", name: "Si diminué", notes: [47, 53, 59, 62] },
  ],
  ukulele: [
    { id: "c", name: "Do majeur", notes: [60, 64, 67, 72] },
    { id: "dm", name: "Ré mineur", notes: [62, 65, 69] },
    { id: "em", name: "Mi mineur", notes: [64, 67, 71] },
    { id: "f", name: "Fa majeur", notes: [60, 65, 69] },
    { id: "g", name: "Sol majeur", notes: [62, 67, 71, 74] },
    { id: "am", name: "La mineur", notes: [60, 64, 69] },
    { id: "bdim", name: "Si diminué", notes: [59, 62, 65] },
  ],
};

export const CHORD_RUSH_SEQUENCE = ["c", "f", "g", "am"];

export function getChordNotes(chordId, instrumentId) {
  const family = INSTRUMENTS[instrumentId]?.chords || "keyboard";
  return CHORDS[family]?.find((chord) => chord.id === chordId)?.notes
    || CHORDS.keyboard.find((chord) => chord.id === chordId)?.notes
    || [];
}
