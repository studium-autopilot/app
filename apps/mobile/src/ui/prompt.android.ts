import { promptModel, type ShowPrompt } from "./dialogModel";
import { showDialog } from "./dialogQueue";

export type { PromptButton } from "./dialogModel";

/** The app's own dialog with a text field (`PromptView`): `Alert.prompt` does nothing on Android. */
export const showPrompt: ShowPrompt = (title, message, buttons, type, defaultValue) =>
  showDialog({ kind: "prompt", prompt: promptModel(title, message, buttons, type, defaultValue) });
