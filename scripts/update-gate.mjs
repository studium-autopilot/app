#!/usr/bin/env node
/**
 * What an over-the-air update must pass before it is signed for anyone (`release.sh update`):
 *
 *   node scripts/update-gate.mjs reviewed <commit>                 every platform: the commit is a merged pull request's, and Checks
 *                                                                 passed on it or on the head that was merged
 *   node scripts/update-gate.mjs windows <records dir> <commit>   a fix for the Windows app's page fits the package the Store has
 *
 * The page of a fix runs in the main process of the submitted Store package, so that package's commit is what it must fit: the
 * same calls between page and main process, the same certificate, and a database the built-in page can still open. Exit 1 with
 * the reasons when it doesn't. Run from the repo: git and gh ask about it.
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { latest, readLedger } from "./release-ledger.mjs";
import { configFacts } from "./release-sources.mjs";

/** Why `commit` isn't a reviewed one, or null. `pulls`: GitHub's for the commit, each with whether Checks passed on its head. */
export function reviewProblem(commit, pulls, passed) {
  const short = commit.slice(0, 9);
  const pull = pulls.find((entry) => entry.merged_at && entry.merge_commit_sha === commit);
  if (!pull) return `${short} came into no branch through a pull request: an update ships only a merged one`;
  if (passed || pull.checksPassed) return null;
  return `Checks passed neither on ${short} nor on the head of #${pull.number}`;
}

/** What the page and the main process have to agree on; both are built from it. The database's own file is read for itself. */
const isContract = (file) =>
  /^(apps\/desktop\/src\/(channels\.ts|preload\/|main\/ipcSchemas\.ts|main\/wire\.ts)|packages\/bridge\/src\/)/.test(
    file,
  ) &&
  !file.endsWith(".test.ts") &&
  file !== SCHEMA;
/** What else is built into the main process, where a fix can't reach. */
const isMainProcess = (file) =>
  /^(apps\/desktop\/src\/|packages\/[^/]+\/src\/)/.test(file) && !file.endsWith(".test.ts");
const SCHEMA = "packages/bridge/src/schema.ts";
const CERTIFICATE = "apps/mobile/certs/certificate.pem";
const breaking = (source) => source.match(/breaksOlder: true/g)?.length ?? 0;

/** `{ problems, warnings }` of a fix made from a commit, against the submitted package's; `changed`: the files between them. */
export function windowsProblems({ version, shipped, changed, schema }) {
  if (!shipped)
    return {
      problems: [`the ledger has no submitted Store package of ${version}: nobody has this version`],
      warnings: [],
    };
  const problems = [];
  const contract = changed.filter(isContract);
  if (contract.length > 0)
    problems.push(`page and main process no longer fit together, this needs a Store version: ${contract.join(", ")}`);
  if (changed.includes(CERTIFICATE)) problems.push(`${CERTIFICATE} changed: the shipped app would refuse the fix`);
  if (breaking(schema.commit) > breaking(schema.shipped))
    problems.push(
      `a migration in ${SCHEMA} breaks older readers: the built-in page couldn't open the database any more`,
    );
  const main = changed.filter((file) => isMainProcess(file) && !isContract(file));
  const warnings =
    main.length > 0 ? [`this part of the fix reaches students only through the Store: ${main.join(", ")}`] : [];
  return { problems, warnings };
}

const sh = (command, args) =>
  execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const checksPassed = (commit) =>
  JSON.parse(sh("gh", ["run", "list", "--commit", commit, "--workflow", "checks.yml", "--json", "conclusion"])).some(
    (run) => run.conclusion === "success",
  );

function main([command, ...args]) {
  let problems = [];
  if (command === "reviewed" && args.length === 1) {
    const [commit] = args;
    const pulls = JSON.parse(sh("gh", ["api", `repos/{owner}/{repo}/commits/${commit}/pulls`]));
    const own = pulls
      .filter((pull) => pull.merge_commit_sha === commit)
      .map((pull) => ({ ...pull, checksPassed: checksPassed(pull.head.sha) }));
    problems = [reviewProblem(commit, own, checksPassed(commit))].filter(Boolean);
  } else if (command === "windows" && args.length === 2) {
    const [recordsDir, commit] = args;
    const { version } = configFacts(sh("git", ["show", `${commit}:apps/mobile/app.config.ts`]));
    const shipped = latest(
      readLedger(recordsDir),
      "windows-store",
      (entry) => entry.step === "submitted" && entry.version === version,
    )?.commit;
    const schemaAt = (at) => sh("git", ["show", `${at}:${SCHEMA}`]);
    const found = windowsProblems({
      version,
      shipped,
      changed: shipped ? sh("git", ["diff", "--name-only", "--no-renames", shipped, commit]).split("\n") : [],
      schema: shipped ? { shipped: schemaAt(shipped), commit: schemaAt(commit) } : null,
    });
    for (const warning of found.warnings) console.error(`WARNING: ${warning}`);
    problems = found.problems;
  } else {
    console.error("usage: node scripts/update-gate.mjs reviewed <commit> | windows <records dir> <commit>");
    process.exit(2);
  }
  for (const problem of problems) console.error(`update: ${problem}`);
  if (problems.length > 0) process.exit(1);
  console.log(`ok: ${command === "reviewed" ? "a reviewed commit with green Checks" : "fits the Store's package"}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
