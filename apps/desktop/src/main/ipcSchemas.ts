/**
 * One declarative schema map for every invoked IPC channel (`CHANNELS`): the single source of truth for both main-process
 * runtime argument validation (`parseIpcArgs`) and static TypeScript types shared with `ipc.ts` and `preload.ts`. Adding a
 * channel to `CHANNELS` without adding its Valibot tuple schema here and its return type in `IpcResultMap` is a compile error.
 */
import * as v from "valibot";
import type { HttpBytes } from "@studium-autopilot/core";
import type { DownloadResponse, TextResponse } from "@studium-autopilot/uni";
import type {
  DesktopConnector,
  DesktopMirror,
  DesktopFiles,
  DesktopFolderPick,
  DesktopFolderState,
  DesktopZoom,
  Wired,
} from "@studium-autopilot/bridge";
import type {
  CodeOutcome,
  CreateOutcome,
  JoinOutcome,
  MembersOutcome,
  RelayOutcome,
  RemoveOutcome,
} from "@studium-autopilot/bridge/relay";
import type { SyncAvailability, SyncList, SyncRead, SyncWrite } from "@studium-autopilot/bridge";
import { CHANNELS, type InvokeChannel } from "../channels";
import {
  appearanceSchema,
  appPathSchema,
  bytesSchema,
  centralUrlSchema,
  connectorRequestSchema,
  mirrorAddressSchema,
  mirrorRequestSchema,
  consentSchema,
  dbNameSchema,
  fileUriListSchema,
  fileUriSchema,
  hostsSchema,
  labelSchema,
  mailServerSchema,
  notificationSchema,
  positiveIdSchema,
  positiveTimeoutSchema,
  relayCodeSchema,
  relayDeviceSchema,
  relayNameSchema,
  relaySlotSchema,
  relayTextSchema,
  reminderListSchema,
  rendererSecretKeySchema,
  secretValueSchema,
  sinceSchema,
  sqlParamsSchema,
  sqlSchema,
  suggestionSchema,
  switchSchema,
  syncFileSchema,
  waitSchema,
  wireDownloadSchema,
  wireRequestSchema,
  zoomRequestSchema,
} from "./wire";

const args = <const T extends v.TupleItems>(...items: T) => v.strictTuple(items, "bad arguments");
const noArgs = args();
const onePath = args(appPathSchema);
const oneId = args(positiveIdSchema);

/** Runtime Valibot argument tuple schema for every invoke channel; extra or missing arguments are rejected. */
export const IPC_ARG_SCHEMAS = {
  [CHANNELS.uniText]: args(positiveIdSchema, wireRequestSchema),
  [CHANNELS.uniDownload]: args(positiveIdSchema, wireDownloadSchema),
  [CHANNELS.uniAbort]: oneId,
  [CHANNELS.uniClearCookies]: args(hostsSchema),
  [CHANNELS.centralGet]: args(centralUrlSchema),
  [CHANNELS.suggestionSend]: args(suggestionSchema),
  [CHANNELS.connectorSend]: args(connectorRequestSchema),
  [CHANNELS.mirrorConfirm]: args(mirrorAddressSchema),
  [CHANNELS.mirrorSend]: args(positiveIdSchema, mirrorRequestSchema),
  [CHANNELS.mirrorAbort]: oneId,

  [CHANNELS.dbOpen]: args(dbNameSchema),
  [CHANNELS.dbExec]: args(positiveIdSchema, sqlSchema),
  [CHANNELS.dbRun]: args(positiveIdSchema, sqlSchema, sqlParamsSchema),
  [CHANNELS.dbAll]: args(positiveIdSchema, sqlSchema, sqlParamsSchema),
  [CHANNELS.dbGet]: args(positiveIdSchema, sqlSchema, sqlParamsSchema),
  [CHANNELS.dbClose]: oneId,

  [CHANNELS.secretGet]: args(rendererSecretKeySchema),
  [CHANNELS.secretSet]: args(rendererSecretKeySchema, secretValueSchema),
  [CHANNELS.secretDelete]: args(rendererSecretKeySchema),

  [CHANNELS.fileExists]: onePath,
  [CHANNELS.fileList]: onePath,
  [CHANNELS.fileMkdir]: onePath,
  [CHANNELS.fileMove]: args(appPathSchema, appPathSchema),
  [CHANNELS.fileAdopt]: onePath,
  [CHANNELS.fileRemove]: onePath,
  [CHANNELS.fileSize]: onePath,
  [CHANNELS.fileModifiedAt]: onePath,
  [CHANNELS.fileHash]: onePath,
  [CHANNELS.fileRemoveEmptyDirectory]: onePath,
  [CHANNELS.fileStat]: onePath,
  [CHANNELS.fileReadBytes]: onePath,
  [CHANNELS.fileWriteBytes]: args(appPathSchema, bytesSchema),
  [CHANNELS.fileEnsureLocal]: onePath,
  [CHANNELS.filePageTexts]: onePath,
  [CHANNELS.fileRemoveTree]: onePath,
  [CHANNELS.fileOpenWriter]: onePath,
  [CHANNELS.fileWriteChunk]: args(positiveIdSchema, bytesSchema),
  [CHANNELS.fileCloseWriter]: oneId,
  [CHANNELS.fileOpen]: args(fileUriSchema),
  [CHANNELS.fileReveal]: args(fileUriListSchema),
  [CHANNELS.folderState]: noArgs,
  [CHANNELS.folderPick]: noArgs,

  [CHANNELS.mailOpen]: args(mailServerSchema),
  [CHANNELS.mailWrite]: args(positiveIdSchema, bytesSchema),
  [CHANNELS.mailRead]: args(positiveIdSchema, positiveTimeoutSchema),
  [CHANNELS.mailStartTls]: oneId,
  [CHANNELS.mailClose]: oneId,

  [CHANNELS.windowAppearance]: args(appearanceSchema),
  [CHANNELS.windowZoom]: args(zoomRequestSchema),

  [CHANNELS.notificationsReplace]: args(reminderListSchema),
  [CHANNELS.notificationsPresent]: args(notificationSchema),
  [CHANNELS.notificationsTakeOpened]: noArgs,

  [CHANNELS.relayAvailability]: noArgs,
  [CHANNELS.relayList]: args(sinceSchema),
  [CHANNELS.relayRead]: args(syncFileSchema, waitSchema),
  [CHANNELS.relayWrite]: args(relayDeviceSchema, relayNameSchema, relayTextSchema),
  [CHANNELS.relayFull]: args(relayDeviceSchema),
  [CHANNELS.relayCleanUp]: noArgs,
  [CHANNELS.relayLive]: args(switchSchema),
  [CHANNELS.relayJoin]: args(relayCodeSchema, labelSchema, switchSchema, consentSchema),
  [CHANNELS.relayCreate]: args(labelSchema, switchSchema, consentSchema),
  [CHANNELS.relayIssueCode]: args(labelSchema),
  [CHANNELS.relayMembers]: args(sinceSchema),
  [CHANNELS.relayRemove]: args(relaySlotSchema),
  [CHANNELS.relayLeave]: noArgs,
  [CHANNELS.relayDeletionsWaiting]: noArgs,
  [CHANNELS.relayDeleteSpace]: noArgs,
  [CHANNELS.relayFlushed]: noArgs,
} as const satisfies Record<InvokeChannel, v.GenericSchema>;

/** Validated argument tuple handed to the main-process handler for `C`. */
export type IpcArgs<C extends InvokeChannel> = v.InferOutput<(typeof IPC_ARG_SCHEMAS)[C]>;

/** Wire argument tuple sent by the preload for `C`. */
export type IpcInput<C extends InvokeChannel> = v.InferInput<(typeof IPC_ARG_SCHEMAS)[C]>;

/** Return type of each invoke channel, matching `DesktopBridge` so preload and main cannot drift. */
export interface IpcResultMap extends Record<InvokeChannel, unknown> {
  [CHANNELS.uniText]: Wired<TextResponse>;
  [CHANNELS.uniDownload]: Wired<DownloadResponse>;
  [CHANNELS.uniAbort]: void;
  [CHANNELS.uniClearCookies]: void;
  [CHANNELS.centralGet]: Wired<HttpBytes>;
  [CHANNELS.suggestionSend]: number | null;
  [CHANNELS.connectorSend]: Awaited<ReturnType<DesktopConnector["send"]>>;
  [CHANNELS.mirrorConfirm]: boolean;
  [CHANNELS.mirrorSend]: Awaited<ReturnType<DesktopMirror["send"]>>;
  [CHANNELS.mirrorAbort]: void;

  [CHANNELS.dbOpen]: number;
  [CHANNELS.dbExec]: void;
  [CHANNELS.dbRun]: number;
  [CHANNELS.dbAll]: unknown[];
  [CHANNELS.dbGet]: unknown;
  [CHANNELS.dbClose]: void;

  [CHANNELS.secretGet]: string | null;
  [CHANNELS.secretSet]: void;
  [CHANNELS.secretDelete]: void;

  [CHANNELS.fileExists]: Awaited<ReturnType<DesktopFiles["exists"]>>;
  [CHANNELS.fileList]: Awaited<ReturnType<DesktopFiles["list"]>>;
  [CHANNELS.fileMkdir]: void;
  [CHANNELS.fileMove]: void;
  [CHANNELS.fileAdopt]: void;
  [CHANNELS.fileRemove]: void;
  [CHANNELS.fileSize]: Awaited<ReturnType<DesktopFiles["size"]>>;
  [CHANNELS.fileModifiedAt]: Awaited<ReturnType<DesktopFiles["modifiedAt"]>>;
  [CHANNELS.fileHash]: Awaited<ReturnType<DesktopFiles["hashFile"]>>;
  [CHANNELS.fileRemoveEmptyDirectory]: void;
  [CHANNELS.fileStat]: Awaited<ReturnType<DesktopFiles["stat"]>>;
  [CHANNELS.fileReadBytes]: Awaited<ReturnType<DesktopFiles["readBytes"]>>;
  [CHANNELS.fileWriteBytes]: void;
  [CHANNELS.fileEnsureLocal]: Awaited<ReturnType<DesktopFiles["ensureLocal"]>>;
  [CHANNELS.filePageTexts]: Awaited<ReturnType<DesktopFiles["pageTexts"]>>;
  [CHANNELS.fileRemoveTree]: void;
  [CHANNELS.fileOpenWriter]: number;
  [CHANNELS.fileWriteChunk]: void;
  [CHANNELS.fileCloseWriter]: void;
  [CHANNELS.fileOpen]: Awaited<ReturnType<DesktopFiles["open"]>>;
  [CHANNELS.fileReveal]: Awaited<ReturnType<DesktopFiles["reveal"]>>;
  [CHANNELS.folderState]: DesktopFolderState;
  [CHANNELS.folderPick]: DesktopFolderPick;

  [CHANNELS.mailOpen]: Wired<number>;
  [CHANNELS.mailWrite]: Wired<null>;
  [CHANNELS.mailRead]: Wired<Uint8Array | null>;
  [CHANNELS.mailStartTls]: Wired<null>;
  [CHANNELS.mailClose]: void;

  [CHANNELS.windowAppearance]: void;
  [CHANNELS.windowZoom]: DesktopZoom;

  [CHANNELS.notificationsReplace]: void;
  [CHANNELS.notificationsPresent]: void;
  [CHANNELS.notificationsTakeOpened]: string | null;

  [CHANNELS.relayAvailability]: SyncAvailability;
  [CHANNELS.relayList]: SyncList;
  [CHANNELS.relayRead]: SyncRead;
  [CHANNELS.relayWrite]: SyncWrite;
  [CHANNELS.relayFull]: boolean;
  [CHANNELS.relayCleanUp]: void;
  [CHANNELS.relayLive]: void;
  [CHANNELS.relayJoin]: JoinOutcome;
  [CHANNELS.relayCreate]: CreateOutcome;
  [CHANNELS.relayIssueCode]: CodeOutcome;
  [CHANNELS.relayMembers]: MembersOutcome;
  [CHANNELS.relayRemove]: RemoveOutcome;
  [CHANNELS.relayLeave]: void;
  [CHANNELS.relayDeletionsWaiting]: boolean;
  [CHANNELS.relayDeleteSpace]: RelayOutcome;
  [CHANNELS.relayFlushed]: void;
}

export type IpcResult<C extends InvokeChannel> = IpcResultMap[C];

/** Validates raw IPC arguments for `channel` against its Valibot schema; throws a `TypeError` with a fixed message on mismatch. */
export function parseIpcArgs<C extends InvokeChannel>(channel: C, rawArgs: readonly unknown[]): IpcArgs<C> {
  const result = v.safeParse(IPC_ARG_SCHEMAS[channel], rawArgs, { abortEarly: true });
  if (result.success) return result.output as IpcArgs<C>;
  throw new TypeError(result.issues[0]?.message ?? "bad arguments");
}
