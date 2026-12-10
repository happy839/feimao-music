import { Capacitor, registerPlugin } from '@capacitor/core';

interface ImmersivePlugin {
  setEnabled(options: { on: boolean }): Promise<void>;
  addListener(event: 'back', handler: () => void): Promise<{ remove: () => void }>;
}

const Immersive = registerPlugin<ImmersivePlugin>('Immersive');

export async function setSystemImmersive(on: boolean): Promise<void> {
  if (window.feimaoDesktop?.setFullscreen) {
    await window.feimaoDesktop.setFullscreen(on);
    return;
  }
  if (Capacitor.isNativePlatform()) {
    await Immersive.setEnabled({ on }).catch(() => undefined);
    return;
  }
  if (on) {
    await document.documentElement.requestFullscreen?.().catch(() => undefined);
  } else if (document.fullscreenElement) {
    await document.exitFullscreen?.().catch(() => undefined);
  }
}

export function watchSystemExit(onExit: () => void): () => void {
  const onChange = () => {
    if (!document.fullscreenElement) onExit();
  };
  document.addEventListener('fullscreenchange', onChange);
  const offDesktop = window.feimaoDesktop?.onFullscreen?.((full) => {
    if (!full) onExit();
  });
  let removeBack: () => void = () => undefined;
  if (Capacitor.isNativePlatform()) {
    void Immersive.addListener('back', onExit).then((handle) => {
      removeBack = () => handle.remove();
    }).catch(() => undefined);
  }
  return () => {
    document.removeEventListener('fullscreenchange', onChange);
    offDesktop?.();
    removeBack();
  };
}
