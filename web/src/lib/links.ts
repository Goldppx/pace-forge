/**
 * The only two outbound links the console exposes.
 *
 * Everything else stays inside the app, so keep these two in one place: the
 * Android shell's `shouldOverrideUrlLoading` hands any non-loopback navigation
 * to the system browser, and that is the only way these open on a phone.
 *
 * Never render them with `target="_blank"`: inside the WebView a `_blank`
 * navigation can leave the shell without a usable window, while a same-window
 * navigation is intercepted and opened in the system browser. On desktop the
 * same-window jump is acceptable; a new tab would be nicer, not required.
 */
export const AUTHOR_URL = 'https://github.com/IRmsk';
export const PROJECT_URL = 'https://github.com/IRmsk/pace-forge';
