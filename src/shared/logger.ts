declare const __DEV__: boolean | undefined;

const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';

export const logger = {
  info(message: string, context?: unknown): void {
    if (!isDev) return;
    if (context !== undefined) {
      console.info(`[Nuvora] ${message}`, context);
    } else {
      console.info(`[Nuvora] ${message}`);
    }
  },
  warn(message: string, context?: unknown): void {
    if (!isDev) return;
    if (context !== undefined) {
      console.warn(`[Nuvora] ${message}`, context);
    } else {
      console.warn(`[Nuvora] ${message}`);
    }
  },
  error(message: string, error?: unknown): void {
    if (!isDev) return;
    if (error !== undefined) {
      console.error(`[Nuvora] ${message}`, error);
    } else {
      console.error(`[Nuvora] ${message}`);
    }
  },
};
