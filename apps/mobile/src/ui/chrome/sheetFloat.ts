import { createContext, useContext, type ComponentType } from "react";

/**
 * What floats over every sheet, over its content, as the bar and the sync note float over the pages: the Windows app's sync note,
 * which the root layout passes in (the screens' part, which `ui` doesn't import); nothing on iOS, where a sheet can't refresh.
 */
const SheetFloatContext = createContext<ComponentType | null>(null);

export const SheetFloatProvider = SheetFloatContext.Provider;

/** The component to draw over a sheet, or null. */
export const useSheetFloat = (): ComponentType | null => useContext(SheetFloatContext);
