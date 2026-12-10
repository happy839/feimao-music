import type { ImgHTMLAttributes } from 'react';
import { useCoverArt } from '../covers/useCoverArt';

interface Props extends ImgHTMLAttributes<HTMLImageElement> {
  source: string;
  trackId: string;
  title: string;
  artist: string;
}

/** 列表和迷你条上的封面。没有图时用金色飞猫标签。 */
export function CoverImage({ source, trackId, title, artist, alt = '', ...rest }: Props) {
  const art = useCoverArt({ source, trackId, title, artist });
  return <img {...rest} src={art.url} alt={alt} />;
}
