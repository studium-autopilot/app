import type { ComponentType } from "react";

export interface WidgetCanvasProps {
  name: string;
  family: string;
  scheme: "light" | "dark";
  /** The timeline entry's props the widget shows now. */
  props: unknown;
}

/**
 * Draws a widget from its own layout on web (`WidgetCanvas.web.tsx`, the web harness); in the simulator `modules/widget-preview`
 * draws it with the extension's renderer, so there is nothing here.
 */
export const WidgetCanvas: ComponentType<WidgetCanvasProps> | null = null;
