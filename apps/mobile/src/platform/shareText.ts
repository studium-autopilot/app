import { Share } from "react-native";

/** A short text to the system's share sheet: what the student needs on their computer (AirDrop, a mail or note to themselves). */
export async function shareText(text: string): Promise<void> {
  try {
    await Share.share({ message: text });
  } catch {
    // Closed without a choice, or no share sheet: nothing to do.
  }
}
