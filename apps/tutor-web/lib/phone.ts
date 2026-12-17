// The mobile number of a student who signed in with one, before Ceeq moved to
// Google sign-in only. Such an account's name was the number written as an
// email address: 9876543210@ceeq.student for an Indian number, and 00 followed
// by the country code and number for any other. The ending is made up and not a
// real domain, so nothing is, or could be, sent to it. A student still signed in
// that way on a device is shown with their number.

const ACCOUNT_DOMAIN = "ceeq.student";

/** The number an account name stands for, in international form, or "" if it is not one of ours. */
export function phoneOfAccount(name: string | null | undefined): string {
  const [digits, domain] = (name ?? "").split("@");
  if (domain !== ACCOUNT_DOMAIN) return "";
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  return /^00\d{8,15}$/.test(digits) ? `+${digits.slice(2)}` : "";
}

/** For showing a number back to the student: "+91 98765 43210". Other countries are left as they are. */
export function formatPhone(phone: string): string {
  const indian = /^\+91(\d{5})(\d{5})$/.exec(phone);
  return indian ? `+91 ${indian[1]} ${indian[2]}` : phone;
}
