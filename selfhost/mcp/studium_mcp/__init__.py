"""Read-only MCP server over the document mirror the Studium Autopilot app writes to a student's WebDAV server.

The app is the only ILIAS client. It uploads `blobs/<sha256>` and `manifest.json`; this package only reads them and
hands documents to the student's AI agent over MCP (newline-delimited JSON-RPC 2.0 on stdio).
"""

VERSION = "1.0.0"
