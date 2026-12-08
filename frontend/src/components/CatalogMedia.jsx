import { useEffect, useState, useSyncExternalStore } from 'react';
import { loadCatalogMetadata } from '../utils/catalogMetadata';
import {
  catalogMediaSnapshot, downloadCatalogMedia, isCatalogSource, loadCatalogMedia, resolveCatalogMedia, subscribeToCatalogMedia,
} from '../utils/catalogMedia';

export function CatalogStatus({ status }) {
  if (status === 'ready') return null;
  return <p role="status" className="rounded-lg bg-[#f4f7f3] px-3 py-2 text-xs text-[#475569]">
    {status === 'unavailable' ? <>The catalog could not be loaded.{' '}
      <button type="button" onClick={loadCatalogMetadata} className="font-semibold text-[#367c35] underline">Retry</button>
    </> : 'Loading the catalog…'}
  </p>;
}

function useCatalogIndex(source) {
  const images = useSyncExternalStore(subscribeToCatalogMedia, catalogMediaSnapshot);
  useEffect(() => { if (isCatalogSource(source)) loadCatalogMedia(); }, [source]);
  return images;
}

export function CatalogImage({ src, alt, thumbnail = false, onError, ...props }) {
  const images = useCatalogIndex(src);
  const [failed, setFailed] = useState({ source: null, urls: [] });
  const preferred = resolveCatalogMedia(src, { thumbnail, images });
  const original = resolveCatalogMedia(src, { images });
  const failures = failed.source === src ? failed.urls : [];
  const resolved = isCatalogSource(src) && images === null ? undefined
    : [preferred, original, src].find((candidate) => candidate && !failures.includes(candidate));
  return <img {...props} src={resolved} alt={alt} onError={(event) => {
    if (resolved && resolved !== src) setFailed({ source: src, urls: [...failures, resolved] });
    else onError?.(event);
  }} />;
}

export function CatalogLink({ href, download, onClick, children, ...props }) {
  const images = useCatalogIndex(href);
  const resolved = resolveCatalogMedia(href, { images });
  return <a {...props} href={resolved} download={download} onClick={(event) => {
    onClick?.(event);
    if (!event.defaultPrevented && download !== undefined && download !== false && resolved !== href) {
      event.preventDefault();
      downloadCatalogMedia(href, download || href.split('/').at(-1));
    }
  }}>{children}</a>;
}
