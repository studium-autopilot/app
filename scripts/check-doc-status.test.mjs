// The docs' status and history check (`check-doc-status.mjs`, AGENTS.md convention 14). A stale status line in a doc misled two
// agents eight days after what it said "not yet" had gone live; review alone kept letting such lines in.
import { describe, expect, it } from "vitest";
import { findPhrases, problems, shrink } from "./check-doc-status.mjs";

const doc = (...lines) => lines.join("\n");

describe("status and history phrases in a doc", () => {
  it("find deployed state, past changes, rollout phases, open-work sections and checklists", () => {
    const text = doc(
      "The alert mail is live since 23.11.",
      "App Attest is not yet live.",
      "Until 23.11.2026 it was one number.",
      "Central field `fuer` (since 23.11.2026).",
      "The real ChatGPT is a phase 3 check.",
      "## Not yet",
      "- **Not yet:** own files aren't searched.",
      "- [x] PEPPER set.",
      "- [ ] CPU p99 measured.",
      "The Worker went live with demo data.",
      "Deployed on 23.11.",
      "Not yet: push notifications.",
    );
    expect(findPhrases(text).map((f) => `${f.line} ${f.phrase}`)).toEqual([
      "1 live since",
      "1 since <date>",
      "2 not live",
      "3 until <date>",
      "4 since <date>",
      "5 phase <n>",
      "6 Not yet section",
      "7 Not yet section",
      "8 checkbox",
      "9 checkbox",
      "10 went live",
      "11 deployed <date>",
      "12 Not yet section",
    ]);
  });

  it("leave rule attributions, behaviour that merely sounds like status, and code alone", () => {
    const text = doc(
      "Students get one mail a day at most (Philip, 11.11.).",
      "Philip, 18.11.: the menu's highlight looked pinched; Philip's D97.",
      "Today's sessions not yet over; a deck that no longer exists; while that note is live.",
      "FSRS state: phase 0 new, 1 learning, 2 review.",
      "A stop there comes after the deploy: the new version is live.",
      "Run `rollback-phase3.sh --yes` or `since 01.12.` in a span.",
      "```",
      "echo live since 22.11.2026",
      "```",
      "A due date on 25.11.2026 in the demo; ab 13.01.",
    );
    expect(findPhrases(text)).toEqual([]);
  });
});

describe("the baseline", () => {
  const docs = [{ path: "docs/a.md", text: doc("live since 22.11.", "phase 3 check", "intro") }];

  it("passes the known lines and names each new one with its line and the fix", () => {
    const baseline = { "docs/a.md": { "live since": 1, "since <date>": 1, "phase <n>": 1 } };
    expect(problems(docs, baseline)).toEqual([]);
    const grown = [{ path: "docs/a.md", text: `${docs[0].text}\nThe mirror is live since 28.11.` }, { path: "docs/b.md", text: "Phase 4 adds it." }];
    expect(problems(grown, baseline)).toEqual([
      expect.stringMatching(/^docs\/a\.md:1, docs\/a\.md:4: status or history in a doc \("live since"\) \(the baseline knows 1 of these 2\): say what holds now.*AGENTS\.md convention 14/),
      expect.stringMatching(/^docs\/a\.md:1, docs\/a\.md:4: .*"since <date>"/),
      expect.stringMatching(/^docs\/b\.md:1: status or history in a doc \("phase <n>"\): say what holds now/),
    ]);
  });

  it("asks to shrink once a trim removed lines, and shrinking never raises an entry", () => {
    const baseline = { "docs/a.md": { "live since": 1, "since <date>": 1, "phase <n>": 2 }, "docs/gone.md": { checkbox: 3 } };
    expect(problems(docs, baseline)).toEqual([
      expect.stringMatching(/^docs\/a\.md: 1 "phase <n>" left, the baseline lists 2: run `node scripts\/check-doc-status\.mjs --shrink-baseline`/),
      expect.stringMatching(/^docs\/gone\.md: in scripts\/doc-status-baseline\.json but no longer a doc/),
    ]);
    const extra = [{ path: "docs/a.md", text: `${docs[0].text}\n- [ ] new item` }];
    expect(shrink(extra, baseline)).toEqual({ "docs/a.md": { "live since": 1, "since <date>": 1, "phase <n>": 1 } });
    expect(shrink([{ path: "docs/a.md", text: "clean" }], baseline)).toEqual({});
  });
});
