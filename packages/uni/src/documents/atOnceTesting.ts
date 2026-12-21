/**
 * Test support for sync runs whose pieces go at once (`syncStops.test.ts`, `syncBackoff.test.ts`): six files in one folder, fetched
 * four at a time on virtual time, each file request's latency and answer chosen by the order it starts in.
 */
import { THROTTLE } from "../config";
import type { FakeReply } from "../http/fakeTransport";
import { createHarness, oneCourse, pdf, serve, type PageItem } from "./testing";

export const SECOND = 1_000;
export const DAY = 24 * 3_600_000;

const files = (folder: number, count: number): PageItem[] =>
  Array.from({ length: count }, (_, index) => ({
    ref: String(folder * 100 + index),
    type: "file" as const,
    title: `Blatt ${folder}-${index}`,
  }));

/**
 * `answer` gets each file request's number in the order they start. `answered`: the numbers whose answer came; `refs`: each
 * number's document.
 */
export function filesAtOnce(
  answer: (index: number) => { latencyMs: number; reply: FakeReply | null },
  options: Omit<NonNullable<Parameters<typeof createHarness>[0]>, "network"> = {},
) {
  const h = createHarness({ ...options, network: THROTTLE.ilias });
  const items = files(20, 6);
  oneCourse(h, [{ ref: "20", type: "fold", title: "Vorlesung" }]);
  serve(h, "20", "fold", items);
  for (const item of items) h.ilias.files.set(item.ref, pdf(item.title));
  const sendsFile = (url: string) => /[?&]cmd=sendfile\b/.test(url);
  const numbers = new Map<object, number>();
  const refs = new Map<number, string>();
  h.ilias.latencyMs = (request) => {
    if (!sendsFile(request.url)) return SECOND;
    refs.set(numbers.size, /[?&]ref_id=(\d+)/.exec(request.url)?.[1] ?? "");
    numbers.set(request, numbers.size);
    return answer(numbers.size - 1).latencyMs;
  };
  const answered = new Set<number>();
  h.ilias.intercept = (request) => {
    const index = numbers.get(request);
    if (index === undefined) return null;
    answered.add(index);
    return answer(index).reply;
  };
  const fileRequests = () => h.requests.filter((request) => sendsFile(request.url)).length;
  return { h, answered, refs, fileRequests };
}
