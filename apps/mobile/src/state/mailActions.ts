/**
 * The Postfach's actions (docs/mail.md): the mailbox, its attachments' cache and the sending address. None is an `act`: the
 * mailbox keeps its own state, and only a login it carries out publishes a snapshot (`emittingOnLogin`).
 */
import { cacheAttachment, clearAttachments, emittingOnLogin, mailAccess } from "../services/mail";
import type { Runtime } from "../services/runtime";
import type { AppActions } from "./store";

type MailActions = Pick<
  AppActions,
  "mailAccess" | "cacheMailAttachment" | "clearMailAttachments" | "mailFrom" | "setMailFrom"
>;

export function mailActions(runtime: () => Promise<Runtime>, emit: () => void): MailActions {
  return {
    mailAccess: async () => {
      const access = mailAccess(await runtime());
      return access.kind === "ready" ? { kind: "ready", mailbox: emittingOnLogin(access.mailbox, emit) } : access;
    },
    cacheMailAttachment: async (fileName, bytes) => cacheAttachment(await runtime(), fileName, bytes),
    clearMailAttachments: async (paths) => clearAttachments(await runtime(), paths),
    mailFrom: async () => (await runtime()).credentials.mailFrom(),
    setMailFrom: async (address) => (await runtime()).credentials.setMailFrom(address),
  };
}
