import { useSyncExternalStore } from "react";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth } from "./firebase";
import { phoneOfAccount } from "./phone";
import { setStorageStudent } from "./storage";
import { flushSync, startSync, stopSync } from "./sync";

// Who is signed in. A student signs in with their Google account, the only
// way in. Students used to sign in with a mobile number and a code (Firebase's
// sign-in by password, with the number as the account's name: see phone.ts);
// one still signed in that way on a device stays signed in until they sign out,
// and is shown with their number, but cannot sign in that way again.
//
// Google sign-in is Firebase's Google provider, which has to be switched on in
// the console (Authentication > Sign-in method). The first time someone signs
// in with Google, Firebase makes their account. Firebase's documentation says
// that while sign-up is switched off for the project (Authentication >
// Settings > User actions) people cannot make accounts themselves, so a Google
// account signing in for the first time is then refused.

export type Account =
  | { status: "loading" }
  | { status: "signed-out" }
  /**
   * `phone` is the number of a student who signs in with one, and `name` and `email` those of a Google account
   * (each "" when there is none). `ready` is false while a device new to the student is fetching their class and progress.
   */
  | { status: "signed-in"; uid: string; phone: string; name: string; email: string; ready: boolean };

const LOADING: Account = { status: "loading" };
let account: Account = LOADING;
const listeners = new Set<() => void>();

function set(next: Account) {
  account = next;
  listeners.forEach((l) => l());
}

let watching = false;
function watch() {
  if (watching) return;
  watching = true;
  onAuthStateChanged(auth, (user) => {
    if (!user) {
      stopSync();
      setStorageStudent(null);
      set({ status: "signed-out" });
      return;
    }
    const phone = phoneOfAccount(user.email);
    // A number's account name is not a real email address, and is not shown as one.
    const signedIn = { status: "signed-in", uid: user.uid, phone, name: phone ? "" : (user.displayName ?? ""), email: phone ? "" : (user.email ?? "") } as const;
    // Their storage keys must be in place before anything reads or syncs their data.
    setStorageStudent(user.uid);
    const known = startSync(user.uid, { phone, name: signedIn.name, email: signedIn.email }, () => {
      if (account.status === "signed-in" && account.uid === user.uid) set({ ...signedIn, ready: true });
    });
    set({ ...signedIn, ready: known });
  });
}

function subscribe(listener: () => void) {
  watch();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The signed-in student. "loading" on the server and until the browser has checked. */
export function useAccount(): Account {
  return useSyncExternalStore(
    subscribe,
    () => account,
    () => LOADING,
  );
}

// ---------- Signing in ----------

const codeOf = (err: unknown) => {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "";
};

const GOOGLE_MESSAGES: Record<string, string> = {
  // Sign-up is switched off for the project, and this Google account was not added.
  "auth/admin-restricted-operation": "This Google account hasn’t been invited to Ceeq yet. Ask your school, or the person who invited you, to add it.",
  "auth/operation-not-allowed": "Signing in isn’t switched on yet. Please try again later.",
  "auth/popup-blocked": "Your browser stopped the Google window from opening. Allow pop-ups for this site, then try again.",
  "auth/unauthorized-domain": "Signing in doesn’t work on this web address. Please open Ceeq from its usual link.",
  "auth/account-exists-with-different-credential": "This email already signs in to Ceeq another way. Please use that way.",
  "auth/user-disabled": "This account has been switched off. Ask the person who invited you.",
  "auth/network-request-failed": "No connection. Check your internet and try again.",
  "auth/too-many-requests": "Too many tries. Please wait a few minutes and try again.",
};

/** Closing the Google window, or opening a second one, is not a failure: the student simply did not sign in. */
const LET_GO = new Set(["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"]);

/** Signs a student in with their Google account, in a window of Google's own. False if they closed it without signing in. */
export async function signInWithGoogle(): Promise<boolean> {
  const provider = new GoogleAuthProvider();
  // Always ask which account: a shared family computer may be signed in to someone else's.
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provider);
    return true;
  } catch (err) {
    if (LET_GO.has(codeOf(err))) return false;
    console.warn("Google sign-in failed:", err);
    throw new Error(GOOGLE_MESSAGES[codeOf(err)] ?? "Something went wrong. Please try again.");
  }
}

export async function signOutStudent(): Promise<void> {
  await flushSync();
  await signOut(auth);
}
