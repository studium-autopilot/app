/**
 * Web harness only (`scripts/web-shot.mjs`), imported by web stand-ins alone: what the app hands to the system instead of
 * showing it in the page (a link, the settings, a document), one line each, which the harness writes into every `.txt` as
 * `# <line>`. The page keeps the lines in `globalThis.__saHarnessLog`, in the debug export only (EXPO_PUBLIC_SA_DEBUG=1, as
 * `scripts/web-export.mjs` builds it): a release page (the Windows app) keeps no such list, which would only grow.
 */
export function harnessLog(line: string): void {
  if (!harnessOn()) return;
  const page = globalThis as { __saHarnessLog?: string[] };
  (page.__saHarnessLog ??= []).push(line);
}

/** Whether this is the harness's debug export (EXPO_PUBLIC_SA_DEBUG=1, which Metro inlines): only it offers the harness's handles. */
export function harnessOn(): boolean {
  return process.env.EXPO_PUBLIC_SA_DEBUG === "1";
}
