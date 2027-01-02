/**
 * JavaScript's timers while Android's background task runs. React Native fires them with the screen's frames, and with no screen on
 * there are none: each wait of the throttle, each request's time limit and the run's own budget would stand still, so the
 * refresh never got past its first wait and never ended. While a run holds them, a native timer
 * (`modules/background-time`) fires what is due, also what was set before the run. Outside a run nothing changes.
 */
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

export interface NightTimers {
  /** From now on timers fire without frames, until what it returns is called. */
  hold(): () => void;
}

type Timer = ReturnType<typeof setTimeout>;
export interface TimerScope {
  setTimeout(run: (...args: unknown[]) => void, ms?: number, ...args: unknown[]): Timer;
  clearTimeout(id: Timer | undefined): void;
}

/**
 * Takes over `scope`'s `setTimeout`, once, before anything sets a timer. `sleep` is the native wait, `now` a clock in milliseconds
 * that never goes back.
 */
export function nightTimers(scope: TimerScope, sleep: (ms: number) => Promise<void>, now: () => number): NightTimers {
  const { setTimeout: set, clearTimeout: clear } = scope;
  const waiting = new Map<Timer, { due: number; run(): void }>();
  let holders = 0;
  /** When the native timer rings next. */
  let rings = Infinity;
  const fire = (id: Timer) => {
    const timer = waiting.get(id);
    if (!timer) return;
    waiting.delete(id);
    clear(id);
    timer.run();
  };
  const arm = () => {
    if (holders === 0 || waiting.size === 0) return;
    const next = Math.min(...[...waiting.values()].map((timer) => timer.due));
    if (rings <= next) return;
    rings = next;
    void sleep(Math.max(0, next - now())).then(() => {
      // An earlier one was set meanwhile, and its ring looks after this one.
      if (rings !== next) return;
      rings = Infinity;
      if (holders === 0) return;
      const due = [...waiting].filter(([, timer]) => timer.due <= now()).sort(([, a], [, b]) => a.due - b.due);
      // Each on its own: one that throws holds back none of the others.
      for (const [id] of due) queueMicrotask(() => fire(id));
      queueMicrotask(arm);
    });
  };
  scope.setTimeout = (run, ms = 0, ...args) => {
    const id: Timer = set(() => fire(id), ms);
    waiting.set(id, { due: now() + ms, run: () => run(...args) });
    arm();
    return id;
  };
  scope.clearTimeout = (id) => {
    if (id !== undefined) waiting.delete(id);
    clear(id);
  };
  return {
    hold() {
      holders++;
      arm();
      let held = true;
      return () => {
        if (held) holders--;
        held = false;
      };
    },
  };
}

/** Null where timers run in the background as they are (iOS, the web), and in a binary without the module. */
export function nativeNightTimers(): NightTimers | null {
  const native =
    Platform.OS === "android"
      ? requireOptionalNativeModule<{ sleep(ms: number): Promise<void> }>("BackgroundTime")
      : null;
  return native
    ? nightTimers(
        globalThis as unknown as TimerScope,
        (ms) => native.sleep(ms),
        () => performance.now(),
      )
    : null;
}
