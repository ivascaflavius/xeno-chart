import {
  SAVE_STORAGE_KEY_PREFIX, SAVE_SLOT_COUNT, GLOBAL_STORAGE_KEY, STORAGE_NAME, OLD_STORAGE_NAME,
} from '../data/constants.js';
import { createEmptyGlobal, validateSave, validateGlobal } from '../data/schema.js';

function keyForSlot(slot) {
  return `${SAVE_STORAGE_KEY_PREFIX}${slot}`;
}

// --- Storage, and the move from the game's old name ---

const oldName = (key) => key.replace(STORAGE_NAME, OLD_STORAGE_NAME);

/**
 * Reads a key. If only the old name has it, it is moved over first: copied,
 * read back, and removed from the old name only once the copy matches. If there
 * is no room for a second copy the old one is used as it is, so nothing is lost
 * and the next save finishes the move.
 */
function read(key) {
  const now = localStorage.getItem(key);
  if (now !== null) return now;
  const before = localStorage.getItem(oldName(key));
  if (before === null) return null;
  try {
    localStorage.setItem(key, before);
    if (localStorage.getItem(key) === before) localStorage.removeItem(oldName(key));
  } catch { /* storage full: still readable where it is */ }
  return before;
}

/** Both names go, or a deleted expedition would come back from the old one. */
function remove(key) {
  localStorage.removeItem(key);
  localStorage.removeItem(oldName(key));
}

/** Throws when there is no room, and then leaves what was stored alone. */
function write(key, text) {
  try {
    localStorage.setItem(key, text);
  } catch (err) {
    // Not moved yet, and no room for both: give up the old copy, or put it back.
    const before = localStorage.getItem(oldName(key));
    if (before === null) throw err;
    localStorage.removeItem(oldName(key));
    try { localStorage.setItem(key, text); } catch (again) { localStorage.setItem(oldName(key), before); throw again; }
    return;
  }
  localStorage.removeItem(oldName(key));
}

/** read(), for browsers that refuse storage altogether: the game still starts, it just finds nothing. */
function tryRead(key) {
  try { return read(key); } catch { return null; }
}

export function loadSave(slot) {
  const raw = tryRead(keyForSlot(slot));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return validateSave(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeSave(slot, save) {
  save.lastPlayedAt = Date.now();
  try {
    write(keyForSlot(slot), JSON.stringify(save));
    return true;
  } catch {
    return false; // storage full or blocked — play on, the run just isn't saved
  }
}

export function deleteSave(slot) {
  remove(keyForSlot(slot));
}

export function loadGlobal() {
  const raw = tryRead(GLOBAL_STORAGE_KEY);
  if (!raw) return createEmptyGlobal();
  try {
    const parsed = JSON.parse(raw);
    if (!validateGlobal(parsed)) return createEmptyGlobal();
    return normalizeGlobal(parsed);
  } catch {
    return createEmptyGlobal();
  }
}

/** Backfills fields added to the global shape after it was written, so older globals don't crash on load. */
function normalizeGlobal(global) {
  const empty = createEmptyGlobal();
  return {
    ...empty,
    ...global,
    audio: { ...empty.audio, ...global.audio },
    haptics: { ...empty.haptics, ...global.haptics },
    graphics: { ...empty.graphics, ...global.graphics },
    achievements: global.achievements || {},
    daily: global.daily || {},
    // Before streaks were kept, every finished daily counts as played on its day.
    playedOn: global.playedOn || Object.fromEntries(Object.keys(global.daily || {}).map((d) => [d, true])),
    weekly: global.weekly || {},
    records: global.records || {},
    runs: Array.isArray(global.runs) ? global.runs : [],
  };
}

export function writeGlobal(global) {
  try {
    write(GLOBAL_STORAGE_KEY, JSON.stringify(global));
  } catch {
    // storage full or blocked
  }
}

/** Clears every save slot (and each one's own codex progress) plus global achievement progress. */
export function resetAllData() {
  for (let slot = 0; slot < SAVE_SLOT_COUNT; slot++) {
    remove(keyForSlot(slot));
  }
  remove(GLOBAL_STORAGE_KEY);
}

export function exportSaveToFile(save) {
  const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (save.galaxyName || 'xeno-voyage-save').replace(/[^a-z0-9-]+/gi, '_');
  a.href = url;
  a.download = `${safeName}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Resolves { ok: true, save } or { ok: false, error }. Never throws. */
export function importSaveFromFile(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!validateSave(parsed)) {
          resolve({ ok: false, error: "Couldn't read that save file." });
          return;
        }
        resolve({ ok: true, save: parsed });
      } catch {
        resolve({ ok: false, error: "Couldn't read that save file." });
      }
    };
    reader.onerror = () => resolve({ ok: false, error: "Couldn't read that save file." });
    reader.readAsText(file);
  });
}
