import type { GameState } from '@/game/types';
import { kv } from './kv';

const KEY = 'empire-cubique:partie-locale';

export interface LocalGame {
  state: GameState;
  hotseat: boolean;
}

let current: LocalGame | null = null;

export function saveLocal(g: LocalGame) {
  current = g;
  kv.set(KEY, JSON.stringify(g));
}

export function loadLocal(): LocalGame | null {
  if (current) return current;
  const raw = kv.get(KEY);
  if (!raw) return null;
  try {
    const g = JSON.parse(raw) as LocalGame;
    if (g?.state?.version !== 1) return null;
    current = g;
    return g;
  } catch {
    return null;
  }
}

export function clearLocal() {
  current = null;
  kv.remove(KEY);
}
