import { useEffect, useState, type ImgHTMLAttributes } from 'react';

const FALLBACK = '/icons/cover-fallback.png';

/** 封面图。没有图或加载失败时用金色标签上的飞猫，不用文字。 */
export function CoverImage({ src, ...rest }: ImgHTMLAttributes<HTMLImageElement> & { src: string }) {
  const [url, setUrl] = useState(src);
  useEffect(() => setUrl(src), [src]);
  return (
    <img
      {...rest}
      src={url}
      onError={() => {
        if (url !== FALLBACK) setUrl(FALLBACK);
      }}
    />
  );
}
