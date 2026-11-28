import { useSyncExternalStore } from "react";
import { TOUR_STORAGE_KEY } from "./constants";

export type TourState = { completed: boolean };

const EVT = `urca:${TOUR_STORAGE_KEY}`;
let cache: TourState | undefined;

function read(): TourState {
  if (cache !== undefined) return cache;
  try {
    const raw = localStorage.getItem(TOUR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TourState>;
      cache = { completed: Boolean(parsed.completed) };
    } else {
      cache = { completed: false };
    }
  } catch {
    cache = { completed: false };
  }
  return cache;
}

function write(v: TourState) {
  cache = v;
  try {
    localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify(v));
  } catch {
    /* memória only */
  }
  window.dispatchEvent(new Event(EVT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === TOUR_STORAGE_KEY) {
      cache = undefined;
      cb();
    }
  };
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export const isTourCompleted = () => read().completed;
export const markTourCompleted = () => write({ completed: true });
export const clearTourCompleted = () => write({ completed: false });
export const useTourCompleted = () =>
  useSyncExternalStore(subscribe, () => read().completed, () => false);
