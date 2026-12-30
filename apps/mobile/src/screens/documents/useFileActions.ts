import { router } from "expo-router";
import { Linking, Platform } from "react-native";
import { useActions, useSnapshotReader } from "../../state/store";
import type { FileRow } from "../../state/documents";
import { desktopScreens } from "../../native/desktopPlatform";
import { eduVpnLink } from "../../runtime/eduVpn";
import { openDocument, shareDocuments } from "../../platform/openDocument";
import { useToast } from "../../ui";
import { preparedText } from "../settings/storageText";
import { downloadNotice } from "./downloadNotice";
import { lastTap } from "./lastTap";

/** A file that is there sooner just opens, without a word about loading. */
const SAY_LOADING_AFTER_MS = 400;
const taps = lastTap(() => Date.now());

/** Open, share and mark documents; a file that isn't on the device yet is downloaded first, one iOS moved to iCloud is fetched. */
export function useFileActions() {
  const actions = useActions();
  const toast = useToast();
  const read = useSnapshotReader();

  /** The file on the device after its download, or null once the student knows why it isn't. */
  const load = async (file: FileRow): Promise<FileRow | null> => {
    const loading = setTimeout(() => toast({ text: "Wird geladen …" }), SAY_LOADING_AFTER_MS);
    const outcome = await actions.documents.downloadDocument(file.id).finally(() => clearTimeout(loading));
    const loaded = read().documents.file(file.id);
    if (outcome === "done" && loaded?.uri) return loaded;
    const notice = downloadNotice(outcome);
    const url = file.iliasUrl;
    const action =
      notice?.action === "login"
        ? { label: "Uni-Login eintragen", onPress: () => router.push("/uni-login") }
        : notice?.action === "eduvpn"
          ? {
              label: eduVpnLink(desktopScreens(), Platform.OS).label,
              onPress: () => void Linking.openURL(eduVpnLink(desktopScreens(), Platform.OS).url),
            }
          : notice?.action === "ilias" && url
            ? { label: "In ILIAS öffnen", onPress: () => void Linking.openURL(url) }
            : null;
    if (notice) toast({ text: notice.text, ...(action ? { action } : {}) });
    return null;
  };

  /** Opens a file on the device, or offers it when the student has gone on to something else by then. */
  const show = async (file: FileRow, uri: string) => {
    const problem = preparedText(await actions.documents.prepareFile(file.id));
    if (problem) {
      toast({ text: problem });
      return;
    }
    if (!taps.opens(file.id)) {
      toast({
        text: `„${file.title}“ ist geladen.`,
        action: { label: "Öffnen", onPress: () => void showTapped(file, uri) },
      });
      return;
    }
    const opened = await openDocument(uri);
    // Only the file the viewer shows counts as seen: one gone between prepareFile and the viewer, one nothing here shows, or a
    // second tap while another file's viewer comes up ("busy", nothing to say) stays new.
    if (opened === "missing") toast({ text: "Die Datei gibt es auf diesem Gerät nicht mehr." });
    if (opened === "unsupported") toast({ text: "Diese Datei lässt sich hier nicht öffnen." });
    if (opened === "opened" && (file.state === "new" || file.newVersion))
      await actions.documents.markDocumentsSeen([file.id]);
  };

  const showTapped = (file: FileRow, uri: string) => {
    taps.tapped(file.id);
    return show(file, uri);
  };

  return {
    async open(file: FileRow) {
      if (file.uri) return showTapped(file, file.uri);
      if (file.state !== "remote" && file.state !== "downloading") {
        toast({ text: "Die Datei ist noch nicht auf diesem Gerät." });
        return;
      }
      if (!taps.loads(file.id)) return;
      const loaded = await load(file).finally(() => taps.ended(file.id));
      if (loaded?.uri) return show(loaded, loaded.uri);
    },
    async share(files: readonly FileRow[]) {
      const local = files.filter((f) => f.uri !== null);
      if (!local.length) {
        toast({ text: "Diese Unterlagen sind noch nicht auf diesem Gerät." });
        return;
      }
      const prepared = await Promise.all(local.map((f) => actions.documents.prepareFile(f.id)));
      const uris = local.flatMap((f, index) => (prepared[index] === "ready" && f.uri ? [f.uri] : []));
      const problem = prepared.map(preparedText).find((text) => text !== null);
      if (problem) toast({ text: problem });
      if (uris.length) await shareDocuments(uris);
    },
    async seen(files: readonly FileRow[]) {
      await actions.documents.markDocumentsSeen(files.map((f) => f.id));
      toast({ text: files.length === 1 ? "Als gelesen markiert." : `${files.length} als gelesen markiert.` });
    },
  };
}
