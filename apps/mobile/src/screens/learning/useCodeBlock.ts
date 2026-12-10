import type { ModuleCode } from "@studium-autopilot/core";
import { useModuleColour } from "../model/modules";

/** A dense row's code block for a module: its code in its colour. */
export function useCodeBlock(): (code: ModuleCode) => { code: string; color: string } {
  const colourOf = useModuleColour();
  return (code) => ({ code, color: colourOf(code) });
}
