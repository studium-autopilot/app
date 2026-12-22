import { router } from "expo-router";
import { Linking, Platform } from "react-native";
import { useActions } from "../../state/store";
import type { FileRow } from "../../state/documents";
import { desktopScreens } from "../../native/desktopPlatform";
import { eduVpnLink } from "../../runtime/eduVpn";
import { openDocument, shareDocuments } from "../../platform/openDocument";
import { useToast } from "../../ui";
import { preparedText } from "../settings/storageText";
import { downloadNotice } from "./downloadNotice";

/** Open, share and mark documents; a file that isn't on the device yet is downloaded first, one iOS moved to iCloud is fetched. */
export function useFileActions() {
  const actions = useActions();
  const toast = useToast();
  const ensure = async (file: FileRow): Promise<string | null> => {
    if (file.uri) return file.uri;
    if (file.state === "remote") {
      toast({ text: "Wird geladen …" });
      const notice = downloadNotice(await actions.documents.downloadDocument(file.id));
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
    }
    return null;
  };
  return {
    async open(file: FileRow) {
      const uri = await ensure(file);
      if (!uri) {
        if (file.state !== "remote") toast({ text: "Die Datei ist noch nicht auf diesem Gerät." });
        return;
      }
      const problem = preparedText(await actions.documents.prepareFile(file.id));
      if (problem) {
        toast({ text: problem });
        return;
      }
      const opened = await openDocument(uri);
      // Only the file the viewer shows counts as seen: one gone between prepareFile and the viewer, one nothing here shows, or a
      // second tap while another file's viewer comes up ("busy", nothing to say) stays new.
      if (opened === "missing") toast({ text: "Die Datei gibt es auf diesem Gerät nicht mehr." });
      if (opened === "unsupported") toast({ text: "Diese Datei lässt sich hier nicht öffnen." });
      if (opened === "opened" && (file.state === "new" || file.newVersion))
        await actions.documents.markDocumentsSeen([file.id]);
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
