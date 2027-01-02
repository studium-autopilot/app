/** A text to Windows' clipboard, or an error: `writeText` may give up in silence while another program holds the clipboard. */
export interface TextClipboard {
  writeText(text: string): Promise<void>;
  readText(): Promise<string>;
}

/** Line breaks may come back as Windows writes them. */
const plain = (text: string) => text.replace(/\r\n/g, "\n");

export async function copyText(clipboard: TextClipboard, text: string): Promise<void> {
  await clipboard.writeText(text);
  if (plain(await clipboard.readText()) !== plain(text)) throw new Error("the clipboard didn't take the text");
}
