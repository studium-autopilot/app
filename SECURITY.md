# Security Policy

Studium Autopilot handles sensitive student credentials (university login, IMAP/SMTP mail, optional end-to-end sync keys
and WebDAV credentials) and follows strict isolation, host-allowlist, and sandboxing invariants.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Email **[studiumautopilot@duck.com](mailto:studiumautopilot@duck.com)** with:
- A description of the issue and its impact (app, Windows desktop build, Cloudflare Workers connector/relay, or self-hosted mirror)
- Steps to reproduce or a minimal proof of concept
- Any suggested fix, if you have one

You will receive an acknowledgement as quickly as possible. Please allow time for a fix and release across platforms
before public disclosure.

## Security Model & Scope

Core security promises and enforcement are documented in [AGENTS.md](AGENTS.md) (Promises to students) and enforced in these places:

- **University access & mail:** host allowlists, request throttling, Keychain / Windows DPAPI secret storage, verified TLS for `mailserv.uni-tuebingen.de:993` and `smtpserv.uni-tuebingen.de:587`, lock-screen redaction ([`packages/uni/src/http`](packages/uni/src/http), [`packages/uni/src/mail`](packages/uni/src/mail))
- **Windows Electron sandbox:** `app://studium/` origin with strict CSP, `contextIsolation`, disabled Electron fuses, release launch-argument lock, narrow IPC preload bridge ([docs/desktop.md](docs/desktop.md))
- **Optional AI connector & E2E sync relay:** opt-in consent, client-side encryption under device-held keys, Cloudflare Workers + D1/R2 ([docs/connector.md](docs/connector.md), [docs/relay.md](docs/relay.md))

## Supported Versions

Security fixes land on `main` and ship together across iOS, Windows, and Android via the unified release train
([docs/release.md](docs/release.md)). Only the latest release is supported.
