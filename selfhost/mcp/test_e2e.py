"""server.py as a real subprocess, spoken to over stdin/stdout the way Claude Code (or ssh) does."""

import json
import os
import subprocess
import sys
import tempfile
import unittest

from fixtures import LECTURE_PATH, standard_mirror
from studium_mcp.extract import poppler_available

SERVER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "server.py")


class EndToEndTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.mirror = standard_mirror(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def run_server(self, messages, *extra):
        lines = "".join(json.dumps(m) + "\n" for m in messages).encode("utf-8")
        # -I as in the README's forced command: the server must find its package without the script's folder on sys.path.
        done = subprocess.run(
            [sys.executable, "-I", SERVER, self.mirror.root, "--cache", self.mirror.cache, *extra],
            input=lines, capture_output=True, timeout=120,
        )
        self.assertEqual(done.returncode, 0, done.stderr.decode("utf-8", "replace"))
        out = done.stdout.decode("utf-8").splitlines()
        return [json.loads(line) for line in out]  # every stdout line must be one JSON-RPC message

    def test_session(self):
        messages = [
            {"jsonrpc": "2.0", "id": 1, "method": "initialize",
             "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "test", "version": "0"}}},
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
            {"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "list_documents", "arguments": {}}},
            {"jsonrpc": "2.0", "id": 4, "method": "nope"},
        ]
        answers = self.run_server(messages)
        self.assertEqual([a["id"] for a in answers], [1, 2, 3, 4])
        self.assertEqual(answers[0]["result"]["protocolVersion"], "2025-06-18")
        self.assertEqual(len(answers[1]["result"]["tools"]), 5)
        self.assertIn(LECTURE_PATH, answers[2]["result"]["content"][0]["text"])
        self.assertEqual(answers[3]["error"]["code"], -32601)

    @unittest.skipUnless(poppler_available(), "pdftotext and pdftoppm are not installed")
    def test_read_and_images_over_the_pipe(self):
        messages = [
            {"jsonrpc": "2.0", "id": 1, "method": "tools/call",
             "params": {"name": "read_document", "arguments": {"path": LECTURE_PATH, "pages": "2"}}},
            {"jsonrpc": "2.0", "id": 2, "method": "tools/call",
             "params": {"name": "page_images", "arguments": {"path": LECTURE_PATH, "pages": "1"}}},
        ]
        read, images = self.run_server(messages)
        self.assertIn("Hauptsatz der Differential", read["result"]["content"][0]["text"])
        self.assertEqual(images["result"]["content"][-1]["type"], "image")

    @unittest.skipUnless(poppler_available(), "pdftotext and pdftoppm are not installed")
    def test_index_fills_the_cache(self):
        done = subprocess.run(
            [sys.executable, "-I", SERVER, self.mirror.root, "--cache", self.mirror.cache, "--index"],
            capture_output=True, timeout=120,
        )
        self.assertEqual(done.returncode, 0)
        self.assertEqual(done.stdout, b"")
        self.assertIn(b"3 PDFs, 2 newly indexed, 1 not readable now", done.stderr)
        self.assertEqual(len(os.listdir(os.path.join(self.mirror.cache, "text"))), 2)

    def test_cache_inside_the_mirror_is_refused(self):
        done = subprocess.run(
            [sys.executable, "-I", SERVER, self.mirror.root, "--cache", os.path.join(self.mirror.root, "cache")],
            input=b"", capture_output=True, timeout=60,
        )
        self.assertEqual(done.returncode, 2)
        self.assertIn(b"must not be inside the mirror", done.stderr)


if __name__ == "__main__":
    unittest.main()
