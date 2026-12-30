/** A text to Windows' clipboard, or an error: `writeText` gives up in silence while another program holds the clipboard. */
export interface TextClipboard {
  writeText(text: string): void;
  readText(): string;
}

/** Line breaks may come back as Windows writes them. */
const plain = (text: string) => text.replace(/\r\n/g, "\n");

export function copyText(clipboard: TextClipboard, text: string): void {
  clipboard.writeText(text);
  if (plain(clipboard.readText()) !== plain(text)) throw new Error("the clipboard didn't take the text");
}
