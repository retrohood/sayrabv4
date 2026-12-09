import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { studioVersionPath } from '../utils/brandWorkspaceRoutes.mjs';
import { CatalogImage } from './CatalogMedia';

export default function SavedStudioDesigns({ choose, disabled }) {
  const [records, setRecords] = useState(null);
  const [failure, setFailure] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api.get('/mockup-studio/revisions', { signal: controller.signal, timeout: 10_000 })
      .then(({ data }) => {
        if (!Array.isArray(data)) throw new Error('Invalid saved design response');
        setRecords(data);
      })
      .catch(() => { if (!controller.signal.aborted) setFailure('Saved designs could not be loaded.'); });
    return () => controller.abort();
  }, []);

  const newest = new Map();
  for (const item of records || []) newest.set(item.projectId, item);
  const visible = choose ? (records || []).filter(({ mode }) => mode === 'mockup') : [...newest.values()];
  if (!visible.length) return <p role="status" className="rounded-2xl border border-[#e5e9e3] bg-white p-5 text-sm text-[#64748b]">
    {failure || (records ? 'Save a version in Design Studio to see it here.' : 'Loading saved designs…')}
  </p>;
  return <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
    {[...visible].reverse().map((item) => {
      const className = 'overflow-hidden rounded-2xl border border-[#e5e9e3] bg-white text-left hover:border-[#89ca2e] disabled:opacity-60';
      const tile = <>
        <CatalogImage src={item.thumbnail} alt="" className="aspect-[4/3] w-full bg-[#f2f6ef] object-contain" loading="lazy" />
        <div className="p-3"><p className="truncate text-sm font-bold">{item.title}</p>
          <p className="text-xs capitalize text-[#64748b]">{choose ? new Date(item.time).toLocaleString() : item.mode}</p></div>
      </>;
      return choose ? <button type="button" className={className} key={item.revisionId} disabled={disabled} onClick={() => choose(item)}>{tile}</button>
        : <Link className={className} key={item.projectId} to={studioVersionPath(item)}>{tile}</Link>;
    })}
  </div>;
}
