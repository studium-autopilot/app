import { createContext } from "react";

/**
 * Hears Esc on a keyboard connected to an iPhone, iPad or Android device, until the returned stop. The root layout passes it in
 * (the app's native part, which `ui` doesn't import); without it nobody hears one. A `field` being typed in takes Esc before
 * what lies around it, but unlike a panel it leaves the page its other keys (Ctrl + K).
 */
export type ListenEscape = (onEscape: () => void, field?: boolean) => () => void;

export const EscapeKeyContext = createContext<ListenEscape>(() => () => undefined);

export const EscapeKeyProvider = EscapeKeyContext.Provider;
