const CACHE_NAME = "sonora-app-2026-12-03-3";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./styles.css",
  "./src/chords.css",
  "./src/main.js",
  "./src/model.js",
  "./src/audio-engine.js",
  "./src/store.js",
  "./src/render-wav.js",
  "./src/render-mp3.js",
  "./src/mp3-worker.js",
  "./src/game-data.js",
  "./src/rhythm-game.js",
  "./src/string-voice.js",
  "./src/sample-bank.js",
  "./src/chord-data.js",
  "./assets/samples/sample-map.json",
  "./assets/icons/sonora-192.png",
  "./assets/icons/sonora-512.png",
  "./vendor/lamejs-1.2.1.min.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith("sonora-app-") && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/") || request.headers.has("range")) return;

  const task = (async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });

    if (request.mode === "navigate") {
      try {
        const response = await fetch(request);
        return { response, cacheKey: response.ok ? "./index.html" : null };
      } catch {
        return { response: cached || await cache.match("./index.html") || Response.error(), cacheKey: null };
      }
    }

    if (cached) return { response: cached, cacheKey: null };
    try {
      const response = await fetch(request);
      return { response, cacheKey: response.ok && response.type === "basic" ? request : null };
    } catch {
      return { response: Response.error(), cacheKey: null };
    }
  })();

  event.respondWith(task.then(({ response }) => response));
  event.waitUntil(task.then(({ response, cacheKey }) => {
    if (cacheKey && response.ok) return caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, response.clone()));
    return undefined;
  }).catch(() => {}));
});
