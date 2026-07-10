import { create } from "zustand";

/**
 * Guided-tour state (demo fork only). The tour is an overlay + driver that
 * dispatches REAL store actions and waits on REAL state transitions — it never
 * fakes a screen. Exiting mid-tour leaves the app in whatever true state the
 * loop reached; every one of those states has a clean path forward by design.
 */

interface TourState {
  active: boolean;
  /** index into TOUR_STEPS */
  step: number;
  /** bumped on Replay so the driver effect restarts */
  runSeq: number;
  start: () => void;
  exit: () => void;
}

export const useTourStore = create<TourState>((set) => ({
  active: false,
  step: 0,
  runSeq: 0,
  start: () => set((s) => ({ active: true, step: 0, runSeq: s.runSeq + 1 })),
  exit: () => set({ active: false, step: 0 }),
}));

// ?tour auto-starts the guided demo once (same pattern as ?debug, but
// consumed on start so a mid-tour reload doesn't restart the narration).
if (new URLSearchParams(window.location.search).has("tour")) {
  window.sessionStorage.setItem("iso-demo-tour", "1");
}
export function consumeTourAutostart(): boolean {
  const flagged = window.sessionStorage.getItem("iso-demo-tour") === "1";
  if (flagged) window.sessionStorage.removeItem("iso-demo-tour");
  return flagged;
}
