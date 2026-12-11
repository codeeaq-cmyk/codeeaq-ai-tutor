import { logger, setGlobalOptions } from 'firebase-functions';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { defineSecret, defineString } from 'firebase-functions/params';
import {
  DEFAULT_TUTOR,
  FUNCTIONS_REGION,
  isQuestionKind,
  MAX_MARK_ITEMS,
  MAX_QUESTIONS_PER_REQUEST,
  parseProfile,
  parseRevisionTopics,
  tutorFor,
  type ChapterPlan,
  type ChapterRef,
  type GetChapterPlanRequest,
  type GetQuestionsRequest,
  type GetQuizRequest,
  type GetSyllabusRequest,
  type MarkAnswersRequest,
  type MarkAnswersResponse,
  type MarkItem,
  type MarkPoint,
  type QuestionSet,
  type Quiz,
  type StartVoiceRequest,
  type StartVoiceResponse,
  type Syllabus,
} from '@codeeaq/shared-types';
import { createAsker, type Ask } from './ai';
import { generateChapterPlan, generateQuiz } from './course';
import { generateQuestions, markAnswers as markWrittenAnswers } from './questions';
import { findCuratedSyllabus } from './syllabus/curated';
import { cachedSyllabus, generateSyllabus } from './syllabus/generate';
import { mintVoiceToken } from './voice';

// Called straight from students' browsers, so the endpoints must be publicly invokable.
// Each function then insists on a signed-in student and validates its own input;
// abuse limits (App Check, rate limiting per student) are still to add.
setGlobalOptions({ region: FUNCTIONS_REGION, maxInstances: 10, invoker: 'public' });

const geminiApiKey = defineSecret('GEMINI_API_KEY');
// Tried in order, fastest and most available first: a student is waiting on every one of these calls.
const textModels = defineString('GEMINI_SYLLABUS_MODELS', {
  default: 'gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-3.8-flash',
});
// Chapter plans and quizzes are requested while the student waits, so the fast models go first.
const courseModels = defineString('GEMINI_COURSE_MODELS', {
  default: 'gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-3.8-flash',
});
const liveModel = defineString('GEMINI_LIVE_MODEL', { default: 'models/gemini-3.1-flash-live-preview' });
const voiceName = defineString('GEMINI_VOICE', { default: 'Sulafat' });

/** Every call must come from a student who has signed in with their phone number. */
function requireStudent(request: CallableRequest<unknown>): string {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Please sign in to continue.');
  return uid;
}

function requireKey(): string {
  const key = geminiApiKey.value();
  if (!key) throw new HttpsError('failed-precondition', 'GEMINI_API_KEY is not set');
  return key;
}

const list = (value: string) => value.split(',').map((m) => m.trim()).filter(Boolean);

// Kept across requests on a warm instance so it remembers which model answers.
let courseAsker: { key: string; ask: Ask } | undefined;
function getCourseAsker(): Ask {
  const key = requireKey();
  if (courseAsker?.key !== key) courseAsker = { key, ask: createAsker(key, list(courseModels.value()), 'no-search', 20_000) };
  return courseAsker.ask;
}

// Question banks, papers and marking write long answers, so each attempt is given longer.
let questionAsker: { key: string; ask: Ask } | undefined;
function getQuestionAsker(): Ask {
  const key = requireKey();
  if (questionAsker?.key !== key) questionAsker = { key, ask: createAsker(key, list(courseModels.value()), 'no-search', 60_000) };
  return questionAsker.ask;
}

// Syllabi try a fast answer first and web search only if that fails.
let syllabusAsker: { key: string; ask: Ask } | undefined;
function getSyllabusAsker(): Ask {
  const key = requireKey();
  if (syllabusAsker?.key !== key) syllabusAsker = { key, ask: createAsker(key, list(textModels.value()), 'fast-first', 20_000) };
  return syllabusAsker.ask;
}

function text(value: unknown, max: number): string | undefined {
  return typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : undefined;
}

function texts(value: unknown, maxItems: number, maxLength: number): string[] | undefined {
  if (!Array.isArray(value) || value.length > maxItems) return undefined;
  const out = value.map((v) => text(v, maxLength));
  return out.every((v): v is string => v !== undefined) ? out : undefined;
}

/** Validates the chapter a request is about; throws invalid-argument otherwise. */
function chapterRef(data: Partial<ChapterRef> | undefined): ChapterRef {
  const profile = parseProfile(data?.profile);
  const subject = text(data?.subject, 80);
  const chapter = text(data?.chapter, 160);
  const unit = data?.unit === undefined ? undefined : text(data.unit, 80);
  if (!profile || !subject || !chapter || (data?.unit !== undefined && !unit)) {
    throw new HttpsError('invalid-argument', 'profile, subject and chapter are required');
  }
  return { profile, subject, chapter, ...(unit ? { unit } : {}) };
}

function moduleRef(data: { module?: { title?: unknown; goals?: unknown } } | undefined) {
  const title = text(data?.module?.title, 100);
  const goals = texts(data?.module?.goals, 6, 200);
  if (!title || !goals?.length) throw new HttpsError('invalid-argument', 'module title and goals are required');
  return { title, goals };
}

/**
 * Returns every subject and chapter for a board and class. Curated syllabi
 * return instantly; anything else is compiled once with web search and cached.
 */
export const getSyllabus = onCall<GetSyllabusRequest, Promise<Syllabus>>(
  { secrets: [geminiApiKey], timeoutSeconds: 120, memory: '512MiB' },
  async (request) => {
    requireStudent(request);
    // The profile parser validates board, class and stream; language is irrelevant here.
    const profile = parseProfile({ ...(request.data ?? {}), language: 'en' });
    if (!profile) throw new HttpsError('invalid-argument', 'A valid board, class and stream are required');
    const query: GetSyllabusRequest = { board: profile.board, classLevel: profile.classLevel, stream: profile.stream };

    const curated = findCuratedSyllabus(query);
    if (curated) return curated;

    try {
      const ask = getSyllabusAsker();
      return await cachedSyllabus(query, () => generateSyllabus(ask, query));
    } catch (err) {
      logger.error('Syllabus generation failed', { query, err: String(err) });
      throw new HttpsError('unavailable', 'Could not load the syllabus right now. Please try again.');
    }
  },
);

/** Splits a chapter into modules, each with a few learning goals. */
export const getChapterPlan = onCall<GetChapterPlanRequest, Promise<ChapterPlan>>(
  { secrets: [geminiApiKey], timeoutSeconds: 90 },
  async (request) => {
    requireStudent(request);
    const ref = chapterRef(request.data);
    try {
      return await generateChapterPlan(getCourseAsker(), ref);
    } catch (err) {
      if (err instanceof HttpsError) throw err;
      logger.error('Chapter plan failed', { chapter: ref.chapter, err: String(err) });
      throw new HttpsError('unavailable', 'Could not plan this chapter right now.');
    }
  },
);

/** Writes a fresh multiple-choice quiz for one module. */
export const getQuiz = onCall<GetQuizRequest, Promise<Quiz>>(
  { secrets: [geminiApiKey], timeoutSeconds: 90 },
  async (request) => {
    requireStudent(request);
    const ref = chapterRef(request.data);
    const module = moduleRef(request.data);
    const avoid = request.data.avoid === undefined ? [] : texts(request.data.avoid, 30, 400);
    if (!avoid) throw new HttpsError('invalid-argument', 'avoid must be a short list of questions');
    try {
      const questions = await generateQuiz(getCourseAsker(), { ...ref, module, avoid });
      return { questions, createdAt: Date.now() };
    } catch (err) {
      if (err instanceof HttpsError) throw err;
      logger.error('Quiz generation failed', { module: module.title, err: String(err) });
      throw new HttpsError('unavailable', 'Could not write the quiz right now. Please try again.');
    }
  },
);

/** Writes practice or exam questions of one kind for a chapter, each with a model answer and marking scheme. */
export const getQuestions = onCall<GetQuestionsRequest, Promise<QuestionSet>>(
  { secrets: [geminiApiKey], timeoutSeconds: 150 },
  async (request) => {
    requireStudent(request);
    const ref = chapterRef(request.data);
    const { kind, count } = request.data;
    if (!isQuestionKind(kind) || !Number.isInteger(count) || count < 1 || count > MAX_QUESTIONS_PER_REQUEST) {
      throw new HttpsError('invalid-argument', 'kind and count are required');
    }
    const topics = request.data.topics === undefined ? [] : texts(request.data.topics, 10, 100);
    const avoid = request.data.avoid === undefined ? [] : texts(request.data.avoid, 40, 400);
    if (!topics || !avoid) throw new HttpsError('invalid-argument', 'topics and avoid must be short lists');
    try {
      const questions = await generateQuestions(getQuestionAsker(), { ...ref, kind, count, topics, avoid });
      return { questions };
    } catch (err) {
      logger.error('Questions failed', { chapter: ref.chapter, kind, err: String(err) });
      throw new HttpsError('unavailable', 'Could not write the questions right now. Please try again.');
    }
  },
);

function markPoint(value: unknown): MarkPoint | undefined {
  const p = value as { text?: unknown; marks?: unknown } | null;
  const pointText = text(p?.text, 300);
  const marks = p?.marks;
  return pointText && typeof marks === 'number' && marks > 0 && marks <= 10 ? { text: pointText, marks } : undefined;
}

function markItem(value: unknown): MarkItem | undefined {
  const v = value as Partial<Record<keyof MarkItem, unknown>> | null;
  const question = text(v?.question, 3000);
  const answer = text(v?.answer, 6000);
  const marks = v?.marks;
  const response = typeof v?.response === 'string' && v.response.length <= 8000 ? v.response : undefined;
  const scheme = Array.isArray(v?.scheme) && v.scheme.length <= 10 ? v.scheme.map(markPoint) : undefined;
  if (!question || !answer || response === undefined || !scheme?.length || scheme.some((p) => !p)) return undefined;
  if (typeof marks !== 'number' || !Number.isInteger(marks) || marks < 1 || marks > 10) return undefined;
  return { question, answer, marks, response, scheme: scheme as MarkPoint[] };
}

/** Marks a student's written answers against each question's marking scheme, as a board examiner would. */
export const markAnswers = onCall<MarkAnswersRequest, Promise<MarkAnswersResponse>>(
  { secrets: [geminiApiKey], timeoutSeconds: 150 },
  async (request) => {
    requireStudent(request);
    const ref = chapterRef(request.data);
    const raw = request.data.items;
    const items = Array.isArray(raw) && raw.length >= 1 && raw.length <= MAX_MARK_ITEMS ? raw.map(markItem) : undefined;
    if (!items || items.some((it) => !it)) throw new HttpsError('invalid-argument', 'items must be a short list of answers to mark');
    try {
      return { results: await markWrittenAnswers(getQuestionAsker(), ref, items as MarkItem[]) };
    } catch (err) {
      logger.error('Marking failed', { chapter: ref.chapter, count: items.length, err: String(err) });
      throw new HttpsError('unavailable', 'Could not mark the answers right now. Please try again.');
    }
  },
);

/** Mints a one-use Gemini Live token for one module's lesson, or for a revision of its weak spots. */
export const createVoiceSession = onCall<StartVoiceRequest, Promise<StartVoiceResponse>>(
  { secrets: [geminiApiKey], timeoutSeconds: 30 },
  async (request) => {
    requireStudent(request);
    const ref = chapterRef(request.data);
    const module = moduleRef(request.data);
    const chapterModules = texts(request.data.chapterModules, 10, 100);
    if (!chapterModules) throw new HttpsError('invalid-argument', 'chapterModules must be a list of titles');
    const revise = request.data.revise === undefined ? undefined : parseRevisionTopics(request.data.revise, module.goals.length);
    if (revise === null) throw new HttpsError('invalid-argument', 'revise must list goals of this module');

    const key = requireKey();
    const model = liveModel.value();
    try {
      // Each tutor has a voice of their own; the default tutor's can be set for the project.
      const voice = ref.profile.tutor && ref.profile.tutor !== DEFAULT_TUTOR ? tutorFor(ref.profile.tutor).voice : voiceName.value();
      const token = await mintVoiceToken(key, model, voice, { ...ref, module, chapterModules, ...(revise ? { revise } : {}) });
      return { token, model };
    } catch (err) {
      logger.error('Gemini voice token mint failed', { model, err: String(err) });
      throw new HttpsError('internal', 'Could not start a voice session.');
    }
  },
);
