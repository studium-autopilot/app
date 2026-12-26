import { useMemo, type ReactNode } from "react";
import { PageThemeProvider, useTheme } from "../../../ui";
import { coverTheme } from "./cover";

/** Everything under it on the slate page's colours. */
export function SlateTheme({ children }: { children: ReactNode }) {
  const own = useTheme();
  const theme = useMemo(() => coverTheme(own), [own]);
  return <PageThemeProvider value={theme}>{children}</PageThemeProvider>;
}
