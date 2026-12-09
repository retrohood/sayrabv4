import { CatalogImage, CatalogLink } from './CatalogMedia';
import { cloneElement, useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronLeft, ImagePlus, Plus, Search, Shirt, Upload, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { assetUrl, getWorkflow, withWorkflow } from '../utils/productWorkflow.mjs';
import { studioVersionPath } from '../utils/brandWorkspaceRoutes.mjs';
import { getSavedMockupViews } from '../utils/studioRevisions';
import SavedStudioDesigns from './SavedStudioDesigns';

const panel = 'rounded-2xl border border-[#e5e9e3] bg-white';
export const action = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#367c35] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#2c652c] disabled:opacity-50';
export const secondary = 'inline-flex items-center justify-center gap-2 rounded-xl border border-[#d7e4d1] bg-white px-4 py-2.5 text-sm font-semibold text-[#367c35] hover:bg-[#f4f8f0] disabled:opacity-50';
export const input = 'mt-1.5 block w-full rounded-xl border border-[#dfe6db] bg-white px-3 py-2.5 text-sm text-[#172033] focus:border-[#367c35] focus:outline-none focus:ring-2 focus:ring-[#89ca2e]/25';
export const imageTypes = 'image/png,image/jpeg,image/webp';
const attachmentTypes = '.pdf,.png,.jpg,.jpeg,.svg,.eps,.ai,.csv,.xls,.xlsx,.zip';

export function Field({ label, value, onChange, children, ...props }) {
  const id = useId();
  return <div className="block text-sm font-semibold text-[#435247]">
    <label htmlFor={id}>{label}</label>
    {children ? cloneElement(children, { id }) : <input {...props} id={id} value={value ?? ''} onChange={(event) => onChange(event.target.value)} className={input} />}
  </div>;
}

export function FileChoice({ label, accept = imageTypes, upload, onChange, disabled }) {
  const [busy, setBusy] = useState(false);
  return <label className={`${secondary} ${busy || disabled ? 'opacity-50' : 'cursor-pointer'} focus-within:ring-2 focus-within:ring-[#89ca2e]`}>
    <Upload size={16} aria-hidden="true" /> {busy ? 'Uploading…' : label}
    <input type="file" aria-label={label} accept={accept} disabled={busy || disabled} className="sr-only" onChange={async (event) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      setBusy(true);
      try {
        const asset = await upload(file, accept === imageTypes);
        if (asset) onChange(asset);
      } finally {
        setBusy(false);
      }
    }} />
  </label>;
}

export function ProductDialog({ title, drawer = false, children, footer, close, busy = false }) {
  const dialog = useRef(null);
  const headingId = useId();
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialog} aria-labelledby={headingId}
    className={`overflow-hidden bg-[#f7f9f5] text-[#172033] shadow-2xl backdrop:bg-[#10182b]/45 ${drawer
      ? 'fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-5xl rounded-none sm:rounded-l-2xl'
      : 'm-auto max-h-dvh w-[calc(100%-2rem)] max-w-3xl rounded-2xl'}`}
    onCancel={(event) => { event.preventDefault(); if (!busy) close(); }}
    onClick={(event) => { if (!busy && event.target === event.currentTarget) close(); }}>
    <div className={`flex min-h-0 flex-col ${drawer ? 'h-full' : 'max-h-[min(85dvh,820px)]'}`}>
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-[#e5e9e3] bg-white px-5 py-4 sm:px-6">
        <h2 id={headingId} className="min-w-0 text-xl font-extrabold tracking-tight text-[#10182b]">{title}</h2>
        <button autoFocus type="button" aria-label="Close" disabled={busy} onClick={close} className="rounded-lg p-2 hover:bg-[#eef4ea]"><X size={20} /></button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
      {footer && <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[#e5e9e3] bg-white px-5 py-4 sm:px-6">{footer}</footer>}
    </div>
  </dialog>;
}

export function ProductCatalog({ styles, choose }) {
  const [category, setCategory] = useState('All styles');
  const [query, setQuery] = useState('');
  const templateStyles = styles.filter((style) => style.category !== 'Empty Tech Pack');
  const groups = ['All styles', ...new Set(templateStyles.map((style) => style.category))];
  const visible = templateStyles.filter((style) =>
    (category === 'All styles' || category === style.category) &&
    `${style.name} ${style.category}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <section aria-labelledby="choose-product" className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h2 id="choose-product" className="text-xl font-extrabold">Choose a garment style</h2>
      <label className="relative w-full sm:w-64">
        <Search size={16} className="absolute left-3 top-3 text-[#64748b]" />
        <input type="search" aria-label="Search styles" placeholder="Search styles" value={query}
          onChange={(event) => setQuery(event.target.value)} className={`${input} !mt-0 pl-9`} />
      </label>
    </div>
    <div className="grid gap-4 md:grid-cols-[10rem_minmax(0,1fr)]">
      <nav aria-label="Product categories" className={`${panel} flex h-fit gap-1 overflow-x-auto p-2 md:flex-col`}>
        {groups.map((group) => <button key={group} type="button" aria-pressed={group === category} onClick={() => setCategory(group)}
          className={`shrink-0 rounded-lg px-3 py-2 text-left text-sm font-semibold ${group === category ? 'bg-[#e8f0e3] text-[#275a43]' : 'hover:bg-[#f3f6ef]'}`}>{group}</button>)}
        <button type="button" onClick={() => choose(null)} className="shrink-0 rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#367c35] hover:bg-[#f3f6ef]">Empty tech pack</button>
      </nav>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {visible.map((style) => <button key={style.name} type="button" onClick={() => choose(style)}
            className={`${panel} group overflow-hidden text-left hover:border-[#85aa76] focus-visible:outline-2 focus-visible:outline-[#367c35]`}>
            <CatalogImage src={style.image} alt="" loading="lazy" className="aspect-[4/3] w-full bg-[#f2f6ef] object-contain p-4" />
            <span className="flex items-center justify-between gap-2 p-3 text-sm font-bold">{style.name}<ArrowRight size={15} className="shrink-0 text-[#367c35]" /></span>
          </button>)}
        </div>
        {!visible.length && <p className="text-sm text-[#64748b]">No styles match your search.</p>}
        <button type="button" onClick={() => choose(null)} className={`${panel} flex w-full items-center gap-3 p-4 text-left font-bold text-[#367c35] hover:border-[#85aa76]`}>
          <Shirt size={19} aria-hidden="true" /> Start without a mockup or fit <ArrowRight size={16} className="ml-auto" />
        </button>
      </div>
    </div>
  </section>;
}

function DetailsForm({ product, save, saving, initial, owner, upload, uploads }) {
  const [draft, setDraft] = useState(product);
  const workflow = getWorkflow(draft);
  const update = (field, value) => setDraft((current) => ({ ...current, [field]: value }));
  const [attaching, setAttaching] = useState(false);
  return <form className={`${panel} space-y-4 p-4 sm:p-5`} onSubmit={async (event) => {
    event.preventDefault();
    const { title, collectionName, category, styleName, sku, barcodes, description, files } = draft;
    await save(withWorkflow({
      ...product, title, collectionName, category, styleName, sku, barcodes, description, files,
      brandSpec: { ...product.brandSpec, notes: draft.brandSpec.notes },
    }, { attachments: workflow.attachments, extraVisuals: workflow.extraVisuals }));
  }}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-extrabold text-[#10182b]">Details</h2>
      <button className={action} disabled={saving || attaching || !draft.title.trim()}>{saving ? 'Saving…' : initial ? 'Save & continue' : 'Save details'}</button>
    </div>
    <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
      <Field label="Product name" required value={draft.title} onChange={(value) => update('title', value)} autoFocus={initial} />
      <Field label="Collection" value={draft.collectionName} onChange={(value) => update('collectionName', value)} />
      <Field label="Category" value={draft.category} onChange={(value) => update('category', value)} />
      <Field label="Style" required value={draft.styleName} onChange={(value) => update('styleName', value)} />
      <Field label="SKU" value={draft.sku} onChange={(value) => update('sku', value)} />
      <Field label="Barcodes" value={draft.barcodes?.join(', ')} onChange={(value) => update('barcodes', value.split(','))} />
      <Field label="Description"><textarea value={draft.description || ''} onChange={(event) => update('description', event.target.value)} className={input} rows={2} /></Field>
      <Field label="Manufacturing notes"><textarea value={draft.brandSpec.notes || ''} onChange={(event) => {
        const notes = event.target.value;
        setDraft((current) => ({ ...current, brandSpec: { ...current.brandSpec, notes } }));
      }} className={input} rows={2} /></Field>
      <div className="space-y-2 text-sm">
        <p className="font-semibold text-[#435247]">Tech-pack files and barcode artwork</p>
        <FileChoice label="Attach file" accept={attachmentTypes} disabled={saving} upload={async (...args) => {
          setAttaching(true);
          try { return await upload(...args); } finally { setAttaching(false); }
        }} onChange={(file) => setDraft((current) => withWorkflow(current, {
          attachments: [...(getWorkflow(current).attachments || []), file],
        }))} />
        {[...(draft.files || []), ...(workflow.attachments || [])].map((file, index) => <div key={`${file.name}:${index}`} className="flex items-center gap-2">
          <CatalogLink href={file.url || assetUrl(file, uploads) || undefined} download={file.name} className="min-w-0 flex-1 truncate font-medium text-[#367c35]">{file.name}</CatalogLink>
          <button type="button" onClick={() => file.uploadId
            ? setDraft((current) => withWorkflow(current, { attachments: (getWorkflow(current).attachments || []).filter((entry) => entry !== file) }))
            : update('files', draft.files.filter((entry) => entry !== file))}
          aria-label={`Remove ${file.name}`} className="rounded p-1 text-[#64748b] hover:bg-red-50"><X size={15} /></button>
        </div>)}
      </div>
      {!!workflow.extraVisuals?.length && <div className="space-y-2 text-sm">
        <p className="font-semibold text-[#435247]">Additional visuals</p>
        <div className="flex flex-wrap gap-2">{workflow.extraVisuals.map((asset, index) => <div key={index} className="relative rounded-lg bg-[#f2f6ef] p-2">
          <CatalogImage src={assetUrl(asset, uploads)} alt={asset.name || 'Product reference'} className="size-20 object-contain" />
          <button type="button" aria-label={`Remove ${asset.name || 'visual'}`} className="absolute top-0 right-0 rounded-full bg-white p-1" onClick={() =>
            setDraft((current) => withWorkflow(current, { extraVisuals: getWorkflow(current).extraVisuals.filter((_, i) => i !== index) }))}><X size={14} /></button>
        </div>)}</div>
      </div>}
      {owner && <p className="text-xs text-[#64748b]">Owner · {owner}</p>}
    </fieldset>
  </form>;
}

function MockupsForm({ product, save, saving, upload, uploads }) {
  const workflow = getWorkflow(product);
  const [mockups, setMockups] = useState(workflow.mockups || {});
  const [attaching, setAttaching] = useState(0);
  const [showDesigns, setShowDesigns] = useState(false);
  const [source, setSource] = useState(workflow.mockupStudioSource);
  const [designError, setDesignError] = useState('');
  const initial = workflow.setup === 'mockups';
  const choose = (side, asset) => {
    setMockups((current) => ({ ...current, [side]: asset }));
    setSource(undefined);
  };
  const commit = (value, selected) => save(withWorkflow(product, { mockups: value, setup: 'materials', mockupStudioSource: selected }));

  async function useSavedDesign(design) {
    setAttaching((count) => count + 1);
    setDesignError('');
    try {
      setMockups(await getSavedMockupViews(design));
      setSource({ projectId: design.projectId, revisionId: design.revisionId });
      setShowDesigns(false);
    } catch {
      setDesignError('The saved mockup could not be opened. Try again.');
    } finally {
      setAttaching((count) => count - 1);
    }
  }
  return <section className={`${panel} space-y-4 p-4 sm:p-5`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg font-extrabold text-[#10182b]">Mockups</h2><p className="text-sm text-[#64748b]">Add a front and back view. The front is used on the product card.</p></div>
      <div className="flex gap-2">
        {initial && <button type="button" className={secondary} disabled={saving || attaching > 0} onClick={() => commit(workflow.mockups, workflow.mockupStudioSource)}>Skip for now</button>}
        <button type="button" className={action} disabled={saving || attaching > 0} onClick={() => commit(mockups, source)}>{saving ? 'Saving…' : 'Save mockups'}</button>
      </div>
    </div>
    <button type="button" className={secondary} disabled={saving || attaching > 0} onClick={() => setShowDesigns(true)}>Choose a saved mockup</button>
    {showDesigns && <ProductDialog title="Choose a saved mockup" drawer close={() => setShowDesigns(false)} busy={attaching > 0}>
      {designError && <p role="alert" className="mb-2 text-sm text-red-700">{designError}</p>}
      <SavedStudioDesigns choose={useSavedDesign} disabled={attaching > 0} />
    </ProductDialog>}
    <div className="grid gap-3 sm:grid-cols-2">
      {['front', 'back'].map((side) => {
        const src = assetUrl(mockups[side], uploads);
        return <article key={side} className="overflow-hidden rounded-xl border border-[#e5e9e3]">
          <div className="flex aspect-[4/3] items-center justify-center bg-[#f2f6ef] p-5">
            {src ? <CatalogImage src={src} alt={`${side === 'front' ? 'Front' : 'Back'} mockup`} className="h-full w-full object-contain" /> : <ImagePlus size={35} className="text-[#8c9d88]" aria-hidden="true" />}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 p-3">
            <h3 className="font-bold capitalize">{side}</h3>
            <div className="flex flex-wrap items-center gap-2">
              <FileChoice label={`Upload ${side}`} disabled={saving} upload={async (...args) => {
                setAttaching((value) => value + 1);
                try { return await upload(...args); } finally { setAttaching((value) => value - 1); }
              }} onChange={(asset) => choose(side, asset)} />
              {mockups[side] && <button type="button" disabled={saving} className="rounded p-2 text-[#64748b] hover:bg-red-50" aria-label={`Remove ${side} mockup`} onClick={() => choose(side, null)}><X size={16} /></button>}
            </div>
          </div>
        </article>;
      })}
    </div>
  </section>;
}

export function WorkflowSection({ label, items, open, toggle, add, addLabel, children, disabled }) {
  const id = useId();
  return <section className={`${panel} overflow-hidden`}>
    <div className="flex items-start justify-between gap-2 px-4 py-4 sm:px-5">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={toggle} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg text-left">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-extrabold text-[#10182b]">{label}
            {!!items.length && <span className="rounded-full bg-[#e8f0e3] px-2 py-0.5 text-xs font-bold text-[#43644a]">{items.length}</span>}
          </span>
          {!open && !!items.length && <span className="mt-1 block truncate text-xs text-[#64748b]">{items.map(({ name }) => name).filter(Boolean).join(', ')}</span>}
        </span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-[#64748b] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && add && !!items.length && <button type="button" disabled={disabled} onClick={add} className={secondary}><Plus size={16} /> {addLabel}</button>}
    </div>
    <div id={id} hidden={!open} className="border-t border-[#edf1eb] px-4 py-4 sm:px-5">
      {children}
      {!items.length && add && <div className="rounded-xl border border-dashed border-[#d7e4d1] py-6 text-center">
        <button type="button" disabled={disabled} onClick={add} className={action}><Plus size={16} /> {addLabel}</button>
      </div>}
    </div>
  </section>;
}

export default function WorkspaceProductWorkflow({ product, save, saving, initial, owner, upload, uploads, renderSections, renderAside, back }) {
  const workflow = getWorkflow(product);
  const source = workflow.mockupStudioSource;
  const [open, setOpen] = useState(() => workflow.setup === 'materials' ? 'fabrics' : '');
  const [details, setDetails] = useState(false);
  const [mockups, setMockups] = useState(false);
  const materials = !initial && workflow.setup !== 'mockups';
  return <>
    <header className="space-y-2">
      <button type="button" onClick={back} disabled={saving} className="inline-flex items-center gap-1 text-sm font-bold text-[#367c35] disabled:opacity-50"><ChevronLeft size={17} /> Products</button>
      <h1 className="break-words text-2xl font-extrabold tracking-tight text-[#10182b] sm:text-3xl">{initial ? 'New product' : product.title}</h1>
      {!initial && <p className="text-sm text-[#64748b]"><span className="capitalize">{product.status?.replaceAll('_', ' ') || 'draft'}</span> · {product.styleName}</p>}
      {source?.projectId && source?.revisionId && <Link to={studioVersionPath(source)}
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#367c35]">Open source version in Design Studio <ArrowRight size={14} /></Link>}
    </header>
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_310px]">
      <div className="min-w-0 space-y-3">
        {initial || details ? <DetailsForm {...{ product, saving, initial, owner, upload, uploads }} save={async (next) => {
          if (await save(next)) setDetails(false);
        }} /> : <section className={`${panel} space-y-3 px-5 py-4`}>
          <div className="flex items-center justify-between gap-2"><h2 className="font-extrabold">Details</h2>
            <button type="button" className={secondary} onClick={() => setDetails(true)}>Edit details</button></div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {[[ 'Collection', product.collectionName ], [ 'Category', product.category ], [ 'SKU', product.sku ], [ 'Description', product.description ]].filter(([, value]) => value).map(([label, value]) =>
              <div key={label}><dt className="text-xs font-semibold text-[#64748b]">{label}</dt><dd className="break-words">{value}</dd></div>)}
          </dl>
        </section>}
        {!initial && (workflow.setup === 'mockups' || mockups ? <MockupsForm {...{ product, saving, upload, uploads }} save={async (next) => {
          if (await save(next)) { setMockups(false); setOpen('fabrics'); }
        }} /> : <section className={`${panel} space-y-3 px-5 py-4`}>
          <div className="flex items-center justify-between gap-2"><h2 className="font-extrabold">Mockups</h2>
            <button type="button" className={secondary} onClick={() => setMockups(true)}>Edit mockups</button></div>
          <div className="flex flex-wrap gap-3">
            {['front', 'back'].map((side) => {
              const src = assetUrl(workflow.mockups?.[side], uploads);
              return <figure key={side} className="w-28 rounded-lg bg-[#f2f6ef] px-2 py-1 text-center">
                {src ? <CatalogImage src={src} alt="" className="mx-auto h-20 w-full object-contain" /> : <div className="grid h-20 place-items-center text-xs text-[#64748b]">No image</div>}
                <figcaption className="text-xs font-semibold capitalize">{side}</figcaption>
              </figure>;
            })}
          </div>
        </section>)}
        {materials && renderSections({ open, setOpen })}
      </div>
      {materials && <aside className="space-y-3 xl:sticky xl:top-20">
        {renderAside?.({ openSection: setOpen })}
        <Link to="/instant-quotation" className={`${secondary} w-full`}>Open quotation tool <ArrowRight size={16} /></Link>
      </aside>}
    </div>
  </>;
}
