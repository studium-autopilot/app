/** `quellen.json` v1 groups → `SourceGroup`. */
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

export function adaptSourceGroups(entries: readonly V1SourceGroup[]): SourceGroup[] {
  return entries.map((entry) => ({
    id: entry.id,
    name: entry.name,
    kind: KIND[entry.art],
    channels: entry.kanaele.map((c) => ({
      kind: CHANNEL[c.art],
      status: STATUS[c.status],
      // "Planned" has no reading day, whatever the file says.
      ...(c.zuletzt && c.status !== "bald" ? { lastRead: c.zuletzt } : {}),
    })),
    ...(entry.webseiten.length ? { websites: entry.webseiten.map((w) => ({ url: w.url, title: w.titel })) } : {}),
  }));
}
