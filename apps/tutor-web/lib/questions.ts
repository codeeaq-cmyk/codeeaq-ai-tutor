import { parseQuestions, type ChapterRef, type Question, type QuestionKind } from "@codeeaq/shared-types";
import { fetchQuestions } from "./firebase";

// Every request for questions goes through one short queue. A question bank or
// a full paper asks for up to seven sets at once, and the model service refuses
// more than a few requests a minute on a small plan; a few at a time, the sets
// come back one after another instead of all being refused together.

const AT_ONCE = 3;
let running = 0;
const waiting: (() => void)[] = [];

async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  running++;
  try {
    return await work();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

/** Shortened, as the backend only needs to recognise them. */
const AVOID_LENGTH = 200;
const MAX_AVOID = 40;

/** How long to wait before asking once more: a refusal for too many requests a minute has usually passed by then. */
const RETRY_AFTER_MS = 15_000;
const wait = (ms: number) => new Promise((go) => setTimeout(go, ms));

/** Asks for `count` new questions of one kind, different from those in `avoid`. A failed request is tried once more. */
export async function requestQuestions(
  ref: ChapterRef,
  kind: QuestionKind,
  count: number,
  topics: string[],
  avoid: string[],
): Promise<Question[]> {
  const ask = () =>
    inTurn(async () => {
      const set = await fetchQuestions({
        ...ref,
        kind,
        count,
        ...(topics.length ? { topics: topics.slice(0, 10) } : {}),
        ...(avoid.length ? { avoid: avoid.slice(-MAX_AVOID).map((q) => q.slice(0, AVOID_LENGTH)) } : {}),
      });
      const questions = parseQuestions(set, kind);
      if (!questions.length) throw new Error("No questions came back");
      return questions;
    });
  try {
    return await ask();
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code;
    if (code === "functions/invalid-argument" || code === "functions/unauthenticated") throw err;
    // Waits outside the queue, so other sets go ahead meanwhile.
    await wait(RETRY_AFTER_MS);
    return ask();
  }
}
