/** The Studierendenwerk of the canteen worlds: closed from Saturday to Wednesday while the feed lists meals, or no opening hours. */
import { createMensaSource, type MensaSource } from "@studium-autopilot/connector";
import type { Clock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { createSession, type Transport } from "@studium-autopilot/uni";

function withoutHours(transport: Transport): Transport {
  return {
    ...transport,
    text: async (request) =>
      request.url.includes("/oeffnungszeiten/")
        ? { status: 503, url: request.url, headers: {}, body: "" }
        : transport.text(request),
  };
}

export function canteens(world: "canteenClosed" | "canteenHoursUnread", clock: Clock): MensaSource {
  const transport =
    world === "canteenClosed"
      ? createDemoTransport({ clock, mensa: "break" })
      : withoutHours(createDemoTransport({ clock }));
  const throttle = { acquire: async () => () => undefined };
  return createMensaSource({
    session: createSession({ service: "mensa", transport, throttle, userAgent: "eval" }),
    clock,
  });
}
