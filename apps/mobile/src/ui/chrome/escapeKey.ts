import { createContext } from "react";

/**
 * Hears Esc on a keyboard connected to an iPhone, iPad or Android device, until the returned stop. The root layout passes it in
 * (the app's native part, which `ui` doesn't import); without it nobody hears one.
 */
export type ListenEscape = (onEscape: () => void) => () => void;

export const EscapeKeyContext = createContext<ListenEscape>(() => () => undefined);

export const EscapeKeyProvider = EscapeKeyContext.Provider;
