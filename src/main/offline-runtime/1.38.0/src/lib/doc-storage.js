// Browser storage for one document. Two documents on one origin (every file on a
// hyperclay.com subdomain) otherwise share every key an app writes. An installed
// Hyperclay Desktop app receives data-clay-app="<id>" on <html> so its keys survive file
// renames on that origin, copying any pre-existing path-keyed entries once.

const migrated = new WeakMap();

function currentAppId() {
  const raw = typeof document !== "undefined" ? document.documentElement?.getAttribute("data-clay-app") : null;
  return raw ? raw.trim() : "";
}

function migrateAppArea(name, appId) {
  try {
    const store = window[name];
    if (!store) return;
    const marker = `clay:doc:app:${appId}`;
    let seen = migrated.get(store);
    if (seen?.has(appId) || store.getItem(marker) !== null) return;
    const oldPrefix = `clay:doc:${location.pathname}:`;
    const keys = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(oldPrefix)) keys.push(k);
    }
    for (const oldKey of keys) {
      const nextKey = `${marker}:${oldKey.slice(oldPrefix.length)}`;
      const val = store.getItem(nextKey) === null ? store.getItem(oldKey) : null;
      if (val === null) continue;
      try {
        store.setItem(nextKey, val);
      } catch {
        store.removeItem(oldKey);
        try { store.setItem(nextKey, val); } catch { try { store.setItem(oldKey, val); } catch {} }
      }
    }
    try {
      store.setItem(marker, "1");
    } catch {
      if (!seen) migrated.set(store, (seen = new Set()));
      seen.add(appId);
    }
  } catch {}
}

export const docKey = (key) => {
  const id = currentAppId();
  if (!id) return `clay:doc:${location.pathname}:${key}`;
  migrateAppArea("localStorage", id);
  migrateAppArea("sessionStorage", id);
  return `clay:doc:app:${id}:${key}`;
};

function area(name) {
  const memory = new Map();
  // Keys whose last write or removal could not reach the backend. Memory holds
  // the authoritative value (or the removal) for them until one write lands.
  const overrides = new Set();
  const prefix = () => docKey("");
  const backend = () => { try { return window[name] || null; } catch { return null; } };
  return {
    get(key) {
      const k = prefix() + key;
      if (!overrides.has(k)) {
        try { const raw = backend()?.getItem(k); if (raw != null) return JSON.parse(raw); } catch {}
      }
      return memory.has(k) ? memory.get(k) : undefined;
    },
    set(key, value) {
      const k = prefix() + key;
      memory.set(k, value);
      try { backend().setItem(k, JSON.stringify(value)); overrides.delete(k); return true; } catch { overrides.add(k); return false; }
    },
    remove(key) {
      const k = prefix() + key;
      memory.delete(k);
      try { backend().removeItem(k); overrides.delete(k); } catch { overrides.add(k); }
    },
  };
}

export const storage = { local: area("localStorage"), session: area("sessionStorage") };
