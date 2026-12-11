"use client";

import Link from "next/link";
import { useState } from "react";
import { CARD, Icon } from "@/features/ui";
import { dayLabel, reasonFor, type ModuleToRevise } from "@/lib/revise";
import { useTutor } from "@/lib/tutor";

/** How many modules are listed before the rest is folded away. */
const SHOWN = 3;

/**
 * The student's reminder of what to revise: the topics that slipped in
 * practice or in a quiz, by module, each a tap away from going over it with
 * Ceeq. Topics already revised wait here for their check on a later day.
 */
export function ToRevise({ modules, now }: { modules: ModuleToRevise[]; now: number }) {
  const tutor = useTutor();
  const [all, setAll] = useState(false);
  const due = modules.filter((m) => m.due.length);
  const waiting = modules.flatMap((m) => m.later);
  if (!due.length && !waiting.length) return null;

  const topics = due.reduce((n, m) => n + m.due.length, 0);
  const nextCheck = waiting.length ? Math.min(...waiting.map((g) => g.spot.dueAt)) : 0;
  const comingUp = waiting.length
    ? `Ceeq will check ${waiting.length === 1 ? "1 topic" : `${waiting.length} topics`} you revised${waiting.length === 1 ? "" : ", the first"} ${dayLabel(nextCheck, now)}.`
    : null;

  if (!due.length) {
    return (
      <section aria-label="To revise" className={`mb-3 flex items-center gap-3 px-4 py-3.5 text-sm text-muted ${CARD}`}>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#15803d]/10 text-(--ink-green)" aria-hidden>
          <Icon name="check" className="h-4 w-4" />
        </span>
        <p>Nothing to revise today. {comingUp}</p>
      </section>
    );
  }

  const shown = all ? due : due.slice(0, SHOWN);
  return (
    <section aria-label="To revise" className={`mb-3 overflow-hidden ${CARD}`}>
      <div className="flex items-start gap-3 bg-linear-to-r from-[#b45309]/8 to-transparent px-4 pt-4 pb-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#b45309]/12 text-(--ink-amber)" aria-hidden>
          <Icon name="target" className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-bold">
            To revise <span className="font-medium text-muted">· {topics === 1 ? "1 topic" : `${topics} topics`}</span>
          </h2>
          <p className="mt-0.5 text-sm text-muted">These slipped in practice or a quiz. {tutor.name} will teach them again and check you’ve got them.</p>
        </div>
      </div>
      <ul>
        {shown.map((m) => (
          <li key={m.id} className="border-t border-line">
            <Link href={m.href} className="flex items-start gap-3.5 px-4 py-3.5 transition-colors hover:bg-surface-2">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-(--ink-amber)" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs text-muted">{m.subject} · {m.chapter}</span>
                <span className="block font-semibold">{m.module.title}</span>
                <span className="mt-1 block space-y-0.5 text-sm text-muted">
                  {m.due.map((g) => (
                    <span key={g.index} className="block">
                      {m.module.goals[g.index]}
                      <span className="text-(--ink-amber)"> · {reasonFor(g)}</span>
                    </span>
                  ))}
                </span>
              </span>
              <span className="mt-1 shrink-0 rounded-xl bg-accent px-3.5 py-2 text-sm font-semibold text-accent-fg shadow-accent">Revise</span>
            </Link>
          </li>
        ))}
      </ul>
      {due.length > SHOWN && (
        <button onClick={() => setAll((a) => !a)} className="w-full border-t border-line px-4 py-3 text-left text-sm font-semibold text-accent hover:bg-surface-2">
          {all ? "Show fewer" : `Show ${due.length - SHOWN} more`}
        </button>
      )}
      {comingUp && <p className="border-t border-line px-4 py-2.5 text-sm text-muted">{comingUp}</p>}
    </section>
  );
}
