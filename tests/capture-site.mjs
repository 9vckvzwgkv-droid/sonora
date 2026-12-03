import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = path.join(root, "artifacts", "site-review");
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
};
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", "http://127.0.0.1");
    const pathname = decodeURIComponent(url.pathname);
    const relative = pathname === "/" ? "index.html" : pathname.slice(1);
    const file = path.resolve(root, relative);
    if (file !== root && !file.startsWith(`${root}${path.sep}`))
      throw new Error("Chemin invalide");
    const body = await readFile(file);
    response.writeHead(200, {
      "content-type":
        mimeTypes[path.extname(file)] || "application/octet-stream",
    });
    response.end(body);
  } catch {
    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
});

const checks = [];
const screenshots = [];
const pageErrors = [];
const loadedSampleFiles = new Set();
let browser;

function check(name, passed, details = "") {
  assert.ok(passed, name);
  checks.push({ name, passed: true, details });
  console.log(`✓ ${name}${details ? ` — ${details}` : ""}`);
}

async function capture(page, name) {
  const file = path.join(outputDir, `${name}.png`);
  await page.screenshot({
    path: file,
    fullPage: false,
    animations: "disabled",
  });
  screenshots.push(path.relative(root, file));
}

async function waitForGameScreen(page) {
  await page
    .locator("#game-play-panel:not(.hidden)")
    .waitFor({ state: "visible" });
  await page.locator("#game-surface").waitFor({ state: "visible" });
}

async function clickWhitePianoKey(page, note) {
  const key = page.locator(`#piano-keyboard .piano-white-key[data-note="${note}"]`);
  const box = await key.boundingBox();
  assert.ok(box, `La touche blanche ${note} est visible`);
  await key.click({ position: { x: 3, y: Math.max(1, box.height * 0.88) } });
}

async function selectInstrumentAndWaitForSample(page, instrument, sampleFile) {
  const sampleResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname.endsWith(`/assets/samples/${sampleFile}`);
  }, { timeout: 30000 });
  await page.locator(`.instrument-item[data-instrument="${instrument}"]`).click();
  assert.equal((await sampleResponse).ok(), true, `${sampleFile} se charge depuis le dossier local`);
}

async function main() {
  await mkdir(outputDir, { recursive: true });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address();
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    viewport: { width: 1365, height: 900 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.pathname.startsWith("/assets/samples/") && url.pathname.endsWith(".wav") && response.ok()) {
      loadedSampleFiles.add(path.basename(url.pathname));
    }
  });

  await page.goto(pathToFileURL(path.join(root, "index.html")).href, {
    waitUntil: "domcontentloaded",
  });
  check(
    "L’ouverture directe explique comment lancer Sonora dans Safari",
    await page.locator("#file-mode-notice").isVisible(),
  );
  await capture(page, "00-guide-lancement-safari");

  await page.goto(`http://127.0.0.1:${port}/`, {
    waitUntil: "domcontentloaded",
  });
  await page.locator("#studio-view").waitFor({ state: "visible" });
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistrations())
    .some((registration) => Boolean(registration.active || registration.installing || registration.waiting)));
  const appManifest = await page.evaluate(async () => {
    const response = await fetch("./manifest.json");
    return response.ok ? response.json() : null;
  });
  check(
    "Sonora possède un manifeste d’application installable",
    appManifest?.name?.includes("Sonora")
      && appManifest.display === "standalone"
      && appManifest.icons.some((icon) => icon.sizes === "192x192")
      && appManifest.icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "maskable"),
  );
  check(
    "L’application prépare son usage hors ligne",
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations())
      .some((registration) => [registration.active, registration.installing, registration.waiting]
        .some((worker) => worker?.scriptURL.endsWith("/service-worker.js")))),
  );
  await page.evaluate(async () => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), { timeout: 30000 });
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  check("Le studio s’ouvre hors ligne après son premier chargement", await page.locator("#studio-view").isVisible());
  await context.setOffline(false);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#studio-view").waitFor({ state: "visible" });
  await capture(page, "01-studio-premier-lancement");
  check("Le studio s’ouvre", await page.locator("#play-button").isVisible());

  const pianoSampleResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith("/assets/samples/upright-piano.wav"),
  { timeout: 30000 });
  await page.locator("#activate-audio").click();
  await page.locator("#audio-gate").waitFor({ state: "hidden" });
  await pianoSampleResponse;
  check(
    "Le premier clic active le moteur audio",
    await page.locator("#audio-gate").isHidden(),
  );
  check("Le mixeur affiche les contrôles de toutes les pistes", (await page.locator("#mixer-channel-strips .mixer-channel-row").count()) === 7);
  await clickWhitePianoKey(page, 60);
  await page.locator('#chord-strip [data-chord-id="c"]').click();
  check(
    "Les touches et les accords répondent",
    (await page.locator("#playing-readout").innerText()).includes("Do majeur"),
  );
  await capture(page, "02-studio-actif-piano-accords");

  await page.locator("#add-instrument").click();
  await page
    .locator('#instrument-picker [data-add-instrument="guitar"]')
    .click();
  check(
    "Ajouter une piste active la guitare dans l’arrangement",
    (await page
      .locator(
        '#arrangement-grid .arrangement-clip[data-track="guitar"][data-bar="0"].active',
      )
      .count()) === 1,
  );
  await selectInstrumentAndWaitForSample(page, "guitar", "classical-guitar.wav");
  check(
    "Le manche de guitare est jouable",
    (await page.locator("#piano-keyboard .guitar-fret").count()) === 78,
  );
  check("Les accords guitare ont leur propre voicing", (await page.locator("#chord-strip [data-chord-id]").count()) === 7);
  await capture(page, "03-studio-guitare");
  await selectInstrumentAndWaitForSample(page, "drums", "synthesizer-percussion.wav");
  check(
    "Le kit de batterie affiche ses neuf pads",
    (await page.locator("#drum-panel .drum-pad").count()) === 9,
  );
  check("La batterie ne propose pas de faux accords", await page.locator("#chord-strip").isHidden());
  await capture(page, "04-studio-batterie-sequenceur");
  await selectInstrumentAndWaitForSample(page, "bass", "picked-bass.wav");
  check("La basse a son manche et n’affiche pas d’accords", (await page.locator("#piano-keyboard .guitar-fret").count()) === 52 && await page.locator("#chord-strip").isHidden());
  await selectInstrumentAndWaitForSample(page, "ukulele", "ukulele.wav");
  check("L’ukulélé ténor a quatre cordes et ses positions d’accord", (await page.locator("#piano-keyboard .guitar-fret").count()) === 52 && (await page.locator("#chord-strip [data-chord-id]").count()) === 7 && (await page.locator("#octave-label").innerText()).includes("TÉNOR"));
  await selectInstrumentAndWaitForSample(page, "accordion", "button-accordion.wav");
  check("L’accordéon affiche son clavier à boutons et ses accords", (await page.locator("#piano-keyboard .accordion-note-button").count()) === 24 && (await page.locator("#chord-strip [data-chord-id]").count()) === 7);
  await page.locator('.instrument-item[data-instrument="piano"]').click();
  check("Les échantillons des six familles sont chargés localement", ["upright-piano.wav", "classical-guitar.wav", "synthesizer-percussion.wav", "picked-bass.wav", "ukulele.wav", "button-accordion.wav"].every((file) => loadedSampleFiles.has(file)));

  const wavDownloadPromise = page.waitForEvent("download", { timeout: 45000 });
  await page.locator("#export-button").click();
  const wavDownload = await wavDownloadPromise;
  await wavDownload.saveAs(path.join(outputDir, "studio-export.wav"));
  check("Le WAV exporté contient de l’audio", (await stat(path.join(outputDir, "studio-export.wav"))).size > 100000);
  check(
    "L’export WAV produit un fichier",
    Boolean(wavDownload.suggestedFilename()),
  );
  const mp3DownloadPromise = page.waitForEvent("download", { timeout: 45000 });
  await page.locator("#export-mp3-button").click();
  const mp3Download = await mp3DownloadPromise;
  await mp3Download.saveAs(path.join(outputDir, "studio-export.mp3"));
  check(
    "L’export MP3 produit un fichier",
    Boolean(mp3Download.suggestedFilename()),
  );

  await page.locator("#mobile-menu").click();
  await page.locator("#app-menu-panel.is-open").waitFor({ state: "visible" });
  check(
    "Le menu burger est également accessible sur ordinateur",
    (await page.locator("#app-menu-panel").getAttribute("aria-hidden")) ===
      "false",
  );
  await page.locator("#menu-install-app").click();
  check("Le menu présente l’installation de Sonora", await page.locator("#install-dialog[open]").isVisible()
    && (await page.locator("#install-instructions").innerText()).length > 20);
  await page.locator("#install-dialog-close").click();
  await page.locator("#mobile-menu").click();
  await page.locator("#app-menu-panel.is-open").waitFor({ state: "visible" });
  await capture(page, "05-menu-ordinateur");
  await page.locator("#app-menu-close").click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#mobile-menu").click();
  await page.locator("#app-menu-panel.is-open").waitFor({ state: "visible" });
  check(
    "Le menu burger s’ouvre sur téléphone",
    (await page.locator("#mobile-menu").getAttribute("aria-expanded")) ===
      "true",
  );
  await capture(page, "05-menu-mobile");
  await page.locator('[data-menu-page="library"]').click();
  await page.locator("#menu-save-project").click();
  await page.locator(".saved-project-card").waitFor({ state: "visible" });
  check(
    "La bibliothèque enregistre la session",
    (await page.locator(".saved-project-card").count()) === 1,
  );
  await capture(page, "06-mes-creations");
  await page.locator(".saved-project-open").click();
  await page.locator("#app-menu-panel.is-open").waitFor({ state: "hidden" });

  await page.locator("#mobile-menu").click();
  await page.locator("#menu-open-settings").click();
  await page.locator("#mixer-panel.mobile-open").waitFor({ state: "visible" });
  check(
    "Les réglages audio s’ouvrent depuis le menu",
    await page.locator("#master-slider").isVisible(),
  );
  await page.locator("#advanced-production summary").click();
  check(
    "Les réglages de gamme, quantification et swing sont accessibles",
    await page.locator("#scale-select").isVisible()
      && await page.locator("#quantize-select").isVisible()
      && await page.locator("#swing-slider").isVisible()
      && await page.locator("#snap-scale-checkbox").isVisible()
      && await page.locator("#delay-sync-select").isVisible(),
  );
  await capture(page, "07-mixeur-mobile");
  await page.locator("#mobile-menu").click();
  await page.locator("#app-menu-panel.is-open").waitFor({ state: "visible" });
  await page.locator("#app-menu-home [data-menu-view='games']").click();
  await page.locator("#game-catalog").waitFor({ state: "visible" });
  const mobileInstruments = await page.locator("#game-filters").evaluate((filters) => ({
    count: filters.querySelectorAll("[data-game-filter]").length,
    visible: [...filters.querySelectorAll("[data-game-filter]")].every((button) => {
      const rect = button.getBoundingClientRect();
      const parent = filters.getBoundingClientRect();
      return rect.left >= parent.left && rect.right <= parent.right;
    }),
    scrollWidth: filters.scrollWidth,
    clientWidth: filters.clientWidth,
  }));
  check("Les cinq instruments sont visibles dans le sélecteur mobile", mobileInstruments.count === 5
    && mobileInstruments.visible && mobileInstruments.scrollWidth <= mobileInstruments.clientWidth + 1);
  check(
    "Le menu ouvre le catalogue des mini-jeux",
    (await page.locator("#game-song-grid .song-card").count()) === 3,
  );
  check(
    "Les commandes pour un salon Wi‑Fi à deux sont présentes",
    await page.locator("#create-local-room").isVisible() && await page.locator("#join-local-room").isVisible()
      && (await page.locator("#leave-local-room").count()) === 1,
  );
  check(
    "Les sept modes de mini-jeu sont proposés",
    (await page.locator("#game-mode-picker .game-mode-card").count()) === 7,
  );
  const gameModeCovers = await page.locator("#game-mode-picker [data-mode-cover]").evaluateAll((covers) => covers.map((cover) => cover.dataset.modeCover));
  check("Chaque mini-jeu possède sa propre pochette", gameModeCovers.length === 7 && new Set(gameModeCovers).size === 7);
  const gameModeAccents = await page.locator("#game-mode-picker .game-mode-card").evaluateAll((cards) => cards.map((card) => card.style.getPropertyValue("--mode-accent")));
  check("Chaque pochette possède sa propre couleur", gameModeAccents.length === 7 && new Set(gameModeAccents).size === 7);
  const rhythmModeCard = page.locator('#game-mode-picker [data-mode-card="rhythm"]');
  await rhythmModeCard.locator(".game-mode-front-copy h3").click();
  await page.waitForFunction(() => {
    const card = document.querySelector('#game-mode-picker [data-mode-card="rhythm"]');
    return card.classList.contains("is-flipped")
      && getComputedStyle(card.querySelector(".game-mode-front")).visibility === "visible"
      && getComputedStyle(card.querySelector(".game-mode-back")).visibility === "visible"
      && getComputedStyle(card.querySelector(".game-mode-front")).backfaceVisibility === "hidden"
      && getComputedStyle(card.querySelector(".game-mode-back")).backfaceVisibility === "hidden";
  });
  const rhythmGuide = await rhythmModeCard.locator(".game-mode-back").innerText();
  check(
    "La pochette retournée explique le mode et les trois niveaux",
    await rhythmModeCard.evaluate((card) => card.classList.contains("is-flipped"))
      && rhythmGuide.includes("Joue les notes")
      && ["±420 ms", "±270 ms", "±160 ms"].every((window) => rhythmGuide.includes(window)),
  );
  const flippedCardLayout = await rhythmModeCard.evaluate((card) => {
    const cardHeight = Number.parseFloat(getComputedStyle(card.querySelector(".game-mode-card-flipper")).height);
    const frontStyle = getComputedStyle(card.querySelector(".game-mode-front"));
    const back = card.querySelector(".game-mode-back");
    const backHeight = Number.parseFloat(getComputedStyle(back).height);
    return {
      height: cardHeight,
      frontPreservedFor3d: frontStyle.visibility === "visible" && frontStyle.backfaceVisibility === "hidden",
      backPosition: getComputedStyle(back).position,
      backFits: back.scrollHeight <= back.clientHeight + 1,
      backHeight,
    };
  });
  check(
    "Le verso papier reste contenu sans faire disparaître la pochette pendant la rotation",
    flippedCardLayout.height >= 390 && flippedCardLayout.height <= 440
      && flippedCardLayout.frontPreservedFor3d && flippedCardLayout.backPosition === "absolute" && flippedCardLayout.backFits
      && Math.abs(flippedCardLayout.height - flippedCardLayout.backHeight) < 1,
  );
  await page.locator("#toast").evaluate((toast) => toast.classList.remove("show"));
  await capture(page, "07b-mini-jeux-notice-mobile");
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.waitForTimeout(600);
  await capture(page, "07c-mini-jeux-notice-desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.setViewportSize({ width: 320, height: 720 });
  const narrowNotice = await rhythmModeCard.evaluate((card) => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
    noticeFits: card.querySelector(".game-mode-back").scrollHeight <= card.querySelector(".game-mode-back").clientHeight + 1,
  }));
  check("La notice reste lisible sur un petit écran sans défilement horizontal", narrowNotice.documentWidth === narrowNotice.viewportWidth && narrowNotice.noticeFits);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await rhythmModeCard.locator(".game-mode-rule").click();
  check(
    "Un second toucher sur le verso retourne la pochette",
    !(await rhythmModeCard.evaluate((card) => card.classList.contains("is-flipped"))),
  );
  await page.locator('[data-game-difficulty="expert"]').click();
  check(
    "La difficulté Expert se sélectionne",
    (await page.locator('[data-game-difficulty="expert"]').getAttribute("aria-pressed")) === "true"
      && (await page.locator("#game-song-grid .song-play-button").first().innerText()).includes("Expert")
      && (await page.locator('#game-mode-picker [data-mode-card="rhythm"] [data-mode-difficulty="expert"]').getAttribute("class")).includes("is-current"),
  );
  await page.locator('[data-game-difficulty="standard"]').click();

  await page.locator('[data-game-filter="piano"]').click();
  await page.locator("#game-song-grid .song-card-front .song-card-title").first().click();
  check(
    "La carte de morceau se retourne",
    (await page.locator("#game-song-grid .song-card.is-flipped").count()) === 1,
  );
  await capture(page, "08-mini-jeux-carte-retournee");
  await page.locator("#game-song-grid .song-card-back h3").first().click();
  check("Un second toucher sur le mini-cours retourne la pochette", (await page.locator("#game-song-grid .song-card.is-flipped").count()) === 0);
  for (const [instrument, name, surface] of [
    ["guitar", "guitare", '#game-surface .game-guitar-board .guitar-fret'],
    ["drums", "batterie", "#game-surface .game-drum-grid .drum-pad"],
    ["ukulele", "ukulélé", "#game-surface .game-ukulele-board .guitar-fret"],
    ["accordion", "accordéon", "#game-surface .game-accordion-board .accordion-note-button"],
  ]) {
    await page.locator(`[data-game-filter="${instrument}"]`).click();
    await page.locator("#game-song-grid .song-play-button").first().click();
    await waitForGameScreen(page);
    await capture(page, `09-mini-jeu-${name}`);
    check(
      `Le mini-jeu ${name} affiche sa surface dédiée`,
      (await page.locator(surface).count()) > 0,
    );
    await page.locator("#game-back-to-catalog").click();
  }

  await page.locator('[data-game-filter="piano"]').click();
  await page.locator("#game-song-grid .song-play-button").first().click();
  await waitForGameScreen(page);
  check(
    "Le jeu démarre avec son compte à rebours",
    await page
      .locator("#game-prompt-note")
      .innerText()
      .then((text) => text.length > 0),
  );
  const activeArcadeColor = await page.locator("#game-play-panel").evaluate((panel) => getComputedStyle(panel).getPropertyValue("--arcade-accent").trim());
  check("La partie applique sa palette arcade au mode choisi", activeArcadeColor === "#ffbf5b");
  check("Le mini-jeu entre directement dans la scène concentrée", await page.locator(".app-shell.game-focus-mode").count() === 1
    && (await page.locator("#game-focus-toggle").getAttribute("aria-pressed")) === "true");
  check("Le mode concentré masque l’accueil arcade", await page.locator(".app-shell.game-focus-mode .games-hero").isHidden());
  await capture(page, "09b-mini-jeu-mode-concentre");
  await page.locator("#game-focus-toggle").click();
  check("Le bouton quitte proprement la scène de jeu", await page.locator(".app-shell.game-focus-mode").count() === 0);
  await page
    .locator("#game-result-overlay:not(.hidden)")
    .waitFor({ state: "visible", timeout: 45000 });
  await page.waitForTimeout(1250);
  const cardLayout = await page
    .locator(".game-result-modal")
    .evaluate((card) => {
      const rect = card.getBoundingClientRect();
      const columns = getComputedStyle(
        card.querySelector(".game-result-details"),
      )
        .gridTemplateColumns.trim()
        .split(/\s+/).length;
      const details = card.querySelector(".game-result-details");
      const firstDetailWidth = details.firstElementChild.getBoundingClientRect().width;
      const detailsWidth = details.getBoundingClientRect().width;
      return {
        centerX: rect.x + rect.width / 2,
        centerY: rect.y + rect.height / 2,
        viewportWidth: innerWidth,
        viewportHeight: innerHeight,
        width: rect.width,
        columns,
        firstDetailWidth,
        detailsWidth,
        detailLabelFont: Math.min(...[...document.querySelectorAll(".game-result-details span")].map((label) => Number.parseFloat(getComputedStyle(label).fontSize))),
        actionFont: Number.parseFloat(getComputedStyle(document.querySelector("#game-replay")).fontSize),
        rank: card.dataset.rank,
        animation: getComputedStyle(card).animationName,
      };
    });
  assert.ok(
    Math.abs(cardLayout.centerX - cardLayout.viewportWidth / 2) <= 2,
    "La carte de score est centrée horizontalement",
  );
  assert.ok(
    Math.abs(cardLayout.centerY - cardLayout.viewportHeight / 2) <= 2,
    "La carte de score est centrée verticalement",
  );
  check(
    "La note arrive dans une petite carte centrée et lisible",
    cardLayout.width <= 410 && cardLayout.columns === 3 && cardLayout.firstDetailWidth < cardLayout.detailsWidth / 2 && cardLayout.detailLabelFont >= 8 && cardLayout.actionFont >= 9,
    `${Math.round(cardLayout.width)} px · ${cardLayout.rank} · libellés ${cardLayout.detailLabelFont} px`,
  );
  check(
    "La carte tourne avant d’afficher le résultat",
    cardLayout.animation === "scoreCardFlip",
  );
  await capture(page, "10-resultat-mini-jeu-centre");
  await page.locator("#game-result-close").click();
  await page.locator("#game-result-overlay").waitFor({ state: "hidden" });
  await page.locator("#game-back-to-catalog").click();
  await page.locator('[data-game-mode="memory"]').click();
  await page.locator("#game-song-grid .song-play-button").first().click();
  await waitForGameScreen(page);
  check("Le mode mémoire lance une écoute avant le tour du joueur", (await page.locator("#game-play-panel").getAttribute("data-game-mode")) === "memory");
  await page.getByText("À toi de rejouer", { exact: true }).waitFor({ state: "visible", timeout: 20000 });
  await page.keyboard.press("a");
  check("La première note restituée fait avancer la séquence mémoire", (await page.locator("#game-note-count").innerText()).startsWith("1 / 6"));
  await capture(page, "10b-mini-jeu-memoire-musicale");
  await page.locator("#game-back-to-catalog").click();
  const newModes = [
    ["fallingDuel", "Chute & duel"],
    ["trapNotes", "Notes piégées"],
    ["chordRush", "Accords express"],
    ["melodyGap", "Mélodie à trous"],
    ["grooveMirror", "Groove miroir"],
  ];
  for (const [mode, label] of newModes) {
    await page.locator(`[data-game-mode="${mode}"]`).click();
    await page.locator("#game-song-grid .song-play-button").first().click();
    await waitForGameScreen(page);
    check(`Le mode ${label} démarre`, (await page.locator("#game-play-panel").getAttribute("data-game-mode")) === mode);
    if (mode === "fallingDuel") {
      check("Le duel affiche sa zone de chute et le bot", await page.locator(".falling-note-field").isVisible() && await page.locator("[data-duel-opponent-score]").isVisible());
      await page.locator(".falling-note-token").waitFor({ state: "visible", timeout: 15000 });
    } else if (mode === "trapNotes") {
      check("Les notes piégées commencent avec cinq vies", (await page.locator(".life-hearts").getAttribute("aria-label")) === "5 vies restantes");
    } else if (mode === "chordRush") {
      check("Les accords express proposent sept accords jouables", (await page.locator(".game-chord-button").count()) === 7);
    } else if (mode === "grooveMirror") {
      check("Le groove miroir démarre par une écoute", (await page.locator("#game-prompt-state").innerText()).toLowerCase().includes("écoute"));
    }
    await page.locator("#game-back-to-catalog").click();
  }
  await page.locator('[data-game-mode="rhythm"]').click();
  await page.locator("#mobile-menu").click();
  await page.locator('[data-menu-page="scores"]').click();
  await page.locator(".saved-score-card").first().waitFor({ state: "visible" });
  check(
    "Les records du mini-jeu figurent dans Mes notes",
    (await page.locator(".saved-score-card").count()) >= 1,
  );
  await capture(page, "11-mes-notes-records");
  await page.locator("#app-menu-scores [data-menu-back]").click();
  await page.locator('[data-menu-page="badges"]').click();
  await page.locator("#saved-badge-list .saved-badge-card").first().waitFor({ state: "visible" });
  check("La collection de badges apparaît dans le menu", (await page.locator("#saved-badge-list .saved-badge-card").count()) === 6);
  check("La page des missions montre objectifs et progression", (await page.locator("#mission-list .mission-card").count()) === 8
    && (await page.locator("#badge-overview").innerText()).includes("badges débloqués"));
  check("La collection de badges s’ouvre en page dédiée", (await page.locator("#app-menu-panel.badge-page-open").count()) === 1);
  await capture(page, "12-mes-badges");
  await page.locator("#app-menu-close").click();
  await page.locator("#app-menu-panel").waitFor({ state: "hidden" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#mobile-menu").click();
  await page.locator("#app-menu-home [data-menu-view='studio']").click();
  await page.locator('.instrument-item[data-instrument="piano"]').click();
  const portrait = await page.evaluate(() => ({
    width: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    keys: document.querySelectorAll(
      "#piano-keyboard .piano-white-key, #piano-keyboard .piano-black-key",
    ).length,
    keyboardWidth: document
      .querySelector("#keyboard-viewport")
      .getBoundingClientRect().width,
    contentWidth: document.querySelector("#piano-keyboard").scrollWidth,
  }));
  assert.equal(
    portrait.documentWidth,
    portrait.width,
    "Pas de débordement horizontal en portrait",
  );
  check(
    "Le piano reste accessible en portrait",
    `${portrait.keys} touches · défilement dans la fenêtre du clavier`,
  );
  await page.locator("#full-keyboard-toggle").click();
  const fullKeyboard = await page.evaluate(() => {
    const keys = [...document.querySelectorAll("#piano-keyboard [data-note]")].map((key) => Number(key.dataset.note));
    return { count: keys.length, first: Math.min(...keys), last: Math.max(...keys), documentWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth };
  });
  check("Le piano complet propose 88 touches de A0 à C8 sans déborder", fullKeyboard.count === 88
    && fullKeyboard.first === 21 && fullKeyboard.last === 108 && fullKeyboard.documentWidth === fullKeyboard.viewportWidth);
  await capture(page, "12b-piano-88-touches");
  await page.locator("#full-keyboard-toggle").click();
  await capture(page, "12-clavier-portrait");
  await page.setViewportSize({ width: 844, height: 390 });
  const landscape = await page.evaluate(() => ({
    width: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    keyboardWidth: document
      .querySelector("#keyboard-viewport")
      .getBoundingClientRect().width,
    contentWidth: document.querySelector("#piano-keyboard").scrollWidth,
  }));
  assert.equal(
    landscape.documentWidth,
    landscape.width,
    "Pas de débordement horizontal en paysage",
  );
  assert.ok(
    landscape.contentWidth <= landscape.keyboardWidth + 1,
    "Le clavier s’affiche en entier en paysage",
  );
  check(
    "Le clavier complet tient en paysage",
    `${Math.round(landscape.contentWidth)} / ${Math.round(landscape.keyboardWidth)} px`,
  );
  await capture(page, "13-clavier-paysage");

  if (pageErrors.length)
    throw new Error(`Erreurs JavaScript : ${pageErrors.join(" | ")}`);
  check("Aucune erreur JavaScript dans les pages testées", pageErrors.length === 0);
  const report = {
    testedAt: new Date().toISOString(),
    baseUrl: `http://127.0.0.1:${port}/`,
    checks,
    screenshots,
    exports: ["studio-export.wav", "studio-export.mp3"],
    pageErrors,
  };
  await writeFile(
    path.join(outputDir, "report.json"),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  console.log(`\nCaptures et rapport : ${outputDir}`);
  console.log(`${checks.length} vérifications réussies.`);
  await context.close();
}

try {
  await main();
} catch (error) {
  await writeFile(
    path.join(outputDir, "failure.json"),
    `${JSON.stringify({ error: error.message, pageErrors, checks, screenshots }, null, 2)}\n`,
  ).catch(() => {});
  console.error(error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server.listening) await new Promise((resolve) => server.close(resolve));
}
