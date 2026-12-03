const makeNotes = (notes) => notes.map((note, index) => ({ beat: index * 1.25, note }));
const makeFretNotes = (notes, tuning) => notes.map((note, index) => {
  const string = tuning.findIndex((openNote) => note >= openNote && note <= openNote + 12);
  return { beat: index * 1.25, note, string: Math.max(0, string), fret: string < 0 ? 0 : note - tuning[string] };
});
const makePads = (pads) => pads.map((pad, index) => ({ beat: index * 1.25, pad }));

export const GAME_DIFFICULTY_PROFILES = {
  relaxed: {
    label: "Détente", tempoScale: 0.82, tempoLabel: "−18 %", timingMs: 420,
    memoryNotes: 4, botAccuracy: 70,
    timingWindows: [
      { limit: 0.15, grade: "perfect", weight: 1 },
      { limit: 0.28, grade: "good", weight: 0.84 },
      { limit: 0.42, grade: "close", weight: 0.62 },
    ],
  },
  standard: {
    label: "Standard", tempoScale: 1, tempoLabel: "Tempo normal", timingMs: 270,
    memoryNotes: 6, botAccuracy: 84,
    timingWindows: [
      { limit: 0.075, grade: "perfect", weight: 1 },
      { limit: 0.16, grade: "good", weight: 0.84 },
      { limit: 0.27, grade: "close", weight: 0.62 },
    ],
  },
  expert: {
    label: "Expert", tempoScale: 1.12, tempoLabel: "+12 %", timingMs: 160,
    memoryNotes: "all", botAccuracy: 94,
    timingWindows: [
      { limit: 0.045, grade: "perfect", weight: 1 },
      { limit: 0.095, grade: "good", weight: 0.84 },
      { limit: 0.16, grade: "close", weight: 0.62 },
    ],
  },
};

export const GAME_INSTRUMENTS = [
  { id: "piano", label: "Piano", icon: "keys" },
  { id: "guitar", label: "Guitare", icon: "strings" },
  { id: "drums", label: "Batterie", icon: "drums" },
  { id: "ukulele", label: "Ukulélé", icon: "strings" },
  { id: "accordion", label: "Accordéon", icon: "buttons" },
];

export const GAME_SONGS = [
  {
    id: "aurore-clemente", instrument: "piano", title: "Aurore clémentine", style: "Pop lumineuse", level: "Débutant", bpm: 104,
    duration: "0:12", accent: "#f2a366", secondary: "#e45e7d", description: "Une mélodie douce qui s’éveille note après note.",
    lesson: "Écoute la pulsation, puis enchaîne les notes blanches sans te presser.", harmonyRoots: [48, 53, 55], notes: makeNotes([60, 64, 67, 64, 62, 65, 69, 65]),
  },
  {
    id: "pluie-detoiles", instrument: "piano", title: "Pluie d’étoiles", style: "Dream pop", level: "Intermédiaire", bpm: 112,
    duration: "0:16", accent: "#a493f0", secondary: "#59c5cf", description: "Des notes qui montent et retombent comme une pluie de lumière.",
    lesson: "Repère les changements de hauteur et garde une main légère sur le clavier.", harmonyRoots: [48, 55, 53], notes: makeNotes([60, 62, 64, 67, 69, 72, 69, 67, 64, 62]),
  },
  {
    id: "piano-de-minuit", instrument: "piano", title: "Piano de minuit", style: "Cinématique", level: "Avancé", bpm: 96,
    duration: "0:19", accent: "#c37ce8", secondary: "#526cce", description: "Une petite phrase nocturne entre tension et apaisement.",
    lesson: "La phrase alterne des sauts et des retours : anticipe la prochaine note.", harmonyRoots: [48, 46, 53], notes: makeNotes([60, 67, 65, 62, 64, 69, 67, 64, 62, 65, 60, 64]),
  },
  {
    id: "rive-electrique", instrument: "guitar", title: "Rive électrique", style: "Indie rock", level: "Débutant", bpm: 108,
    duration: "0:13", accent: "#6cd4b1", secondary: "#3779ad", description: "Un riff clair à jouer corde après corde, avec un son qui scintille.",
    lesson: "Trouve chaque note sur le manche. Les points lumineux indiquent la corde et la case.", harmonyRoots: [48, 53, 43],
    notes: [
      { beat: 0, note: 60, string: 1, fret: 1 }, { beat: 1.25, note: 63, string: 2, fret: 8 },
      { beat: 2.5, note: 67, string: 2, fret: 12 }, { beat: 3.75, note: 65, string: 1, fret: 6 },
      { beat: 5, note: 63, string: 2, fret: 8 }, { beat: 6.25, note: 60, string: 1, fret: 1 },
      { beat: 7.5, note: 67, string: 2, fret: 12 }, { beat: 8.75, note: 72, string: 0, fret: 8 },
    ],
  },
  {
    id: "route-des-pins", instrument: "guitar", title: "Route des pins", style: "Folk", level: "Intermédiaire", bpm: 100,
    duration: "0:16", accent: "#d8ae68", secondary: "#58a58a", description: "Une promenade folk au rythme régulier et chaleureux.",
    lesson: "Joue les notes une à une en suivant le tempo, sans laisser sonner la case voisine.", harmonyRoots: [45, 48, 53],
    notes: [
      { beat: 0, note: 60, string: 1, fret: 1 }, { beat: 1.25, note: 64, string: 1, fret: 5 },
      { beat: 2.5, note: 67, string: 2, fret: 12 }, { beat: 3.75, note: 69, string: 0, fret: 5 },
      { beat: 5, note: 67, string: 2, fret: 12 }, { beat: 6.25, note: 64, string: 1, fret: 5 },
      { beat: 7.5, note: 62, string: 1, fret: 3 }, { beat: 8.75, note: 60, string: 1, fret: 1 },
      { beat: 10, note: 64, string: 1, fret: 5 }, { beat: 11.25, note: 67, string: 2, fret: 12 },
    ],
  },
  {
    id: "verre-fume", instrument: "guitar", title: "Verre fumé", style: "Blues doux", level: "Avancé", bpm: 92,
    duration: "0:20", accent: "#e07e68", secondary: "#8e5ab4", description: "Un motif blues tout en nuances, avec quelques notes qui piquent.",
    lesson: "La note aiguë est le repère du motif. Prépare le déplacement avant qu’elle ne s’allume.", harmonyRoots: [48, 43, 53],
    notes: [
      { beat: 0, note: 60, string: 1, fret: 1 }, { beat: 1.25, note: 63, string: 2, fret: 8 },
      { beat: 2.5, note: 65, string: 1, fret: 6 }, { beat: 3.75, note: 66, string: 0, fret: 2 },
      { beat: 5, note: 67, string: 2, fret: 12 }, { beat: 6.25, note: 65, string: 1, fret: 6 },
      { beat: 7.5, note: 63, string: 2, fret: 8 }, { beat: 8.75, note: 60, string: 1, fret: 1 },
      { beat: 10, note: 67, string: 2, fret: 12 }, { beat: 11.25, note: 72, string: 0, fret: 8 },
      { beat: 12.5, note: 67, string: 2, fret: 12 }, { beat: 13.75, note: 60, string: 1, fret: 1 },
    ],
  },
  {
    id: "premier-groove", instrument: "drums", title: "Premier groove", style: "Pop / 4 temps", level: "Débutant", bpm: 100,
    duration: "0:12", accent: "#c98ee0", secondary: "#5c82d7", description: "Une pulsation simple pour prendre le rythme et trouver le kick.",
    lesson: "Le kick lance la phrase, la caisse claire répond. Les cymbales gardent le mouvement.", harmonyRoots: [48, 43],
    notes: makePads(["kick", "hat", "snare", "hat", "kick", "hat", "snare", "hat"]),
  },
  {
    id: "disco-pluie", instrument: "drums", title: "Disco sous la pluie", style: "Disco", level: "Intermédiaire", bpm: 116,
    duration: "0:16", accent: "#e8c35f", secondary: "#e982a8", description: "Un groove dansant qui fait dialoguer les fûts et les charlestons.",
    lesson: "Garde le kick bien régulier. Le charleston ouvert donne son éclat à la fin de la phrase.", harmonyRoots: [48, 43, 53],
    notes: makePads(["kick", "hat", "snare", "hat", "kick", "openhat", "snare", "hat", "kick", "hat"]),
  },
  {
    id: "poussiere-de-scene", instrument: "drums", title: "Poussière de scène", style: "Rock", level: "Avancé", bpm: 124,
    duration: "0:18", accent: "#ef8b5a", secondary: "#b44f76", description: "Un break de batterie compact avec crash, toms et grosse caisse.",
    lesson: "Prépare le break : le crash ouvre la mesure, puis les toms conduisent au kick final.", harmonyRoots: [43, 48, 46],
    notes: makePads(["crash", "kick", "hat", "snare", "tomHigh", "tomMid", "tomLow", "kick", "crash", "snare", "hat", "kick"]),
  },
  {
    id: "ciel-tropical", instrument: "ukulele", title: "Ciel tropical", style: "Pop acoustique", level: "Débutant", bpm: 100,
    duration: "0:12", accent: "#68d2b2", secondary: "#e5bf74", description: "Un motif solaire joué sur les quatre cordes du petit ukulélé.",
    lesson: "Les notes sont au début du manche : joue souplement et laisse résonner les cordes.", harmonyRoots: [48, 53, 55], notes: makeFretNotes([60, 64, 67, 72, 67, 64, 62, 60], [69, 64, 60, 67]),
  },
  {
    id: "plage-de-verre", instrument: "ukulele", title: "Plage de verre", style: "Indie folk", level: "Intermédiaire", bpm: 108,
    duration: "0:15", accent: "#62b9cf", secondary: "#edaa71", description: "Une mélodie claire qui monte doucement vers les aigus.",
    lesson: "Repère les cases 2 à 7 et garde un mouvement régulier de la main droite.", harmonyRoots: [48, 55, 53], notes: makeFretNotes([67, 69, 72, 74, 72, 69, 67, 64, 60, 64], [69, 64, 60, 67]),
  },
  {
    id: "aloha-du-soir", instrument: "ukulele", title: "Aloha du soir", style: "Hawaïen", level: "Avancé", bpm: 114,
    duration: "0:18", accent: "#d8a76a", secondary: "#76c9be", description: "Une phrase plus agile qui traverse les cordes et les cases.",
    lesson: "Prépare tes changements de position et vise le centre de chaque case.", harmonyRoots: [48, 53, 43], notes: makeFretNotes([60, 64, 67, 69, 72, 74, 76, 72, 69, 67, 64, 60], [69, 64, 60, 67]),
  },
  {
    id: "bal-du-village", instrument: "accordion", title: "Bal du village", style: "Valse française", level: "Débutant", bpm: 96,
    duration: "0:13", accent: "#e7b66a", secondary: "#ba82c9", description: "Une petite valse chaleureuse à jouer sur le clavier de boutons.",
    lesson: "Les touches sont rangées par notes chromatiques : suis les éclats sans quitter la pulsation.", harmonyRoots: [48, 53, 55], notes: makeNotes([60, 64, 67, 64, 62, 65, 69, 65]),
  },
  {
    id: "valse-des-lanternes", instrument: "accordion", title: "Valse des lanternes", style: "Musette", level: "Intermédiaire", bpm: 104,
    duration: "0:16", accent: "#cf8dc1", secondary: "#e5bd73", description: "Un thème de bal qui alterne petits sauts et retours chantants.",
    lesson: "Anticipe la note aiguë puis reviens au centre du clavier à boutons.", harmonyRoots: [48, 55, 53], notes: makeNotes([60, 67, 65, 64, 69, 72, 69, 67, 64, 62]),
  },
  {
    id: "dernier-metro", instrument: "accordion", title: "Dernier métro", style: "Cinématique", level: "Avancé", bpm: 110,
    duration: "0:19", accent: "#b18be6", secondary: "#65b9b0", description: "Une mélodie nocturne qui traverse tout le clavier de boutons.",
    lesson: "La phrase est plus longue : garde les yeux sur le prochain halo et relâche chaque bouton.", harmonyRoots: [48, 46, 53], notes: makeNotes([60, 62, 67, 65, 69, 72, 74, 72, 69, 67, 64, 60]),
  },
];

