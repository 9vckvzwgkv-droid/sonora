const DB_NAME = "sonora-studio";
const DB_VERSION = 1;
const PROJECT_KEY = "current-project";
const LIBRARY_FALLBACK_KEY = "sonora-saved-projects";

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB indisponible"));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("projects")) database.createObjectStore("projects");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Ouverture du stockage impossible"));
  });
}

async function withDatabase(operation) {
  const database = await openDatabase();
  try {
    return await operation(database);
  } finally {
    database.close();
  }
}

export class ProjectStore {
  async load() {
    try {
      const result = await withDatabase((database) => new Promise((resolve, reject) => {
        const request = database.transaction("projects", "readonly").objectStore("projects").get(PROJECT_KEY);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      }));
      if (result) return result;
    } catch (error) {
      console.info("Utilisation du stockage local de secours.", error);
    }
    try {
      const saved = window.localStorage.getItem("sonora-current-project");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  }

  async save(project) {
    const snapshot = JSON.parse(JSON.stringify(project));
    try {
      await withDatabase((database) => new Promise((resolve, reject) => {
        const transaction = database.transaction("projects", "readwrite");
        transaction.objectStore("projects").put(snapshot, PROJECT_KEY);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error("Écriture impossible"));
        transaction.onabort = () => reject(transaction.error || new Error("Écriture interrompue"));
      }));
    } catch (error) {
      console.info("Sauvegarde IndexedDB indisponible, secours localStorage.", error);
      window.localStorage.setItem("sonora-current-project", JSON.stringify(snapshot));
    }
  }

  async listSavedProjects() {
    try {
      const records = await withDatabase((database) => new Promise((resolve, reject) => {
        const request = database.transaction("projects", "readonly").objectStore("projects").getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      }));
      return records.filter((record) => record?.kind === "library-project").sort((a, b) => b.updatedAt - a.updatedAt);
    } catch (error) {
      console.info("Utilisation de la bibliothèque locale de secours.", error);
      try {
        const records = JSON.parse(window.localStorage.getItem(LIBRARY_FALLBACK_KEY) || "[]");
        return Array.isArray(records) ? records.sort((a, b) => b.updatedAt - a.updatedAt) : [];
      } catch {
        return [];
      }
    }
  }

  async saveToLibrary(project, id = null) {
    const recordId = id || globalThis.crypto?.randomUUID?.() || `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const record = {
      kind: "library-project",
      id: recordId,
      name: String(project.name || "Nouvelle session"),
      updatedAt: Date.now(),
      project: JSON.parse(JSON.stringify(project)),
    };
    try {
      await withDatabase((database) => new Promise((resolve, reject) => {
        const transaction = database.transaction("projects", "readwrite");
        transaction.objectStore("projects").put(record, `library:${recordId}`);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error("Écriture impossible"));
        transaction.onabort = () => reject(transaction.error || new Error("Écriture interrompue"));
      }));
    } catch (error) {
      console.info("Bibliothèque IndexedDB indisponible, secours localStorage.", error);
      const records = await this.listSavedProjects();
      const next = [record, ...records.filter((entry) => entry.id !== recordId)].slice(0, 30);
      window.localStorage.setItem(LIBRARY_FALLBACK_KEY, JSON.stringify(next));
    }
    return record;
  }

  async loadSavedProject(id) {
    try {
      const record = await withDatabase((database) => new Promise((resolve, reject) => {
        const request = database.transaction("projects", "readonly").objectStore("projects").get(`library:${id}`);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      }));
      if (record?.project) return record;
    } catch {
      // The localStorage fallback below keeps saved projects available.
    }
    return (await this.listSavedProjects()).find((record) => record.id === id) || null;
  }

  async deleteSavedProject(id) {
    try {
      await withDatabase((database) => new Promise((resolve, reject) => {
        const transaction = database.transaction("projects", "readwrite");
        transaction.objectStore("projects").delete(`library:${id}`);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error("Suppression impossible"));
      }));
    } catch {
      // Keep using the localStorage fallback if IndexedDB is unavailable.
    }
    const records = await this.listSavedProjects();
    const next = records.filter((record) => record.id !== id);
    try {
      window.localStorage.setItem(LIBRARY_FALLBACK_KEY, JSON.stringify(next));
    } catch {
      // IndexedDB remains the primary store when localStorage is full.
    }
  }
}
