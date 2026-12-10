import { useEffect, useState } from 'react';
import { FALLBACK_COVER, resolveCover, type CoverRequest } from './resolve';

export function useCoverArt(request: CoverRequest | null): { url: string; fallback: boolean } {
  const [art, setArt] = useState({ url: FALLBACK_COVER, fallback: true });
  const source = request?.source ?? '';
  const trackId = request?.trackId ?? '';
  const title = request?.title ?? '';
  const artist = request?.artist ?? '';
  useEffect(() => {
    if (!source || !trackId) {
      setArt({ url: FALLBACK_COVER, fallback: true });
      return;
    }
    let stop = false;
    void resolveCover({ source, trackId, title, artist }).then((next) => {
      if (!stop) setArt(next);
    });
    return () => {
      stop = true;
    };
  }, [source, trackId, title, artist]);
  useEffect(() => {
    const onSetting = () => {
      if (!source || !trackId) return;
      void resolveCover({ source, trackId, title, artist }).then(setArt);
    };
    window.addEventListener('feimao-cover-setting', onSetting);
    return () => window.removeEventListener('feimao-cover-setting', onSetting);
  }, [source, trackId, title, artist]);
  return art;
}

export function publishMediaSession(title: string, artist: string, album: string, url: string, fallback: boolean, playing: boolean): void {
  const session = navigator.mediaSession;
  if (!session) return;
  const artwork = fallback ? [] : [{ src: new URL(url, window.location.href).href, sizes: '600x600' }];
  session.metadata = new MediaMetadata({ title, artist, album, artwork });
  session.playbackState = playing ? 'playing' : 'paused';
}
