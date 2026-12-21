import { router } from "expo-router";
import { useMemo, useState } from "react";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { loginLock } from "../../runtime/loginLock";
import { count, EmptyState, RowGroup, Screen, SearchField, Section } from "../../ui";
import { SearchResults } from "../documents/SearchResults";
import { useDocumentSearch } from "../documents/useDocumentSearch";
import { useNow } from "../model/useNow";
import { ModuleRow } from "./ModuleRow";
import { searchModules, timelineOf } from "./studyModel";

/**
 * Studium's search, a page of its own (Philip, 12.11.: "Suche muss woanders hin"): the magnifier in Studium's head opens it with
 * the field focused, so it is one tap and typing. It finds every catalog module whose code or name holds the words, also those
 * outside the plan, and with the Uni-Login the documents (`SearchResults`: hits, correction line). A module opens its page. The
 * head with the field stays put and only the results scroll, so the field is never moved under the status bar.
 */
export function StudySearchScreen() {
  const { study, uniLogin } = useSnapshotSelector(
    (s) => ({ study: s.study, uniLogin: s.connections.uniLogin }),
    shallowEqual,
  );
  const { today } = useNow();
  const [query, setQuery] = useState("");
  const timeline = useMemo(() => timelineOf(study, today), [study, today]);
  const found = useMemo(() => searchModules(study, timeline, query), [study, timeline, query]);
  const withDocuments = loginLock(uniLogin) !== "none";
  const search = useDocumentSearch(withDocuments ? query : "");
  const open = (code: string) => router.push({ pathname: "/studium/[code]", params: { code } });
  const searching = query.trim() !== "";

  return (
    <Screen
      keyboard
      pinned
      head={{
        title: "Suche",
        back: true,
        below: (
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder={withDocuments ? "Module und Unterlagen suchen" : "Module suchen"}
            autoFocus
          />
        ),
      }}
    >
      {searching ? (
        <Section sections>
          {found.length ? (
            <RowGroup label={count(found.length, "Modul", "Module")}>
              {found.map((item) => (
                <ModuleRow key={item.module.code} item={item} onPress={() => open(item.module.code)} />
              ))}
            </RowGroup>
          ) : withDocuments ? null : (
            <EmptyState text="Kein Modul gefunden." />
          )}
          {withDocuments ? <SearchResults search={search} withModules={found.length > 0} /> : null}
        </Section>
      ) : null}
    </Screen>
  );
}
