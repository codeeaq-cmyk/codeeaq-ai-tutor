"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/features/ui";
import { signOutStudent, useAccount } from "@/lib/account";
import { formatPhone } from "@/lib/phone";

/** Shows who is signed in (their number, or their Google name and email), with a way to sign out. */
export function AccountMenu() {
  const account = useAccount();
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

  if (account.status !== "signed-in") return null;
  return (
    <div ref={root} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Your account"
        className="grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-accent shadow-card transition hover:border-accent/40 hover:bg-accent-soft"
      >
        <Icon name="user" className="h-4 w-4" />
      </button>
      {open && (
        <div role="menu" className="rise-in absolute right-0 z-30 mt-2 w-60 rounded-2xl border border-line bg-surface p-1.5 shadow-lift">
          <div className="flex items-center gap-3 px-3 py-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
              <Icon name="user" className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <div className="text-xs text-muted">Signed in as</div>
              {account.phone ? (
                <div className="truncate font-semibold tabular-nums">{formatPhone(account.phone)}</div>
              ) : (
                <>
                  <div className="truncate font-semibold">{account.name || account.email}</div>
                  {account.name && account.email && <div className="truncate text-xs text-muted">{account.email}</div>}
                </>
              )}
            </div>
          </div>
          <div className="my-1 h-px bg-line" />
          <button
            role="menuitem"
            onClick={() => void signOutStudent()}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-(--ink-red) hover:bg-[#dc2626]/8"
          >
            <Icon name="logout" className="h-4.5 w-4.5" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
