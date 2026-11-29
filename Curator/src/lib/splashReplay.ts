import type { SplashQuote } from "./splashQuotes";

export type SplashReplayOptions = {
  waitForStill?: boolean;
  quote?: SplashQuote;
};

type SplashReplayListener = (options?: SplashReplayOptions) => void;

const listeners = new Set<SplashReplayListener>();

export function requestSplashReplay(options: SplashReplayOptions = {}) {
  listeners.forEach((listener) => listener({ waitForStill: true, ...options }));
}
export function onSplashReplayRequest(listener: SplashReplayListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
