import { tutorFor, type Tutor, type TutorId } from "@codeeaq/shared-types";
import { readStoredProfile, saveProfile, useProfile } from "./profile";

// The tutor a student learns with is part of their profile, so it follows them
// to any device they sign in on.

/** The student's tutor: the one they chose, or the default one. */
export function useTutor(): Tutor {
  return tutorFor(useProfile()?.tutor);
}

/** Makes `id` the student's tutor from their next lesson on. */
export function chooseTutor(id: TutorId): void {
  const stored = readStoredProfile();
  if (!stored) return;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { updatedAt, ...profile } = stored;
  saveProfile({ ...profile, tutor: id });
}
