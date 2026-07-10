import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { durations, springs } from "../lib/motion";
import { useIsoStore } from "../store/useIsoStore";
import { setupTour, TOUR_STEPS, type IsoSnapshot } from "./script";
import { consumeTourAutostart, useTourStore } from "./state";

/**
 * Guided-tour overlay + driver (demo fork only).
 *
 * The driver walks TOUR_STEPS: show the caption, give it reading time, fire
 * the step's real store action, then wait for the store to actually reach the
 * promised state before moving on. A transparent full-screen layer blocks
 * stray taps so the app can't be steered out from under the narration — the
 * "Exit tour" affordance is always live and hands the real app back mid-state.
 */
export function TourOverlay() {
  const active = useTourStore((s) => s.active);
  const step = useTourStore((s) => s.step);
  const runSeq = useTourStore((s) => s.runSeq);
  const exit = useTourStore((s) => s.exit);
  const start = useTourStore((s) => s.start);
  const navigate = useNavigate();
  const reduced = useReducedMotion();

  // ?tour auto-start — consumed once, so a mid-tour reload doesn't restart
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current) return;
    autoStarted.current = true;
    if (consumeTourAutostart()) start();
  }, [start]);

  // navigate is recreated per location change; keep the driver's ref fresh
  // without restarting the run
  const navRef = useRef(navigate);
  navRef.current = navigate;

  useEffect(() => {
    if (!active) return;
    let dead = false;
    const timers = new Set<number>();
    const cancels = new Set<() => void>();

    const sleep = (ms: number) =>
      new Promise<void>((res) => {
        const t = window.setTimeout(() => {
          timers.delete(t);
          res();
        }, ms);
        timers.add(t);
      });

    const waitFor = (pred: (s: IsoSnapshot) => boolean, timeoutMs: number) =>
      new Promise<void>((res) => {
        if (pred(useIsoStore.getState())) return res();
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          unsub();
          window.clearTimeout(t);
          cancels.delete(finish);
          res();
        };
        const unsub = useIsoStore.subscribe((s) => {
          if (pred(s)) finish();
        });
        const t = window.setTimeout(finish, timeoutMs);
        cancels.add(finish);
      });

    const ctx = { navigate: (to: string) => navRef.current(to) };

    (async () => {
      setupTour(ctx);
      await sleep(700);
      for (let i = 0; i < TOUR_STEPS.length; i++) {
        if (dead) return;
        useTourStore.setState({ step: i });
        const st = TOUR_STEPS[i];
        await sleep(st.preMs ?? 1800);
        if (dead) return;
        st.run?.(ctx);
        if (st.until) {
          await waitFor(st.until, st.timeoutMs ?? 30000);
          if (dead) return;
        }
        if (st.terminal) return; // hold the end card until the viewer chooses
        await sleep(st.dwellMs ?? 2200);
      }
      if (!dead) useTourStore.getState().exit();
    })();

    return () => {
      dead = true;
      timers.forEach((t) => window.clearTimeout(t));
      cancels.forEach((f) => f());
    };
  }, [active, runSeq]);

  if (!active) return null;
  const st = TOUR_STEPS[step];
  const top = st.pos === "top";

  return (
    <div className="absolute inset-0 z-[70] select-none">
      {/* transparent tap-blocker: the tour drives, the viewer watches */}
      <div className="absolute inset-0" />

      <AnimatePresence mode="wait">
        <motion.div
          key={st.id}
          className={`absolute left-3 right-3 ${top ? "top-10" : "bottom-6"}`}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: top ? -12 : 14 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: durations.quick } }}
          transition={springs.gentle}
        >
          {/* deliberately light-footed: compact, frosted, content ghosts
              through — narration should sit beside the product, not on it */}
          <div
            className="rounded-card-lg p-3"
            style={{
              background: "rgba(255, 252, 246, 0.9)",
              backdropFilter: "blur(10px)",
              WebkitBackdropFilter: "blur(10px)",
              border: "1px solid rgba(248, 189, 98, 0.45)",
              boxShadow: "0 2px 5px rgba(58,36,16,0.05), 0 10px 26px rgba(58,36,16,0.12)",
            }}
          >
            <div className="flex items-baseline justify-between gap-2">
              <div className="font-display font-semibold text-[13px] leading-snug text-ink">
                <span
                  className="text-[8.5px] font-semibold tracking-[0.14em] align-[2px] mr-1.5"
                  style={{ color: "var(--iso-accent-soft)" }}
                >
                  TOUR
                </span>
                {st.title}
              </div>
              <button
                className="text-[10.5px] text-ink3 bg-transparent border-none cursor-pointer p-0 flex-none"
                onClick={exit}
              >
                Exit
              </button>
            </div>
            <p className="text-[11.5px] leading-[1.45] text-ink3 mt-1">{st.body}</p>

            {st.terminal ? (
              <div className="flex flex-col gap-2 mt-3">
                <button className="btn btn-pri" onClick={exit}>
                  Explore it yourself
                </button>
                <button className="btn btn-sec" onClick={() => start()}>
                  Watch it again
                </button>
              </div>
            ) : (
              <div className="flex gap-[4px] mt-2" aria-hidden>
                {TOUR_STEPS.map((s, i) => (
                  <span
                    key={s.id}
                    className="h-[2.5px] flex-1 rounded-pill"
                    style={{
                      background:
                        i <= step ? "var(--iso-accent-soft)" : "rgba(58, 36, 16, 0.08)",
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
