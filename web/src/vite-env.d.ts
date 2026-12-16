/// <reference types="vite/client" />
import type * as Leaflet from 'leaflet';

declare global {
  interface Window {
    L: typeof Leaflet;
  }

  interface ImportMetaEnv {
    /** Short commit sha injected by CI; absent for local builds. */
    readonly VITE_BUILD_ID?: string;
  }
}
