import { CatalogImage, CatalogLink } from './CatalogMedia';
import { useState } from 'react';
import { ChevronLeft, Download, FileText, Ruler } from 'lucide-react';
import { Link } from 'react-router-dom';
import { workspaceLibraryPath } from '../utils/workspaceLibrary.mjs';
import WorkspaceFitDiagram from './WorkspaceFitDiagram';

const panelClass = 'space-y-4 rounded-2xl border border-[#e5e9e3] bg-white p-4 sm:p-5';
const standardFields = ['TYPE', 'REFERENCE ID', 'NAME', 'CATEGORY', 'DESCRIPTION', 'PRODUCT CATEGORIES', 'APPLICATION'];

function downloadRecord(item) {
  const blob = new Blob([JSON.stringify(item, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${item.id}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SpecField({ label, value }) {
  return <div className="min-w-0">
    <dt className="text-sm font-medium text-[#64748b]">{label}</dt>
    <dd className="mt-1 whitespace-pre-line break-words text-sm font-semibold text-[#172033]">{value ?? 'Not captured'}</dd>
  </div>;
}

function MeasurementCard({ card, unit }) {
  const [active, setActive] = useState(null);
  const originals = card.images?.length ? card.images : card.image ? [{ src: card.image, alt: card.imageAlt }] : [];
  const hasDiagram = card.diagram === 'short-leggings';
  const showInteractiveDiagram = hasDiagram && (!originals.length || Boolean(active));
  return <div className="space-y-3">
    <div className="flex items-center justify-between gap-3">
      <h3 className="font-bold text-[#10182b]">{card.name}</h3>
      {unit && <span className="text-sm text-[#64748b]">Measurements in {unit}</span>}
    </div>
    {showInteractiveDiagram && <WorkspaceFitDiagram activeCode={active} />}
    {!showInteractiveDiagram && originals.map(({ src, alt }, index) => (
      <CatalogImage key={src} src={src} alt={alt || `${card.name} measurement diagram${originals.length > 1 ? ` ${index + 1}` : ''}`}
        loading="lazy" decoding="async" className="mx-auto max-h-[32rem] w-full object-contain" />
    ))}
    <div className="overflow-x-auto rounded-xl border border-[#e5e9e3]" role="region" aria-label={`${card.name} measurements`} tabIndex={0}>
      <table className="w-full min-w-[610px] border-collapse text-center text-sm tabular-nums text-[#172033]">
        <thead className="bg-[#f2f6ef]">
          <tr>
            <th scope="col" className="p-3 text-left">Measurement</th>
            {card.sizes.map((size) => <th key={size} scope="col" className={`p-3 ${size === card.baseSize ? 'bg-[#e8f1e3]' : ''}`}>
              {size}{size === card.baseSize && <span className="block text-xs font-medium text-[#367c35]">Base</span>}
            </th>)}
            <th scope="col" className="p-3">Grading</th>
          </tr>
        </thead>
        <tbody>
          {card.rows.map((row) => <tr key={row.code || row.label} className={`border-t border-[#e5e9e3] ${active && active === row.code ? 'bg-[#edf6e8]' : ''}`}>
            <th scope="row" className="whitespace-nowrap p-3 text-left font-semibold">
              {row.code && (hasDiagram ? <button type="button" aria-label={`Highlight ${row.label}`} aria-pressed={active === row.code} onClick={() => setActive(active === row.code ? null : row.code)}
                className="mr-2 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#edf6e8] font-bold text-[#367c35] aria-pressed:bg-[#367c35] aria-pressed:text-white">{row.code}</button>
                : <span className="mr-2 font-bold text-[#367c35]">{row.code}</span>)}
              {row.label}
            </th>
            {card.sizes.map((size, index) => <td className={`p-3 ${size === card.baseSize ? 'bg-[#e8f1e3]/60 font-semibold' : ''}`} key={size}>{row.values[index] ?? '—'}</td>)}
            <td className="p-3">{row.grading ?? '—'}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </div>;
}

export default function WorkspaceLibraryDetail({ item, assetId, backTo, preview, relatedExamples = [] }) {
  const back = <Link to={backTo} className="inline-flex items-center gap-2 text-sm font-bold text-[#367c35] hover:underline"><ChevronLeft size={17} /> Catalog options</Link>;
  if (!item) return <section className={panelClass}>{back}<h1 className="text-xl font-bold">Library asset unavailable</h1><p className="text-sm text-[#64748b]">No record was found for {assetId}.</p></section>;
  const application = item.explicitUse || item.specification?.find(({ label }) => label.toUpperCase() === 'APPLICATION')?.value;
  const isFabric = item.type === 'Fabrics';
  const isMaterialDetail = isFabric || item.type === 'Trims' || item.type === 'Construction';
  const sourceProductCategories = item.specification?.find(({ label }) => label.toUpperCase() === 'PRODUCT CATEGORIES')?.value;
  const productCategories = isMaterialDetail ? sourceProductCategories?.replace(/\n{2,}/g, '\n')
    : item.productCategories?.map(({ name, fit }) => fit ? `${name}: ${fit}` : name).join(', ');
  const otherFields = item.specification?.filter(({ label }) => {
    const key = label.toUpperCase();
    return !standardFields.includes(key) && (key !== 'COLOR OPTIONS' || !item.colorOptions?.length);
  });
  const { image: constructionDiagram, annotations = [] } = item.construction || {};

  return <div className="space-y-5">
    {back}
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="mb-1 text-sm font-semibold text-[#367c35]">{item.type} / {item.category}</p>
        <h1 className="text-2xl font-black tracking-tight text-[#10182b] sm:text-3xl">{item.name}</h1>
      </div>
      <button type="button" onClick={() => downloadRecord(item)} className="inline-flex items-center gap-2 rounded-xl border border-[#d7e4d1] bg-white px-4 py-2.5 text-sm font-bold text-[#367c35] hover:bg-[#edf6e8]">
        <Download size={16} /> Download record
      </button>
    </div>
    {item.coverage === 'style' && <p className="rounded-xl border border-[#ebdfc8] bg-[#fbf6ed] px-4 py-3 text-sm text-[#75532d]">Catalog style. Its size chart is pending a verified fit match.</p>}
    {item.coverage === 'card' && <p className="rounded-xl border border-[#ebdfc8] bg-[#fbf6ed] px-4 py-3 text-sm text-[#75532d]">Catalog entry available. Additional source details are pending capture.</p>}
    <div className={`grid gap-4 ${preview ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]' : ''}`}>
      {preview && <div className="flex h-64 items-center justify-center rounded-2xl border border-[#e5e9e3] bg-white p-4">{preview}</div>}
      <section className={panelClass}>
        <h2 className="text-lg font-bold text-[#10182b]">Specification</h2>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
          <SpecField label="Type" value={item.type} />
          <SpecField label="Reference ID" value={item.coverage === 'style' ? 'Awaiting fit match' : item.id} />
          <SpecField label="Category" value={item.category} />
          <SpecField label="Name" value={item.name} />
          <SpecField label="Description" value={item.description ?? (item.coverage === 'detail' ? 'N/A' : null)} />
          {application && <SpecField label="Application" value={application} />}
          {otherFields?.map(({ label, value }) => <SpecField key={label} label={label} value={value} />)}
          {!!item.colorOptions?.length && <div className="col-span-full">
            <dt className="text-sm font-medium text-[#64748b]">Color options</dt>
            <dd className="mt-1">
              <ul className="flex flex-wrap gap-2">
                {item.colorOptions.map((name, index) => <li key={`${name}:${index}`} className="rounded-lg border border-[#e5e9e3] bg-[#f2f6ef] px-3 py-1.5 text-sm font-medium text-[#172033]">{name}</li>)}
              </ul>
            </dd>
          </div>}
          {isFabric && !!item.palette?.length && <div className="col-span-full">
            <dt className="text-sm font-medium text-[#64748b]">Fabric colors</dt>
            <dd className="mt-1">
              <ul className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                {item.palette.map(({ name, swatch }) => <li key={name}
                  className="flex items-center gap-1.5 rounded-lg border border-[#e5e9e3] bg-[#f2f6ef] px-2 py-1 text-xs font-semibold text-[#172033]">
                  {swatch && <span className="size-3 rounded-full border border-black/15" style={{ backgroundColor: swatch }} aria-hidden="true" />}
                  {name}
                </li>)}
              </ul>
            </dd>
          </div>}
          {(item.type === 'Fits' || productCategories) && <div className={isMaterialDetail ? 'col-span-full' : undefined}>
            <SpecField label="Product categories" value={productCategories || null} />
          </div>}
          {!!relatedExamples.length && <SpecField label="Used in reference examples" value={relatedExamples.map(({ name }) => name).join(', ')} />}
        </dl>
      </section>
    </div>
    {(constructionDiagram || annotations.length > 0) && <section className={panelClass}>
      <h2 className="text-lg font-bold text-[#10182b]">Construction details</h2>
      <div className={constructionDiagram && annotations.length > 0 ? 'grid items-start gap-5 lg:grid-cols-2' : undefined}>
        {constructionDiagram && <CatalogImage src={constructionDiagram.src} alt={constructionDiagram.alt} loading="lazy" decoding="async"
          className="mx-auto w-full rounded-xl border border-[#e5e9e3] object-contain" />}
        {annotations.length > 0 && <dl className="divide-y divide-[#e5e9e3]">
          {annotations.map(({ code, text }, index) => <div key={`${code}:${index}`} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
            <dt className="inline-flex min-w-7 shrink-0 items-center justify-center rounded-md bg-[#edf6e8] px-1.5 py-1 text-xs font-bold text-[#367c35]">{code}</dt>
            <dd className="whitespace-pre-line break-words text-sm text-[#172033]">{text}</dd>
          </div>)}
        </dl>}
      </div>
    </section>}
    {item.type === 'Fits' && <>
      <section className={panelClass}>
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#10182b]"><FileText size={18} /> DXF &amp; RUL files</h2>
        {item.files?.length ? <ul className="space-y-2 text-sm text-[#172033]">{item.files.map((file) => <li key={file.name}>{file.url ? <CatalogLink href={file.url} download className="font-semibold text-[#367c35] underline">{file.name}</CatalogLink> : file.name}</li>)}</ul>
          : <p className="text-sm text-[#64748b]">{Array.isArray(item.files) ? 'No files available.' : 'File details haven’t been captured.'}</p>}
      </section>
      <section className={panelClass}>
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#10182b]"><Ruler size={20} /> Measurements</h2>
        {!!item.tolerances?.length && <div className="rounded-xl bg-[#f2f6ef] p-4">
          <h3 className="mb-3 text-sm font-bold">Production tolerance</h3>
          <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">{item.tolerances.map(({ range, plusMinus }) => <SpecField key={range} label={range} value={`±${plusMinus}${item.unit ? ` ${item.unit}` : ''}`} />)}</dl>
        </div>}
        {item.measurementCards?.length ? item.measurementCards.map((card, index) => <MeasurementCard key={`${card.name}:${index}`} card={card} unit={item.unit} />)
          : <p className="text-sm text-[#64748b]">{item.coverage === 'detail' ? 'No measurement tables available.' : 'Measurement tables are pending capture.'}</p>}
      </section>
    </>}
    {item.dataTables?.map((table, index) => <section key={`${table.name}:${index}`} className={panelClass}>
      <h2 className="text-lg font-bold text-[#10182b]">{table.name}</h2>
      <div className="overflow-x-auto rounded-xl border border-[#e5e9e3]" role="region" aria-label={table.name} tabIndex={0}>
        <table className="w-full min-w-[26rem] text-left text-sm">
          <thead className="bg-[#f2f6ef]"><tr>{table.headers.map((value, column) => <th className="p-3" key={column} scope="col">{value || '—'}</th>)}</tr></thead>
          <tbody>{table.rows.map((row, rowIndex) => <tr className="border-t border-[#e5e9e3]" key={rowIndex}>{row.map((value, column) => <td key={column} className="p-3">{value || '—'}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>)}
    {!!item.relatedAssets?.length && <section className={panelClass}>
      <h2 className="text-lg font-bold text-[#10182b]">Referenced assets</h2>
      <ul className="flex flex-wrap gap-4">{item.relatedAssets.map((id) => <li key={id}><Link to={`${workspaceLibraryPath}/${encodeURIComponent(id)}`} className="text-sm font-bold text-[#367c35] underline">{id}</Link></li>)}</ul>
    </section>}
  </div>;
}
