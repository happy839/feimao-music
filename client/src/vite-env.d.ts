/// <reference types="vite/client" />

interface FeimaoDesktop {
  pickFolder: () => Promise<string | null>;
  setFullscreen?: (on: boolean) => Promise<boolean>;
  onFullscreen?: (cb: (full: boolean) => void) => () => void;
}

interface Window {
  feimaoDesktop?: FeimaoDesktop;
}
