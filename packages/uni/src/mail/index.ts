export type {
  Mailbox,
  MailAddress,
  MailAttachment,
  MailBlock,
  MailFailure,
  MailFolder,
  MailListPage,
  MailMessage,
  MailResult,
  MailSendResult,
  MailServer,
  MailSocket,
  MailSockets,
  MailSpan,
  MailSummary,
  OutgoingAttachment,
  OutgoingMail,
} from "./types";
export { createImapMailbox, type ImapMailboxDeps } from "./mailbox";
export { forwardSubject, replyRecipients, replyReferences, replySubject, type ReplyMode } from "./replies";
export { isValidAddress, parseAddressList, type AddressList } from "./addresses";
