import type { OwnFileRow } from "../../state/documents";
import { useActions } from "../../state/store";
import { openDocument, shareDocuments } from "../../platform/openDocument";
import { useToast } from "../../ui";
import { preparedText } from "../settings/storageText";

/**
 * Open and share the student's own files ("Eigene Dateien"); one iOS moved to iCloud is fetched first. A file that doesn't open
 * says why, as the Unterlagen do (`useFileActions`); a tap while another file's viewer comes up ("busy") says nothing.
 */
export function useOwnFileActions() {
  const actions = useActions();
  const toast = useToast();
  const ready = async (file: OwnFileRow): Promise<boolean> => {
    const problem = preparedText(await actions.documents.prepareOwnFile(file.path));
    if (problem) toast({ text: problem });
    return problem === null;
  };
  return {
    async open(file: OwnFileRow) {
      if (!(await ready(file))) return;
      const opened = await openDocument(file.uri);
      if (opened === "missing") toast({ text: "Die Datei gibt es auf diesem Gerät nicht mehr." });
      if (opened === "unsupported") toast({ text: "Diese Datei lässt sich hier nicht öffnen." });
    },
    async share(file: OwnFileRow) {
      if (await ready(file)) await shareDocuments([file.uri]);
    },
  };
}
