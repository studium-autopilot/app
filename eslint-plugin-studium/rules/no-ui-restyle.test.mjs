import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { describe, it } from "vitest";
import rule from "./no-ui-restyle.mjs";

const tester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
});

describe("studium/no-ui-restyle", () => {
  it("allows layout styles on owned UI components and rejects visual overrides or Txt fontWeight hacks", () => {
    tester.run("no-ui-restyle", rule, {
      valid: [
        `import { Button, Card, Txt } from "../../ui";
         const styles = StyleSheet.create({ fill: { flex: 1 }, btn: { minWidth: 240, marginTop: 8 } });
         const x = <Card style={styles.fill}><Button label="OK" onPress={() => {}} style={styles.btn} /><Txt weight="semibold">Hi</Txt></Card>;`,
        `import { Card } from "../../ui";
         const x = <Card compact><View /></Card>;`,
        `import { WeekBox } from "../../ui";
         const x = <WeekBox look={{}} style={{ borderRadius: 4, padding: 2 }} />;`,
      ],
      invalid: [
        {
          code: `import { Card } from "../../ui";
                 const styles = StyleSheet.create({ tight: { paddingVertical: 8 } });
                 const x = <Card style={styles.tight}><View /></Card>;`,
          errors: [{ message: /<Card> owns its look.*paddingVertical/ }],
        },
        {
          code: `import { Button } from "../../ui";
                 const x = <Button label="OK" onPress={() => {}} style={{ backgroundColor: colors.bad }} />;`,
          errors: [{ message: /<Button> owns its look.*backgroundColor/ }],
        },
        {
          code: `import { Txt } from "../../ui";
                 const styles = StyleSheet.create({ bold: { fontWeight: "600" } });
                 const x = <Txt variant="meta" style={styles.bold}>Hi</Txt>;`,
          errors: [{ message: /Txt's `weight` prop/ }],
        },
      ],
    });
  });
});
