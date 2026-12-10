/**
 * Checks the mail sockets in the simulator against the real servers, without a login: the IMAP greeting, CAPABILITY and LOGOUT
 * over TLS; the SMTP greeting, EHLO, STARTTLS, the TLS upgrade, EHLO again (AUTH is offered only now) and QUIT. Shows the
 * servers' status lines, which carry nothing of anyone's; then that a closed socket and an unknown server are refused.
 * Simulator screenshot builds only, through `app/debug-mail.tsx`.
 */
import type { MailSocket } from "@studium-autopilot/uni";
import { requireOptionalNativeModule } from "expo";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { nativeMailSockets } from "../native/mailSockets";
import { useTheme } from "../ui/useTheme";
import { joinParts } from "../ui/format";

const encode = (text: string) => new Uint8Array([...text].map((c) => c.charCodeAt(0)));
const decode = (bytes: Uint8Array) => String.fromCharCode(...bytes);

async function until(socket: MailSocket, done: (line: string) => boolean): Promise<string[]> {
  let buffer = "";
  for (;;) {
    const chunk = await socket.read(15_000);
    if (!chunk) return [...buffer.split("\r\n").filter(Boolean), "<EOF>"];
    buffer += decode(chunk);
    if (!buffer.endsWith("\r\n")) continue;
    const lines = buffer.split("\r\n").filter(Boolean);
    if (done(lines[lines.length - 1] ?? "")) return lines;
  }
}

async function check(log: (line: string) => void): Promise<void> {
  const sockets = nativeMailSockets();
  if (!sockets) return log("no MailSocket module in this binary");
  const imap = await sockets.open("imap");
  log(`IMAP: ${(await until(imap, (l) => l.startsWith("* "))).map((l) => l.slice(0, 60)).join(" | ")}`);
  await imap.write(encode("a1 CAPABILITY\r\n"));
  const caps = await until(imap, (l) => l.startsWith("a1 "));
  log(joinParts(`IMAP CAPABILITY: ${caps.at(-1)}`, `IDLE ${caps.some((l) => l.includes(" IDLE"))}`));
  await imap.write(encode("a2 LOGOUT\r\n"));
  log(`IMAP: ${(await until(imap, (l) => l.startsWith("a2 "))).join(" | ")}`);
  await imap.close();
  const smtp = await sockets.open("smtp");
  log(`SMTP: ${(await until(smtp, (l) => l.startsWith("220 "))).join(" | ")}`);
  await smtp.write(encode("EHLO studium-autopilot.invalid\r\n"));
  const plain = await until(smtp, (l) => l.startsWith("250 "));
  log(joinParts(`SMTP plain: STARTTLS ${plain.some((l) => l.includes("STARTTLS"))}`, `AUTH ${plain.some((l) => l.includes("AUTH"))}`));
  await smtp.write(encode("STARTTLS\r\n"));
  log(`SMTP: ${(await until(smtp, (l) => /^\d{3} /.test(l))).join(" | ")}`);
  await smtp.startTls();
  await smtp.write(encode("EHLO studium-autopilot.invalid\r\n"));
  const secure = await until(smtp, (l) => l.startsWith("250 "));
  log(`SMTP TLS: ${secure.filter((l) => l.includes("AUTH") || l.includes("SIZE")).join(" | ")}`);
  await smtp.write(encode("QUIT\r\n"));
  log(`SMTP: ${(await until(smtp, (l) => l.startsWith("221"))).join(" | ")}`);
  await smtp.close();
  try {
    await smtp.write(encode("NOOP\r\n"));
    log("closed socket still writes: WRONG");
  } catch (error) {
    log(`closed socket refuses: ${(error as Error).message}`);
  }
  // Straight at the module: the wrapper's types allow only the two servers.
  const native = requireOptionalNativeModule<{ open(server: string): Promise<number> }>("MailSocket");
  try {
    await native?.open("pop3");
    log("unknown server opened: WRONG");
  } catch (error) {
    log(`unknown server refused: ${String((error as { code?: unknown }).code)}`);
  }
}

export default function MailCheckScreen() {
  const { colors } = useTheme();
  const [lines, setLines] = useState<string[]>([]);
  useEffect(() => {
    const log = (line: string) => setLines((all) => [...all, line]);
    check(log).then(
      () => log("done"),
      (error: unknown) => log(`failed: ${(error as Error).message}`),
    );
  }, []);
  return (
    <ScrollView style={{ backgroundColor: colors.card }} contentContainerStyle={styles.page}>
      {lines.map((line, i) => (
        <Text key={i} style={[styles.line, { color: colors.text }]}>
          {line}
        </Text>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, paddingTop: 80, gap: 8 },
  line: { fontSize: 12, fontFamily: "Menlo" },
});
