/**
 * Asks the built `reminders.exe` what became of a reminder that was due (`src/reminders/Plan.cs`, `Presence.cs`): shown by Windows, so
 * never again, or not because the PC was off or asleep, so once more as missed. Run by the smoke test, as only Windows runs the program.
 */
import { spawnSync } from "node:child_process";
import { REMINDERS_EXE } from "./reminders.mjs";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DUE = Date.UTC(2026, 10, 16, 17);

/** The student signed in this morning. */
const MORNING = [
  [-600, "start"],
  [-599, "signIn"],
];
/** The PC was switched off at 16:00 and is on again the next morning. */
const OFF = [...MORNING, [-120, "signOut"], [-119, "stop"], [840, "start"], [841, "signIn"]];

/** `notes`: what Windows wrote down, in minutes from the due time. */
const CASES = [
  ["it has only just been due", "wait", { after: 30_000 }],
  ["Windows still holds it, a moment after waking", "wait", { after: 3 * MINUTE, waiting: true, notes: MORNING }],
  [
    "the PC slept over it, so Windows holds it for good",
    "missed",
    { after: 12 * MINUTE, waiting: true, notes: MORNING },
  ],
  ["the PC slept for more than a day after it", "done", { after: 24 * HOUR, waiting: true, notes: MORNING }],
  ["it lies in the notification centre", "done", { after: HOUR, listed: true, notes: MORNING }],
  ["it lies there though the PC was off at the time", "done", { after: 15 * HOUR, listed: true, notes: OFF }],
  ["shown and wiped away, the PC still on", "done", { after: HOUR, notes: MORNING }],
  [
    "shown, wiped away, then switched off and on",
    "done",
    { after: 15 * HOUR, notes: [...MORNING, [60, "signOut"], [61, "stop"], [840, "start"], [841, "signIn"]] },
  ],
  [
    "shown, wiped away, then the battery ran out",
    "done",
    { after: 15 * HOUR, notes: [...MORNING, [1, "ran"], [840, "start"], [841, "signIn"]] },
  ],
  [
    "the battery had run out before",
    "missed",
    { after: 15 * HOUR, notes: [...MORNING, [840, "start"], [841, "signIn"]] },
  ],
  ["the PC was off", "missed", { after: 15 * HOUR, notes: OFF }],
  [
    "the PC was off and had been on twice since",
    "missed",
    { after: 16 * HOUR, notes: [...OFF, [850, "signOut"], [851, "stop"], [900, "start"], [901, "signIn"]] },
  ],
  ["the PC was on, nobody signed in", "missed", { after: HOUR, notes: [...MORNING, [-60, "signOut"], [30, "signIn"]] }],
  [
    "the PC was on after a restart, nobody signed in yet",
    "missed",
    {
      after: HOUR,
      notes: [
        [-10, "start"],
        [30, "signIn"],
      ],
    },
  ],
  [
    "the log begins later, with the PC going off",
    "done",
    {
      after: 15 * HOUR,
      notes: [
        [60, "signOut"],
        [840, "start"],
      ],
    },
  ],
  ["the log begins later, with a sign-in", "missed", { after: 15 * HOUR, notes: [[840, "signIn"]] }],
  ["the log is empty", "done", { after: HOUR }],
  ["missed for more than a day", "done", { after: 24 * HOUR, notes: OFF }],
];

/** A new plan against the one Windows holds: what goes in and out, and in which order. */
const EXCHANGES = [
  ["a changed reminder is never missing", "+new -old", { add: ["new"], remove: ["old"] }],
  [
    "one Windows refuses holds up no other",
    "+a +b -c -d failed",
    { add: ["a", "refused", "b"], remove: ["c", "refused too", "d"] },
  ],
];

/** Throws with the cases that came out otherwise. */
export function checkReminders(exe = REMINDERS_EXE) {
  const settled = CASES.map(([, , { after, waiting = false, listed = false, notes = [] }]) => ({
    reminder: { tag: "t", at: DUE, late: [{ until: DUE + 24 * HOUR, title: "", body: "" }] },
    now: DUE + after,
    waiting,
    listed,
    notes: notes.map(([minutes, what]) => ({ time: DUE + minutes * MINUTE, what })),
  }));
  const input = [...settled, ...EXCHANGES.map(([, , exchange]) => exchange)];
  const all = [...CASES, ...EXCHANGES];
  const result = spawnSync(exe, ["check"], { input: JSON.stringify(input), encoding: "utf8" });
  if (result.status !== 0) throw new Error(`reminders.exe: ${result.error?.message ?? result.stderr}`);
  const outcomes = result.stdout.trim().split(/\r?\n/);
  const wrong = all.flatMap(([what, expected], i) =>
    outcomes[i] === expected ? [] : [`${what}: ${outcomes[i]}, not ${expected}`],
  );
  if (wrong.length > 0) throw new Error(`reminders.exe settles wrongly:\n  ${wrong.join("\n  ")}`);
  return all.length;
}
