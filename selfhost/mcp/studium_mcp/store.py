"""The mirror on disk: the manifest, reloaded when it changes, and blob files confined to `<root>/blobs/`.

A blob is only ever opened by its manifest hash, after the hash passed the 64-hex check, the resolved path is inside
`blobs/` (no symlink escape) and the bytes hash to the name. Paths from the manifest are metadata and never opened.
"""

from __future__ import annotations

import difflib
import hashlib
import os
import stat
from typing import Optional

from .manifest import SHA256_RE, Entry, Manifest, ManifestError, parse_manifest
from .results import fenced, inline

MANIFEST_MAX_BYTES = 20 * 1024 * 1024
# A path an agent asks for longer than any real one is cut before the fuzzy match, whose cost grows with its length.
PATH_MATCH_MAX_CHARS = 1024
_NO_FOLLOW = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0)


class StoreError(Exception):
    """A request can't be answered from the mirror; the message is meant for the agent."""


class NothingMirrored(StoreError):
    pass


class BlobUnavailable(StoreError):
    pass


def is_inside(path: str, directory: str) -> bool:
    try:
        return os.path.commonpath([path, directory]) == directory
    except ValueError:  # different drives on Windows
        return False


class Store:
    def __init__(self, root: str):
        self.root = os.path.realpath(root)
        self.blobs = os.path.join(self.root, "blobs")
        self._manifest: Optional[Manifest] = None
        self._manifest_stamp = None
        self._verified = {}  # sha256 -> (st_dev, st_ino, mtime_ns, size) of the file whose bytes matched

    # --- manifest ---

    def manifest(self) -> Manifest:
        path = os.path.join(self.root, "manifest.json")
        real = os.path.realpath(path)
        if real != path or not os.path.isfile(real):
            if not os.path.lexists(path):
                raise NothingMirrored(
                    "Nothing has been mirrored yet: the app hasn't written manifest.json to this server."
                )
            raise StoreError("manifest.json is not a regular file inside the mirror folder; refusing to read it.")
        not_regular = "manifest.json is not a regular file inside the mirror folder; refusing to read it."
        too_large = f"manifest.json is larger than {MANIFEST_MAX_BYTES // (1024 * 1024)} MB; refusing to read it."
        # Opened without following a symlink swapped in since the check, then judged by what was actually opened.
        try:
            fd = os.open(real, _NO_FOLLOW)
        except OSError:
            raise StoreError(not_regular) from None
        with os.fdopen(fd, "rb") as fh:
            st = os.fstat(fh.fileno())
            if not stat.S_ISREG(st.st_mode):
                raise StoreError(not_regular)
            if st.st_size > MANIFEST_MAX_BYTES:
                raise StoreError(too_large)
            stamp = (st.st_dev, st.st_ino, st.st_mtime_ns, st.st_size)
            if self._manifest is not None and stamp == self._manifest_stamp:
                return self._manifest
            raw = fh.read(MANIFEST_MAX_BYTES + 1)
        if len(raw) > MANIFEST_MAX_BYTES:  # grew between the stat and the read
            raise StoreError(too_large)
        try:
            self._manifest = parse_manifest(raw)
        except ManifestError as exc:
            raise StoreError(str(exc)) from None
        self._manifest_stamp = stamp
        return self._manifest

    # --- lookup ---

    def find(self, path: Optional[str] = None, sha256: Optional[str] = None) -> Entry:
        entries = self.manifest().entries
        if sha256 is not None:
            sha = sha256.strip().lower()
            if not SHA256_RE.match(sha):
                raise StoreError("sha256 must be 64 hexadecimal digits.")
            for entry in entries:
                if entry.sha256 == sha:
                    return entry
            raise StoreError(f"No mirrored document has sha256 {sha}.")
        if not path:
            raise StoreError("Give either 'path' or 'sha256'.")
        wanted = path.strip().strip("/")[:PATH_MATCH_MAX_CHARS]
        exact = [e for e in entries if e.path == wanted]
        if exact:
            return exact[0]
        folded = wanted.casefold()
        for candidates in (
            [e for e in entries if e.path.casefold() == folded],
            [e for e in entries if e.filename.casefold() == folded.rsplit("/", 1)[-1]],
        ):
            if len(candidates) == 1:
                return candidates[0]
            if len(candidates) > 1:
                listed = fenced("listing", "\n".join(f"- {e.path}" for e in candidates[:20]))
                more = f"\n(and {len(candidates) - 20} more)" if len(candidates) > 20 else ""
                raise StoreError(
                    f"'{inline(path)}' matches {len(candidates)} documents; give the full path:\n{listed}{more}"
                )
        close = difflib.get_close_matches(wanted, [e.path for e in entries], n=5, cutoff=0.5)
        hint = ("\nDid you mean:\n" + fenced("listing", "\n".join(f"- {p}" for p in close))) if close else ""
        raise StoreError(f"No mirrored document has the path '{inline(path)}'. list_documents shows all paths.{hint}")

    # --- blobs ---

    def blob_path(self, entry: Entry) -> str:
        """The verified file for an entry, or BlobUnavailable while it is missing or still uploading."""
        sha = entry.sha256
        if not SHA256_RE.match(sha):  # parse_manifest already rejects these; checked again where the name is used
            raise StoreError("Refusing a blob name that is not a sha256.")
        candidate = os.path.join(self.blobs, sha)
        real = os.path.realpath(candidate)
        if real != candidate or not is_inside(real, self.blobs):
            raise StoreError(f"The blob for '{inline(entry.path)}' is not a plain file inside blobs/; refusing to read it.")
        try:
            st = os.stat(real)
        except FileNotFoundError:
            raise BlobUnavailable(
                f"'{inline(entry.path)}' is listed, but its file hasn't arrived on the server yet (the app may still be "
                "uploading it). Try again later."
            ) from None
        if not os.path.isfile(real):
            raise StoreError(f"The blob for '{inline(entry.path)}' is not a regular file; refusing to read it.")
        # Device and inode too: another file put in place with the same size and time is hashed again.
        stamp = (st.st_dev, st.st_ino, st.st_mtime_ns, st.st_size)
        if self._verified.get(sha) == stamp:
            return real
        if st.st_size != entry.size or _sha256_of(real) != sha:
            raise BlobUnavailable(
                f"The file for '{inline(entry.path)}' on the server is incomplete or doesn't match its hash (an upload may "
                "be in flight). Try again later."
            )
        self._verified[sha] = stamp
        return real


def _sha256_of(path: str) -> str:
    digest = hashlib.sha256()
    fd = os.open(path, _NO_FOLLOW)
    with os.fdopen(fd, "rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_blob(path: str, limit: int) -> bytes:
    """Read a verified blob, at most `limit` bytes, without following a symlink swapped in since the check."""
    fd = os.open(path, _NO_FOLLOW)
    with os.fdopen(fd, "rb") as fh:
        return fh.read(limit)
