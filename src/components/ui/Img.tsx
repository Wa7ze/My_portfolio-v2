import type { ImgHTMLAttributes } from 'react';

/**
 * An image that never shows an empty frame: its frame carries a static wire-pattern skeleton
 * (`.skeleton`, global.css) until the picture has loaded, then the picture fades in (`.img-fade`).
 * AVIF through <picture> when there is one, WebP as the fallback. `avif` is a URL, or a srcset when
 * the image has one (`srcSet` + `sizes`; `sizes` applies to both). The loaded state is a DOM
 * attribute (no React re-render).
 */
export function Img({
  src,
  avif,
  sizes,
  alt = '',
  className = '',
  ...rest
}: { src: string; avif?: string | undefined } & Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'>) {
  const img = (
    <img
      ref={(el) => {
        if (el?.complete && el.naturalWidth > 0) el.dataset.loaded = '';
      }}
      src={src}
      sizes={sizes}
      alt={alt}
      onLoad={(e) => (e.currentTarget.dataset.loaded = '')}
      className={`img-fade ${className}`}
      {...rest}
    />
  );
  if (!avif) return img;
  return (
    <picture className="contents">
      <source type="image/avif" srcSet={avif} sizes={sizes} />
      {img}
    </picture>
  );
}
