import { SPACE } from "../../ui";

/** The step's page as far as the keyboard moves it (a `ScrollView`'s instance). */
export interface KeyboardPage<Content> {
  getInnerViewRef(): Content | null;
  scrollTo(to: { y: number; animated: boolean }): void;
  scrollToEnd(options: { animated: boolean }): void;
}

/** A focused field as far as it is measured in the page. */
export interface MeasuredField<Content> {
  measureLayout(content: Content, onSuccess: (x: number, y: number) => void): void;
}

/**
 * The page once the keyboard is up: `field`, a search field, at the top of what is left with its hits under it; without one the
 * page's end, where a step's own fields stand right over the button.
 */
export function scrollForKeyboard<Content>(page: KeyboardPage<Content>, field: MeasuredField<Content> | null): void {
  const content = field && page.getInnerViewRef();
  if (!field || !content) return page.scrollToEnd({ animated: true });
  field.measureLayout(content, (_x, y) => page.scrollTo({ y: Math.max(0, y - SPACE.s), animated: true }));
}
