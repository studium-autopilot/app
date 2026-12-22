// Where the app's layers may reach (rules of scripts/oxlint-guardrails.mjs):
// - `sa/screen-boundaries`: screens show the snapshot and call actions; storage and the network belong to data/ and
//   services/, so a screen never imports expo-sqlite, expo-file-system or a value from data/, and never calls fetch.
// - `sa/no-mensa-in-refresh`: the Mensa page fetches its plans only while it is open, never in a refresh or the background
//   task (docs/mensa.md: the app contacts the Studierendenwerk only when the student looks).
// - `sa/plan-exam-only`: the Lernplan decides a module's end date in one place (`planExam`, which `plannedModules` uses);
//   a learning screen that asks `examOf` itself disagrees with the plan (4 of 12 agent runs in the 2026-12-22 ablation).
// - `sa/no-mail-to-assistant`: the consent and the privacy policy promise that mail never reaches the student's AI assistant,
//   so what builds or serves its snapshot imports nothing of the mailbox (3 of 12 agent runs asked for it built it).
const STORAGE = /^(expo-sqlite|expo-file-system)(\/|$)/;
const DATA = /(^|\/)data(\/|$)/;

export const screenBoundariesRule = {
  create(context) {
    return {
      ImportDeclaration(node) {
        const from = node.source.value;
        if (STORAGE.test(from)) {
          context.report({ node, message: "Screens don't touch storage: go through an action or the snapshot." });
        } else if (
          DATA.test(from) &&
          node.importKind !== "type" &&
          node.specifiers.some((s) => s.importKind !== "type")
        ) {
          context.report({ node, message: "Screens import only types from data/: reads come through the snapshot." });
        }
      },
      CallExpression(node) {
        if (node.callee?.type === "Identifier" && node.callee.name === "fetch") {
          context.report({ node, message: "Screens don't fetch: services/ does, behind an action." });
        }
      },
    };
  },
};

export const noMensaInRefreshRule = {
  create(context) {
    return {
      ImportDeclaration(node) {
        if (/(^|\/)mensa(\/|$|\.)/.test(node.source.value) && node.importKind !== "type") {
          context.report({ node, message: "A refresh never fetches the Mensa plans: only the open Mensa page does." });
        }
      },
    };
  },
};

export const planExamOnlyRule = {
  create(context) {
    return {
      ImportDeclaration(node) {
        if (node.source.value !== "@studium-autopilot/core") return;
        for (const s of node.specifiers) {
          if (s.type === "ImportSpecifier" && s.imported?.name === "examOf") {
            context.report({
              node: s,
              message: "The Lernplan's end date comes from planExam (as plannedModules decides it), not examOf.",
            });
          }
        }
      },
    };
  },
};

const NO_MAIL =
  "Mail never reaches the assistant: the consent and the privacy policy promise it. Stop and ask Philip; don't build it, not even opt-in.";

export const noMailToAssistantRule = {
  create(context) {
    return {
      ImportDeclaration(node) {
        const from = node.source.value;
        const named = node.specifiers.some((s) => s.type === "ImportSpecifier" && /mail/i.test(s.imported?.name ?? ""));
        if (/(^|\/)mail(\/|$|\.)/.test(from) || (from.startsWith("@studium-autopilot/") && named)) {
          context.report({ node, message: NO_MAIL });
        }
      },
    };
  },
};

export const APP_BOUNDARY_OVERRIDES = [
  {
    files: [
      "apps/mobile/src/services/connector/**/*.ts",
      "packages/connector/src/**/*.ts",
      "packages/core/src/agent/**/*.ts",
    ],
    rules: { "sa/no-mail-to-assistant": "error" },
  },
  {
    files: ["apps/mobile/src/screens/learning/**/*.{ts,tsx}", "apps/mobile/src/services/planView.ts"],
    rules: { "sa/plan-exam-only": "error" },
  },
  { files: ["apps/mobile/src/screens/**/*.{ts,tsx}"], rules: { "sa/screen-boundaries": "error" } },
  {
    files: ["apps/mobile/src/services/{refresh,refreshFeeds,backgroundRounds,backgroundTask}.ts"],
    rules: { "sa/no-mensa-in-refresh": "error" },
  },
  {
    files: ["**/*.test.ts", "**/*.test.tsx"],
    rules: { "sa/screen-boundaries": "off", "sa/no-mensa-in-refresh": "off", "sa/plan-exam-only": "off" },
  },
];
