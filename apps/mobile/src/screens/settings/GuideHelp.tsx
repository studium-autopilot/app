import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Button, Row, RowGroup, SPACE, Txt, useLayout } from "../../ui";
import type { AssistantGuide, GuideTrouble } from "./assistantGuideTypes";

/**
 * What can go wrong on a page of the setup guide, folded: one tap on what the student sees gives its answer, one open at a time.
 * Last the vendor's own guide, for when its menus moved.
 */
export function GuideHelp({
  troubles,
  help,
  actions = {},
}: {
  troubles: readonly GuideTrouble[];
  help: AssistantGuide["help"];
  /** What an answer's button does, by the trouble's `action`. */
  actions?: Partial<Record<NonNullable<GuideTrouble["action"]>, { label: string; run: () => void }>>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const { pad } = useLayout();
  if (troubles.length === 0 && !help) return null;
  return (
    <RowGroup label="Hilfe">
      {troubles.map(({ question, answer, action }) => {
        const button = action ? actions[action] : undefined;
        return (
          <View key={question}>
            <Row
              title={question}
              expanded={open === question}
              onPress={() => setOpen(open === question ? null : question)}
            />
            {open === question ? (
              <View style={[styles.answer, { paddingHorizontal: pad }]} accessibilityLiveRegion="polite">
                <Txt variant="body">{answer}</Txt>
                {button ? <Button label={button.label} small onPress={button.run} style={styles.button} /> : null}
              </View>
            ) : null}
          </View>
        );
      })}
      {help ? (
        <Row title={help.label} symbol={{ name: "safari" }} onPress={() => void Linking.openURL(help.url)} />
      ) : null}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  answer: { gap: SPACE.s, paddingBottom: SPACE.m },
  button: { alignSelf: "flex-start" },
});
