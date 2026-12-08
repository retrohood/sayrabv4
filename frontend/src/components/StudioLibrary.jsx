import { CatalogImage, CatalogStatus } from './CatalogMedia';
import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Search, Upload } from 'lucide-react';
import { libraryCategories } from '../utils/mockupCatalog.mjs';

const personalCategories = ['base', 'fabric', 'graphic', 'avatar'];
const catalogCategories = ['base', 'fit', 'construction', 'trim', 'fabric'];

export function StudioAssetImage({ asset, thumbnail, className = '' }) {
  const [failed, setFailed] = useState(false);
  const Icon = libraryCategories.find(({ key }) => key === asset.role)?.icon || ImageIcon;
  if (asset.image && !failed) return <CatalogImage src={asset.image} thumbnail={thumbnail} alt="" draggable={false} loading="lazy" decoding="async" className={className} onError={() => setFailed(true)} />;
  return <div aria-hidden="true" className={`grid place-items-center bg-[#edf3e9] text-[#477747] ${className}`}><Icon size={30} strokeWidth={1.45} /></div>;
}

export function StudioAssetDetails({ asset }) {
  const metadata = (asset.specification || []).filter(({ label, value }) => value && value !== 'N/A' && !['NAME', 'TYPE', 'REFERENCE ID', 'CATEGORY', 'DESCRIPTION'].includes(label.toUpperCase())).slice(0, 10);
  return <div className="space-y-3">
    {asset.image && <StudioAssetImage key={asset.image} asset={asset} className="max-h-52 w-full rounded-xl bg-[#f4f7f3] object-contain" />}
    <p className="text-xs font-bold text-[#367c35]">{asset.id} · {asset.category}</p>
    {asset.description && asset.description !== 'N/A' && <p className="text-sm leading-6 text-[#475569]">{asset.description}</p>}
    {metadata.length > 0 && <dl className="grid grid-cols-2 gap-2 rounded-xl bg-[#f4f7f3] p-3 text-xs">{metadata.map(({ label, value }) => <div key={label}><dt className="font-bold text-[#475569]">{label}</dt><dd className="mt-0.5 text-[#172033]">{value}</dd></div>)}</dl>}
    {asset.role === 'fit' && !asset.measurementCards?.length && <p className="text-xs text-[#64748b]">This template has a fit reference. A size chart is not available.</p>}
    {(asset.measurementCards || []).map((card, index) => card.sizes?.length > 0 && card.rows?.length > 0 && <div key={`${card.name}:${index}`} className="overflow-x-auto rounded-xl border border-[#e5e9e3]">
      <table className="w-full text-left text-xs tabular-nums">
        <caption className="px-3 pt-2 text-left font-bold text-[#367c35]">{card.name} · {asset.unit || 'cm'}</caption>
        <thead><tr><th scope="col" className="px-3 py-2">Measurement</th>{card.sizes.map((size) => <th key={size} scope="col" className="px-2 py-2">{size}</th>)}</tr></thead>
        <tbody>{card.rows.map(({ code, label, values }) => <tr className="border-t border-[#e5e9e3]" key={`${code}:${label}`}><th scope="row" className="px-3 py-2 font-medium text-[#475569]">{label}</th>{card.sizes.map((size, index) => <td key={size} className="px-2 py-2">{values?.[index] ?? '—'}</td>)}</tr>)}</tbody>
      </table>
    </div>)}
  </div>;
}

function AssetCard({ asset, selected, onSelect }) {
  return <button type="button" draggable title={asset.name} aria-label={`${asset.name}${asset.catalog && asset.role !== 'base' ? `, ${asset.id}` : ''}`} onClick={() => onSelect(asset)}
    onDragStart={(event) => { event.dataTransfer.setData('application/x-sayrab-asset', asset.id); event.dataTransfer.effectAllowed = 'copy'; }}
    className={`group min-w-0 overflow-hidden rounded-xl border bg-white text-left transition hover:border-[#76a16e] hover:shadow-sm focus-visible:outline-2 focus-visible:outline-[#367c35] ${selected ? 'border-[#367c35]' : 'border-[#e1e8de]'}`}>
    <div className="relative grid aspect-[4/3] place-items-center overflow-hidden border-b border-[#ecf0e9] bg-[#f2f6ef]">
      <StudioAssetImage key={asset.image} asset={asset} thumbnail className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03] ${asset.role === 'base' || asset.role === 'fit' ? '!object-contain p-1.5' : ''}`} />
      {selected && <span className="absolute right-1.5 top-1.5 rounded-md bg-[#367c35] px-1.5 py-0.5 text-[9px] font-black text-white">Added</span>}
    </div>
    <span className="block px-2.5 py-2">
      <span className="line-clamp-2 text-xs font-bold leading-4 text-[#172033]">{asset.name}</span>
      <span className="mt-0.5 block truncate text-[10px] text-[#53675b]">{asset.category || asset.origin || 'My assets'}</span>
    </span>
  </button>;
}

export default function StudioLibrary({ category, assets, catalogStatus, selected, onSelect, onUpload }) {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('all');
  const [visible, setVisible] = useState(24);
  const scrollArea = useRef(null);
  const active = libraryCategories.find(({ key }) => key === category) || libraryCategories[0];
  const personal = personalCategories.includes(category);
  const waitingForCatalog = catalogCategories.includes(category) && source !== 'personal' && catalogStatus !== 'ready';
  const needle = query.trim().toLowerCase();
  const cards = assets.filter((asset) => asset.role === category
    && (source === 'all' || (source === 'catalog') === Boolean(asset.catalog))
    && (!needle || [asset.name, asset.category, asset.id, asset.composition].filter(Boolean).join(' ').toLowerCase().includes(needle)));

  useEffect(() => { scrollArea.current?.scrollTo({ top: 0 }); }, [query, source]);

  return <div className="min-w-0">
    <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-3 sm:px-4">
      <h3 className="flex items-center gap-2 text-sm font-black text-[#10182b]">{active.label}<span className="rounded-full bg-[#edf4e9] px-1.5 py-0.5 text-[10px] tabular-nums text-[#367c35]">{cards.length}</span></h3>
      {personal && <button type="button" onClick={onUpload} className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce5d9] px-2.5 py-1.5 text-[11px] font-bold text-[#367c35] hover:bg-[#f1f7ee]"><Upload size={13} /> Upload</button>}
    </div>
    <div className="px-3 pb-2.5 sm:px-4">
      <label className="flex h-9 items-center gap-2 rounded-lg border border-[#dce5d9] bg-white px-2.5 text-[#64748b] focus-within:border-[#367c35]">
        <Search size={15} aria-hidden="true" className="shrink-0" /><input type="search" aria-label={`Search ${active.label.toLowerCase()}`} placeholder={`Search ${active.label.toLowerCase()}…`} value={query} maxLength={150} onChange={(event) => { setQuery(event.target.value); setVisible(24); }} className="min-w-0 flex-1 bg-transparent text-xs text-[#172033] outline-none" />
      </label>
      {personal && <div aria-label="Asset source" className="mt-2.5 flex flex-wrap gap-1">{[['all', 'All'], ['catalog', 'Catalog'], ['personal', 'My assets']].map(([key, title]) => <button type="button" aria-pressed={source === key} key={key} onClick={() => { setSource(key); setVisible(24); }} className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold ${source === key ? 'bg-[#e8f2e5] text-[#285f31]' : 'text-[#53675b] hover:bg-[#f4f7f2]'}`}>{title}</button>)}</div>}
    </div>
    <div ref={scrollArea} className="max-h-[min(490px,54svh)] overflow-y-auto overscroll-contain px-3 pb-3 sm:px-4" aria-label={`${active.label} results`}>
      {waitingForCatalog && <CatalogStatus status={catalogStatus} />}
      {cards.length ? <div className="grid grid-cols-2 gap-2">{cards.slice(0, visible).map((asset) => <AssetCard key={asset.id} asset={asset} selected={selected.includes(asset.id)} onSelect={onSelect} />)}</div>
        : !waitingForCatalog && <p className="rounded-xl border border-dashed border-[#dce5d9] bg-[#f7f9f5] p-4 text-xs leading-5 text-[#53675b]">{needle ? 'No assets match this search.' : `There are no ${active.label.toLowerCase()} in this collection yet.`}</p>}
      {cards.length > visible && <button type="button" className="mt-3 w-full rounded-lg border border-[#dce5d9] px-3 py-2 text-xs font-bold text-[#367c35] hover:bg-[#f1f7ee]" onClick={() => setVisible((current) => current + 24)}>Show more {active.label.toLowerCase()}</button>}
    </div>
  </div>;
}
