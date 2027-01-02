/** In the Windows app the worker draws what comes before it shows the first picture (`stage/groundWorker.ts`), and the page waits for nothing. */
export const warmRest = (): Promise<void> => Promise.resolve();
