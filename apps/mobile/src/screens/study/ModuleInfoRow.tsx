import { catalogModule, literatureOf, unitOf, type ModuleCode } from "@studium-autopilot/core";
import { router } from "expo-router";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { DenseRow, joinParts, moduleAmount, RowGroup } from "../../ui";
import { moduleFolderId } from "../documents/ModuleIlias";

/**
 * The module page's last row, "Modulinfo" (module page declutter, round 2; Philip, 30.11.: "Stuff that's Never needed needs to
 * be hidden in Info section or sth"): what it holds in its meta line ("6 ECTS · Kursseite · Literatur"), and a tap opens the
 * page with the handbook's facts, the status, the Kursseite, the literature and Alma (`ModuleInfoScreen`). As the area "Zum
 * Modul" these took a third of an iPad screen and two thirds of a phone's.
 */
export function ModuleInfoRow({ code }: { code: ModuleCode }) {
  const { study, documents, literature } = useSnapshotSelector(
    (s) => ({ study: s.study, documents: s.documents, literature: s.literature }),
    shallowEqual,
  );
  const module = catalogModule(study.catalog, code);
  if (!module) return null;
  const page = documents.coursePages.some((one) => one.folderId === moduleFolderId(code));
  const works = literatureOf(literature, code)?.works.length ?? 0;
  return (
    <RowGroup>
      <DenseRow
        inline
        lightTitle
        title="Modulinfo"
        meta={joinParts(
          moduleAmount(module.ects, unitOf(study.catalog)),
          page ? "Kursseite" : null,
          works ? "Literatur" : null,
        )}
        end={{ kind: "chevron" }}
        onPress={() => router.push({ pathname: "/studium/info/[code]", params: { code } })}
      />
    </RowGroup>
  );
}
