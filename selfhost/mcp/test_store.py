"""The manifest's checks and the blob confinement: what the server refuses to open."""

import json
import os
import tempfile
import unittest

from fixtures import LECTURE_PATH, MISSING_PATH, NOTES_PATH, SCRIPT_PATH, Mirror, make_pdf, sha256, standard_mirror
from studium_mcp.manifest import parse_manifest
from studium_mcp.pages import PageSpecError, format_pages, parse_pages
from studium_mcp.store import BlobUnavailable, NothingMirrored, Store, StoreError
from studium_mcp.textmatch import fold, fold_with_map, query_words, snippet


class ManifestTest(unittest.TestCase):
    def manifest(self, **overrides):
        data = {"format": 1, "writer": "w", "pending": 0, "files": []}
        data.update(overrides)
        return json.dumps(data).encode("utf-8")

    def entry(self, **fields):
        base = {"path": "S100 A/x.pdf", "sha256": "a" * 64, "size": 3, "module": "S100", "title": "x",
                "iliasId": None, "iliasUrl": None, "changed": None, "newPages": None, "removed": False, "edited": False}
        base.update(fields)
        return base

    def test_other_formats_are_refused(self):
        with self.assertRaisesRegex(Exception, "format 2"):
            parse_manifest(self.manifest(format=2))
        with self.assertRaisesRegex(Exception, "not valid UTF-8 JSON"):
            parse_manifest(b"{")

    def test_bad_entries_are_left_out_and_counted(self):
        files = [
            self.entry(),
            self.entry(path="S100 A/evil.pdf", sha256="../etc/passwd"),
            self.entry(path="S100 A/upper.pdf", sha256="A" * 64),
            self.entry(path="../outside.pdf", sha256="b" * 64),
            self.entry(path="S100 A/neg.pdf", sha256="c" * 64, size=-1),
            self.entry(path="S100 A/pages.pdf", sha256="d" * 64, newPages=[[3, 1]]),
        ]
        manifest = parse_manifest(self.manifest(files=files))
        self.assertEqual([e.path for e in manifest.entries], ["S100 A/x.pdf"])
        self.assertEqual(manifest.skipped, 5)

    def test_new_pages_forms(self):
        files = [self.entry(path="a.pdf", newPages="unknown"), self.entry(path="b.pdf", newPages=[[5, 7], [12, 12]])]
        entries = parse_manifest(self.manifest(files=files)).entries
        self.assertEqual(entries[0].new_pages, "unknown")
        self.assertEqual(entries[1].new_pages, ((5, 7), (12, 12)))


class StoreTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.mirror = standard_mirror(self.tmp.name)
        self.store = Store(self.mirror.root)

    def tearDown(self):
        self.tmp.cleanup()

    def test_missing_manifest(self):
        empty = Mirror(os.path.join(self.tmp.name, "other"))
        with self.assertRaises(NothingMirrored):
            Store(empty.root).manifest()

    def test_find_by_path_variants(self):
        self.assertEqual(self.store.find(path=LECTURE_PATH).path, LECTURE_PATH)
        self.assertEqual(self.store.find(path=LECTURE_PATH.upper()).path, LECTURE_PATH)
        self.assertEqual(self.store.find(path="notizen.md").path, NOTES_PATH)
        sha = self.store.find(path=SCRIPT_PATH).sha256
        self.assertEqual(self.store.find(sha256=sha.upper()).path, SCRIPT_PATH)
        with self.assertRaisesRegex(StoreError, "64 hexadecimal"):
            self.store.find(sha256="../etc/passwd")

    def test_ambiguous_file_name_lists_candidates(self):
        self.mirror.add("S300 B/Notizen.md", b"other notes", module="S300")
        self.mirror.write()
        with self.assertRaisesRegex(StoreError, "matches 2 documents") as caught:
            self.store.find(path="Notizen.md")
        self.assertIn("S300 B/Notizen.md", str(caught.exception))

    def test_unknown_path_suggests_close_ones(self):
        with self.assertRaisesRegex(StoreError, "Did you mean") as caught:
            self.store.find(path="S100 Mathematik I/Folien/S100 Kapitel 3 Integralrechnug.pdf")
        self.assertIn(LECTURE_PATH, str(caught.exception))

    def test_missing_blob_means_still_uploading(self):
        with self.assertRaisesRegex(BlobUnavailable, "hasn't arrived"):
            self.store.blob_path(self.store.find(path=MISSING_PATH))

    def test_partial_or_altered_blob_is_not_served(self):
        entry = self.store.find(path=LECTURE_PATH)
        with open(os.path.join(self.mirror.blobs, entry.sha256), "r+b") as fh:
            fh.seek(10)
            fh.write(b"X")
        with self.assertRaisesRegex(BlobUnavailable, "incomplete"):
            self.store.blob_path(entry)

    def test_symlink_out_of_blobs_is_refused(self):
        secret = os.path.join(self.tmp.name, "secret.pdf")
        data = make_pdf([["Geheim"]])
        with open(secret, "wb") as fh:
            fh.write(data)
        digest = sha256(data)
        try:
            os.symlink(secret, os.path.join(self.mirror.blobs, digest))
        except (OSError, NotImplementedError):
            self.skipTest("this system doesn't let the test create symlinks")
        self.mirror.add("S100 Mathematik I/link.pdf", data, upload=False)
        self.mirror.write()
        with self.assertRaisesRegex(StoreError, "not a plain file inside blobs"):
            self.store.blob_path(self.store.find(path="S100 Mathematik I/link.pdf"))

    def test_manifest_is_reloaded_when_it_changes(self):
        self.assertEqual(self.store.manifest().pending, 2)
        self.mirror.write(pending=0)
        os.utime(os.path.join(self.mirror.root, "manifest.json"), ns=(1, 1))
        self.assertEqual(self.store.manifest().pending, 0)


class PagesAndMatchingTest(unittest.TestCase):
    def test_parse_pages(self):
        self.assertEqual(parse_pages("3-5,9", 10), [3, 4, 5, 9])
        self.assertEqual(parse_pages(" 2, 2,1 ", 3), [1, 2])
        self.assertEqual(parse_pages("8-", 10), [8, 9, 10])
        self.assertEqual(parse_pages(None, 3), [1, 2, 3])
        self.assertEqual(parse_pages("2-99", 4), [2, 3, 4])
        for bad in ("0", "5-3", "x", "11"):
            with self.assertRaises(PageSpecError):
                parse_pages(bad, 10)

    def test_format_pages(self):
        self.assertEqual(format_pages([9, 3, 4, 5]), "3-5,9")

    def test_folding_ignores_case_and_accents(self):
        self.assertEqual(fold("PRÄFERENZ Straße"), "praferenz strasse")
        self.assertEqual(query_words("Präferenz, MASS!"), ["praferenz", "mass"])

    def test_snippet_comes_from_the_original_text(self):
        text = "Einleitung. " * 30 + "Die Präferenz ist transitiv." + " Schluss." * 30
        folded, origin = fold_with_map(text)
        cut = snippet(text, folded, origin, ["praferenz"], width=40)
        self.assertIn("Präferenz", cut)
        self.assertTrue(cut.startswith("…") and cut.endswith("…"))


if __name__ == "__main__":
    unittest.main()
