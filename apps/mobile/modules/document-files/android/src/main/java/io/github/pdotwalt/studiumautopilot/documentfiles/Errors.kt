package io.github.pdotwalt.studiumautopilot.documentfiles

import expo.modules.kotlin.exception.CodedException

/*
 * The module's rejections, each with its own code. No message names a path: folder and file names come from ILIAS titles, which
 * can carry a course's join password, and a rejection's message may end up in a log.
 */

/** A path with `..`, `.`, an empty segment, a control character, or an absolute path or URI; refused before any provider call. */
internal class InvalidPathException(what: String) : CodedException("ERR_INVALID_PATH", "Refused a path: $what", null)

/** No folder picked yet, or its grant is gone (reinstall, restore, the student revoked it, the folder was deleted). */
internal class NoFolderException(cause: Throwable? = null) :
  CodedException("ERR_NO_FOLDER", "No picked folder with a grant", cause)

/** The file to read, hash or move isn't there. */
internal class NotFoundException : CodedException("ERR_NOT_FOUND", "No such item in the folder", null)

/** Something else holds the target name: a folder, or a name another app took while the module was placing a file. */
internal class TargetExistsException : CodedException("ERR_TARGET_EXISTS", "The target name is taken", null)

/** The storage provider refused or failed an operation. */
internal class FileOperationException(what: String, cause: Throwable? = null) :
  CodedException("ERR_FILE_OPERATION", "The folder's storage failed to $what", cause)

/** The module went away (the app's JavaScript reloaded) while the folder picker was open: its answer has nowhere to go. */
internal class PickEndedException : CodedException("ERR_PICK_ENDED", "The folder picker's call ended with the module", null)

/** `pickFolder` while the picker of an earlier call is still open. */
internal class PickInProgressException : CodedException("ERR_PICK_IN_PROGRESS", "The folder picker is already open", null)
