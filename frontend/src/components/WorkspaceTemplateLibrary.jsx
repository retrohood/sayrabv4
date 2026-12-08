import { useEffect, useRef } from 'react';
import { Box, ChevronDown, ChevronRight, Grid2X2, Layers, List, Package, Ruler, Scissors, Search, Tag, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { libraryGroups, libraryTypes, workspaceLibraryPath } from '../utils/workspaceLibrary.mjs';
import WorkspaceLibraryDetail from './WorkspaceLibraryDetail';
import { FitOutline } from './WorkspaceFitDiagram';

const icons = { Fits: Ruler, Fabrics: Layers, Trims: Scissors, Labels: Tag, Packaging: Package, Construction: Box };

function CatalogCard({ asset, href, list, preview, examples }) {
  const hasFitOutline = !asset.image && asset.measurementCards?.some(({ diagram }) => diagram === 'short-leggings');
  const sizes = [...new Set(asset.measurementCards?.flatMap((card) => card.sizes))];
  return (
    <Link to={href} className={`group/card flex min-w-0 overflow-hidden rounded-xl border border-[#e5e9e3] bg-white transition hover:border-[#85aa76] hover:shadow-sm focus-visible:outline-2 focus-visible:outline-[#367c35] ${list ? 'flex-row' : 'flex-col'}`}>
      <div className={`flex shrink-0 items-center justify-center overflow-hidden bg-[#f3f6ef] ${list ? 'h-20 w-24 border-r border-[#e5e9e3]' : 'aspect-[4/3] border-b border-[#e5e9e3]'} ${asset.type === 'Fabrics' ? '[&_img]:object-cover' : 'p-3'}`}>
        {hasFitOutline ? <FitOutline /> : preview}
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-between gap-2 p-3.5">
        <div className="min-w-0">
          <p className="break-words font-mono text-xs font-semibold text-[#367c35]">{asset.coverage === 'style' ? 'Catalog style' : asset.id}</p>
          <h3 className="mt-1.5 text-sm font-bold leading-5 text-[#172033]">{asset.name}</h3>
          {!!sizes.length && <p className="mt-1.5 text-xs text-[#64748b]">{sizes.join(' / ')}</p>}
          {asset.type === 'Fits' && asset.coverage !== 'detail' && <p className="mt-1.5 text-xs text-[#64748b]">Chart pending</p>}
          {asset.explicitUse && <p className="mt-1.5 text-xs font-medium text-[#367c35]">For {asset.explicitUse}</p>}
          {!!examples.length && <p className="mt-1.5 line-clamp-2 text-xs text-[#64748b]">Used in {examples.map(({ name }) => name).join(', ')}</p>}
        </div>
        <ChevronRight size={17} className="shrink-0 text-[#367c35]" aria-hidden="true" />
      </div>
    </Link>
  );
}

export default function WorkspaceTemplateLibrary({ assetId, catalog, sourceIndex, renderPreview, getReferences }) {
  const [params, setParams] = useSearchParams();
  const detailTop = useRef(null);
  const item = assetId ? catalog.get(assetId.toUpperCase()) : null;
  const requestedType = params.get('type');
  const type = libraryTypes.includes(requestedType) ? requestedType : item?.type || 'Fits';
  const query = params.get('q') || '';
  const list = params.get('view') === 'list';

  useEffect(() => {
    if (assetId) detailTop.current?.scrollIntoView({ block: 'start' });
  }, [assetId]);

  if (assetId) {
    const backParams = new URLSearchParams(params);
    if (type !== 'Fits') backParams.set('type', type);
    const queryString = backParams.toString();
    return <div ref={detailTop} className="scroll-mt-28">
      <WorkspaceLibraryDetail
        key={assetId}
        item={item}
        assetId={assetId}
        backTo={`${workspaceLibraryPath}${queryString ? `?${queryString}` : ''}`}
        preview={item?.image ? renderPreview(item) : null}
        relatedExamples={item ? getReferences(item) : []}
      />
    </div>;
  }

  const indexedGroups = sourceIndex.find((entry) => entry.name === type)?.groups;
  const groups = libraryGroups(catalog, type, query, indexedGroups);
  const counts = Object.fromEntries(libraryTypes.map((category) => [category, 0]));
  for (const asset of catalog.values()) {
    for (const category of new Set(asset.memberships.map((membership) => membership.type))) counts[category] += 1;
  }
  const resultCount = new Set(groups.flatMap(({ items }) => items.map(({ id }) => id))).size;
  const resultContext = params.toString() ? `?${params.toString()}` : '';

  function update(key, value, replace = false) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace });
  }

  return (
    <section className="space-y-5" aria-label="Materials library">
      <div>
        <h2 className="text-2xl font-black tracking-tight text-[#10182b] sm:text-3xl">Materials library</h2>
        <p className="mt-1.5 text-sm leading-6 text-[#64748b]">Browse fits, fabrics, trims, and construction references for your next tech pack.</p>
      </div>
      <div className="grid min-w-0 gap-4 md:grid-cols-[10rem_minmax(0,1fr)] xl:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label="Catalog categories" className="flex min-w-0 gap-1 self-start overflow-x-auto rounded-2xl border border-[#e5e9e3] bg-white p-2 md:sticky md:top-24 md:flex-col">
          {libraryTypes.map((category) => {
            const Icon = icons[category] || Package;
            return <button key={category} type="button" aria-current={type === category ? 'true' : undefined} onClick={() => update('type', category === 'Fits' ? '' : category)}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-2.5 text-left text-sm ${type === category ? 'bg-[#e7efe3] font-bold text-[#275a43]' : 'font-semibold text-[#53675b] hover:bg-[#f3f6ef]'}`}>
              <Icon size={17} aria-hidden="true" /><span>{category}</span><span className="ml-auto pl-1 text-xs tabular-nums">{counts[category]}</span>
            </button>;
          })}
        </nav>
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-xl font-bold text-[#10182b]">
              {type}<span className="rounded-full bg-[#e7efe3] px-2 py-1 text-xs text-[#275a43]">{counts[type]}</span>
            </h3>
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:flex-none">
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-[#dde4d9] bg-white px-2.5 py-2 text-[#64748b] focus-within:ring-2 focus-within:ring-[#85aa76]">
                <Search size={17} className="shrink-0" aria-hidden="true" />
                <input type="search" aria-label="Search catalog by name or reference ID" placeholder="Search name or reference ID" value={query} maxLength={160} onChange={(event) => update('q', event.target.value, true)}
                  className="min-w-0 flex-1 bg-transparent text-sm text-[#172033] outline-none sm:w-48 [&::-webkit-search-cancel-button]:hidden" />
                {query && <button type="button" aria-label="Clear catalog search" onClick={() => update('q', '', true)}><X size={16} /></button>}
              </div>
              <div className="flex shrink-0 rounded-lg border border-[#dde4d9] bg-white p-1" aria-label="Catalog layout">
                {[[false, Grid2X2, 'Grid'], [true, List, 'List']].map(([listView, Icon, label]) => (
                  <button key={label} type="button" aria-label={`${label} view`} aria-pressed={listView === list} onClick={() => update('view', listView ? 'list' : '')}
                    className={`grid h-8 w-8 place-items-center rounded-md ${listView === list ? 'bg-[#e7efe3] text-[#275a43]' : 'text-[#64748b] hover:bg-[#f3f6ef]'}`}><Icon size={18} /></button>
                ))}
              </div>
            </div>
          </div>
          {query && <p role="status" className="text-sm text-[#64748b]">{resultCount} {resultCount === 1 ? 'result' : 'results'}</p>}
          {!groups.length && <p className="rounded-2xl border border-[#e5e9e3] bg-white p-5 text-sm text-[#64748b]">{query ? 'No catalog records match this search.' : `No ${type.toLowerCase()} have been captured.`}</p>}
          {groups.map(({ name, sourceCount, items }, index) => (
            <details key={`${type}:${name}:${query}`} open={index === 0 || Boolean(query)} className="group/category overflow-hidden rounded-2xl border border-[#e5e9e3] bg-white">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3.5 font-bold text-[#172033] [&::-webkit-details-marker]:hidden">
                <span>{name}</span>
                <span className="rounded-full bg-[#edf1e9] px-2 py-1 text-xs font-semibold text-[#53675b]">{items.length}</span>
                <ChevronDown size={18} className="ml-auto shrink-0 text-[#64748b] group-open/category:rotate-180" aria-hidden="true" />
              </summary>
              {items.length ? <div className={`grid gap-3 px-3 pb-3 ${list ? 'grid-cols-1' : 'sm:grid-cols-2 xl:grid-cols-3'}`}>
                {items.map((asset) => <CatalogCard key={asset.id} asset={asset} href={`${workspaceLibraryPath}/${encodeURIComponent(asset.id)}${resultContext}`} list={list} preview={renderPreview(asset)} examples={getReferences(asset)} />)}
              </div> : <p className="px-4 pb-4 text-sm text-[#64748b]">{sourceCount} assets are listed in the source. Their individual records are pending capture.</p>}
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
