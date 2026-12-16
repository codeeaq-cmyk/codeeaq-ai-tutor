import { useSyncExternalStore } from "react";
import { createUserWithEmailAndPassword, GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut } from "firebase/auth";
import { auth, USING_EMULATORS } from "./firebase";
import { accountName, phoneOfAccount } from "./phone";
import { setStorageStudent } from "./storage";
import { flushSync, startSync, stopSync } from "./sync";

// Who is signed in. A student signs in either with Google, or with their
// mobile number and a 6-digit code, both set up for them beforehand. Nothing is
// sent by text, so signing in costs nothing and needs no phone signal.
//
// The number and code are Firebase's sign-in by password underneath, with the
// number as the account's name (see accountName) and the code as its password.
// Such a student is added in the Firebase console under Authentication > Users
// > Add user. The app never creates those accounts itself.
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

/** Firebase does not say which of the two was wrong, so that nobody can find out which numbers have accounts. */
const NO_MATCH = "That number and code don’t match. Check both and try again.";

const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": NO_MATCH,
  "auth/invalid-login-credentials": NO_MATCH,
  "auth/user-not-found": NO_MATCH,
  "auth/wrong-password": NO_MATCH,
  "auth/invalid-email": NO_MATCH,
  "auth/missing-password": "Enter your 6-digit code.",
  "auth/too-many-requests": "Too many wrong tries. Please wait a few minutes and try again.",
  "auth/network-request-failed": "No connection. Check your internet and try again.",
  "auth/user-disabled": "This number has been switched off. Ask the person who invited you.",
  "auth/operation-not-allowed": "Signing in isn’t switched on yet.",
};

const codeOf = (err: unknown) => {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "";
};

/** Signs a student in with their number (in international form) and their code. */
export async function signInWithCode(phone: string, code: string): Promise<void> {
  const name = accountName(phone);
  try {
    await signInWithEmailAndPassword(auth, name, code);
  } catch (err) {
    // Local development has nobody to add students, so a number's first code becomes its code.
    if (USING_EMULATORS && (await createdLocally(name, code))) return;
    console.warn("Sign-in failed:", err);
    throw new Error(MESSAGES[codeOf(err)] ?? "Something went wrong. Please try again.");
  }
}

/** Emulator only: makes the account if the number has none yet. False if it has one, so the code was simply wrong. */
async function createdLocally(name: string, code: string): Promise<boolean> {
  try {
    await createUserWithEmailAndPassword(auth, name, code);
    return true;
  } catch {
    return false;
  }
}

const GOOGLE_MESSAGES: Record<string, string> = {
  // Sign-up is switched off for the project, and this Google account was not added.
  "auth/admin-restricted-operation": "This Google account hasn’t been invited to Ceeq yet. Ask the person who invited you, or sign in with your number and code.",
  "auth/operation-not-allowed": "Signing in with Google isn’t switched on yet. Please use your number and code.",
  "auth/popup-blocked": "Your browser stopped the Google window from opening. Allow pop-ups for this site, then try again.",
  "auth/unauthorized-domain": "Signing in with Google doesn’t work on this web address yet. Please use your number and code.",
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
