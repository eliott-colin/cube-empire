// Stockage clé-valeur persistant. Sur le web : localStorage du navigateur.
// Sur iOS/Android : kv.native.ts installe un localStorage adossé à SQLite.

function store(): Storage | null {
  try {
    return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

export const kv = {
  get(key: string): string | null {
    try {
      return store()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      store()?.setItem(key, value);
    } catch {
      // Stockage indisponible (navigation privée, quota) : la partie continue sans sauvegarde.
    }
  },
  remove(key: string) {
    try {
      store()?.removeItem(key);
    } catch {
      // ignoré
    }
  },
};
