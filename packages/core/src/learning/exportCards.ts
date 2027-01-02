/**
 * A deck's cards as text for someone else, never with the student's learning progress:
 *
 * - `deckFile`: for this app. Every note as it is stored, with its id and heading, in the form `parseTsv` reads, so nothing of a
 *   card is lost and a second import updates the first one's cards.
 * - `ankiFile`: for Anki. One row per card with plain front and back, so it fits Anki's basic note type whatever its language calls
 *   it, and a deck with Lückentexte needs no choice; formulas as MathJax (`\(…\)`), emphasis as HTML.
 * - `quizletText`: for Quizlet's import field, which takes pasted lines and neither formulas nor line breaks. A reversed note
 *   stands once: Quizlet asks both ways by itself.
 */
import { parseRichText, plainRichText, type RichLine, type RichPart } from "../richText";
import { cardFace, cardsOfNote, type Note } from "./cards";
import { clozeSegments } from "./cloze";

type ExportNote = Pick<Note, "id" | "kind" | "front" | "back" | "chapter">;

const field = (text: string) => `"${text.replace(/"/g, '""')}"`;
const row = (fields: readonly string[]) => fields.map(field).join("\t");
const file = (header: readonly string[], rows: readonly string[]) => `${[...header, ...rows].join("\n")}\n`;

/** Anki parts deck and sub-deck by "::", so neither name may hold one. */
const deckPath = (title: string, chapter: string | null) =>
  [title, ...(chapter ? [chapter] : [])].map((name) => name.replace(/:{2,}/g, ":")).join("::");

export function deckFile(notes: readonly ExportNote[]): string {
  // The chapter last: a version of the app that doesn't know its column takes the first two others for question and answer.
  const columns = ["#guid column:1", "#notetype column:2", "#chapter column:5"];
  return file(
    ["#separator:tab", "#html:false", "#app:Studium Autopilot", ...columns],
    notes.map((note) => row([note.id, note.kind, note.front, note.back, note.chapter ?? ""])),
  );
}

export function ankiFile(title: string, notes: readonly ExportNote[]): string {
  // The deck's own cards before its sub-decks': Anki makes the deck along with its first sub-deck, doesn't know it for the cards
  // that come after, and puts each of them into a new one ("Statistik+", "Statistik++").
  const ordered = [...notes.filter((note) => !note.chapter), ...notes.filter((note) => note.chapter)];
  return file(
    ["#separator:tab", "#html:true", "#guid column:1", "#deck column:2"],
    ordered.flatMap((note) =>
      cardsOfNote(note).map((card) => {
        const { front, back } = sides(note, card.ord);
        return row([card.id, deckPath(title, note.chapter), html(front), html(back)]);
      }),
    ),
  );
}

export function quizletText(notes: readonly ExportNote[]): string {
  const line = (text: string) =>
    plainRichText(text)
      .replace(/\s*\n\s*/g, " / ")
      .replace(/\t/g, " ");
  return notes
    .flatMap((note) =>
      cardsOfNote(note)
        .filter((card) => note.kind === "cloze" || card.ord === 0)
        .map((card) => {
          const { front, back } = sides(note, card.ord);
          return `${line(front)}\t${line(back)}`;
        }),
    )
    .join("\n");
}

/** A card's two sides as card text: a Lückentext with its gap closed, then whole, its extra text under it. */
function sides(note: ExportNote, ord: number): { front: string; back: string } {
  const face = cardFace(note, ord);
  if (face.kind === "text") return { front: face.prompt, back: face.answer };
  const segments = clozeSegments(face.text, face.active);
  const text = (closed: boolean) =>
    segments.map((s) => (s.kind === "gap" && s.active && closed ? `[${s.hint ?? "…"}]` : s.text)).join("");
  return { front: text(true), back: [text(false), face.extra].filter(Boolean).join("\n") };
}

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** HTML shows one space for several and none where a line starts: the indentation of code would be gone. */
function spaced(text: string, startsLine: boolean): string {
  const kept = text.replace(/\t/g, "    ").replace(/ {2,}/g, (run) => `${"&nbsp;".repeat(run.length - 1)} `);
  return startsLine && kept.startsWith(" ") ? `&nbsp;${kept.slice(1)}` : kept;
}

function partHtml(part: RichPart, at: number): string {
  if (part.kind === "formula") return `\\(${escape(part.source)}\\)`;
  let out = spaced(escape(part.text), at === 0);
  if (part.code) out = `<code>${out}</code>`;
  if (part.italic) out = `<i>${out}</i>`;
  return part.bold ? `<b>${out}</b>` : out;
}

const lineHtml = (line: RichLine) =>
  line.kind === "display" ? `\\[${escape(line.source)}\\]` : line.parts.map(partHtml).join("");

const html = (text: string) => parseRichText(text).map(lineHtml).join("<br>");
