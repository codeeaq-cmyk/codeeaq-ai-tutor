"use client";

import type { CSSProperties, ReactNode } from "react";
import { SIM_GAP, SIM_PAD } from "../layout";
import type { ExplorerLayout } from "./layout";
import "../sims.css";
import "./explorers.css";
import { plain } from "@/features/board/plain";

// The frame every explorer and activity shares: a card the size the board
// gave it, a header with what it is, and its parts stacked under it, each in
// the height the layout set.

export function Card({
  L,
  kind,
  badge,
  watch,
  title,
  tool,
  caption,
  children,
}: {
  L: ExplorerLayout;
  kind: string;
  badge: string;
  /** Shown but not to be touched yet: the tutor is showing it. */
  watch?: boolean;
  title: string;
  /** A formula or a short tag, top right. */
  tool?: string;
  caption?: string;
  children: ReactNode;
}) {
  return (
    <div className={L.wide ? "sim-card" : "sim-card is-narrow"} style={{ width: L.w, height: L.h, padding: SIM_PAD }} data-explorer={kind}>
      <header style={{ height: L.parts.header }} className={L.wide ? "sim-head is-wide" : "sim-head"}>
        <div className="sim-title">
          <span className={watch ? "sim-badge is-watch" : "sim-badge"}>{badge}</span>
          <h3>{plain(title)}</h3>
        </div>
        {tool && (
          <div className="sim-tools">
            <div className="sim-formula">{tool}</div>
          </div>
        )}
        {caption && <p className="sim-caption">{plain(caption)}</p>}
      </header>
      {children}
    </div>
  );
}

/** One part of a card, in its height and below a gap. */
export function Part({ L, name, className, style, children, live }: { L: ExplorerLayout; name: string; className?: string; style?: CSSProperties; children: ReactNode; live?: boolean }) {
  return (
    <div className={className} style={{ height: L.parts[name], marginTop: SIM_GAP, flex: "none", ...style }} aria-live={live ? "polite" : undefined}>
      {children}
    </div>
  );
}

/** The panel that says in plain words what the student is seeing. */
export function Insight({ L, label = "What this shows", text }: { L: ExplorerLayout; label?: string; text: string }) {
  return (
    <Part L={L} name="insight" className="sim-insight">
      <div className="sim-insight-label">{label}</div>
      <p>{text}</p>
    </Part>
  );
}
