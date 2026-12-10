// The known days of scripts/downloads.mjs on disk, and reading Apple's error bodies, so a cut file or an answer that isn't JSON
// ends in a clear message or a fresh start instead of a crash.
import fs from "node:fs";
import path from "node:path";

/** The days kept in `file`, or {} when there is none yet or it can't be read (then every day is asked again). */
export function readDays(file, warn = (message) => console.error(message)) {
  if (!fs.existsSync(file)) return {};
  try {
    const days = JSON.parse(fs.readFileSync(file, "utf8"));
    if (days && typeof days === "object" && !Array.isArray(days)) return days;
  } catch {
    // fall through: a file cut short by a crash
  }
  warn(`${file} can't be read; asking Apple for every day again`);
  return {};
}

/** Writes `days` to `file` whole or not at all: into a name of this run's own first, then renamed over the old one. */
export function writeDays(file, days) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}-${Date.now()}.new`;
  try {
    fs.writeFileSync(temporary, `${JSON.stringify(days, null, 1)}\n`, { flag: "wx" });
    fs.renameSync(temporary, file);
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
}

/** The `detail` of Apple's first error in a JSON body; "" when the body is no such JSON. */
export function errorDetail(text) {
  try {
    const detail = JSON.parse(text)?.errors?.[0]?.detail;
    return typeof detail === "string" ? detail : "";
  } catch {
    return "";
  }
}
