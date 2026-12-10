/**
 * `system-dialogs`: iOS's action sheet and text prompt only through `apps/mobile/src/ui/actionSheet.ts` and `ui/prompt.ts`, which
 * have an Android file each that draws the app's own sheet and dialog. `ActionSheetIOS` throws on Android when a student taps
 * (react-native's `ActionSheetIOS.js`) and `Alert.prompt` silently does nothing there; five long-press menus and the deck's
 * rename used them directly (Android port review, finding P3).
 *
 * Rejected, in any file the config gives the rule (all but those two modules): importing `ActionSheetIOS` from
 * `react-native` (under any local name), `Alert.prompt` on the `Alert` imported from it (also renamed), `<ns>.ActionSheetIOS` and
 * `<ns>.Alert.prompt` on a namespace import, and destructuring either out of those.
 */

const FIX =
  "{{what}} breaks on Android ({{why}}): use showActionSheet from apps/mobile/src/ui/actionSheet.ts or showPrompt from apps/mobile/src/ui/prompt.ts, which take the same arguments and draw the app's own sheet and dialog on Android.";
const WHY = { ActionSheetIOS: "it throws when tapped", "Alert.prompt": "it does nothing there" };

const nameOf = (node) => (node?.type === "Identifier" ? node.name : node?.type === "Literal" && typeof node.value === "string" ? node.value : null);

export const systemDialogs = {
  meta: {
    type: "problem",
    docs: { description: "iOS's action sheet and prompt only through apps/mobile/src/ui/actionSheet.ts and ui/prompt.ts." },
    schema: [],
    messages: { system: FIX },
  },
  create(context) {
    const alerts = new Set();
    const namespaces = new Set();
    const report = (node, what) => context.report({ node, messageId: "system", data: { what, why: WHY[what] } });
    /** What `node` (an object a property is read from) is: "Alert", "namespace" or null. */
    const kindOf = (node) => {
      if (node.type === "Identifier") return alerts.has(node.name) ? "Alert" : namespaces.has(node.name) ? "namespace" : null;
      if (node.type === "MemberExpression" && node.object.type === "Identifier" && namespaces.has(node.object.name)) {
        return nameOf(node.property) === "Alert" ? "Alert" : null;
      }
      return null;
    };
    const check = (node, object, property) => {
      const kind = kindOf(object);
      if (kind === "Alert" && property === "prompt") report(node, "Alert.prompt");
      if (kind === "namespace" && property === "ActionSheetIOS") report(node, "ActionSheetIOS");
    };
    return {
      ImportDeclaration(node) {
        if (node.source.value !== "react-native" || node.importKind === "type") return;
        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportNamespaceSpecifier" || specifier.type === "ImportDefaultSpecifier") namespaces.add(specifier.local.name);
          if (specifier.type !== "ImportSpecifier" || specifier.importKind === "type") continue;
          const imported = nameOf(specifier.imported);
          if (imported === "ActionSheetIOS") report(specifier, "ActionSheetIOS");
          if (imported === "Alert") alerts.add(specifier.local.name);
        }
      },
      MemberExpression(node) {
        check(node, node.object, node.computed ? (node.property.type === "Literal" ? nameOf(node.property) : null) : nameOf(node.property));
      },
      VariableDeclarator(node) {
        if (node.id.type !== "ObjectPattern" || !node.init) return;
        for (const property of node.id.properties) {
          if (property.type === "Property") check(property, node.init, nameOf(property.key));
        }
      },
    };
  },
};
