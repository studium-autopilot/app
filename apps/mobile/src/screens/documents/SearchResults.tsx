import { Text } from "react-native";
import type { DocumentSearch } from "../../state/documents";
import { useSnapshot } from "../../state/store";
import { EmptyState } from "../../ui/EmptyState";
import { RowGroup } from "../../ui/RowGroup";
import { Section } from "../../ui/Screen";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";
import { moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { FileRowView } from "./FileRowView";
import { searchNotice, type SearchState } from "./searchOutcome";
import { correctedText, focusSnippet, foundWords, hitPages, hitsLabel, incompleteText, snippetParts, unindexedText } from "./searchText";
import { useFileActions } from "./useFileActions";
import { joinParts } from "../../ui/format";

type Snippet = Extract<DocumentSearch, { kind: "ok" }>["hits"][number]["pages"][number]["snippet"];

/**
 * The documents found by Studium's search, under the modules it found: the hits as file rows, with the pages found and the first
 * snippet. "Nothing found" is an empty state as on every search; with modules above (`withModules`) "too short" is a quiet line about
 * the documents, not the page's empty state.
 */
export function SearchResults({ search, withModules = false }: { search: SearchState | null; withModules?: boolean }) {
  const { documents, study } = useSnapshot();
  const { today } = useNow();
  const files = useFileActions();
  // The first result is still on its way.
  if (!search) return null;
  if (search.kind !== "ok") {
    const notice = searchNotice(search, withModules);
    return notice.quiet ? <Quiet text={notice.text} /> : <EmptyState text={notice.text} />;
  }
  const notes = [correctedText(search.corrected, search.typed, foundWords(search.hits)), incompleteText(search.complete), unindexedText(search.unindexed)].filter((note) => note !== null);
  return (
    <Section gap={SPACE.l}>
      {notes.map((note) => (
        <Txt key={note} variant="meta" tone="muted">
          {note}
        </Txt>
      ))}
      {search.hits.length ? (
        <RowGroup label={joinParts("Unterlagen", hitsLabel(search.hits.length, search.more, search.complete))}>
          {search.hits.map((hit) => {
            // The hit was found before a download may have finished; the snapshot knows the file's state now.
            const file = documents.file(hit.file.id) ?? hit.file;
            const snippet = hit.pages[0]?.snippet;
            return (
              <FileRowView
                key={file.id}
                file={file}
                today={today}
                selecting={false}
                selected={false}
                found={{
                  module: file.moduleCode ? moduleLabel(study.catalog, file.moduleCode) : null,
                  pages: hitPages(hit.pages, hit.pageCount),
                  snippet: snippet ? <SnippetText snippet={snippet} /> : null,
                }}
                onOpen={(f) => void files.open(f)}
                onToggle={() => undefined}
                onShare={(f) => void files.share([f])}
                onSeen={(f) => void files.seen([f])}
              />
            );
          })}
        </RowGroup>
      ) : withModules ? (
        <EmptyState text="Keine Unterlage gefunden." />
      ) : (
        <EmptyState text="Nichts gefunden." />
      )}
    </Section>
  );
}

function Quiet({ text }: { text: string }) {
  return (
    <Txt variant="meta" tone="muted">
      {text}
    </Txt>
  );
}

/** The text around the match (`focusSnippet`), the found words in the text colour and semibold, uncut. */
function SnippetText({ snippet }: { snippet: Snippet }) {
  const { colors } = useTheme();
  return (
    <Txt variant="small" tone="muted">
      {snippetParts(focusSnippet(snippet)).map((part, index) =>
        part.mark ? (
          <Text key={index} style={{ fontWeight: "600", color: colors.text }}>
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </Txt>
  );
}
