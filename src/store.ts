// Progress, stars and high scores, saved in this browser (localStorage).
import { useSyncExternalStore } from "react";

export type LevelId = "nucleotide" | "helix" | "replication" | "transcription" | "splice" | "ribosome" | "mutation" | "exam";

export interface LevelRecord { stars: number; best: number; plays: number }
export interface Progress {
  levels: Partial<Record<LevelId, LevelRecord>>;
  examHigh: number;
  examBestStreak: number;
  /** Misses per topic, from check questions and exam mode. */
  topicMisses: Record<string, number>;
  topicHits: Record<string, number>;
  settings: { sound: boolean };
  /** Days you played, as YYYY-MM-DD, for the daily streak. */
  days: string[];
}

const KEY = "gene-to-protein.v1";
const empty = (): Progress => ({ levels: {}, examHigh: 0, examBestStreak: 0, topicMisses: {}, topicHits: {}, settings: { sound: false }, days: [] });

function read(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...empty(), ...JSON.parse(raw) };
  } catch { /* storage blocked: play without saving */ }
  return empty();
}

let state: Progress = read();
const listeners = new Set<() => void>();

function write(next: Progress) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

export const getProgress = () => state;
export function useProgress(): Progress {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
}

const today = () => new Date().toISOString().slice(0, 10);

export function recordLevel(id: LevelId, stars: number, score: number) {
  const prev = state.levels[id] ?? { stars: 0, best: 0, plays: 0 };
  write({
    ...state,
    levels: { ...state.levels, [id]: { stars: Math.max(prev.stars, stars), best: Math.max(prev.best, score), plays: prev.plays + 1 } },
    days: state.days.includes(today()) ? state.days : [...state.days, today()].slice(-60),
  });
}

export function recordTopic(topic: string, correct: boolean) {
  const key = correct ? "topicHits" : "topicMisses";
  write({ ...state, [key]: { ...state[key], [topic]: (state[key][topic] ?? 0) + 1 } });
}

export function recordExam(score: number, bestStreak: number) {
  write({ ...state, examHigh: Math.max(state.examHigh, score), examBestStreak: Math.max(state.examBestStreak, bestStreak),
          days: state.days.includes(today()) ? state.days : [...state.days, today()].slice(-60) });
}

export function setSound(on: boolean) { write({ ...state, settings: { ...state.settings, sound: on } }); }
export function resetProgress() { write(empty()); }

/** Consecutive days played, ending today or yesterday. */
export function dayStreak(p: Progress): number {
  const set = new Set(p.days);
  const d = new Date();
  if (!set.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(d.toISOString().slice(0, 10))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
