/**
 * Asks the built `reminders.exe` what became of a reminder that was due (`src/reminders/Plan.cs`, `Presence.cs`): shown by Windows, so
 * never again, or dropped because the PC was off, so once more as missed. Run by the smoke test, as only Windows runs the program.
 */
import { spawnSync } from "node:child_process";
import { REMINDERS_EXE } from "./reminders.mjs";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DUE = Date.UTC(2026, 10, 16, 17);

/** `marks`: what Windows wrote down after the due time, oldest first. */
const CASES = [
  ["it has only just been due", "wait", { after: 30_000 }],
  ["Windows still holds it, a moment after waking", "wait", { after: 3 * MINUTE, waiting: true, marks: ["wake"] }],
  ["it lies in the notification centre", "done", { after: HOUR, listed: true }],
  [
    "it lies there though the PC was off at the time",
    "done",
    { after: HOUR, listed: true, marks: ["start", "signIn"] },
  ],
  ["shown and wiped away, the PC still on", "done", { after: HOUR }],
  [
    "shown, wiped away, then switched off and on",
    "done",
    { after: 14 * HOUR, marks: ["signOut", "stop", "start", "signIn"] },
  ],
  ["shown, wiped away, then slept and woke", "done", { after: 14 * HOUR, marks: ["sleep", "wake"] }],
  ["shown, wiped away, slept, then signed out", "done", { after: HOUR, marks: ["sleep", "wake", "signOut", "signIn"] }],
  ["the PC was off", "missed", { after: 14 * HOUR, marks: ["start", "signIn"] }],
  [
    "the PC was off and had been on twice since",
    "missed",
    { after: 14 * HOUR, marks: ["start", "signIn", "signOut", "stop", "start", "signIn"] },
  ],
  ["the PC slept", "missed", { after: 14 * HOUR, marks: ["wake"] }],
  [
    "the PC slept and was switched off afterwards",
    "missed",
    { after: 14 * HOUR, marks: ["wake", "signOut", "stop", "start", "signIn"] },
  ],
  ["the PC was on, nobody signed in", "missed", { after: HOUR, marks: ["signIn"] }],
  ["missed for more than a day", "done", { after: 24 * HOUR, marks: ["start", "signIn"] }],
];

/** Throws with the cases that came out otherwise. */
export function checkReminders(exe = REMINDERS_EXE) {
  const input = CASES.map(([, , { after, waiting = false, listed = false, marks = [] }]) => ({
    reminder: { tag: "t", at: DUE, late: [{ until: DUE + 24 * HOUR, title: "", body: "" }] },
    now: DUE + after,
    waiting,
    listed,
    marks,
  }));
  const result = spawnSync(exe, ["check"], { input: JSON.stringify(input), encoding: "utf8" });
  if (result.status !== 0) throw new Error(`reminders.exe: ${result.error?.message ?? result.stderr}`);
  const outcomes = result.stdout.trim().split(/\r?\n/);
  const wrong = CASES.flatMap(([what, expected], i) =>
    outcomes[i] === expected ? [] : [`${what}: ${outcomes[i]}, not ${expected}`],
  );
  if (wrong.length > 0) throw new Error(`reminders.exe settles wrongly:\n  ${wrong.join("\n  ")}`);
  return CASES.length;
}
