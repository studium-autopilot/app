/** `quellen.json` v1 groups → `SourceGroup`. */
import { DEPARTMENT_GROUPS } from "../../events/interests";
import { CENTRAL_DEPARTMENT } from "../../study/catalog/department";
import type { V1Channel, V1SourceGroup } from "../schemas/sources";
import type { SourceChannelKind, SourceChannelStatus, SourceGroup, SourceGroupKind } from "../types";

const KIND: Readonly<Record<V1SourceGroup["art"], SourceGroupKind>> = {
  fachbereich: "department",
  fachschaft: "studentCouncil",
  initiative: "initiative",
  uni: "university",
  stiftung: "foundation",
};

const CHANNEL: Readonly<Record<V1Channel["art"], SourceChannelKind>> = {
  web: "web",
  instagram: "instagram",
  newsletter: "newsletter",
  rundmail: "circular",
};

const STATUS: Readonly<Record<V1Channel["status"], SourceChannelStatus>> = {
  geprueft: "checked",
  bald: "soon",
  gestoert: "disturbed",
};

/**
 * The department a `quellen.json` group belongs to; undefined for university-wide groups (`"alle"`, or omitted on a
 * university-wide group). Older v1 files omit `fachbereich`, so the 11 legacy WiWi groups (`DEPARTMENT_GROUPS`) fall back to
 * `CENTRAL_DEPARTMENT`.
 */
function groupDepartment(entry: V1SourceGroup): string | undefined {
  if (entry.fachbereich === "alle") return undefined;
  if (entry.fachbereich !== undefined) return entry.fachbereich;
  return DEPARTMENT_GROUPS.has(entry.id) ? CENTRAL_DEPARTMENT : undefined;
}

export function adaptSourceGroups(entries: readonly V1SourceGroup[]): SourceGroup[] {
  return entries.map((entry) => {
    const department = groupDepartment(entry);
    return {
      id: entry.id,
      name: entry.name,
      kind: KIND[entry.art],
      ...(department !== undefined ? { department } : {}),
      channels: entry.kanaele.map((c) => ({
        kind: CHANNEL[c.art],
        status: STATUS[c.status],
        // "Planned" has no reading day, whatever the file says.
        ...(c.zuletzt && c.status !== "bald" ? { lastRead: c.zuletzt } : {}),
      })),
      ...(entry.webseiten.length ? { websites: entry.webseiten.map((w) => ({ url: w.url, title: w.titel })) } : {}),
    };
  });
}
