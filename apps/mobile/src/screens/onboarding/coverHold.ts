/** Runs `then` when two frames in a row have been drawn; returns how to call it off. */
export function afterFrames(then: () => void): () => void {
  let id = requestAnimationFrame(() => {
    id = requestAnimationFrame(then);
  });
  return () => cancelAnimationFrame(id);
}

type AppInfo = {
  currentState: string | null | undefined;
  addEventListener(event: "change", heard: (state: string) => void): { remove(): void };
};

/**
 * Runs `then` once the page has stood for `ms` with the app in front, counted from the first frame that shows it. Something
 * that takes the front from the app (a call, the app switcher) starts the time anew on the return, as nobody read the page behind
 * it. iOS doesn't report its "Passwort sichern?" so: behind that sheet the time runs on. Returns how to call it off.
 */
export function holdInFront(app: AppInfo, ms: number, then: () => void): () => void {
  let stop: (() => void) | null = null;
  const start = () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frames = afterFrames(() => {
      timer = setTimeout(then, ms);
    });
    stop = () => {
      frames();
      clearTimeout(timer);
    };
  };
  const follow = (state: string | null | undefined) => {
    const away = state === "inactive" || state === "background";
    if (away) {
      stop?.();
      stop = null;
    } else if (stop === null) start();
  };
  const changed = app.addEventListener("change", follow);
  follow(app.currentState);
  return () => {
    changed.remove();
    stop?.();
  };
}
