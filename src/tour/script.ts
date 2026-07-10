import { useIsoStore } from "../store/useIsoStore";
import { bloomWave } from "../components/ColorWave";

/**
 * The guided tour script — ISO's case study running inside the product.
 *
 * Every step dispatches REAL store actions and advances on REAL state
 * transitions (`until` predicates against the live store). Nothing is a
 * faked screen or a canned recording: the tour walks the same code paths a
 * person tapping the app would, so it can never drift from the product.
 *
 * Voice: each caption names the product value the beat expresses — what ISO
 * does, and what it refuses to do. No emoji (house rule), no jargon.
 */

export type IsoSnapshot = ReturnType<typeof useIsoStore.getState>;

export interface TourCtx {
  navigate: (to: string) => void;
}

export interface TourStep {
  id: string;
  title: string;
  body: string;
  /** caption placement — keep the beat's key UI visible (default "bottom") */
  pos?: "top" | "bottom";
  /** reading time before the action fires (ms, default 1800) */
  preMs?: number;
  run?: (ctx: TourCtx) => void;
  /** advance when true; checked against every store change after `run` */
  until?: (s: IsoSnapshot) => boolean;
  /** hold after `until` satisfies so the result can land (ms, default 2200) */
  dwellMs?: number;
  /** failsafe: advance anyway (ms, default 30000) */
  timeoutMs?: number;
  /** final step: hold the card and show the end-of-tour choices */
  terminal?: boolean;
}

/**
 * Reset to a clean, deterministic baseline so the narration always lands the
 * same way. This is demo-control territory (like the ?debug panel), not a
 * product path: any in-flight conversation is discarded without a record.
 * Maya is the tour partner (keep-talking default: yes) and the partner's
 * keep-talking answer is pinned yes so the mutual branch always plays.
 */
export function setupTour({ navigate }: TourCtx) {
  const s = useIsoStore.getState();
  useIsoStore.setState({
    onboarded: true,
    activeChat: null,
    queue: { status: "idle", matchedPersonaId: null, background: false, nextIsRevival: false },
    closeout: null,
    lastClosedPersonaId: null,
    lastClosedRecordId: null,
    outcomePromptOpen: false,
    session: { lowCount: 0, burnoutOpen: false },
    revival: { ...s.revival, offer: null },
    toasts: [],
    debug: {
      ...s.debug,
      forceNoMatch: false,
      personaOverride: "p_maya",
      partnerKeepTalking: "yes",
    },
  });
  navigate("/queue");
}

const partnerCount = (s: IsoSnapshot) =>
  s.activeChat?.messages.filter((m) => m.from === "partner").length ?? 0;

export const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    title: "This is ISO.",
    body:
      "No feed. No swiping. No inbox. One button — because here you can only ever be in one conversation at a time.",
    preMs: 3600,
    dwellMs: 1200,
  },
  {
    id: "queue",
    title: "You queue, like joining a game",
    body:
      "Everyone in the queue is here right now. ISO matches presence — not profiles you'll never message.",
    run: () => useIsoStore.getState().enterQueue(),
    until: (s) => s.queue.status === "matched",
    dwellMs: 3000,
  },
  {
    id: "match",
    title: "One person — live now",
    body:
      "Not a stack of cards to keep as options. A present person, a shared ice-breaker, and one choice: say hi.",
    pos: "top",
    preMs: 4000,
    dwellMs: 400,
  },
  {
    id: "room",
    title: "Say hi — the room is live",
    body:
      "A real conversation with a gentle reply timer. Presence, not pressure: when it reaches zero, nothing bad happens.",
    run: ({ navigate }) => {
      useIsoStore.getState().sayHi();
      navigate("/room");
    },
    until: (s) => partnerCount(s) >= 1,
    dwellMs: 2400,
  },
  {
    id: "reply1",
    title: "You're actually here",
    body:
      "One conversation means your attention isn't split five ways. Both people show up — that's the deal.",
    run: () =>
      useIsoStore
        .getState()
        .sendMessage("hahaha ok that dog wins. mine was my roommate losing an argument with a parking meter"),
    until: (s) => partnerCount(s) >= 2,
    dwellMs: 1400,
  },
  {
    id: "reply2",
    title: "A rhythm, not a countdown",
    body:
      "Replies land at a human pace. The timer only ever asks one thing: are you still here?",
    run: () =>
      useIsoStore
        .getState()
        .sendMessage("ok your turn — best thing on campus nobody talks about?"),
    until: (s) => partnerCount(s) >= 3,
    dwellMs: 1400,
  },
  {
    id: "decide",
    title: "The only question that matters",
    body:
      "Keep talking? Both of you answer — and neither answer is shown until both are in. No one ever answers second.",
    pos: "top",
    run: () => useIsoStore.getState().readyToDecide(),
    until: (s) => s.activeChat?.phase === "deciding",
    dwellMs: 3200,
  },
  {
    id: "sealed",
    title: "Your yes is sealed",
    body:
      "Maya can't see it. If she says no, your yes silently disappears — on ISO, no one can ever be re-rejected.",
    pos: "top",
    run: () => useIsoStore.getState().answerKeepTalking(true),
    until: (s) => s.activeChat?.keepTalking.revealed === true,
    dwellMs: 2800,
  },
  {
    id: "mutual",
    title: "Both said yes",
    body:
      "Only a double yes continues — anything else closes kindly, with nothing left to rot. This is now your one ongoing chat.",
    pos: "top",
    run: ({ navigate }) =>
      // the same loud green threshold a real tap fires (blooms from center)
      bloomWave({
        color: "green",
        onCovered: () => {
          useIsoStore.getState().resolveKeepTalking();
          navigate("/chat");
        },
      }),
    until: (s) => s.activeChat?.phase === "ongoing",
    dwellMs: 3000,
  },
  {
    id: "invariant",
    title: "Try to queue again — you can't",
    body:
      "Not a grayed-out button: the app itself refuses. While this chat exists, there is no queue for you. That's the whole product.",
    pos: "top",
    run: () => useIsoStore.getState().enterQueue(),
    until: (s) => s.toasts.some((t) => t.text.startsWith("One conversation")),
    dwellMs: 3400,
  },
  {
    id: "outcome",
    title: "Two days later, one question",
    body:
      "Did you two meet up? Real-life dates are ISO's north star — not hours kept inside the app.",
    pos: "top",
    run: () => useIsoStore.getState().advanceTime(48),
    until: (s) => s.outcomePromptOpen,
    dwellMs: 2800,
  },
  {
    id: "met",
    title: "Yes — we met",
    body:
      "The answer stays private, and it's the only score ISO keeps: two people leaving the app together.",
    pos: "top",
    run: () =>
      bloomWave({
        color: "green",
        onCovered: () => useIsoStore.getState().answerOngoingOutcome("met"),
      }),
    until: (s) => !s.outcomePromptOpen,
    dwellMs: 2600,
  },
  {
    id: "close",
    title: "Chats end — cleanly",
    body:
      "Nothing rots in an inbox. Ending is a polite, first-class act: a short private close-out, and you're both free.",
    pos: "top",
    run: () => useIsoStore.getState().requestCloseOngoing(),
    until: (s) => s.closeout !== null,
    dwellMs: 2800,
  },
  {
    id: "reflect",
    title: "Reflect on the experience — never the person",
    body:
      "One optional tap about how it felt. A private journal, not a rating of a human — and skipping costs nothing.",
    pos: "top",
    run: () => useIsoStore.getState().answerReflection(5, ["spark", "made me laugh"]),
    until: (s) => s.closeout?.stage === "revival",
    dwellMs: 2800,
  },
  {
    id: "maybe",
    title: "Maybe we'll meet again",
    body:
      "One private, blind flag. If Maya independently flags you too — and you're both free — ISO offers a fresh start. One-sided flags simply expire. She will never know.",
    pos: "top",
    run: () => useIsoStore.getState().flagRevivalFromCloseout(true),
    until: (s) => s.closeout === null,
    dwellMs: 3400,
  },
  {
    id: "free",
    title: "And you're free again",
    body:
      "That's the loop: one present person, a mutual yes or a kind close, and a real date as the finish line. One conversation at a time.",
    run: ({ navigate }) => navigate("/queue"),
    terminal: true,
  },
];
