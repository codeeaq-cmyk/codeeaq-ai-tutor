"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ExplorerVar } from "@codeeaq/shared-types";
import { useReducedMotion } from "../draw";
import { valuesOf, type Values } from "./words";

// The sliders of an explorer the tutor filled in, as the hand-drawn explorers
// have them: values the tutor sends are glided to, slowly enough to watch; the
// student's own changes are told to the tutor once they let go and pause.

/** How long the student's hands must be off the sliders before the tutor is told. */
const TELL_AFTER_MS = 1400;
/** The tutor is told at most this often, so the lesson is not interrupted at every move. */
const TELL_EVERY_MS = 6000;
const GLIDE_MS = 900;

export function useLiveValues(vars: readonly ExplorerVar[], report: (told: Values, now: Values) => string | null, onReport?: (note: string) => void) {
  const still = useReducedMotion();
  const key = JSON.stringify(vars.map((v) => [v.key, v.value]));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the values' contents, not the array
  const target = useMemo(() => valuesOf(vars), [key]);
  /** Where the sliders are. */
  const [values, setValues] = useState<Values>(target);
  /** What is drawn: the same, except while gliding to values the tutor set. */
  const [shown, setShown] = useState<Values>(target);
  /** What there was before the last change, drawn faintly and talked about. */
  const [before, setBefore] = useState<Values | null>(null);
  /** The slider moved last, which the picture follows. */
  const [focus, setFocus] = useState<string>(vars[0]?.key ?? "");

  const valuesRef = useRef(values);
  const reportRef = useRef(report);
  const sendRef = useRef(onReport);
  useEffect(() => {
    reportRef.current = report;
    sendRef.current = onReport;
  }, [report, onReport]);
  const told = useRef<Values>(target);
  const tutorSet = useRef<Values>(target);
  const gesture = useRef<Values | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTold = useRef(0);
  const glide = useRef(0);

  const glideTo = useCallback(
    (from: Values, to: Values) => {
      cancelAnimationFrame(glide.current);
      if (still) return setShown(to);
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / GLIDE_MS);
        const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        const mid: Values = {};
        for (const k of Object.keys(to)) mid[k] = (from[k] ?? to[k]) + (to[k] - (from[k] ?? to[k])) * e;
        setShown(mid);
        if (t < 1) glide.current = requestAnimationFrame(step);
      };
      glide.current = requestAnimationFrame(step);
    },
    [still],
  );

  // The tutor sent new values: the sliders move to them, and what changed is what the board talks about.
  useEffect(() => {
    const changed = Object.keys(target).filter((k) => target[k] !== tutorSet.current[k]);
    tutorSet.current = target;
    if (!changed.length) return;
    const from = valuesRef.current;
    const next = { ...from, ...target };
    clearTimeout(timer.current);
    gesture.current = null;
    told.current = next;
    valuesRef.current = next;
    setBefore(from);
    setValues(next);
    setFocus(changed[0]);
    glideTo(from, next);
  }, [target, glideTo]);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      cancelAnimationFrame(glide.current);
    },
    [],
  );

  const change = useCallback((k: string, value: number) => {
    const now = valuesRef.current;
    if (now[k] === value) return;
    if (!gesture.current) gesture.current = now;
    cancelAnimationFrame(glide.current);
    const next = { ...now, [k]: value };
    valuesRef.current = next;
    setValues(next);
    setShown(next);
    setBefore(gesture.current);
    setFocus(k);
  }, []);

  // The student let go: in a moment the tutor hears what they did.
  const commit = useCallback(() => {
    if (!gesture.current) return;
    gesture.current = null;
    clearTimeout(timer.current);
    const wait = Math.max(TELL_AFTER_MS, lastTold.current + TELL_EVERY_MS - Date.now());
    timer.current = setTimeout(() => {
      const note = reportRef.current(told.current, valuesRef.current);
      if (!note || !sendRef.current) return;
      sendRef.current(note);
      lastTold.current = Date.now();
      told.current = valuesRef.current;
    }, wait);
  }, []);

  return { values, shown, before, focus, change, commit };
}

/**
 * Something the student picked (a stage, a form of a sentence), told to the
 * tutor once they have stayed on it a moment, so that clicking through is not
 * reported at every click.
 */
export function useToldLater(onReport?: (note: string) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sendRef = useRef(onReport);
  useEffect(() => {
    sendRef.current = onReport;
  }, [onReport]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useCallback((note: string | null) => {
    clearTimeout(timer.current);
    if (!note) return;
    timer.current = setTimeout(() => sendRef.current?.(note), TELL_AFTER_MS + 600);
  }, []);
}
