import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFile(path.join(root, file), "utf8");
const manifest = JSON.parse(await read("manifest.json"));
const html = await read("index.html");
const worker = await read("service-worker.js");
const host = await read("local-host.py");
const hostAllowlist = host.match(/PUBLIC_FILES\s*=\s*\{([\s\S]*?)\n\}/)?.[1];
assert.ok(hostAllowlist, "Le serveur local définit les fichiers publiés");
const publicFiles = new Set([...hostAllowlist.matchAll(/"([^\"]+)"/g)].map((match) => match[1]));

assert.equal(manifest.display, "standalone", "L’application s’ouvre sans barre de navigateur");
assert.equal(manifest.start_url, "./", "L’adresse de démarrage reste relative à l’installation");
assert.equal(manifest.theme_color, "#0F1115", "La barre système reprend le thème sombre du studio");
assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192" && icon.type === "image/png"));
assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "maskable"));
for (const icon of manifest.icons) {
  const file = icon.src.replace(/^\.\//, "");
  const png = await readFile(path.join(root, file));
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${file} est un PNG valide`);
  assert.equal(png.readUInt32BE(16), Number(icon.sizes.split("x")[0]), `${file} a les dimensions déclarées`);
}

const shellBlock = worker.match(/const APP_SHELL\s*=\s*\[([\s\S]*?)\n\];/)?.[1];
assert.ok(shellBlock, "Le service hors ligne déclare son cache d’application");
const shellPaths = [...shellBlock.matchAll(/"([^\"]+)"/g)].map((match) => match[1]);
assert.ok(shellPaths.length >= 18, "Le cache contient les modules, styles et icônes de Sonora");
for (const url of shellPaths) {
  const file = url === "./" ? "index.html" : url.replace(/^\.\//, "");
  await stat(path.join(root, file));
  assert.ok(publicFiles.has(file), `${file} est également autorisé par le serveur local`);
}

assert.match(html, /rel="manifest"\s+href="\.\/manifest\.json"/);
assert.match(html, /apple-mobile-web-app-capable/);
assert.match(html, /id="menu-install-app"/);
assert.match(html, /id="install-dialog"/);
assert.match(worker, /request\.mode\s*===\s*"navigate"/);
assert.match(worker, /request\.headers\.has\("range"\)/, "Les requêtes audio segmentées gardent un accès réseau direct");
assert.match(worker, /url\.pathname\.startsWith\("\/api\/"\)/, "Le relais de jeu n’est pas intercepté par le cache");
assert.match(await read("src/main.js"), /navigator\.serviceWorker\.register\("\.\/service-worker\.js"/);
assert.match(await read("src/main.js"), /beforeinstallprompt/);
assert.match(await read("src/main.js"), /requestFullscreen/);
assert.match(await read("styles.css"), /\.app-shell\.game-focus-mode #games-view/);

console.log(`✓ PWA installable · ${shellPaths.length} ressources vérifiées · icônes 192/512 · cache local et mode concentré`);
