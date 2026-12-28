// Sync of the student's data between their own devices: the row merge and the two file formats. Pure: the app
// reads and writes the files through its backend (iCloud).
export { canonicalRow, compareRows, latestStamp, mergeRows, rowId, rowsToApply, type SyncRow } from "./rows";
export { deleteRecord, editRecord, isRecordKind, type RecordWrite } from "./records";
export { FIELD_STAMPS, fieldVersions, writeFields, type FieldVersion } from "./fields";
export { decodeStateFile, encodeStateFile, isDeviceId, STATE_FILE } from "./stateFile";
export {
  decodeEventFile,
  encodeEventFile,
  eventFileName,
  eventMonth,
  eventMonthSpan,
  monthOfEventFile,
} from "./eventFile";
export { SYNC_FORMAT } from "./format";
