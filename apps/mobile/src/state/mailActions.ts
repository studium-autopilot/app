/**
 * The Postfach's actions: the mailbox, its attachments' cache, the sending address and the signature. None is an `act`: the
 * mailbox keeps its own state, and only a login it carries out publishes a snapshot (`emittingOnLogin`).
 */
import { cacheAttachment, clearAttachments, emittingOnLogin, mailAccess, noteUnread } from "../services/mail";
import type { Runtime } from "../services/runtime";
import type { MailActions } from "./mail";

export function mailActions(runtime: () => Promise<Runtime>, emit: () => void): MailActions {
  return {
    mailAccess: async () => {
      const access = mailAccess(await runtime());
      return access.kind === "ready" ? { kind: "ready", mailbox: emittingOnLogin(access.mailbox, emit) } : access;
    },
    noteUnread: async (count) => noteUnread(await runtime(), count),
    cacheMailAttachment: async (fileName, bytes) => cacheAttachment(await runtime(), fileName, bytes),
    clearMailAttachments: async (paths) => clearAttachments(await runtime(), paths),
    mailFrom: async () => (await runtime()).credentials.mailFrom(),
    setMailFrom: async (address) => (await runtime()).credentials.setMailFrom(address),
    mailSignature: async () => (await runtime()).credentials.mailSignature(),
    setMailSignature: async (text) => (await runtime()).credentials.setMailSignature(text),
  };
}
