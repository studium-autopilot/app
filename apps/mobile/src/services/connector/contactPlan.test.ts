import { describe, expect, it } from "vitest";
import type { AgentSnapshot } from "@studium-autopilot/core";
import { NO_CONNECTOR, type ConnectorValues } from "../../data/deviceRepo";
import {
  afterUpload,
  HEARTBEAT_AFTER_MS,
  hashedContent,
  nextContact,
  RESEND_AFTER_MS,
  SERVER_SPACING_MS,
  spacingLeft,
  UPLOAD_EVERY_MS,
  UPLOADS_PER_DAY,
} from "./contactPlan";

const NOW = Date.UTC(2026, 10, 11, 11, 0);
const TODAY = "2026-11-11";
const MINUTE = 60_000;

const uploaded = (patch: Partial<ConnectorValues> = {}): ConnectorValues => ({
  ...NO_CONNECTOR,
  uploadAt: NOW,
  uploadHash: "a",
  uploadDay: TODAY,
  uploads: 1,
  contactAt: NOW,
  ...patch,
});

describe("nextContact", () => {
  it("uploads a changed snapshot once the last upload is 30 minutes old", () => {
    expect(nextContact(uploaded(), NOW + UPLOAD_EVERY_MS - 1, TODAY, "b")).toBe("none");
    expect(nextContact(uploaded(), NOW + UPLOAD_EVERY_MS, TODAY, "b")).toBe("upload");
    expect(nextContact(NO_CONNECTOR, NOW, TODAY, "b")).toBe("upload");
  });

  it("uploads a plan change applied since the last upload after the server's minute, within the day's 12 and a 429's wait", () => {
    const applied = uploaded({ appliedAt: NOW + 10_000 });
    expect(nextContact(applied, NOW + SERVER_SPACING_MS - 1, TODAY, "b")).toBe("none");
    expect(nextContact(applied, NOW + SERVER_SPACING_MS, TODAY, "b")).toBe("upload");
    expect(nextContact({ ...applied, uploads: UPLOADS_PER_DAY }, NOW + SERVER_SPACING_MS, TODAY, "b")).toBe("none");
    expect(nextContact({ ...applied, waitUntil: NOW + 5 * MINUTE }, NOW + SERVER_SPACING_MS, TODAY, "b")).toBe("none");
    // An upload carries it: the 30 minutes hold again.
    expect(nextContact(afterUpload(applied, NOW + SERVER_SPACING_MS, TODAY, "b"), NOW + 2 * SERVER_SPACING_MS, TODAY, "c")).toBe("none");
  });

  it("never heartbeats over a change it holds back", () => {
    expect(nextContact(uploaded({ contactAt: NOW - HEARTBEAT_AFTER_MS }), NOW + MINUTE, TODAY, "b")).toBe("none");
  });

  it("stops at 12 uploads a Berlin day and starts again the next", () => {
    const full = uploaded({ uploads: UPLOADS_PER_DAY });
    expect(nextContact(full, NOW + UPLOAD_EVERY_MS, TODAY, "b")).toBe("none");
    expect(nextContact(full, NOW + UPLOAD_EVERY_MS, "2026-11-12", "b")).toBe("upload");
  });

  it("sends an unchanged snapshot again after 6 hours, and else a heartbeat after 3 hours of silence", () => {
    expect(nextContact(uploaded(), NOW + HEARTBEAT_AFTER_MS - 1, TODAY, "a")).toBe("none");
    expect(nextContact(uploaded(), NOW + HEARTBEAT_AFTER_MS, TODAY, "a")).toBe("heartbeat");
    expect(nextContact(uploaded(), NOW + RESEND_AFTER_MS, TODAY, "a")).toBe("upload");
    expect(nextContact(uploaded({ uploads: UPLOADS_PER_DAY }), NOW + RESEND_AFTER_MS, TODAY, "a")).toBe("heartbeat");
  });

  it("waits out a 429's retry-after", () => {
    const waiting = uploaded({ waitUntil: NOW + 2 * UPLOAD_EVERY_MS });
    expect(nextContact(waiting, NOW + UPLOAD_EVERY_MS, TODAY, "b")).toBe("none");
    expect(nextContact(waiting, NOW + 2 * UPLOAD_EVERY_MS, TODAY, "b")).toBe("upload");
  });
});

describe("spacingLeft", () => {
  it("is what remains of the server's minute after the last upload, only while an applied change waits", () => {
    const applied = uploaded({ appliedAt: NOW + 10 });
    expect(spacingLeft(applied, NOW + 10)).toBe(SERVER_SPACING_MS - 10);
    expect(spacingLeft(applied, NOW + SERVER_SPACING_MS)).toBeNull();
    expect(spacingLeft(uploaded(), NOW + 10)).toBeNull();
    expect(spacingLeft({ ...applied, uploadAt: null }, NOW + 10)).toBeNull();
  });
});

describe("afterUpload", () => {
  it("counts the day's uploads and clears the wait and the problem", () => {
    const after = afterUpload(uploaded({ waitUntil: NOW, problem: "server" }), NOW + UPLOAD_EVERY_MS, TODAY, "b");
    expect(after).toMatchObject({ uploadAt: NOW + UPLOAD_EVERY_MS, uploadHash: "b", uploads: 2, uploadDay: TODAY, contactAt: NOW + UPLOAD_EVERY_MS, waitUntil: null, problem: null });
    expect(afterUpload(uploaded({ uploads: 5 }), NOW, "2026-11-12", "b")).toMatchObject({ uploads: 1, uploadDay: "2026-11-12" });
  });
});

describe("hashedContent", () => {
  it("leaves out when the snapshot was built and when the app last refreshed", () => {
    const snapshot = { v: 1, builtAt: 1, today: TODAY, status: { lastRefreshAt: 1, problem: null, uniLogin: "verified" } } as unknown as AgentSnapshot;
    const later = { ...snapshot, builtAt: 2, status: { ...snapshot.status, lastRefreshAt: 2 } } as AgentSnapshot;
    expect(hashedContent(later)).toBe(hashedContent(snapshot));
    expect(hashedContent({ ...snapshot, today: "2026-11-12" })).not.toBe(hashedContent(snapshot));
  });
});
