import { useGlobalSearchParams, usePathname } from "expo-router";
import { useCallback, useState } from "react";
import { openAgain, openPage } from "../../runtime/navigation";

/** Opens a page of ≡, by its row or the Windows app's keys. The one that is open goes to its top: `tops` counts for it (`PageTopProvider`). */
export function useOpenFromMenu(): { tops: number; open: (href: string) => void } {
  const path = usePathname();
  const fromLink = useGlobalSearchParams<{ von?: string }>().von === "link";
  const [tops, setTops] = useState(0);
  const open = useCallback(
    (href: string) => {
      if (href !== path) return openPage(href);
      setTops((n) => n + 1);
      openAgain(href, fromLink);
    },
    [path, fromLink],
  );
  return { tops, open };
}
