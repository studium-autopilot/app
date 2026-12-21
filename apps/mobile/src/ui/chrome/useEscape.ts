/** Escape on a keyboard: only the web export and the Windows app have one (`useEscape.web.ts`); iOS and Android do nothing. */
export function useEscape(_onEscape: () => void, _enabled = true): void {}
