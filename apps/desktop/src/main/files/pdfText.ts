/**
 * The main process's side of the PDF reader (`src/pdfText/process.ts`): one PDF at a time in a process of its own, which is ended
 * when a PDF takes too long and when nothing was asked for a while, so its memory goes back. A PDF that crashes or outlasts it
 * counts as unreadable (null), and the next one gets a new process.
 */

/** What this uses of Electron's `UtilityProcess`. */
export interface PdfProcess {
  postMessage(path: string): void;
  on(event: "message", listener: (texts: string[] | null) => void): unknown;
  on(event: "exit", listener: () => void): unknown;
  kill(): boolean;
}

/** A 300-page script takes a few seconds on a busy PC; a PDF made to hang the reader is given up after this. */
export const PDF_TIME_LIMIT_MS = 60_000;
const IDLE_MS = 10_000;

export function createPdfTexts(fork: () => PdfProcess, limits = { timeMs: PDF_TIME_LIMIT_MS, idleMs: IDLE_MS }) {
  let reader: PdfProcess | null = null;
  let answer: ((texts: string[] | null) => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: Promise<unknown> = Promise.resolve();

  const end = () => {
    clearTimeout(timer);
    reader?.kill();
    reader = null;
    answer?.(null);
  };
  const start = (): PdfProcess => {
    const started = fork();
    // What an ended process still says belongs to no PDF of the next one's.
    started.on("message", (texts) => reader === started && answer?.(texts));
    started.on("exit", () => reader === started && end());
    return started;
  };
  const readNext = async (path: string): Promise<string[] | null> => {
    clearTimeout(timer);
    const current = (reader ??= start());
    const texts = await new Promise<string[] | null>((resolve) => {
      answer = resolve;
      timer = setTimeout(end, limits.timeMs);
      current.postMessage(path);
    });
    answer = null;
    clearTimeout(timer);
    if (reader) timer = setTimeout(end, limits.idleMs);
    return texts;
  };

  return {
    /** The page texts of the PDF at this path on disk, or null when it can't be read. */
    read(path: string): Promise<string[] | null> {
      const result = last.then(() => readNext(path));
      last = result.catch(() => undefined);
      return result;
    },
    close: end,
  };
}
