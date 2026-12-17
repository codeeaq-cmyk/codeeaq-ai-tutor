"use client";

import dynamic from "next/dynamic";
import { Component, type ComponentProps, type ReactNode } from "react";
import { Board } from "@/features/board/Board";
import { SimProvider } from "@/features/sims/SimContext";
import { useHydrated } from "@/lib/storage";
import type { SpeechFeed } from "@/features/voice/spoken";

// The lesson's board: the teacher's board, an open page the tutor writes and
// draws on. If it ever fails, the lesson carries on with the board it had
// before, which shows the same blocks as a page of notes.

const TeacherBoard = dynamic(() => import("./TeacherBoard"), {
  ssr: false,
  loading: () => <div className="board-dots h-full" aria-busy />,
});

/** Shows `fallback` in place of its children from the moment they fail. */
class FallBack extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("The teacher's board stopped; the lesson goes on with the plain board.", error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

type Props = ComponentProps<typeof Board> & {
  tutor: { id: string; name: string };
  classic?: boolean;
  speech?: SpeechFeed;
  /** Tells the tutor what the student did with an explorer on the board; `answer` when it answers a question. */
  onExplore?: (note: string, answer?: boolean) => void;
  /** Whether the student may use the explorers and activities: not while the tutor explains, but in practice. */
  canTry?: boolean;
  /** How fast the tutor's voice plays: the pen keeps pace with it. */
  speed?: number;
};

export function LessonBoard({ tutor, classic = false, speech, onExplore, canTry = true, speed = 1, ...props }: Props) {
  const hydrated = useHydrated();
  const plain = <Board {...props} />;
  return (
    <SimProvider blocks={props.board.blocks} onReport={onExplore} canTry={canTry} tutorName={tutor.name}>
      {!hydrated || classic ? (
        plain
      ) : (
        <FallBack fallback={plain}>
          <TeacherBoard {...props} tutor={tutor} speech={speech} speed={speed} />
        </FallBack>
      )}
    </SimProvider>
  );
}
