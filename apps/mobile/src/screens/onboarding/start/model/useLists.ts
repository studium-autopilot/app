import { partSlot, type DegreeParts } from "@studium-autopilot/core";
import { useMemo, useState } from "react";
import { desktopScreens } from "../../../../native/desktopPlatform";
import { ALL_PROGRAMMES_SEARCH_PLACEHOLDER, PROGRAMME_SEARCH_PLACEHOLDER } from "../../../settings/programmeText";
import { offersSuggestions } from "../../../settings/suggestionText";
import type { Page } from "./flow";
import { degreeTabs, missingListing, PART_QUESTION, partListing, programmeListing } from "./listing";

const NOTHING = { items: [], picks: new Map(), note: null } as const;

/** What a list's page asks, what it lists now, and what is typed. */
export function useLists({ page, degree }: { page: Page; degree: DegreeParts | null }) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState(0);
  // Every list begins with an empty field.
  const [of, setOf] = useState(page);
  if (of !== page) {
    setOf(page);
    setQuery("");
  }
  const role = degree && partSlot(degree.frame)?.role;
  // The programmes stand ready before they are asked for: laying them out takes the ground a moment.
  const shown = page === "part" || page === "missing" ? page : "programme";
  const listing = useMemo(() => {
    if (shown === "missing") return missingListing({ query, sends: offersSuggestions(desktopScreens()) });
    if (shown === "part") return degree ? partListing({ degree, query }) : NOTHING;
    return programmeListing({ tab, query });
  }, [shown, degree, query, tab]);
  const head = {
    programme: { title: "Was studierst du?", placeholder: PROGRAMME_SEARCH_PLACEHOLDER },
    part: { title: role ? PART_QUESTION[role] : "", placeholder: "Fach suchen" },
    missing: { title: "Wie heißt er?", placeholder: ALL_PROGRAMMES_SEARCH_PLACEHOLDER },
  }[shown];
  return {
    ...{ head, listing, query, setQuery, tab, setTab },
    /** Names the list, and changes with everything that changes its rows. */
    key: [shown, degree?.parts[0], tab, query.trim()].join(" "),
    tabs: degreeTabs().map((one) => one.label),
    /** The whole list of one degree stands there, and the others can be had. */
    tabbed: shown === "programme" && query.trim() === "",
  };
}
