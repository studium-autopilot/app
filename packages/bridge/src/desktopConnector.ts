/** The Windows app only (docs/desktop.md): the connector's `AppHttp` over the bridge, whose main process takes a path, not an address. */
import type { AppHttp } from "@studium-autopilot/connector/client";
import { CONNECTOR_ORIGIN } from "./connector";
import type { DesktopConnector } from "./desktopBridge";

export const desktopConnectorHttp =
  (connector: DesktopConnector): AppHttp =>
  async ({ url, ...request }) =>
    url.startsWith(`${CONNECTOR_ORIGIN}/`)
      ? connector.send({ ...request, path: url.slice(CONNECTOR_ORIGIN.length) })
      : null;
