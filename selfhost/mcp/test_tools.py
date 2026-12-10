"""Core MCP tool behavior against an invented mirror (PDF tests skip without poppler)."""

import base64
import tempfile
import unittest
from unittest import mock

from fixtures import LECTURE_PATH, MISSING_PATH, NOTES_PATH, SCRIPT_PATH, SLIDES_PATH, standard_mirror
from studium_mcp import tool_files
from studium_mcp.extract import Texts, poppler_available
from studium_mcp.store import Store
from studium_mcp.tools import call_tool

needs_poppler = unittest.skipUnless(poppler_available(), "pdftotext and pdftoppm are not installed")


class ToolsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.mirror = standard_mirror(self.tmp.name)
        self.store = Store(self.mirror.root)
        self.texts = Texts(self.mirror.cache)

    def tearDown(self):
        self.tmp.cleanup()

    def call(self, name, **args):
        return call_tool(name, args, self.store, self.texts)

    def text(self, name, **args):
        answer = self.call(name, **args)
        self.assertFalse(answer["isError"], answer["content"][0]["text"])
        return "\n".join(c["text"] for c in answer["content"] if c["type"] == "text")

    def test_list_documents_facts_and_filters(self):
        out = self.text("list_documents")
        self.assertIn("5 documents match", out)
        self.assertIn("new version, changed pages 2, 4-5", out)
        self.assertIn("2 files are still uploading", out)
        self.assertIn("2 documents match", self.text("list_documents", module="s200"))
        self.assertIn("2 documents match", self.text("list_documents", new_only=True))

    def test_get_document_returns_resource_and_enforces_cap(self):
        answer = self.call("get_document", path=SLIDES_PATH)
        self.assertFalse(answer["isError"], answer)
        resource = answer["content"][1]["resource"]
        self.assertEqual(base64.b64decode(resource["blob"]), b"PK\x03\x04 invented pptx bytes")
        with mock.patch.object(tool_files, "MAX_DOCUMENT_BYTES", 10):
            self.assertTrue(self.call("get_document", path=SLIDES_PATH)["isError"])
        self.assertTrue(self.call("get_document", path=MISSING_PATH)["isError"])

    @needs_poppler
    def test_search_read_and_page_images(self):
        found = self.text("search_documents", query="praferenz STRASSE")
        self.assertIn(LECTURE_PATH, found)
        self.assertIn("pages 4 (1 matching)", found)
        self.assertNotIn(SCRIPT_PATH, found)

        read = self.text("read_document", path=LECTURE_PATH, pages="1,5")
        self.assertIn("--- page 1 ---\nKapitel 3: Integralrechnung", read)
        self.assertEqual(read.count("</document>"), 1)
        self.assertIn("Präferenzordnung", self.text("read_document", path=NOTES_PATH))

        images = self.call("page_images", path=LECTURE_PATH, pages="1")
        self.assertFalse(images["isError"], images)
        pngs = [c for c in images["content"] if c["type"] == "image"]
        self.assertEqual(len(pngs), 1)
        self.assertTrue(base64.b64decode(pngs[0]["data"]).startswith(b"\x89PNG"))
        self.assertTrue(self.call("page_images", path=LECTURE_PATH, pages="1-4")["isError"])


if __name__ == "__main__":
    unittest.main()
