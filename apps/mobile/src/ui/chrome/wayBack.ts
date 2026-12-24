import { router } from "expo-router";
import { createContext, useContext } from "react";

const WayBackContext = createContext<() => void>(() => router.back());

/** The app shell's way back (`goBack`): it knows the page a screen without a history belongs to, which `ui/` doesn't. */
export const WayBackProvider = WayBackContext.Provider;

export function useWayBack(): () => void {
  return useContext(WayBackContext);
}
