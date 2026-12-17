"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  applyBoardUpdate,
  applyQuizAnswers,
  bestAttempt,
  dueGoals,
  EMPTY_BOARD,
  markMissed,
  markRevised,
  moduleState,
  parseAnswer,
  parseProgressUpdate,
  revisionTopics,
  startTopic,
  validateBoardUpdate,
  type BoardState,
  type ChapterPlan,
  type GoalStatus,
  type LessonMode,
  type ModulePlan,
  type WeakGoal,
  type WeakSpot,
} from "@codeeaq/shared-types";
import { Watch, type Lapse, type Sight } from "@/features/attention/attention";
import { SelfView } from "@/features/attention/SelfView";
import { useCamera, type CameraState } from "@/features/attention/useCamera";
import { Agenda, type PathStep } from "@/features/board/Agenda";
import { LessonBoard } from "@/features/teacher/LessonBoard";
import { Missing } from "@/features/chapter/ChapterScreen";
import { QuizView, type QuizResult } from "@/features/quiz/QuizView";
import { CARD, Icon, PRIMARY, PrimaryButton, SECONDARY } from "@/features/ui";
import { CeeqOrb } from "@/features/voice/CeeqOrb";
import { useCeeqVoice, type ToolHandler } from "@/features/voice/useCeeqVoice";
import { loadQuiz, prefetchQuiz, useChapterPlan } from "@/lib/course";
import { startVoice } from "@/lib/firebase";
import { readChapterProgress, savePlan, updateModule, useChapterProgress } from "@/lib/progress";
import { dayLabel, reasonFor } from "@/lib/revise";
import { useChapterTarget, type ChapterRouteProps, type ChapterTarget } from "@/lib/target";
import { useBoardPrefs } from "@/lib/boardPrefs";
import { SPEEDS, speedLabel, useVoiceSpeed, type Speed } from "@/lib/voiceSpeed";
import { SpeedControl } from "./SpeedControl";
import { useTutor } from "@/lib/tutor";
import { TutorFace } from "@/features/tutors/TutorFace";
import { TutorPicker } from "@/features/tutors/TutorPicker";
import type { Tutor } from "@codeeaq/shared-types";
import { useTranscript } from "@/lib/transcript";
import {
  type Asking,
  BOARD_BEHIND,
  CARRY_ON,
  carryOnPrompt,
  carryOnLimit,
  type Check,
  CHECK_GIVE,
  CHECK_HINT,
  CHECK_WAIT_MS,
  GUESS_WAIT_MS,
  NO_ANSWER_GO_ON,
  carryOverNote,
  handoverPrompt,
  checkIn,
  Evidence,
  EXPLAIN_AGAIN,
  GAP_AFTER_STUDENT_MS,
  GO_ON,
  goalInHand,
  HOLD_STEP_MS,
  LEAD_MS,
  MAX_HOLD_MS,
  MAX_RECONNECTS,
  MAX_SILENT_TURNS,
  openingFor,
  PRACTISE_NOW,
  QUIET_RETURN_MS,
  QUIZ_SHOWN,
  quizReport,
  quizResultPrompt,
  REVISION_OVER,
  revisionOpening,
  SAY_THIS_STEP,
  untaughtGoals,
  fittingSims,
  withoutStraySims,
  withoutEarlyActivities,
  SILENCE_MS,
  SPEAK_UP,
  type Stage,
  startingMode,
  welcomeBack,
  QUIET_TURNS,
  SAME_ANSWER,
  WRAP_UP,
} from "./lessonFlow";

interface Props extends ChapterRouteProps {
  moduleId: string;
  /** Open straight on the quiz instead of the lesson. */
  startWithQuiz: boolean;
  /** Open as a revision of the module's weak spots instead of the whole lesson. */
  revise: boolean;
}

interface LessonProps {
  target: ChapterTarget;
  plan: ChapterPlan;
  index: number;
  provisional: boolean;
  startWithQuiz: boolean;
}

export function LessonScreen({ moduleId, startWithQuiz, revise, ...route }: Props) {
  const state = useChapterTarget(route);
  const target = state.status === "ready" ? state.target : undefined;
  const { state: planState } = useChapterPlan(target?.key, target?.ref);

  if (state.status === "missing") return <Missing />;
  if (!target || planState.status === "loading") return <main className="skeleton min-h-screen opacity-40" />;

  const index = planState.plan.modules.findIndex((m) => m.id === moduleId);
  if (index === -1) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-muted">This module isn’t part of the chapter.</p>
        <Link href={target.href()} className="font-medium text-accent">Back to the chapter</Link>
      </main>
    );
  }
  const lesson = { target, plan: planState.plan, index, provisional: planState.provisional, startWithQuiz };
  // The lesson and its revision are separate sittings with Ceeq, each with its own instructions.
  return revise ? (
    <Revision key={`${target.key}/${moduleId}/revise`} {...lesson} />
  ) : (
    <ModuleLesson key={`${target.key}/${moduleId}`} {...lesson} />
  );
}

/**
 * A revision covers the weak spots that are due when it opens. The list is
 * fixed for the sitting, so topics stay in view as they are ticked off.
 */
function Revision(props: LessonProps) {
  const mod = props.plan.modules[props.index];
  const [topics] = useState(() => dueGoals(readChapterProgress(props.target.key)?.modules[mod.id], Date.now()));
  if (!topics.length) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-2 p-6 text-center">
        <h1 className="text-xl font-semibold">Nothing to revise here right now</h1>
        <p className="max-w-sm text-muted">Ceeq will remind you when a topic in “{mod.title}” needs another look.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Link href={props.target.href()} className={PRIMARY}>Back to the chapter</Link>
          <Link href={props.target.href(mod.id)} className={SECONDARY}>Open the lesson</Link>
        </div>
      </main>
    );
  }
  return <ModuleLesson {...props} topics={topics} />;
}

type View = "lesson" | "quiz" | "done";
/**
 * Why the lesson is paused: the student paused it (or went to the quiz), or the
 * app did, because they were out of view, had gone to another app or tab, or
 * their camera had gone off.
 */
type PauseReason = "student" | "away" | "left" | "camera";
/** How a revised topic went in this sitting. */
type Outcome = "got" | "later";

function ModuleLesson({ target, plan, index, provisional, startWithQuiz, topics }: LessonProps & { topics?: WeakGoal[] }) {
  const router = useRouter();
  const mod = plan.modules[index];
  const nextModule = plan.modules[index + 1];
  const revising = !!topics;
  const progress = useChapterProgress(target.key)?.modules[mod.id];
  const [board, setBoard] = useState<BoardState>(EMPTY_BOARD);
  // The board as it stands, for the callbacks below, which run outside render.
  const boardRef = useRef(board);
  useEffect(() => {
    boardRef.current = board;
  }, [board]);
  const [view, setViewState] = useState<View>(startWithQuiz ? "quiz" : "lesson");
  const [text, setText] = useState("");
  /** The student has finished the quiz in this sitting. */
  const [quizTaken, setQuizTaken] = useState(false);
  /** The goal Ceeq last said she is teaching, in this sitting. */
  const [nowGoal, setNowGoal] = useState<number | null>(null);
  const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({});
  /** The time by which "due" is judged; moved on when the student does something that adds to the list. */
  const [clock, setClock] = useState(() => Date.now());

  // Which spoken part the lesson is in, and whether the student has paused
  // it. Each is kept in a ref as well, because the voice callbacks below run
  // outside render and must see the value as it is now.
  const [mode, setModeState] = useState<LessonMode>(revising ? "practice" : "explain");
  const [paused, setPausedState] = useState(false);
  const [pausedFor, setPausedFor] = useState<PauseReason | null>(null);
  /** While explaining, what Ceeq has asked the student and is waiting for them to answer. */
  const [asking, setAskingState] = useState<Asking | null>(null);
  const flow = useRef({
    mode: (revising ? "practice" : "explain") as LessonMode,
    paused: false,
    view: (startWithQuiz ? "quiz" : "lesson") as View,
    prompts: 0,
    /** Turns in a row in which Ceeq said nothing. */
    silences: 0,
    /** How often the connection has been replaced since Ceeq last managed a turn. */
    reconnects: 0,
    /** Goals Ceeq has finished with in this sitting: understood, or left for another day. */
    settled: new Set<number>(),
    /** How long the prompt now due has been held back because the mic hears a voice. */
    held: 0,
    /** The mic hears voice-loud sound that the service does not take for speech: prompts are no longer held back for it. */
    noisy: false,
    /** How the student did in the quiz, once they have finished it in this sitting. */
    quizReport: null as string | null,
    /** Ceeq has been told the quiz result and has not yet said anything to it. */
    resultDue: false,
    /** Ceeq has ended the lesson herself and sent the student to the quiz: a part gone back to now starts afresh. */
    finished: false,
    /** The goal that what is on the board belongs to, once she has said which she is on. */
    boardGoal: null as number | null,
    /** How many updates the board had seen when her turn began: what she adds after that belongs to the turn. */
    boardMark: 0,
    /** She has already moved on to another goal in this turn. */
    movedThisTurn: false,
    /** She tried to start practice with goals she had not begun to teach, and was sent back to them once. */
    sentBack: false,
    /** Why the lesson is paused, while it is. */
    pausedFor: null as PauseReason | null,
    /** The student has been out of view for a while: Ceeq is to check in with them at the next moment that suits. */
    checkInDue: null as Lapse | null,
    /** She has checked in with them, and the lesson waits for them before it goes on. */
    checking: false,
    /** When the student last went to another app or tab, or their camera went off. */
    leftAt: 0,
    /** While explaining: she has asked the student something and the lesson waits for the answer; `hinted` once she has given a hint. */
    asking: null as { kind: Asking; hinted: boolean } | null,
    /** She has put a question on the board in the turn now under way. */
    askedNow: null as Asking | null,
    /** The words of hers that ended on a question and were last waited on, so they are not waited on twice. */
    waitedOn: "",
    /** How the student did at her questions while she explained, in this sitting. */
    checks: [] as Check[],
    /** She has written on the board in the turn now under way. */
    drewNow: false,
    /** How many of her explaining turns in a row have left the board as it was. */
    quietTurns: 0,
  });
  // Whether the student is with the lesson, from what their camera shows.
  const watch = useRef(new Watch(0));
  // What the student has said in this sitting, which Ceeq's judgements must rest on.
  const evidence = useRef(new Evidence());
  const carryOnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** When to move a question of hers along if the student has not answered it (see `nudge`). */
  const askTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Nothing is waiting for the student's answer any more. */
  const stopAsking = useCallback(() => {
    if (askTimer.current) clearTimeout(askTimer.current);
    askTimer.current = null;
    flow.current.asking = null;
    setAskingState(null);
  }, []);
  const setMode = useCallback(
    (next: LessonMode) => {
      flow.current.mode = next;
      setModeState(next);
      stopAsking();
    },
    [stopAsking],
  );
  const setPaused = useCallback((next: boolean, why: PauseReason = "student") => {
    flow.current.paused = next;
    flow.current.pausedFor = next ? why : null;
    setPausedState(next);
    setPausedFor(next ? why : null);
  }, []);
  /** The student is with the lesson again, or it starts afresh: nothing is waiting on them, and the watch starts again. */
  const forgetLapse = useCallback(() => {
    flow.current.checkInDue = null;
    flow.current.checking = false;
    watch.current.reset(Date.now());
  }, []);
  const setView = useCallback((next: View) => {
    flow.current.view = next;
    setViewState(next);
  }, []);

  const getToken = useCallback(
    () =>
      startVoice({
        ...target.ref,
        module: { title: mod.title, goals: mod.goals },
        chapterModules: plan.modules.map((m) => m.title),
        ...(topics ? { revise: revisionTopics(topics) } : {}),
      }),
    [target, mod, plan, topics],
  );

  // Tool calls from Ceeq. Everything is validated before it touches the screen.
  const onToolCall = useCallback<ToolHandler>(
    (name, args, { heard }) => {
      switch (name) {
        case "whiteboard": {
          const checked = validateBoardUpdate(args, boardRef.current.blocks);
          // A ready-made explorer is shown only in the lesson it belongs to.
          const fitting = withoutStraySims(checked.update, fittingSims(mod));
          // While she explains the student watches: what they do on the board waits for practice.
          const { update, refused } = flow.current.mode === "explain" ? withoutEarlyActivities(fitting.update) : { update: fitting.update, refused: [] };
          const errors = [...checked.errors, ...fitting.refused, ...refused];
          flow.current.drewNow = true;
          flow.current.quietTurns = 0;
          setBoard((b) => applyBoardUpdate(b, update));
          // Phrased so Ceeq corrects the call quietly instead of apologising out loud.
          return errors.length
            ? { ok: true, notShown: errors, note: "Other blocks are on the board. Resend the skipped ones with their required fields if needed. Do not mention this to the student." }
            : { ok: true };
        }
        case "update_progress": {
          const change = parseProgressUpdate(args, mod.goals.length);
          if (!change) return { ok: false, error: `goal must be 1 to ${mod.goals.length}` };
          // A goal is only understood once the student has shown it in practice.
          // While she is still explaining, anything else just means "being taught".
          const tooEarly = flow.current.mode === "explain" && change.status !== "learning";
          const status = tooEarly ? "learning" : change.status;
          // A result with nothing from the student behind it is not recorded.
          if (status !== "learning" && !evidence.current.allowResult()) return { ok: true };
          // A goal takes several turns to teach, so a second goal started in the same turn (goals 1, 2 and 3 all at
          // once) is a slip: following it would wipe the board of the goal she then teaches. Only the first counts.
          const moving = status === "learning" && flow.current.boardGoal !== change.index;
          if (moving && flow.current.movedThisTurn) return { ok: true };
          // She has moved on to another goal: the last one's board is wiped, so that each goal is taught on a clean one.
          if (status === "learning") setNowGoal(change.index);
          if (moving) {
            flow.current.movedThisTurn = true;
            flow.current.boardGoal = change.index;
            const since = flow.current.boardMark;
            setBoard((b) => startTopic(b, since));
          }
          const now = Date.now();
          let revisionOver = false;
          if (status !== "learning") {
            flow.current.settled.add(change.index);
            if (topics) {
              setOutcomes((o) => ({ ...o, [change.index]: status === "understood" ? "got" : "later" }));
              revisionOver = topics.every((t) => flow.current.settled.has(t.index));
            }
          }
          updateModule(target.key, mod.id, (m) => {
            // In a revision "learning" only says which topic she is on: what the student showed before still stands.
            const next = revising && status === "learning" ? m : { ...m, goals: m.goals.map((g, i) => (i === change.index ? status : g)) };
            // Understanding a weak goal counts as revising it. Still struggling keeps it on the list.
            if (status === "understood") return markRevised(next, change.index, now);
            return status === "practice" ? markMissed(next, change.index, undefined, now) : next;
          });
          if (revisionOver) {
            // The list is finished whether or not she goes on to say so: show the student how it went.
            setView("done");
            return { ok: true, note: "That was the last topic of this revision. Say in two sentences what the student did well, say goodbye, and stop. Do not begin another topic or ask another question." };
          }
          // Deliberately no comment back: telling her so made her apologise to the student.
          return { ok: true };
        }
        case "record_answer": {
          const answer = parseAnswer(args, mod.goals.length);
          if (!answer) return { ok: false, error: "correct must be true or false" };
          // While she explains, only an answer to a question of hers counts: a question the student puts to her is
          // not a wrong answer. Getting something wrong while first learning it is no mark against them either: it is
          // kept for this sitting only, so that a tutor connected afresh knows how they are getting on.
          if (flow.current.mode === "explain") {
            if (!flow.current.asking || !evidence.current.allowAnswer()) return flow.current.quietTurns >= QUIET_TURNS ? { ok: true, note: BOARD_BEHIND } : { ok: true };
            if (evidence.current.givenBefore(heard)) return { ok: true, note: SAME_ANSWER };
            const goal = answer.index ?? flow.current.boardGoal ?? 0;
            flow.current.checks = [...flow.current.checks, { goal, correct: answer.correct, ...(answer.mistake ? { mistake: answer.mistake } : {}) }].slice(-12);
            return flow.current.quietTurns >= QUIET_TURNS ? { ok: true, note: BOARD_BEHIND } : { ok: true };
          }
          // Only what the student actually said can be right or wrong, and the same answer only once.
          if (!evidence.current.allowAnswer()) return { ok: true };
          if (evidence.current.givenBefore(heard)) return { ok: true, note: SAME_ANSWER };
          // She works through the goals in order, so an answer with no goal is about the one in hand.
          const order = topics ? topics.map((t) => t.index) : mod.goals.map((_, i) => i);
          const goal = answer.index ?? goalInHand(order, flow.current.settled);
          const now = Date.now();
          updateModule(target.key, mod.id, (m) => {
            const next = {
              ...m,
              correct: m.correct + (answer.correct ? 1 : 0),
              incorrect: m.incorrect + (answer.correct ? 0 : 1),
              mistakes: answer.mistake && !m.mistakes.includes(answer.mistake) ? [...m.mistakes, answer.mistake].slice(-10) : m.mistakes,
            };
            // A wrong answer puts the goal on the student's list of things to revise.
            return answer.correct ? next : markMissed(next, goal, answer.mistake, now);
          });
          return { ok: true };
        }
        case "start_practice": {
          // Without questions to slow her down she sometimes skips a goal and starts practice early. The first
          // time, she is sent back to teach what she has not begun; if she asks again, practice starts.
          if (flow.current.mode === "explain" && !flow.current.sentBack && flow.current.prompts <= carryOnLimit(mod.goals.length)) {
            const goals = readChapterProgress(target.key)?.modules[mod.id]?.goals ?? [];
            const untaught = untaughtGoals(mod.goals, goals);
            if (untaught) {
              flow.current.sentBack = true;
              return { ok: false, error: untaught };
            }
          }
          // The explanation is over: from here the app waits for the student.
          setMode("practice");
          evidence.current.practiceBegan();
          updateModule(target.key, mod.id, (m) => ({
            ...m,
            explained: true,
            // Ceeq does not always tick each goal as she explains it.
            goals: m.goals.map((g) => (g === "todo" ? "learning" : g)),
          }));
          return { ok: true, note: "The app now waits for the student after each of your turns." };
        }
        case "finish_module":
          // The quiz comes after practice, and practice needs the student to have answered something.
          if (flow.current.mode !== "practice" || !evidence.current.practised) {
            return { ok: true, note: "The student has not practised yet, so the quiz is not shown. Ask a practice question and wait for their answer." };
          }
          // Connected afresh after the quiz, she may call this again: there is nothing more to show.
          if (flow.current.view === "quiz" && flow.current.quizReport) return { ok: true };
          // Ceeq sometimes forgets to tick a goal off; finishing means they were all covered.
          updateModule(target.key, mod.id, (m) => ({
            ...m,
            explained: true,
            learned: true,
            goals: m.goals.map((g) => (g === "practice" ? g : "understood")),
          }));
          setMode("practice");
          flow.current.finished = true;
          // The quiz she sends them to is a new attempt, whatever they did at it earlier in this sitting.
          flow.current.quizReport = null;
          flow.current.resultDue = false;
          setQuizTaken(false);
          setView("quiz");
          return { ok: true, note: "The quiz is now on the student's screen. Wish them luck in one short sentence, then stay silent until you are told the result." };
        case "finish_revision": {
          const left = (topics ?? []).filter((t) => !flow.current.settled.has(t.index));
          if (left.length) {
            return { ok: true, note: `The revision is not finished: goal ${left.map((t) => t.index + 1).join(" and goal ")} still to go over. Carry on with it.` };
          }
          setView("done");
          return { ok: true, note: "The student can now see how the revision went. Say your closing words, then stay silent." };
        }
        default:
          return { ok: false, error: "Unknown tool" };
      }
    },
    [target.key, mod, topics, revising, setMode, setQuizTaken, setView],
  );

  const { transcript, toggleTranscript } = useTranscript();
  const boardPrefs = useBoardPrefs();
  const voiceSpeed = useVoiceSpeed();
  const tutor = useTutor();
  const [choosingTutor, setChoosingTutor] = useState(false);
  /** The lesson was paused for the choice of tutor, and carries on when it is made. */
  const pausedForTutors = useRef(false);

  // ---------- Keeping the explanation going ----------
  //
  // Ceeq only speaks when prompted. While she is explaining, each time she
  // finishes a turn the app asks her to carry on, so the student can simply
  // listen. The voice hook is created below, so it is reached through a ref.
  const voiceRef = useRef<ReturnType<typeof useCeeqVoice> | null>(null);

  const cancelCarryOn = useCallback(() => {
    if (carryOnTimer.current) clearTimeout(carryOnTimer.current);
    carryOnTimer.current = null;
  }, []);
  /**
   * How long after the end of what she is saying now the carry-on is due
   * (before it, if negative), so that it can be timed again when the student
   * changes the voice speed. Null for a carry-on not timed by her speech.
   */
  const carryOnAfter = useRef<number | null>(null);
  // It is timed before carryOn is made, so it reaches it through a ref.
  const carryOnRef = useRef<() => void>(() => {});
  const timeCarryOn = useCallback((after: number, remainingMs = voiceRef.current?.remainingMs() ?? 0) => {
    if (carryOnTimer.current) clearTimeout(carryOnTimer.current);
    carryOnAfter.current = after;
    carryOnTimer.current = setTimeout(() => carryOnRef.current(), Math.max(0, remainingMs + after));
  }, []);

  // ---------- Waiting for the student's answer, while explaining ----------
  //
  // When Ceeq asks the student something as she explains, the lesson waits for
  // their answer (see "Asking the student" in lessonFlow). If none comes, she
  // is asked to move it along: a hint first for a check, then the answer.
  const nudgeRef = useRef<() => void>(() => {});
  const waitFor = useCallback((kind: Asking, ms: number) => {
    if (askTimer.current) clearTimeout(askTimer.current);
    askTimer.current = setTimeout(() => nudgeRef.current(), ms + (kind === "check" ? CHECK_WAIT_MS : GUESS_WAIT_MS));
  }, []);
  /**
   * She has asked the student something; what she is saying now ends in
   * `remainingMs`. A question she rewords while still waiting (after a hint)
   * keeps its hint: the next step is the answer.
   */
  const startAsking = useCallback(
    (kind: Asking, remainingMs: number, stillWaiting = false) => {
      flow.current.asking = { kind, hinted: stillWaiting && (flow.current.asking?.hinted ?? false) };
      setAskingState(kind);
      waitFor(kind, remainingMs);
    },
    [waitFor],
  );
  const nudge = useCallback(() => {
    askTimer.current = null;
    const voiceNow = voiceRef.current;
    const asked = flow.current.asking;
    if (!voiceNow || !asked || flow.current.mode !== "explain") return;
    // Not while the lesson is paused or the student is at the quiz: their time starts again when it carries on.
    if (flow.current.paused || flow.current.view !== "lesson") return waitFor(asked.kind, 0);
    // Nor over the student, nor over her.
    if (voiceNow.isHearingVoice() || voiceNow.isMidTurn() || voiceNow.isOwed() || voiceNow.remainingMs() > 0) {
      askTimer.current = setTimeout(() => nudgeRef.current(), 2000);
      return;
    }
    flow.current.boardMark = boardRef.current.updates ?? 0;
    flow.current.movedThisTurn = false;
    if (asked.kind === "check" && !asked.hinted) {
      asked.hinted = true;
      voiceNow.notify(CHECK_HINT);
      return;
    }
    stopAsking();
    voiceNow.notify(asked.kind === "check" ? CHECK_GIVE : NO_ANSWER_GO_ON);
  }, [stopAsking, waitFor]);
  useEffect(() => {
    nudgeRef.current = nudge;
  }, [nudge]);

  // It puts itself off for a moment while the student is talking, so it is also kept in a ref (see timeCarryOn).
  const carryOn = useCallback(() => {
    carryOnTimer.current = null;
    const voiceNow = voiceRef.current;
    const { mode: modeNow, paused: pausedNow, view: viewNow } = flow.current;
    // Never cut her off: if a turn is still arriving, its end will bring us back here.
    if (!voiceNow || modeNow !== "explain" || pausedNow || viewNow !== "lesson" || voiceNow.isMidTurn()) return;
    // She has asked the student something: the lesson waits for their answer.
    if (flow.current.asking) return;
    // Nor talk over the student. If the service takes what the mic hears for speech,
    // Ceeq answers it, and the end of her answer brings us back here.
    if (voiceNow.isHearingVoice() && !flow.current.noisy && flow.current.held < MAX_HOLD_MS) {
      flow.current.held += HOLD_STEP_MS;
      carryOnAfter.current = null;
      carryOnTimer.current = setTimeout(() => carryOnRef.current(), HOLD_STEP_MS);
      return;
    }
    // Held back to the limit, and nobody was heard to speak: it is the room that is loud.
    if (flow.current.held >= MAX_HOLD_MS) flow.current.noisy = true;
    flow.current.held = 0;
    // She has checked in with a student who was out of view: the lesson waits for them.
    if (flow.current.checking) return;
    // The student has been out of view for a while: instead of her next step, she checks in with them.
    const lapse = flow.current.checkInDue;
    if (lapse) {
      flow.current.checkInDue = null;
      flow.current.checking = true;
      voiceNow.notify(checkIn(lapse, "explain"));
      return;
    }
    // While she explains, the student listens: she goes straight on, and a question of hers is one she answers herself.
    // Their turn to answer and to use the board comes in practice.
    // Her next turn starts here: what she puts on the board from now on belongs to it.
    flow.current.boardMark = boardRef.current.updates ?? 0;
    flow.current.movedThisTurn = false;
    const prompts = ++flow.current.prompts;
    const limit = carryOnLimit(mod.goals.length);
    if (prompts > limit + 1) {
      // She was told to wrap up and still has not: stop prompting and let the student lead.
      setMode("practice");
      return;
    }
    voiceNow.notify(prompts > limit ? WRAP_UP : carryOnPrompt(flow.current.quietTurns));
  }, [mod.goals.length, setMode]);
  useEffect(() => {
    carryOnRef.current = carryOn;
  }, [carryOn]);

  /**
   * In conversation, Ceeq checks in with a student who has been out of view as
   * soon as she can: not while she is speaking, nor when something has been
   * asked of her already (the end of her turn brings us back here). While she
   * explains, the check-in takes the place of her next step instead (see carryOn).
   */
  const sendCheckIn = useCallback(() => {
    const voiceNow = voiceRef.current;
    const lapse = flow.current.checkInDue;
    if (!voiceNow || !lapse || flow.current.paused || flow.current.mode === "explain" || voiceNow.isMidTurn() || voiceNow.isOwed()) return;
    flow.current.checkInDue = null;
    flow.current.checking = true;
    voiceNow.notify(checkIn(lapse, flow.current.mode));
  }, []);

  /**
   * Carries the lesson over to a new connection, where Ceeq is told where it
   * stands and what she last said. False if that could not be started. With
   * `from`, the student has switched tutors: the new one takes over from the
   * tutor named, and what was still playing stops.
   */
  const carryOver = useCallback(
    (voiceNow: ReturnType<typeof useCeeqVoice>, handover?: { from: string; to: string }) => {
      const saved = readChapterProgress(target.key)?.modules[mod.id];
      const lastWords = voiceNow.lastWords();
      const revised = topics ? topics.filter((t) => flow.current.settled.has(t.index)).map((t) => t.index + 1) : null;
      const { mode: modeNow, view: viewNow, quizReport: report, resultDue } = flow.current;
      const asked = !!flow.current.asking;
      const checks = flow.current.checks;
      const stage: Stage = viewNow === "quiz" ? { at: "quiz", report } : revised ? { at: "revision", revised, over: viewNow === "done" } : { at: modeNow, asking: asked };
      if (handover) {
        const note = carryOverNote(mod, saved, stage, !!lastWords, { ...handover, lastWords }, checks);
        return voiceNow.reconnect({ note, lastWords: "", prompt: handoverPrompt(stage, handover.to), cut: true });
      }
      // What is asked of her if she was due to speak when the old connection was lost.
      let prompt: string;
      if (viewNow === "quiz") prompt = !report ? QUIZ_SHOWN : resultDue ? quizResultPrompt(report) : GO_ON;
      else if (viewNow === "done") prompt = REVISION_OVER;
      // If she had not spoken yet, it is the opening she never gave.
      else if (!lastWords) prompt = revised ? revisionOpening(revised) : openingFor(mod, saved);
      else prompt = modeNow === "explain" && !asked ? CARRY_ON : GO_ON;
      return voiceNow.reconnect({ note: carryOverNote(mod, saved, stage, !!lastWords, undefined, checks), lastWords, prompt });
    },
    [mod, target.key, topics],
  );

  const onTurnEnd = useCallback(
    ({ afterStudent, remainingMs, silent }: { afterStudent: boolean; remainingMs: number; silent: boolean }) => {
      cancelCarryOn();
      const asked = flow.current.askedNow;
      flow.current.askedNow = null;
      flow.current.silences = silent ? flow.current.silences + 1 : 0;
      // An explaining turn with words and nothing written: the board falls behind what she says.
      if (flow.current.mode === "explain" && !silent) flow.current.quietTurns = flow.current.drewNow ? 0 : flow.current.quietTurns + 1;
      flow.current.drewNow = false;
      const { quizReport: report, resultDue } = flow.current;
      if (!silent) {
        flow.current.reconnects = 0;
        // Whatever she said after being told the quiz result was her word on it.
        flow.current.resultDue = false;
      }
      if (flow.current.paused) return;
      if (flow.current.view !== "lesson") {
        // Outside the lesson itself one thing is wanted of her, a word on how the quiz went, and she has said nothing.
        if (silent && resultDue && report && flow.current.silences <= MAX_SILENT_TURNS) voiceRef.current?.notify(quizResultPrompt(report));
        return;
      }
      if (flow.current.mode !== "explain") {
        // A check-in that waited for her to finish speaking.
        if (flow.current.checkInDue) return sendCheckIn();
        // In conversation the student is waiting on her: a turn in which she said nothing must not be left at that.
        if (silent && flow.current.silences <= MAX_SILENT_TURNS) voiceRef.current?.notify(SPEAK_UP);
        return;
      }
      // She has asked whether the student is with her: the lesson waits for them.
      if (flow.current.checking) return;
      // An empty turn is no step taken: she is asked for the same step again, not the next one.
      if (silent && !afterStudent && flow.current.silences <= MAX_SILENT_TURNS) {
        voiceRef.current?.notify(SAY_THIS_STEP);
        return;
      }
      // She has put a question to the student on the board: the lesson waits for their answer.
      if (asked) return startAsking(asked, remainingMs, !afterStudent);
      const waiting = flow.current.asking;
      if (waiting) {
        // Still waiting: she has given a hint, or welcomed them back. They have as long again to answer.
        if (!afterStudent) return waitFor(waiting.kind, remainingMs);
        // They answered and she said nothing to it.
        if (silent) {
          if (flow.current.silences <= MAX_SILENT_TURNS) voiceRef.current?.notify(SPEAK_UP);
          return;
        }
        // She has answered them. Unless she asks again, the lesson goes on (see carryOn).
        stopAsking();
      }
      // After she has answered the student, let it all play out and leave room
      // for a follow-up. Otherwise prompt just before the paragraph ends.
      timeCarryOn(afterStudent ? GAP_AFTER_STUDENT_MS : -LEAD_MS, remainingMs);
    },
    [cancelCarryOn, sendCheckIn, startAsking, stopAsking, timeCarryOn, waitFor],
  );

  // When the student speaks or types, hold the prompt back (Ceeq will answer
  // them first). If they type while the lesson is paused, it carries on, so
  // that her answer can be heard.
  const onStudentInput = useCallback(() => {
    evidence.current.studentSpoke();
    cancelCarryOn();
    // An answer is coming: her reply decides what happens next. If none comes, the question is moved along as usual.
    const waiting = flow.current.asking;
    if (waiting) waitFor(waiting.kind, 0);
    // Whatever the camera shows, someone who speaks or types is with the lesson.
    watch.current.heard(Date.now());
    flow.current.checkInDue = null;
    flow.current.checking = false;
    flow.current.held = 0;
    flow.current.boardMark = boardRef.current.updates ?? 0;
    flow.current.movedThisTurn = false;
    if (!flow.current.paused) return;
    setPaused(false);
    if (voiceRef.current?.release()) carryOver(voiceRef.current);
  }, [cancelCarryOn, carryOver, setPaused, waitFor]);

  /**
   * Connects and begins the lesson, or the revision. A lesson begins in the
   * part the student has reached, unless they chose a part with its button.
   */
  const begin = useCallback(
    (voiceNow: ReturnType<typeof useCeeqVoice>, part?: LessonMode) => {
      // One start at a time: the page may be starting the lesson by itself just as the student presses a button.
      if (voiceNow.isStarting()) return;
      const saved = readChapterProgress(target.key)?.modules[mod.id];
      const settled = flow.current.settled;
      cancelCarryOn();
      flow.current.prompts = 0;
      flow.current.silences = 0;
      flow.current.reconnects = 0;
      flow.current.held = 0;
      flow.current.noisy = false;
      flow.current.quizReport = null;
      flow.current.resultDue = false;
      flow.current.finished = false;
      flow.current.boardGoal = null;
      flow.current.askedNow = null;
      flow.current.waitedOn = "";
      flow.current.checks = [];
      flow.current.drewNow = false;
      flow.current.quietTurns = 0;
      setNowGoal(null);
      flow.current.boardMark = boardRef.current.updates ?? 0;
      flow.current.movedThisTurn = false;
      forgetLapse();
      setQuizTaken(false);
      // A new connection is a new conversation: nothing has been said in it yet.
      evidence.current = new Evidence();
      setPaused(false);
      setView("lesson");
      if (topics) {
        // Starting again after a pause carries on down the list; a finished revision starts afresh.
        if (topics.every((t) => settled.has(t.index))) {
          settled.clear();
          setOutcomes({});
        }
        setMode("practice");
        void voiceNow.connect(revisionOpening(topics.filter((t) => settled.has(t.index)).map((t) => t.index + 1)));
        return;
      }
      const startIn = part ?? startingMode(saved);
      settled.clear();
      // Resuming practice: the goals settled last time are not asked again.
      if (startIn === "practice") {
        saved?.goals.forEach((g, i) => {
          if (g === "understood" || g === "practice") settled.add(i);
        });
      }
      setMode(startIn);
      void voiceNow.connect(openingFor(mod, saved, Date.now(), startIn));
    },
    [cancelCarryOn, forgetLapse, mod, topics, setMode, setPaused, setQuizTaken, setView, target.key],
  );

  // Ceeq cannot be heard from, or soon will not be. If she has simply said
  // nothing when she was due to, asking again, in the way that fits the part,
  // is enough. If she stopped after a tool call or part-way through speaking,
  // if she stays silent when asked again, or if the connection has ended or is
  // about to, the lesson is carried over to a new one.
  const onSilence = useCallback(
    (why: "no-reply" | "stuck" | "closing" | "closed", attempt: number) => {
      const voiceNow = voiceRef.current;
      if (!voiceNow) return false;
      if (why === "no-reply") {
        // While paused nothing is expected of her, and during the quiz she has been told to keep quiet until she hears the result.
        const { quizReport: report, resultDue } = flow.current;
        if (flow.current.paused || (flow.current.view === "quiz" && !resultDue)) return true;
        if (attempt === 1) {
          if (flow.current.view === "quiz" && report) voiceNow.notify(quizResultPrompt(report));
          else if (flow.current.mode !== "explain" || flow.current.asking) voiceNow.notify(SPEAK_UP);
          else if (!carryOnTimer.current) carryOn();
          return true;
        }
      }
      // A paused lesson needs no connection until the student carries on, and is given one then.
      if (flow.current.paused) {
        voiceNow.park();
        return true;
      }
      // A connection replaced on notice is no failure. One that was lost counts towards the limit.
      if (why !== "closing") {
        if (flow.current.reconnects >= MAX_RECONNECTS) return false;
        flow.current.reconnects++;
      }
      return carryOver(voiceNow);
    },
    [carryOn, carryOver],
  );

  const voice = useCeeqVoice({ getToken, onToolCall, onTurnEnd, onStudentInput, onSilence, name: tutor.name, speed: voiceSpeed.speed });
  useEffect(() => {
    voiceRef.current = voice;
  });
  const live = voice.status === "live";
  const busy = voice.status === "connecting";

  // The quiz is taken in silence. Until it is finished Ceeq does not listen, so that
  // nothing said over it, by the student or anyone else in the room, is taken for an
  // answer, and she is not tempted to announce a result nobody has given her.
  // Nor does she listen while the lesson is paused.
  const { setHearing } = voice;
  const listening = !paused && (view !== "quiz" || quizTaken);
  useEffect(() => setHearing(listening), [listening, setHearing]);

  // A safety net: if she should be explaining and nothing at all is happening
  // (a prompt was lost, or background noise was taken for speech), prompt her.
  const quiet = voice.activity === "idle" || voice.activity === "thinking";
  useEffect(() => {
    if (!live || mode !== "explain" || paused || view !== "lesson" || !quiet) return;
    const timer = setTimeout(() => {
      if (!carryOnTimer.current) carryOn();
    }, SILENCE_MS);
    return () => clearTimeout(timer);
  }, [live, mode, paused, view, quiet, carryOn]);

  useEffect(() => cancelCarryOn, [cancelCarryOn]);

  // A new voice speed moves the end of what she is saying (the hook above has queued it again
  // at the new speed by now), so a carry-on timed from that end is timed again from the new one.
  const speedNow = voiceSpeed.speed;
  useEffect(() => {
    const after = carryOnAfter.current;
    if (carryOnTimer.current && after !== null) timeCarryOn(after);
  }, [speedNow, timeCarryOn]);
  useEffect(() => stopAsking, [stopAsking]);

  // ---------- The student's camera ----------
  //
  // A lesson needs the student's camera, so that Ceeq can tell whether they are
  // with her. It is looked at on their own device only (see features/attention):
  // out of view for a while, Ceeq checks in with them; out of view for longer,
  // or in another app, the lesson pauses, and carries on when they are back.
  // What a look means is worked out further down, so it is reached through a ref.
  const attendRef = useRef<(sight: Sight, now: number) => void>(() => {});
  const onSight = useCallback((sight: Sight, now: number) => attendRef.current(sight, now), []);
  const camera = useCamera(onSight);
  const { turnOn: cameraOn, turnOff: cameraOff, getState: cameraState } = camera;

  /** Starts the lesson, which needs the camera: the student is asked for it first. */
  const startLesson = useCallback(
    async (part?: LessonMode) => {
      // Sound must be allowed while this is still the student's click, before waiting for the camera.
      voice.unlockSound();
      if (!(await cameraOn())) return;
      begin(voice, part);
    },
    [begin, cameraOn, voice],
  );
  const start = useCallback(() => void startLesson(), [startLesson]);

  // The camera is on only while the lesson runs.
  useEffect(() => {
    if (voice.status !== "live" && voice.status !== "connecting") cameraOff();
  }, [voice.status, cameraOff]);

  // ---------- Pausing, and moving between the parts ----------
  //
  // The student can pause the lesson in any part, and it carries on from the
  // very word it stopped at. Going to the quiz of their own accord pauses it
  // in the same way; coming back carries it on. Pressing a part the lesson is
  // not in takes it there: Ceeq is told, and starts that part.

  /** Freezes the lesson where it is: Ceeq stops in the middle of her word, and stops listening. */
  const pauseLesson = useCallback(
    (why: PauseReason = "student") => {
      if (flow.current.paused) return;
      setPaused(true, why);
      cancelCarryOn();
      voice.hold();
    },
    [cancelCarryOn, setPaused, voice],
  );

  /** Carries on from exactly where the lesson was paused, however long ago. */
  const resumeLesson = useCallback(() => {
    if (!flow.current.paused) return;
    setPaused(false);
    forgetLapse();
    // If something is already on its way from her, its end will see that she is asked to carry on.
    const coming = voice.isMidTurn() || voice.isOwed();
    // After a long pause the connection is gone: the lesson carries on over a new one.
    if (voice.release()) carryOver(voice);
    if (!coming) timeCarryOn(-LEAD_MS);
  }, [carryOver, forgetLapse, setPaused, timeCarryOn, voice]);

  const togglePause = useCallback(() => (flow.current.paused ? resumeLesson() : pauseLesson()), [pauseLesson, resumeLesson]);

  /**
   * The student is back to a lesson the app paused for them. After a short
   * while away it simply carries on from the word it stopped at. After a longer
   * one, Ceeq welcomes them back and picks up the thread. `left`: they had gone
   * to another app or tab, rather than away from the screen.
   */
  const comeBack = useCallback(
    (awayMs: number, left: boolean) => {
      if (!flow.current.paused || flow.current.pausedFor === "student") return;
      if (awayMs < QUIET_RETURN_MS) return resumeLesson();
      setPaused(false);
      forgetLapse();
      cancelCarryOn();
      if (voice.release()) carryOver(voice);
      // What she was in the middle of saying is dropped: she recaps it instead.
      // A question of hers left waiting is put to them again.
      voice.notify(welcomeBack(awayMs, flow.current.asking ? "practice" : flow.current.mode, left), true);
    },
    [cancelCarryOn, carryOver, forgetLapse, resumeLesson, setPaused, voice],
  );

  // What each look at the camera means for the lesson.
  const attend = useCallback(
    (sight: Sight, now: number) => {
      const { view: viewNow, paused: pausedNow, pausedFor: why } = flow.current;
      // Watched only while the lesson runs on the board and is not paused for anything but this.
      if (voice.status !== "live" || viewNow !== "lesson" || (pausedNow && why !== "away")) {
        watch.current.reset(now);
        return;
      }
      const change = watch.current.look(sight, now);
      if (!change) return;
      if (change.kind === "check-in") {
        flow.current.checkInDue = change.why;
        sendCheckIn();
      } else if (change.kind === "pause") {
        pauseLesson("away");
      } else if (change.from === "paused") {
        comeBack(change.awayMs, false);
      } else {
        // Back before the lesson had to be paused. If she was waiting for them while explaining, she goes on.
        const waited = flow.current.checking;
        flow.current.checkInDue = null;
        flow.current.checking = false;
        if (waited && flow.current.mode === "explain" && !carryOnTimer.current && !voice.isMidTurn() && !voice.isOwed()) {
          timeCarryOn(GAP_AFTER_STUDENT_MS);
        }
      }
    },
    [comeBack, pauseLesson, sendCheckIn, timeCarryOn, voice],
  );
  useEffect(() => {
    attendRef.current = attend;
  }, [attend]);

  /** Turns the camera back on, from the button shown when it went off in the middle of the lesson. */
  const turnCameraOn = useCallback(async () => {
    if ((await cameraOn()) && flow.current.pausedFor === "camera") comeBack(Date.now() - flow.current.leftAt, false);
  }, [cameraOn, comeBack]);
  useEffect(() => {
    if (camera.state !== "lost" || voice.status !== "live" || flow.current.view !== "lesson") return;
    // It is needed to carry on. If the lesson was already paused for another reason, that stands.
    if (!flow.current.paused) {
      flow.current.leftAt = Date.now();
      pauseLesson("camera");
    }
  }, [camera.state, pauseLesson, voice.status]);

  // Going to another app or tab pauses the lesson at once, so that nothing is
  // missed, and coming back carries it on. Phones may take the camera back
  // meanwhile: it is turned on again first.
  useEffect(() => {
    const onVisibility = () => {
      const now = Date.now();
      if (document.visibilityState === "hidden") {
        if (voice.status === "live" && flow.current.view === "lesson" && !flow.current.paused) {
          flow.current.leftAt = now;
          pauseLesson("left");
        }
        return;
      }
      watch.current.reset(now);
      if (flow.current.pausedFor !== "left") return;
      void (async () => {
        if (cameraState() === "lost" && !(await cameraOn())) {
          // Still no camera: the lesson stays paused until it is turned on.
          setPaused(true, "camera");
          return;
        }
        comeBack(now - flow.current.leftAt, true);
      })();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [cameraOn, cameraState, comeBack, pauseLesson, setPaused, voice.status]);

  /** The student goes to the quiz of their own accord: the lesson waits for them where it is. */
  const openQuiz = useCallback(() => {
    if (flow.current.view === "quiz") return;
    if (voice.status === "live" && flow.current.view === "lesson") pauseLesson();
    // A quiz opened afresh is a new attempt.
    flow.current.quizReport = null;
    flow.current.resultDue = false;
    setQuizTaken(false);
    setView("quiz");
  }, [pauseLesson, setView, voice.status]);

  /** Back from the quiz to the lesson, which carries on from where it stopped. */
  const backToLesson = useCallback(() => {
    setView("lesson");
    if (flow.current.paused) return resumeLesson();
    // It was not paused (they typed to her from the quiz, say), so nothing else will ask her to carry on.
    if (voice.status === "live" && !carryOnTimer.current && !voice.isMidTurn() && !voice.isOwed()) {
      timeCarryOn(-LEAD_MS);
    }
  }, [resumeLesson, setView, timeCarryOn, voice]);

  /** The student presses one of the three parts: the lesson goes there. */
  const goToPart = useCallback(
    (part: Part) => {
      if (part === "quiz") return openQuiz();
      // Not running: the lesson starts in that part.
      if (voice.status !== "live") return void startLesson(part);
      // Already in that part (they are coming back from the quiz, or it is paused): it carries on.
      if (flow.current.mode === part && !flow.current.finished) return backToLesson();
      // Otherwise Ceeq is told to change part, and what she was saying is dropped.
      cancelCarryOn();
      flow.current.finished = false;
      flow.current.prompts = 0;
      flow.current.sentBack = false;
      setMode(part);
      if (part === "practice") evidence.current.practiceBegan();
      setView("lesson");
      const parked = flow.current.paused && voice.release();
      setPaused(false);
      if (parked) carryOver(voice);
      voice.notify(part === "explain" ? EXPLAIN_AGAIN : PRACTISE_NOW, true);
    },
    [backToLesson, cancelCarryOn, carryOver, openQuiz, setMode, setPaused, setView, startLesson, voice],
  );

  // On arrival: keep a single-lesson fallback plan so progress can be saved,
  // start writing the quiz so it is ready when the lesson ends, and mint the
  // voice token. All three are safe to repeat.
  useEffect(() => {
    if (provisional) savePlan(target.key, plan, { subject: target.subject, chapter: target.chapter });
    prefetchQuiz(target.key, target.ref, mod);
    voice.prepare();
    // Begin straight away when the student arrived by clicking (browsers then
    // allow sound). The start is deferred a tick and cancelled on cleanup: in
    // development React mounts every component twice, and a connection begun
    // by the first mount would be abandoned when that mount is torn down,
    // leaving the lesson stuck on "Connecting…".
    if (startWithQuiz || !navigator.userActivation?.hasBeenActive) return;
    const timer = setTimeout(() => void startLesson(), 0);
    return () => clearTimeout(timer);
    // Run once per module; `voice`, and so `startLesson`, change identity on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A token minted ahead of time carries the tutor it was minted for: a new choice needs a new one.
  // In the middle of a lesson the new tutor takes over at once, from where the lesson stands.
  const { forget, prepare } = voice;
  const teaching = useRef(tutor);
  useEffect(() => {
    const before = teaching.current;
    if (before.id === tutor.id) return;
    teaching.current = tutor;
    forget();
    const voiceNow = voiceRef.current;
    if (voiceNow?.status === "live") carryOver(voiceNow, { from: before.name, to: tutor.name });
    else prepare();
    // The lesson waited for the new tutor, who is now on the way.
    if (pausedForTutors.current) {
      pausedForTutors.current = false;
      resumeLesson();
    }
  }, [tutor, forget, prepare, carryOver, resumeLesson]);

  // While the student chooses, the lesson is paused, so that the voices can be heard.
  const openTutors = () => {
    if (live && !flow.current.paused) {
      pauseLesson();
      pausedForTutors.current = true;
    }
    setChoosingTutor(true);
  };
  const closeTutors = (chosen: string | null) => {
    setChoosingTutor(false);
    // A new tutor carries the lesson on once connected (see above): the old voice is not heard again.
    if (chosen && chosen !== tutor.id) return;
    if (pausedForTutors.current) {
      pausedForTutors.current = false;
      resumeLesson();
    }
  };

  const loadQuestions = useCallback(
    (fresh: boolean) => loadQuiz(target.key, target.ref, mod, fresh).then((quiz) => quiz.questions),
    [target, mod],
  );

  const onQuizFinished = useCallback(
    (result: QuizResult) => {
      const now = Date.now();
      updateModule(target.key, mod.id, (m) =>
        // Each missed question puts the goal it tested on the student's list of things to revise.
        applyQuizAnswers(
          {
            ...m,
            // Reaching the quiz any way counts as having covered the module.
            learned: true,
            attempts: [...m.attempts, { score: result.score, total: result.total, at: now }],
          },
          result.answers,
          now,
        ),
      );
      setClock(now);
      const report = quizReport(result.score, result.total, result.missed);
      flow.current.quizReport = report;
      setQuizTaken(true);
      // A student who went to the quiz in the middle of the lesson left it paused: Ceeq says nothing of the
      // result, and the lesson carries on where it stopped when they go back. Nor is there anyone to tell
      // when the lesson is not running.
      flow.current.resultDue = !flow.current.paused && voice.notify(quizResultPrompt(report));
    },
    [target.key, mod.id, voice],
  );

  function onSend(e: FormEvent) {
    e.preventDefault();
    if (voice.sendText(text)) setText("");
  }

  const goals: GoalStatus[] = progress?.goals ?? mod.goals.map(() => "todo");
  const best = bestAttempt(progress);
  const state = moduleState(progress);
  const startLabel = busy
    ? "Connecting…"
    : revising
      ? "Start revision"
      : state === "new"
        ? "Start lesson"
        : state === "learning"
          ? "Continue lesson"
          : "Revisit lesson";
  const cameraNotice = live || busy ? undefined : CAMERA_NOTICE[camera.state];
  const notice = cameraNotice ?? voice.error ?? (voice.status === "paused" ? (revising ? "Revision paused." : "Lesson paused.") : null);
  const selfView = (compact: boolean) =>
    live && <SelfView stream={camera.stream} sight={camera.sight} state={camera.state} onTurnOn={() => void turnCameraOn()} compact={compact} />;
  // Before the lesson is running, show the part it will start in.
  const part: Part = view === "quiz" ? "quiz" : live || busy ? mode : startingMode(progress);
  const explaining = live && view === "lesson" && mode === "explain" && !asking;
  const hint = !live
    ? null
    : view !== "lesson"
      ? view === "quiz" && paused
        ? `The lesson is paused while you are at the quiz. Go back to ${revising ? "the whiteboard" : PARTS.find((p) => p.id === mode)?.label} and it carries on from where it stopped.`
        : null
      : paused
        ? PAUSED_HINT[pausedFor ?? "student"]
        : revising
          ? `${tutor.name} goes over each topic, then asks you about it. Answer out loud, or type.`
          : mode === "explain" && !asking
            ? `${tutor.name} is explaining. Ask a question any time.`
            : "Your turn. Answer out loud, or type.";
  const next = nextModule
    ? { href: target.href(nextModule.id), label: `Next: ${nextModule.title}` }
    : { href: target.href(), label: "Back to chapter" };
  // After a quiz in the lesson, offer to go over what it showed up. A revision has just done that.
  const toRevise = revising ? 0 : dueGoals(progress, clock).length;
  const emptyBoard = busy ? `${tutor.name} is getting ready…` : `${tutor.name} will write here while teaching.`;
  const topicList = topics && <RevisionTopics module={mod} topics={topics} weak={progress?.weak} outcomes={outcomes} now={clock} />;

  // The lesson's path, in the corner of the board: its goals, or the topics being revised.
  const due = dueGoals(progress, clock).map((g) => g.index);
  const nowTopic = topics?.find((t) => !outcomes[t.index])?.index;
  const open = (i: number) => goals[i] !== "understood" && goals[i] !== "practice";
  const nowStep = !live ? undefined : nowGoal !== null && open(nowGoal) ? nowGoal : mod.goals.findIndex((_, i) => open(i));
  const steps: PathStep[] = topics
    ? topics.map((t) => ({
        text: mod.goals[t.index],
        state: outcomes[t.index] === "got" ? "done" : outcomes[t.index] === "later" ? "again" : live && t.index === nowTopic ? "now" : "todo",
      }))
    : mod.goals.map((goal, i) => ({
        text: goal,
        state: goals[i] === "understood" ? "done" : goals[i] === "practice" ? "again" : i === nowStep ? "now" : goals[i] === "learning" ? "started" : "todo",
        note: goals[i] === "practice" ? "practise again" : due.includes(i) ? "to revise" : undefined,
      }));
  const answered = progress ? progress.correct + progress.incorrect : 0;
  const path = (
    <Agenda
      title={revising ? "Revising" : "Today’s path"}
      steps={steps}
      footer={answered > 0 ? `${progress!.correct} of ${answered} answers right` : undefined}
    />
  );

  const quizButton =
    view === "lesson" ? (
      <button onClick={openQuiz} className={`${SECONDARY} py-2! text-sm`}>
        <Icon name="exam" className="h-4.5 w-4.5" />
        {best ? "Retake the quiz" : "Take the quiz"}
      </button>
    ) : (
      <button onClick={backToLesson} className={`${SECONDARY} py-2! text-sm`}>
        <Icon name="pencil" className="h-4.5 w-4.5" />
        Back to the whiteboard
      </button>
    );
  const parts = !revising && <Parts current={part} onSelect={goToPart} disabled={busy} />;
  // A question on the board can be answered with a tap while the student could answer it out loud.
  const onAnswer = live && !paused && view === "lesson" ? (answer: string) => void voice.sendText(answer) : undefined;
  // What the student does with an explorer on the board is told to the tutor, who can talk about it.
  const onExplore =
    live && !paused && view === "lesson"
      ? (note: string, answer?: boolean) => {
          // In practice, what the student does on the board is their answer, as much as anything they say.
          if (answer || flow.current.mode === "practice") evidence.current.studentSpoke();
          // Someone working the board is with the lesson, whatever the camera shows.
          watch.current.heard(Date.now());
          void voice.notify(note);
        }
      : undefined;
  // While the tutor explains, the student watches the explorers move; their turn with them is in practice.
  const canTry = !live || mode !== "explain";
  // Before the lesson starts, the board is a card to start it from.
  const showStart = !live && view === "lesson" && board.blocks.length === 0;

  return (
    <div className="flex h-dvh flex-col bg-paper">
      <header className="relative z-20 flex items-center gap-2 border-b border-line/70 bg-paper/90 px-3 py-2 backdrop-blur sm:gap-3 sm:px-5">
        <Link
          href={target.href()}
          onClick={voice.end}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted shadow-card transition hover:border-accent/40 hover:text-fg"
          aria-label="Back to the chapter"
        >
          <Icon name="back" />
        </Link>
        <div className="min-w-0 flex-1 lg:max-w-88 lg:flex-none">
          <div className="truncate text-xs text-muted">
            {target.chapter} · {topics ? `Revision · ${topics.length === 1 ? "1 topic" : `${topics.length} topics`}` : `Module ${index + 1} of ${plan.modules.length}`}
          </div>
          <h1 className="truncate font-bold">{mod.title}</h1>
        </div>
        <div className="hidden min-w-0 flex-1 justify-center lg:flex">{parts}</div>
        <div className="flex shrink-0 items-center gap-2">
          {best && (
            <span className="hidden items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-sm font-medium text-accent xl:inline-flex">
              <Icon name="trophy" className="h-4 w-4" />
              Best quiz <span className="font-bold tabular-nums">{best.score}/{best.total}</span>
            </span>
          )}
          {!showStart && <div className="hidden lg:block">{quizButton}</div>}
          {selfView(true)}
          <LessonSettings captions={transcript} onCaptions={toggleTranscript} board={boardPrefs} speed={voiceSpeed} tutor={tutor} onTutor={openTutors} />
        </div>
      </header>

      {/* On a phone the parts have a row of their own. */}
      {parts && <div className="no-scrollbar overflow-x-auto border-b border-line/70 bg-paper px-3 py-2 sm:px-5 lg:hidden">{parts}</div>}

      <section className={`min-h-0 flex-1 overflow-y-auto ${view === "lesson" ? "board-dots" : "bg-surface"}`} aria-label={view === "quiz" ? "Quiz" : view === "done" ? "Revision summary" : "Whiteboard"}>
        {view === "quiz" ? (
          <QuizView
            moduleTitle={mod.title}
            load={loadQuestions}
            onFinished={onQuizFinished}
            onActivity={voice.stillHere}
            // From a revision, "revisit the lesson" means the whole lesson, which is another page.
            onRevisitLesson={revising ? () => router.push(target.href(mod.id)) : live ? backToLesson : start}
            next={next}
            revise={toRevise ? { href: target.href(mod.id, { revise: true }), count: toRevise } : undefined}
          />
        ) : view === "done" ? (
          <div className="mx-auto max-w-2xl px-5 py-6 sm:px-8 sm:py-10">
            <div className="mb-5 text-sm font-medium text-muted">Revision · {mod.title}</div>
            <h2 className="text-2xl font-bold tracking-tight">Revision done</h2>
            <p className="mt-1 text-muted">Here is how each topic went. Ceeq will remind you when one needs another look.</p>
            <div className={`mt-6 p-5 ${CARD}`}>{topicList}</div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={target.href()} onClick={voice.end} className={PRIMARY}>
                Back to chapter <Icon name="chevron" className="h-4 w-4" />
              </Link>
              <button onClick={openQuiz} className={`${SECONDARY} py-3`}>
                {best ? "Retake the quiz" : "Take the quiz"}
              </button>
            </div>
          </div>
        ) : showStart ? (
          <div className="flex min-h-full items-center justify-center p-4 sm:p-8">
            <div className="grid w-full max-w-4xl items-start gap-6 rounded-3xl border border-line bg-surface/85 p-6 shadow-lift backdrop-blur sm:p-8 md:grid-cols-[minmax(0,1fr)_18rem] md:gap-10">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <CeeqOrb activity="idle" getLevel={voice.getLevel} size={60} tutor={tutor} />
                  <button onClick={openTutors} className={`${SECONDARY} ml-auto py-1.5! text-sm`}>
                    Change tutor
                  </button>
                </div>
                <h2 className="mt-6 font-(family-name:--font-hand) text-3xl leading-tight font-bold text-balance sm:text-4xl">{mod.title}</h2>
                <p className="mt-3 text-[15px] leading-relaxed text-muted">
                  {revising
                    ? `A short revision of what slipped. ${tutor.name} goes over each topic on the board, then asks you about it.`
                    : `${tutor.name} explains it on the board while talking, then you practise together, then a short quiz. Ask a question any time.`}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <PrimaryButton onClick={start} disabled={busy} className="min-w-48 text-lg">
                    {busy ? (
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
                    ) : (
                      <Icon name="play" className="h-5 w-5" />
                    )}
                    {startLabel}
                  </PrimaryButton>
                  {quizButton}
                </div>
                <p className={`mt-3 text-sm ${cameraNotice || voice.error ? "font-medium text-(--ink-amber)" : "text-muted"}`}>{notice ?? CAMERA_NOTE}</p>
              </div>
              <div className={`board ${boardPrefs.hand ? "board-hand" : ""}`}>{path}</div>
            </div>
          </div>
        ) : (
          <LessonBoard board={board} empty={emptyBoard} paused={paused} hand={boardPrefs.hand} zoom={boardPrefs.zoom} agenda={path} onAnswer={onAnswer} onExplore={onExplore} canTry={canTry} tutor={{ id: tutor.id, name: tutor.name }} speech={voice.spoken} speed={voiceSpeed.speed} />
        )}
      </section>

      {!showStart && (
        <footer className="relative z-10 border-t border-line/70 bg-paper/95 px-3 pt-2.5 pb-3 backdrop-blur sm:px-5">
          {live && transcript && voice.caption && view === "lesson" && (
            <p className="mx-auto mb-2 line-clamp-2 max-w-3xl px-1 text-center text-lg leading-snug">{voice.caption}</p>
          )}
          {(notice || hint || !live) && <p className="mx-auto mb-2 max-w-3xl text-center text-sm text-muted">{notice ?? hint ?? CAMERA_NOTE}</p>}
          {live ? (
            <div className="mx-auto flex max-w-3xl items-center gap-2">
              <button
                onClick={openTutors}
                className="group relative shrink-0 rounded-full"
                aria-label={`${tutor.name} is teaching. Switch tutor`}
                title="Switch tutor"
              >
                <CeeqOrb activity={paused ? "idle" : voice.activity} getLevel={voice.getLevel} size={40} showLabel={false} tutor={tutor} />
                <span className="absolute -right-1 -bottom-1 grid h-5 w-5 place-items-center rounded-full border border-line bg-surface text-muted shadow-card transition group-hover:text-accent" aria-hidden>
                  <Icon name="refresh" className="h-3 w-3" />
                </span>
              </button>
              <button
                onClick={voice.toggleMic}
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition duration-200 active:scale-95 ${
                  voice.micOn ? "bg-accent text-accent-fg shadow-accent" : "bg-surface-2 text-muted"
                }`}
                aria-label={voice.micOn ? "Mute microphone" : "Unmute microphone"}
                title={voice.micOn ? "Mic on — just talk" : "Mic off"}
              >
                <Icon name={voice.micOn ? "mic" : "mic-off"} />
              </button>
              <form onSubmit={onSend} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-surface pr-1.5 pl-4 shadow-card transition focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15">
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={voice.heard || (explaining ? "Ask a question any time" : view === "quiz" ? `Message ${tutor.name}` : voice.micOn ? "Just talk, or type here" : "Type your answer")}
                  className="plain-focus min-w-0 flex-1 bg-transparent py-2.5 placeholder:text-muted"
                  maxLength={500}
                />
                <button type="submit" disabled={!text.trim()} className="grid h-9 w-9 place-items-center rounded-full bg-accent text-accent-fg transition hover:bg-accent-strong disabled:bg-line disabled:text-muted" aria-label="Send">
                  <Icon name="send" className="h-4 w-4" />
                </button>
              </form>
              <div className="hidden sm:block">
                <SpeedControl speed={voiceSpeed.speed} onChange={voiceSpeed.setSpeed} />
              </div>
              {view === "lesson" && (
                <button
                  onClick={togglePause}
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors ${paused ? "bg-accent text-accent-fg shadow-accent" : "text-muted hover:bg-surface-2 hover:text-fg"}`}
                  aria-label={paused ? `Carry on with the ${revising ? "revision" : "lesson"}` : `Pause the ${revising ? "revision" : "lesson"}`}
                  title={paused ? "Carry on from where it stopped" : "Pause"}
                >
                  <Icon name={paused ? "play" : "pause"} />
                </button>
              )}
              <button
                onClick={voice.end}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg"
                aria-label={revising ? "End revision" : "End lesson"}
                title={revising ? "End revision" : "End lesson"}
              >
                <Icon name="stop" />
              </button>
            </div>
          ) : (
            <div className="mx-auto flex max-w-3xl items-center justify-center gap-2">
              {quizButton}
              <PrimaryButton onClick={start} disabled={busy} className="min-w-44">
                {startLabel}
              </PrimaryButton>
            </div>
          )}
        </footer>
      )}
      <TutorPicker open={choosingTutor} onClose={closeTutors} live={live} />
    </div>
  );
}

/** Said beside the Start button: the lesson needs the camera, and what it is for. */
const CAMERA_NOTE = "The lesson uses your camera to check you’re with it. It stays on this device: nothing is recorded or sent.";

/** What the student is told while the camera is being asked for, or when it cannot be had. */
const CAMERA_NOTICE: Partial<Record<CameraState, string>> = {
  starting: "Allow the camera to start the lesson.",
  blocked: "The lesson needs your camera to start. Allow the camera for this site in your browser’s settings, then press Start again.",
  missing: "The lesson needs a camera to start, and none was found on this device.",
  busy: "Your camera couldn’t be started. Close any other app that is using it, then press Start again.",
};

/** What a paused lesson says, by why it is paused. */
const PAUSED_HINT: Record<PauseReason, string> = {
  student: "Paused. Press play to carry on from where it stopped.",
  away: "Paused while your tutor couldn’t see you. It carries on when you’re back in front of the camera, or press play.",
  left: "Paused while you were in another app. It carries on when you come back.",
  camera: "Paused: your camera went off. Turn it back on to carry on.",
};

type Part = LessonMode | "quiz";

const PARTS: { id: Part; label: string; go: string }[] = [
  { id: "explain", label: "Explain", go: "Hear this module explained" },
  { id: "practice", label: "Practise", go: "Practise with your tutor" },
  { id: "quiz", label: "Quiz", go: "Take the quiz" },
];

/** The three parts of a module, with the current one marked. Pressing one takes the lesson there. */
function Parts({ current, onSelect, disabled }: { current: Part; onSelect: (part: Part) => void; disabled: boolean }) {
  const at = PARTS.findIndex((p) => p.id === current);
  return (
    <ol className="flex items-center gap-1 text-sm sm:gap-1.5" aria-label="Parts of this lesson">
      {PARTS.map((p, i) => (
        <li key={p.id} className="flex items-center gap-1 sm:gap-1.5" aria-current={i === at ? "step" : undefined}>
          {i > 0 && <span className="h-px w-2 bg-line sm:w-4" aria-hidden />}
          <button
            type="button"
            onClick={() => onSelect(p.id)}
            disabled={disabled}
            title={p.go}
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors disabled:opacity-50 ${
              i === at ? "bg-accent font-semibold text-accent-fg shadow-accent" : `hover:bg-surface-2 hover:text-fg ${i < at ? "text-fg" : "text-muted"}`
            }`}
          >
            {i < at ? <Icon name="check" className="h-3.5 w-3.5" /> : <span className="tabular-nums">{i + 1}</span>}
            {p.label}
          </button>
        </li>
      ))}
    </ol>
  );
}

/** The ways a setting can be, side by side. */
function Segmented<T extends string | boolean | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: React.ReactNode }[]; onChange: (value: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-9 flex-1 rounded-full px-3.5 text-sm font-semibold transition ${value === o.value ? "bg-surface text-fg shadow-card" : "text-muted hover:text-fg"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The lesson's settings: captions of what Ceeq says, and how the board is written. */
function LessonSettings({
  captions,
  onCaptions,
  board,
  speed,
  tutor,
  onTutor,
}: {
  captions: boolean;
  onCaptions: () => void;
  board: ReturnType<typeof useBoardPrefs>;
  speed: ReturnType<typeof useVoiceSpeed>;
  tutor: Tutor;
  /** Opens the choice of tutor. */
  onTutor: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const row = "flex items-center justify-between gap-4";
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Lesson settings"
        className={`grid h-10 w-10 place-items-center rounded-full border shadow-card transition ${open ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-muted hover:border-accent/40 hover:text-fg"}`}
      >
        <Icon name="settings" />
      </button>
      {open && (
        <div role="dialog" aria-label="Lesson settings" className="rise-in absolute right-0 z-40 mt-2 w-[min(21rem,calc(100vw-1.5rem))] space-y-4 rounded-2xl border border-line bg-surface p-4 shadow-lift">
          <div className={row}>
            <span className="flex min-w-0 items-center gap-2.5">
              <TutorFace tutor={tutor} size={36} />
              <span className="min-w-0 leading-tight">
                <span className="block text-sm font-semibold">Tutor: {tutor.name}</span>
                <span className="block text-xs text-muted">{tutor.tagline}</span>
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onTutor();
              }}
              className={`${SECONDARY} py-1.5! text-sm`}
            >
              Change
            </button>
          </div>
          <div>
            <span className="mb-2 block text-sm font-semibold">Voice speed</span>
            <Segmented<Speed> label="Voice speed" value={speed.speed} onChange={speed.setSpeed} options={SPEEDS.map((s) => ({ value: s, label: speedLabel(s) }))} />
          </div>
          <div className={row}>
            <span className="text-sm font-semibold">Captions</span>
            <div className="w-44">
              <Segmented label="Captions" value={captions} onChange={(on) => on !== captions && onCaptions()} options={[{ value: true, label: "Show" }, { value: false, label: "Hide" }]} />
            </div>
          </div>
          <div className={row}>
            <span className="text-sm font-semibold">Board writing</span>
            <div className="w-44">
              <Segmented
                label="Board writing"
                value={board.hand}
                onChange={board.setHand}
                options={[
                  { value: true, label: <span className="font-(family-name:--font-hand) text-[15px]">Handwriting</span> },
                  { value: false, label: "Plain" },
                ]}
              />
            </div>
          </div>
          <div className={row}>
            <span className="text-sm font-semibold">Board size</span>
            <div className="flex w-44 items-center justify-between rounded-full bg-surface-2 p-1">
              <button type="button" onClick={() => board.stepZoom(-1)} disabled={!board.canZoom.out} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-surface hover:text-fg disabled:opacity-30" aria-label="Smaller">
                <Icon name="minus" className="h-4 w-4" />
              </button>
              <span className="text-sm font-semibold tabular-nums">{Math.round(board.zoom * 100)}%</span>
              <button type="button" onClick={() => board.stepZoom(1)} disabled={!board.canZoom.in} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-surface hover:text-fg disabled:opacity-30" aria-label="Larger">
                <Icon name="plus" className="h-4 w-4" />
              </button>
            </div>
          </div>
          <p className="border-t border-line pt-3 text-xs text-muted">Voice speed changes how fast your tutor talks, at the same voice. Captions write out what your tutor says. Your tutor goes with you to any device; the rest is kept on this one.</p>
        </div>
      )}
    </div>
  );
}

const STATUS_STYLE = {
  todo: "border-line",
  learning: "border-accent",
  understood: "border-(--ink-green) bg-(--ink-green) text-white",
  practice: "border-(--ink-amber)",
} as const;

/** The topics of a revision, each with why it is here and, once dealt with, how it went. */
function RevisionTopics({
  module,
  topics,
  weak,
  outcomes,
  now,
}: {
  module: ModulePlan;
  topics: WeakGoal[];
  weak: (WeakSpot | null)[] | undefined;
  outcomes: Record<number, Outcome>;
  now: number;
}) {
  return (
    <div>
      <h2 className="mb-3 text-xs font-bold tracking-wider text-muted uppercase">Revising</h2>
      <ol className="space-y-3.5">
        {topics.map((topic) => {
          const outcome = outcomes[topic.index];
          const spot = weak?.[topic.index];
          const line =
            outcome === "got"
              ? spot
                ? `Got it. Ceeq will check it again ${dayLabel(spot.dueAt, now)}.`
                : "Got it. Off your list."
              : outcome === "later"
                ? "Still tricky. You’ll come back to it."
                : reasonFor(topic);
          return (
            <li key={topic.index} className="flex items-start gap-3">
              <span
                className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${
                  outcome === "got" ? STATUS_STYLE.understood : outcome === "later" ? STATUS_STYLE.practice : STATUS_STYLE.todo
                }`}
              >
                {outcome === "got" && <Icon name="check" className="h-3 w-3" />}
              </span>
              <span className="min-w-0 text-sm leading-snug">
                <span className="block font-medium">{module.goals[topic.index]}</span>
                <span className={`mt-0.5 block ${outcome === "got" ? "text-(--ink-green)" : outcome === "later" ? "text-(--ink-amber)" : "text-muted"}`}>{line}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
