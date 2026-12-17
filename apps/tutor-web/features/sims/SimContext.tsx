"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { isExplorerKind, type BoardBlock, type ExplorerBlock } from "@codeeaq/shared-types";

// What the explorers and activities on the board need from the lesson: their
// blocks as the tutor last sent them (the board draws each once and leaves it
// be, so a new setting reaches it from here), whether the student may use them
// yet, and where to send what the student did.

export type SimBlock = Extract<BoardBlock, { kind: "sim" }>;
/** A block the student can use, or watch the tutor use. */
export type LiveBlock = SimBlock | ExplorerBlock;

const isLive = (b: BoardBlock): b is LiveBlock => b.kind === "sim" || isExplorerKind(b.kind);

interface SimHost {
  blocks: ReadonlyMap<string, LiveBlock>;
  /**
   * Tells the tutor what the student did; missing when there is no one to tell
   * (no live lesson). `answer` marks it as the student's answer to a question.
   */
  onReport?: (note: string, answer?: boolean) => void;
  /**
   * Whether the student may use them. While the tutor explains, the student
   * watches; their turn comes in practice.
   */
  canTry: boolean;
  /** The tutor's name, for "Watch Meera". */
  tutorName?: string;
}

const Host = createContext<SimHost>({ blocks: new Map(), canTry: true });

export function SimProvider({
  blocks,
  onReport,
  canTry = true,
  tutorName,
  children,
}: {
  blocks: BoardBlock[];
  onReport?: (note: string, answer?: boolean) => void;
  canTry?: boolean;
  tutorName?: string;
  children: ReactNode;
}) {
  const live = useMemo(() => new Map(blocks.filter(isLive).map((b) => [b.id, b])), [blocks]);
  const value = useMemo(() => ({ blocks: live, onReport, canTry, tutorName }), [live, onReport, canTry, tutorName]);
  return <Host.Provider value={value}>{children}</Host.Provider>;
}

export function useSimHost(): SimHost {
  return useContext(Host);
}
