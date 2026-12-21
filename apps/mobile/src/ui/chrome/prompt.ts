import { Alert } from "react-native";
import type { ShowPrompt } from "./dialogModel";

export type { PromptButton } from "./dialogModel";

/**
 * iOS's own text prompt, with the arguments as given. The web harness gets its stand-in through the same call
 * (`web-shims/react-native`); Android draws its own (`prompt.android.ts`), where `Alert.prompt` does nothing.
 */
export const showPrompt: ShowPrompt = (title, message, buttons, type, defaultValue) =>
  Alert.prompt(title, message, buttons, type, defaultValue);
