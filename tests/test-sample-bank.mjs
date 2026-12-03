import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getSampleRegion, startSampleVoice } from "../src/sample-bank.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(await readFile(path.join(root, "assets/samples/sample-map.json"), "utf8"));
const expected = ["piano", "guitar", "ukulele", "bass", "accordion", "drums"];
assert.deepEqual(Object.keys(manifest).sort(), expected.sort(), "Les six familles ont une banque locale.");

for (const [instrument, bank] of Object.entries(manifest)) {
  const file = path.resolve(root, "src", bank.sprite);
  const bytes = await readFile(file);
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF", `${instrument}: conteneur WAV RIFF`);
  assert.equal(bytes.toString("ascii", 8, 12), "WAVE", `${instrument}: format WAV`);
  const channels = bytes.readUInt16LE(22);
  const sampleRate = bytes.readUInt32LE(24);
  const bitsPerSample = bytes.readUInt16LE(34);
  const dataLength = bytes.readUInt32LE(40);
  const duration = dataLength / (sampleRate * channels * bitsPerSample / 8);
  assert.ok(duration > 0, `${instrument}: durée audio positive`);
  assert.ok(bank.regions.length > 0, `${instrument}: zones de notes présentes`);
  for (const region of bank.regions) {
    assert.ok(region.offset >= 0 && region.duration > 0, `${instrument}: zone valide`);
    assert.ok(region.offset + region.duration <= duration + 0.01, `${instrument}: zone entièrement dans le WAV`);
  }
  console.log(`✓ ${instrument}: ${bank.regions.length} zones · ${bytes.length} octets`);
}

const testRegion = { lo: 48, hi: 48, root: 48, tune: 0, offset: 1, duration: 0.25, loop: false };
const bank = { buffer: {}, regions: [testRegion] };
assert.equal(getSampleRegion(bank, 48), testRegion);

const makeParam = () => ({ setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
let started;
let stopped;
const source = {
  playbackRate: makeParam(),
  connect() {},
  start(...args) { started = args; },
  stop(time) { stopped = time; },
};
const context = { createBufferSource: () => source, createGain: () => ({ gain: makeParam(), connect() {} }) };
startSampleVoice(context, {}, bank, 48, 0.8, 10, { oneShot: true });
assert.deepEqual(started, [10, 1], "Le sample démarre dans la zone demandée.");
assert.equal(stopped, 10.27, "Le one-shot s'arrête à la fin de sa zone avec une courte marge.");
console.log("✓ Les percussions one-shot s’arrêtent avant la zone suivante du sprite.");
