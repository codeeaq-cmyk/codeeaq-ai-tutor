"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SIMS, simValues, simValueText } from "@codeeaq/shared-types";
import { badgeText, Options, Slider, useOwnPresses } from "./controls";
import { insight, report, result, type Values } from "./explore";
import { useReducedMotion } from "./draw";
import { SIM_GAP, SIM_PAD, simLayout } from "./layout";
import { useSimHost, type SimBlock } from "./SimContext";
import { ForceScene } from "./scenes/ForceScene";
import { OhmScene } from "./scenes/OhmScene";
import { PrismScene, RefractionScene } from "./scenes/LightScenes";
import { LensScene } from "./scenes/LensScene";
import "./sims.css";

// An explorer on the board: a scene the student plays with. The tutor sets
// it (sending the block again moves the sliders to the new values, slowly
// enough to watch); the student moves the sliders themselves, and once they
// let go and pause, the tutor is told what they changed.

/** How long the student's hands must be off the sliders before the tutor is told. */
const TELL_AFTER_MS = 1400;
/** The tutor is told at most this often, so the lesson is not interrupted at every move. */
const TELL_EVERY_MS = 6000;
const GLIDE_MS = 800;

export function Sim({ block, width }: { block: SimBlock; width: number }) {
  const name = block.sim;
  const spec = SIMS[name];
  const L = simLayout(name, width, Boolean(block.caption));
  const { onReport, canTry } = useSimHost();
  const still = useReducedMotion();

  const valuesKey = JSON.stringify(block.values ?? {});
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the values' contents, not the object
  const target = useMemo(() => simValues(name, block.values), [name, valuesKey]);
  /** Where the sliders are, which the answer and the words follow. */
  const [values, setValues] = useState<Values>(target);
  /** What is drawn: the same, except while gliding to values the tutor set. */
  const [shown, setShown] = useState<Values>(target);
  /** What the student saw before the last change, for saying what it did. */
  const [before, setBefore] = useState<Values | null>(null);
  const [run, setRun] = useState(0);

  /** The sliders' values as they are this moment, for the handlers and timers that outlive a render. */
  const valuesRef = useRef(values);
  const reportRef = useRef(onReport);
  useEffect(() => {
    reportRef.current = onReport;
  }, [onReport]);
  /** The values the tutor knows of: those they set, or the student's last change they were told about. */
  const told = useRef<Values>(target);
  const tutorSet = useRef<Values>(target);
  const gesture = useRef<Values | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTold = useRef(0);
  const glide = useRef(0);

  const glideTo = useCallback(
    (from: Values, to: Values) => {
      cancelAnimationFrame(glide.current);
      if (still) {
        setShown(to);
        setRun((r) => r + 1);
        return;
      }
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / GLIDE_MS);
        const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        const mid: Values = {};
        for (const v of spec.vars) mid[v.key] = v.options ? to[v.key] : from[v.key] + (to[v.key] - from[v.key]) * e;
        setShown(mid);
        if (t < 1) glide.current = requestAnimationFrame(step);
        else setRun((r) => r + 1);
      };
      glide.current = requestAnimationFrame(step);
    },
    [spec.vars, still],
  );

  // The tutor sent new values: the sliders move to them, and what changed is what the board talks about.
  useEffect(() => {
    const changed = spec.vars.filter((v) => target[v.key] !== tutorSet.current[v.key]);
    tutorSet.current = target;
    if (!changed.length) return;
    const from = valuesRef.current;
    const next = { ...from };
    for (const v of changed) next[v.key] = target[v.key];
    clearTimeout(timer.current);
    gesture.current = null;
    told.current = next;
    valuesRef.current = next;
    setBefore(from);
    setValues(next);
    glideTo(from, next);
  }, [target, spec.vars, glideTo]);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      cancelAnimationFrame(glide.current);
    },
    [],
  );

  const change = (key: string, value: number) => {
    const now = valuesRef.current;
    if (now[key] === value) return;
    if (!gesture.current) gesture.current = now;
    cancelAnimationFrame(glide.current);
    const next = { ...now, [key]: value };
    valuesRef.current = next;
    setValues(next);
    setShown(next);
    setBefore(gesture.current);
  };

  // The student let go: the run starts again, and in a moment the tutor hears what they did.
  const commit = useCallback(() => {
    if (!gesture.current) return;
    gesture.current = null;
    setRun((r) => r + 1);
    clearTimeout(timer.current);
    const wait = Math.max(TELL_AFTER_MS, lastTold.current + TELL_EVERY_MS - Date.now());
    timer.current = setTimeout(() => {
      const note = report(name, told.current, valuesRef.current);
      if (!note || !reportRef.current) return;
      reportRef.current(note);
      lastTold.current = Date.now();
      told.current = valuesRef.current;
    }, wait);
  }, [name]);

  const controlsRef = useRef<HTMLDivElement>(null);
  const replayRef = useRef<HTMLButtonElement>(null);
  useOwnPresses(controlsRef);
  useOwnPresses(replayRef);

  const answer = result(name, values);
  const says = insight(name, before, values);
  const sceneProps = { w: L.inner, h: L.scene, values: shown, before, still };

  return (
    <div className={L.wide ? "sim-card" : "sim-card is-narrow"} style={{ width: L.w, height: L.h, padding: SIM_PAD }} data-sim={name}>
      <header style={{ height: L.header }} className={L.wide ? "sim-head is-wide" : "sim-head"}>
        <div className="sim-title">
          <span className={canTry ? "sim-badge" : "sim-badge is-watch"}>{badgeText(canTry)}</span>
          <h3>{spec.title}</h3>
        </div>
        <div className="sim-tools">
          <div className="sim-formula">{spec.formula}</div>
          {name === "force" && (
            <button ref={replayRef} type="button" className="sim-replay" onClick={() => setRun((r) => r + 1)}>
              Push again
            </button>
          )}
        </div>
        {block.caption && <p className="sim-caption">{block.caption}</p>}
      </header>

      <div className="sim-scene" style={{ height: L.scene, marginTop: SIM_GAP }}>
        {name === "force" && <ForceScene {...sceneProps} run={String(run)} />}
        {name === "ohm" && <OhmScene {...sceneProps} />}
        {name === "refraction" && <RefractionScene {...sceneProps} />}
        {name === "prism" && <PrismScene {...sceneProps} />}
        {name === "lens" && <LensScene {...sceneProps} />}
      </div>

      <div ref={controlsRef} className="sim-controls" style={{ height: L.controls, marginTop: SIM_GAP, gridTemplateColumns: L.wide ? "1fr 1fr" : "1fr" }}>
        {spec.vars.map((v) =>
          v.options ? (
            <Options
              key={v.key}
              label={v.label}
              options={v.options}
              value={values[v.key]}
              disabled={!canTry}
              onPick={(i) => {
                change(v.key, i);
                commit();
              }}
            />
          ) : (
            <Slider
              key={v.key}
              label={v.label}
              min={v.min}
              max={v.max}
              step={v.step}
              value={values[v.key]}
              valueText={simValueText(v, values[v.key])}
              disabled={!canTry}
              onChange={(x) => change(v.key, x)}
              onCommit={commit}
            />
          ),
        )}
      </div>

      <div className="sim-result" style={{ height: L.result, marginTop: SIM_GAP }} aria-live="polite">
        <div>
          <div className="sim-result-label">{answer.label}</div>
          <div className="sim-result-value">{answer.value}</div>
        </div>
        <div className="sim-result-working">{answer.working}</div>
      </div>

      <div className="sim-insight" style={{ height: L.insight, marginTop: SIM_GAP }}>
        <div className="sim-insight-label">What this shows</div>
        <p>{says}</p>
      </div>
    </div>
  );
}

/** The narrowest an explorer is laid out; on a narrower screen it is shown smaller. */
const LEAST_W = 520;

/**
 * An explorer on the plain board, which is a page rather than a canvas: as
 * wide as the page lets it be, and shrunk to fit a phone.
 */
export function SimFit({ block }: { block: SimBlock }) {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setRoom(el.clientWidth);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const width = Math.max(room, LEAST_W);
  const scale = room > 0 && room < LEAST_W ? room / LEAST_W : 1;
  const { h } = simLayout(block.sim, width, Boolean(block.caption));
  return (
    <div ref={ref} className="w-full" style={{ height: room ? h * scale : undefined }}>
      {room > 0 && (
        <div style={{ transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: "0 0", width }}>
          <Sim block={block} width={width} />
        </div>
      )}
    </div>
  );
}

/** An explorer on the teacher's board, found by its id so that it takes the values the tutor last set. */
export function SimMark({ id, w }: { id: string; w: number }) {
  const { blocks } = useSimHost();
  const found = blocks.get(id);
  const current = found?.kind === "sim" ? found : undefined;
  // Once the board moves on to the next topic, an explorer left above stays as it was.
  const [kept, setKept] = useState(current);
  if (current && current !== kept) setKept(current);
  const block = current ?? kept;
  return block ? <Sim block={block} width={w} /> : null;
}
