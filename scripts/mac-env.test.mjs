import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

// The Mac scripts are bash; on Windows that is Git Bash, found next to git (`bash` there may be WSL's).
const bash =
  process.platform === "win32"
    ? join(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "..", "..", "..", "bin", "bash.exe")
    : "bash";
const envScript = fileURLToPath(new URL("mac-env.sh", import.meta.url)).replaceAll("\\", "/");
const home = mkdtempSync(join(tmpdir(), "sa-mac-env-"));
afterAll(() => rmSync(home, { recursive: true, force: true }));

/** Runs `script` with mac-env.sh sourced for SA_MAC=local ($0 is mac-env.sh, a file to read from), in a scratch home folder. */
function local(script) {
  const result = spawnSync(bash, ["-c", `. "$0" && ${script}`, envScript], {
    cwd: home,
    env: { ...process.env, SA_MAC: "local", HOME: home },
    encoding: "utf8",
    timeout: 20_000,
  });
  if (result.error) throw result.error;
  return result;
}

describe("ssh mac with SA_MAC=local", () => {
  // A script bash 3.2 reads from a file runs from a wrong place once a background subshell redirects its own input
  // (mac-shoot-unit.sh's burner loop); over SSH it always reads a pipe.
  it("gives the command its input on a pipe when the caller's is a file, as SSH does", { timeout: 30_000 }, () => {
    const { stdout, stderr } = local(`printf 'one\\ntwo' > in.txt && ssh mac '[ -p /dev/stdin ] && echo pipe; cat' < in.txt`);
    expect(stderr).toBe("");
    expect(stdout).toBe("pipe\none\ntwo");
  });

  it("hands input from a pipe and a here-document over unchanged", { timeout: 30_000 }, () => {
    const { stdout } = local(`{ printf 'a  b\\n\\n'; printf 'c'; } | ssh mac cat && ssh -q mac cat <<'EOF'
x $y
EOF`);
    expect(stdout).toBe("a  b\n\ncx $y\n");
  });

  it("returns the command's exit status", { timeout: 30_000 }, () => {
    const { stdout } = local(`ssh mac 'exit 7' < "$0"; echo "status $?"; ssh -q -o ConnectTimeout=20 mac true < /dev/null; echo "status $?"`);
    expect(stdout).toBe("status 7\nstatus 0\n");
  });

  // The input stays open for a minute, past the run's 20 s: the call ended with the command when the input is still open after
  // it. A bound on the call's own seconds (≤ 2 of 5) failed on a busy PC, where Git Bash took 3 s to start the command.
  it("ends with the command, not with the caller's input", { timeout: 30_000 }, () => {
    const { stdout } = local(
      `ssh mac true < <(echo $BASHPID > input.pid; exec sleep 60 2> /dev/null); until [ -s input.pid ]; do sleep 0.1; done; kill "$(cat input.pid)" && echo "input still open"`,
    );
    expect(stdout).toBe("input still open\n");
  });

  it("runs the command in the home folder and knows no other host", { timeout: 30_000 }, () => {
    const { stdout, stderr } = local(`[ "$(ssh mac pwd)" = "$(cd ~ && pwd)" ] && echo home; ssh oracle true; echo "status $?"`);
    expect(stdout).toBe("home\nstatus 255\n");
    expect(stderr).toBe("ssh: with SA_MAC=local the only host is mac, not 'oracle'\n");
  });
});
