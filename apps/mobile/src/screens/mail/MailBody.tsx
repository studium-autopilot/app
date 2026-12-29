import type { MailBlock, MailSpan } from "@studium-autopilot/uni";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button, SPACE, Txt, useTheme } from "../../ui";
import { linkText, openMailLink, showMailLink } from "./mailLink";
import { bodyParts } from "./mailQuotes";

/**
 * A mail's text as the mail package reduced it (`MailBlock`): paragraphs, headings, list items, quotes and rules, with bold,
 * italic and links. Nothing of the mail's own markup gets here, so it can't run scripts, load images or track opening. A web
 * link opens in Safari; a mailto link opens a new mail in the app. Selectable, so a student can copy a code or an address. Older
 * mails the text quotes at length are folded (`mailQuotes.ts`).
 */
export function MailBody({ blocks }: { blocks: readonly MailBlock[] }) {
  if (!blocks.length) {
    return (
      <Txt tone="muted" style={styles.empty}>
        Diese Mail hat keinen Text.
      </Txt>
    );
  }
  return (
    <View style={styles.body}>
      {bodyParts(blocks).map((part, i) =>
        part.quoted ? <Quoted key={i} blocks={part.blocks} /> : <Blocks key={i} blocks={part.blocks} />,
      )}
    </View>
  );
}

function Quoted({ blocks }: { blocks: readonly MailBlock[] }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.body}>
      <Button
        label={open ? "Zitat ausblenden" : "Zitat anzeigen"}
        icon={open ? "chevron.up" : "chevron.down"}
        variant="quiet"
        small
        flush="leading"
        style={styles.fold}
        onPress={() => setOpen(!open)}
      />
      {open ? <Blocks blocks={blocks} /> : null}
    </View>
  );
}

function Blocks({ blocks }: { blocks: readonly MailBlock[] }) {
  const { colors } = useTheme();
  return (
    <>
      {blocks.map((block, i) => {
        if (block.kind === "rule") return <View key={i} style={[styles.rule, { backgroundColor: colors.border }]} />;
        const text = <Spans spans={block.spans} />;
        if (block.kind === "heading") {
          return (
            <Txt key={i} variant="rowTitle" selectable>
              {text}
            </Txt>
          );
        }
        if (block.kind === "item") {
          return (
            <View key={i} style={[styles.item, { paddingLeft: (block.depth - 1) * SPACE.l }]}>
              <Txt tone="muted" tabular style={styles.marker}>
                {block.ordinal === null ? "•" : `${block.ordinal}.`}
              </Txt>
              <Txt selectable style={styles.flex}>
                {text}
              </Txt>
            </View>
          );
        }
        if (block.kind === "quote") {
          return (
            <View
              key={i}
              style={[styles.quote, { borderLeftColor: colors.borderStrong, marginLeft: (block.depth - 1) * SPACE.m }]}
            >
              <Txt tone="muted" selectable>
                {text}
              </Txt>
            </View>
          );
        }
        return (
          <Txt key={i} selectable>
            {text}
          </Txt>
        );
      })}
    </>
  );
}

function Spans({ spans }: { spans: readonly MailSpan[] }) {
  const { colors } = useTheme();
  return (
    <>
      {spans.map((span, i) => {
        const style = [span.bold ? styles.bold : null, span.italic ? styles.italic : null];
        if (!span.href)
          return (
            <Text key={i} style={style}>
              {span.text}
            </Text>
          );
        const href = span.href;
        return (
          <Text
            key={i}
            style={[style, { color: colors.accentText, textDecorationLine: "underline" }]}
            onPress={() => openMailLink(href, linkText(spans, i))}
            onLongPress={() => showMailLink(href)}
            accessibilityRole="link"
          >
            {span.text}
          </Text>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: SPACE.m },
  empty: { paddingVertical: SPACE.m },
  fold: { alignSelf: "flex-start" },
  rule: { height: StyleSheet.hairlineWidth },
  item: { flexDirection: "row", gap: SPACE.s },
  marker: { minWidth: 18 },
  flex: { flex: 1 },
  quote: { borderLeftWidth: 3, paddingLeft: SPACE.m },
  bold: { fontWeight: "600" },
  italic: { fontStyle: "italic" },
});
