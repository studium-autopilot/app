import { useLocalSearchParams } from "expo-router";

/** The parameter a link inside another page opens a page of ≡ with. */
export const FROM_LINK = "von";

/**
 * Whether a link inside another page opened this one (Prüfungen at an exam, from Heute). Its head then has the way back, and a
 * page that starts further down than its top keeps the head in sight; opened from ≡, a page has none.
 */
export function useOpenedOver(): boolean {
  return useLocalSearchParams<{ von?: string }>()[FROM_LINK] === "link";
}
