/**
 * Build fingerprint baked into the bundle at compile time.
 *
 * The app version alone cannot tell two builds of the same release apart, and a
 * WebView happily keeps rendering a stale bundle while reporting the same
 * version. CI therefore passes the short commit sha as `VITE_BUILD_ID`; local
 * builds fall back to `dev`. Printing it on screen is the only way to prove
 * which bundle the phone is actually running.
 */
export const BUILD_ID: string = import.meta.env.VITE_BUILD_ID || 'dev';

/** Full label for the settings page, where there is room for words. */
export function buildLabel(version?: string): string {
  return `版本 ${version || '—'} · 构建 ${BUILD_ID}`;
}

/** Compact label for the sidebar footer, which is one line tall. */
export function buildLabelCompact(version?: string): string {
  return `v${version || '—'} · ${BUILD_ID}`;
}
