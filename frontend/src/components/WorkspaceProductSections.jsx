import { CatalogImage } from './CatalogMedia';
import { useId, useState } from 'react';
import { ArrowRight, ImagePlus, Pencil, Plus, Search, X } from 'lucide-react';
import api from '../api/client';
import { assetUrl, getWorkflow, list, productSections, sectionItems, standardSizes, withSection } from '../utils/productWorkflow.mjs';
import { fabricPlacements, sharedFabricHubs, validateFabricSelection } from '../utils/fabric.mjs';
import { styleKey } from '../utils/workspaceLibrary.mjs';
import { action, Field, FileChoice, input, ProductDialog, secondary, WorkflowSection } from './WorkspaceProductWorkflow';
import { ArtworkForm, LabelForm, PackagingForm } from './WorkspaceProductDecorations';

const addLabels = {
  fabrics: 'Add fabric', trims: 'Add trim', fits: 'Add measurements', washFinishes: 'Add wash or finish',
  construction: 'Add construction', embellishmentPlacements: 'Add embellishment', labels: 'Add label', packaging: 'Add packaging',
};
const sectionLabel = Object.fromEntries(productSections);
const heading = 'font-bold text-[#10182b]';
const inset = 'rounded-xl border border-[#e5e9e3] bg-white p-3';
const catalogKeys = ['fabrics', 'trims', 'fits', 'construction'];
const newItem = () => ({ id: crypto.randomUUID() });

function Options({ label, value, options, change, required = false, placeholder = 'Select an option' }) {
  return <Field label={label}>
    <select value={value ?? ''} onChange={(event) => change(event.target.value)} className={input} required={required}>
      <option value="">{placeholder}</option>
      {options.map((option) => <option key={option}>{option}</option>)}
    </select>
  </Field>;
}

function Comment({ item, set, label = 'Comment' }) {
  return <Field label={label}><textarea value={item.comment || ''} onChange={(event) => set('comment', event.target.value)} className={input} rows={2} maxLength={500} /></Field>;
}

function Picture({ src, alt = '', className = 'h-16 w-20' }) {
  return <div className={`${className} flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#f2f6ee]`}>
    {src ? <CatalogImage src={src} alt={alt} loading="lazy" className="h-full w-full object-contain" />
      : <ImagePlus size={22} className="text-[#8c9d88]" aria-hidden="true" />}
  </div>;
}

function catalogDetails(item, type) {
  if (type === 'fabrics') return item.summary;
  if (type === 'trims') return [list(item.colorOptions).join(', ') || 'Color options N/A', item.hub].filter(Boolean);
  if (type === 'fits') {
    const cards = list(item.measurementCards);
    return [cards.length && `${cards.length} ${cards.length === 1 ? 'chart' : 'charts'}`, [...new Set(cards.flatMap((card) => card.sizes))].join(', ')].filter(Boolean);
  }
  return [item.description, item.construction?.annotations?.length && `${item.construction.annotations.length} annotations`].filter(Boolean);
}

function CatalogDrawer({ type, catalog, choose, close, hubs, categoryFits }) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [allFits, setAllFits] = useState(false);
  if (categoryFits?.length && !allFits) catalog = categoryFits;
  const field = type === 'fits' ? 'fit' : type === 'construction' ? 'construction card' : type.slice(0, -1);
  const groups = new Map();
  for (const asset of catalog) {
    const memberships = list(asset.memberships).map(({ category }) => category).filter(Boolean);
    for (const name of new Set(memberships.length ? memberships : [asset.group || asset.category || 'Other'])) {
      groups.set(name, [...(groups.get(name) || []), asset]);
    }
  }
  const current = query.trim() ? group : group || groups.keys().next().value;
  const available = current ? groups.get(current) || [] : catalog;
  const visible = available.filter((asset) => `${asset.name} ${asset.id} ${asset.group || ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <ProductDialog drawer title={`Choose a ${field}`} close={close}
    footer={<button type="button" className={secondary} onClick={() => choose(null)}><Plus size={16} /> {type === 'fits' ? 'Create a custom fit' : `Add a custom ${field}`}</button>}>
    {hubs?.length === 1 && <p className="mb-3 text-sm text-[#64748b]">Showing fabrics sourced from {hubs[0]} to match this product’s fabrics.</p>}
    {hubs?.length === 0 && <p className="mb-3 text-sm text-[#64748b]">The fabrics on this product have no shared sourcing hub. You can add a custom fabric.</p>}
    {!!categoryFits?.length && <button type="button" className={secondary} onClick={() => { setAllFits(!allFits); setGroup(''); }}>
      {allFits ? 'Show matching fits' : 'Browse all fits'}
    </button>}
    <div className="mb-4 flex justify-end">
      <label className="relative w-full sm:w-72">
        <Search size={17} className="absolute left-3 top-3 text-[#64748b]" />
        <input type="search" className={`${input} !mt-0 pl-9`} aria-label={`Search ${type}`} placeholder="Search by name or reference ID"
          value={query} onChange={(event) => { setQuery(event.target.value); setGroup(''); }} />
      </label>
    </div>
    <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
      <nav aria-label={`${sectionLabel[type]} categories`} className="flex h-fit gap-1 overflow-auto rounded-xl border border-[#e5e9e3] bg-white p-2 sm:max-h-[60vh] sm:flex-col">
        {[...groups].map(([name, assets]) => <button key={name} type="button" aria-pressed={current === name} onClick={() => setGroup(name)}
          className={`flex shrink-0 items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold ${current === name ? 'bg-[#e8f0e3] text-[#275a43]' : 'hover:bg-[#f3f6ef]'}`}>
          <span>{name}</span><span className="tabular-nums text-[#64748b]">{assets.length}</span>
        </button>)}
      </nav>
      <div className="min-w-0 overflow-hidden rounded-xl border border-[#e5e9e3] bg-white">
        <h3 className="px-4 py-3 font-bold">{current || 'Search results'}</h3>
        <ul className="divide-y divide-[#edf1eb]">
          {visible.map((item) => <li key={item.id}>
            <button type="button" onClick={() => choose(item)} className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-[#f4f8f0] sm:px-4">
              <Picture src={item.image} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{item.name}</span>
                <span className="block text-xs font-semibold text-[#367c35]">{item.id}</span>
                <span className="mt-1 block text-xs text-[#64748b]">{catalogDetails(item, type).join(' · ')}</span>
              </span>
              <ArrowRight size={16} className="shrink-0 text-[#367c35]" aria-hidden="true" />
            </button>
          </li>)}
        </ul>
        {!visible.length && <p className="p-4 text-sm text-[#64748b]">No matching catalog assets.</p>}
      </div>
    </div>
  </ProductDialog>;
}

function MaterialFields({ item, set, asset, type }) {
  const fabric = type === 'fabrics';
  const colors = fabric ? list(asset?.palette) : list(asset?.colorOptions);
  return <>
    {asset ? <div className="flex items-center gap-4">
      <Picture src={asset.image} alt={asset.name} className="h-24 w-24" />
      <div><h3 className={heading}>{asset.name}</h3><p className="text-sm text-[#367c35]">{asset.id}</p>
        <p className="mt-1 text-sm text-[#64748b]">{catalogDetails(asset, type).join(' · ')}</p></div>
    </div> : <Field label={fabric ? 'Fabric name or specification' : 'Trim name or specification'} required value={item.name} onChange={(value) => set('name', value)} />}
    {fabric && <>
      <Options label="Placement" options={fabricPlacements} value={item.placement} change={(value) => set('placement', value)} required />
      {item.placement === 'Others' && <Field label="Custom placement" required value={item.customPlacement} onChange={(value) => set('customPlacement', value)} />}
      {!!colors.length && <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Fabric colors</legend>
        <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
          {colors.map((option) => <button key={option.name} type="button" title={option.name} aria-pressed={item.colorMode === 'stock' && item.color === option.name}
            className={`${secondary} px-2 py-1 aria-pressed:border-[#367c35] aria-pressed:bg-[#e8f0e3]`}
            onClick={() => set({ colorMode: 'stock', color: option.name, tcx: '' })}>
            {option.swatch && <span className="size-4 rounded-full border border-black/15" style={{ backgroundColor: option.swatch }} aria-hidden="true" />}{option.name}
          </button>)}
        </div>
        <button type="button" className="text-sm font-bold text-[#367c35] underline" onClick={() => set({ colorMode: 'manual', color: '', tcx: '' })}>Enter a custom color</button>
      </fieldset>}
      {(!colors.length || item.colorMode !== 'stock') && <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Color name" value={item.color} onChange={(value) => set({ colorMode: 'manual', color: value })} />
        <Field label="Pantone TCX code" placeholder="e.g. 19-4052 TCX" value={item.tcx} onChange={(value) => set({ colorMode: 'manual', tcx: value })} />
      </div>}
    </>}
    {!fabric && (colors.length ? <Options label="Trim color" options={colors} value={item.color} change={(value) => set('color', value)} required />
      : asset ? <p className="text-sm text-[#64748b]">Color options N/A</p>
        : <Field label="Trim color" value={item.color} onChange={(value) => set('color', value)} />)}
    <Comment item={item} set={set} />
  </>;
}

function blankCard(name = 'Measurements') {
  return { name, sizes: [...standardSizes], baseSize: '', rows: [] };
}

function FitFields({ item, set, asset, editing, uploads, upload, setChartReview, chartReview, setUploading }) {
  const [reading, setReading] = useState(false);
  const [readStatus, setReadStatus] = useState('');
  const charts = list(item.cards);
  const update = (index, updates) => set('cards', charts.map((card, i) => i === index ? { ...card, ...updates } : card));
  function changeChartImage(chartImage) {
    const retained = charts.filter(({ suggested }) => !suggested);
    set({ chartImage, cards: retained.length ? retained : [blankCard()] });
    setChartReview(false);
    setReadStatus('');
  }

  async function readChart() {
    setReading(true);
    setUploading((count) => count + 1);
    setReadStatus('');
    try {
      const { data } = await api.post('/techpacks/size-chart/read', { uploadId: item.chartImage.uploadId }, { timeout: 25_000 });
      if (!data.chart) {
        setReadStatus('No clear measurement table was found. Enter the values from the attached image.');
        return;
      }
      const { unit, sizes, rows } = data.chart;
      const newChart = { name: 'Measurements from uploaded chart', sizes, rows, baseSize: '', suggested: true };
      const next = charts.filter((card) => !card.suggested && (card.rows?.length || card.images?.length));
      if (next.length && unit && unit !== item.unit) {
        setReadStatus(`The image uses ${unit} while this fit uses ${item.unit}. Create another custom fit to import that chart in its original units.`);
        return;
      }
      set({ cards: [...next, newChart], ...(unit ? { unit } : {}) });
      setChartReview(true);
      setReadStatus(unit ? 'Check the suggested measurements against the image.' : 'Check the suggested measurements and select the correct unit.');
    } catch {
      setReadStatus('The image is attached. Enter the measurements manually or try reading it again.');
    } finally {
      setReading(false);
      setUploading((count) => count - 1);
    }
  }

  return <fieldset className="space-y-4" disabled={reading}>
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
      <Field label="Fit name" value={item.name} onChange={(value) => set('name', value)} required />
      <Options label="Unit" value={item.unit} options={['cm', 'in']} change={(value) => set('unit', value)} required />
    </div>
    {asset && <p className="text-sm font-semibold text-[#367c35]">{asset.id}</p>}
    {!asset && <div className={`${inset} space-y-3`}>
      <h3 className={heading}>Custom size chart</h3>
      {item.chartImage && <Picture src={assetUrl(item.chartImage, uploads)} alt="Uploaded size chart" className="h-52 w-full" />}
      <div className="flex flex-wrap items-center gap-2">
        <FileChoice label={item.chartImage ? 'Replace size chart image' : 'Upload size chart image'} upload={upload} onChange={changeChartImage} />
        {item.chartImage && <>
          <button type="button" className={secondary} onClick={readChart}>Read measurements</button>
          <button type="button" className="rounded p-1 text-sm font-semibold text-red-700" onClick={() => changeChartImage(null)}>Remove image</button>
        </>}
      </div>
      <p className="text-xs text-[#64748b]">Upload a PNG, JPEG, or WebP image up to 4 MB. You can also enter measurements directly in the table.</p>
      {(reading || readStatus) && <p role="status" className="text-sm text-[#526255]">{reading ? 'Reading the size chart…' : readStatus}</p>}
      {charts.some(({ suggested }) => suggested) && <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={!chartReview} onChange={(event) => setChartReview(!event.target.checked)} />
        I checked these measurements and their units against the image
      </label>}
    </div>}
    {!!list(item.tolerances).length && <div className={inset}>
      <h3 className={heading}>Production tolerance</h3>
      <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
        {item.tolerances.map(({ range, plusMinus }) => <div key={range} className="flex gap-2"><dt>{range}</dt><dd>±{plusMinus}</dd></div>)}
      </dl>
    </div>}
    {charts.map((card, index) => <section key={index} className={`${inset} space-y-3`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className={heading}>{card.name}</h3>
        <p className="text-xs text-[#64748b]">{card.baseSize ? `Base size ${card.baseSize}` : ''}</p>
      </div>
      {list(card.images).map((picture) => <CatalogImage key={picture.src} src={picture.src} alt={picture.alt || `${card.name} diagram`} className="max-h-72 w-full object-contain" />)}
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-left text-sm">
          <thead><tr className="bg-[#f2f6ee]">
            <th scope="col" className="p-2">Point of measure</th>
            {card.sizes.map((size, sizeIndex) => <th scope="col" key={sizeIndex} className="p-2">
              {editing ? <input className={`${input} !mt-0 w-16`} aria-label={`Size ${sizeIndex + 1}`} required value={size} onChange={(event) => {
                const value = event.target.value;
                update(index, { sizes: card.sizes.map((entry, i) => i === sizeIndex ? value : entry), baseSize: size === card.baseSize ? value : card.baseSize });
              }} /> : size}
            </th>)}
            <th scope="col" className="p-2">Grading</th>
            {editing && <th scope="col" className="p-2"><span className="sr-only">Actions</span></th>}
          </tr></thead>
          <tbody>{card.rows.map((row, rowIndex) => {
            const updateRow = (changes) => update(index, { rows: card.rows.map((entry, i) => i === rowIndex ? { ...entry, ...changes } : entry) });
            const numeric = (value) => value === '' ? '' : Number(value);
            return <tr key={rowIndex} className="border-t border-[#e5e9e3]">
              <th scope="row" className="p-2">{editing ?
                <input className={`${input} !mt-0 min-w-36`} required aria-label={`Measurement point ${rowIndex + 1}`}
                  value={row.label} onChange={(event) => updateRow({ label: event.target.value })} /> : [row.code, row.label].filter(Boolean).join(' · ')}</th>
              {card.sizes.map((size, i) => <td className="p-2" key={i}>{editing ?
                <input className={`${input} !mt-0 w-16`} type="number" step="any" aria-label={`${row.label || `Point ${rowIndex + 1}`} ${size}`}
                  value={row.values[i] ?? ''} onChange={(event) => updateRow({ values: card.sizes.map((_, j) => j === i ? numeric(event.target.value) : row.values[j] ?? '') })} />
                : row.values[i] ?? '—'}</td>)}
              <td className="p-2">{editing ? <input className={`${input} !mt-0 w-20`} type="number" step="any" aria-label={`Grading for point ${rowIndex + 1}`}
                value={row.grading ?? ''} onChange={(event) => updateRow({ grading: numeric(event.target.value) })} /> : row.grading ?? '—'}</td>
              {editing && <td className="p-2"><button type="button" className="rounded p-1 text-red-700" aria-label={`Remove point ${rowIndex + 1}`} onClick={() => update(index, { rows: card.rows.filter((_, i) => i !== rowIndex) })}><X size={16} /></button></td>}
            </tr>;
          })}</tbody>
        </table>
      </div>
      {editing && <div className="flex flex-wrap items-end gap-2">
        <Options label="Base size" value={card.baseSize} options={[...new Set(card.sizes.filter(Boolean))]} change={(baseSize) => update(index, { baseSize })} />
        <button type="button" className={secondary} onClick={() => update(index, { rows: [...card.rows, { label: '', values: card.sizes.map(() => ''), grading: '' }] })}><Plus size={15} /> Add point</button>
        <button type="button" className={secondary} onClick={() => {
          let counter = card.sizes.length + 1;
          while (card.sizes.includes(`Size ${counter}`)) counter += 1;
          update(index, { sizes: [...card.sizes, `Size ${counter}`], rows: card.rows.map((row) => ({ ...row, values: [...row.values, ''] })) });
        }}>Add size</button>
        {card.sizes.length > 1 && <button type="button" className={secondary} onClick={() => update(index, {
          sizes: card.sizes.slice(0, -1), baseSize: card.baseSize === card.sizes.at(-1) ? '' : card.baseSize,
          rows: card.rows.map((row) => ({ ...row, values: row.values.slice(0, -1) })),
        })}>Remove last size</button>}
      </div>}
    </section>)}
    {editing && <button type="button" className={secondary} onClick={() => set('cards', [...charts, blankCard(`Card ${charts.length + 1}`)])}><Plus size={16} /> Add chart</button>}
  </fieldset>;
}

export function MarkedImage({ src, alt, markers, select, place }) {
  function mark(event) {
    if (!place) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    place(Math.round(100 * (event.clientX - bounds.left) / bounds.width), Math.round(100 * (event.clientY - bounds.top) / bounds.height));
  }
  if (!src) return <div className="grid min-h-44 place-items-center rounded-xl bg-[#f2f6ee] p-4 text-sm text-[#64748b]">Choose an image to preview placement.</div>;
  return <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-xl border border-[#e5e9e3] bg-white">
    {place ? <button type="button" aria-label={alt} className="block cursor-crosshair" onClick={(event) => {
      if (event.detail === 0) place(50, 50);
      else mark(event);
    }}><CatalogImage src={src} alt="" className="block max-h-[24rem] max-w-full" /></button>
      : <CatalogImage src={src} alt={alt} className="block max-h-[24rem] max-w-full" />}
    {list(markers).map(({ code, x, y }, index) => <button type="button" key={index} title={code} aria-label={`Point ${code}`}
      className="absolute flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#367c35] text-xs font-bold text-white shadow"
      style={{ left: `${x}%`, top: `${y}%` }} onClick={() => select?.(index)}>{code}</button>)}
  </div>;
}

function ConstructionFields({ item, set, asset, upload, uploads }) {
  const annotations = list(item.annotations);
  const src = assetUrl(item.artwork, uploads) || asset?.construction?.image?.src;
  const add = (x, y) => {
    let number = 0;
    while (annotations.some((entry) => entry.code === (number < 26 ? String.fromCharCode(65 + number) : `A${number - 25}`))) number += 1;
    const code = number < 26 ? String.fromCharCode(65 + number) : `A${number - 25}`;
    set('annotations', [...annotations, { code, text: '', x, y }]);
  };
  return <>
    <Field label="Construction name" value={item.name} onChange={(value) => set('name', value)} required />
    <Comment item={item} set={set} />
    {!asset && <FileChoice label="Upload construction image" upload={upload} onChange={(value) => set('artwork', value)} />}
    <div className="grid gap-4 lg:grid-cols-[1fr_16rem]">
      <MarkedImage src={src} alt={asset ? item.name : 'Add a marker to the construction image'} markers={asset ? [] : annotations} place={!asset ? add : null} />
      <div className="space-y-2">
        <h3 className={heading}>Annotations</h3>
        {annotations.map((annotation, index) => <div key={annotation.code} className="flex items-start gap-2">
          <span className="mt-2 flex size-7 shrink-0 items-center justify-center rounded-full bg-[#e8f0e3] text-xs font-bold text-[#367c35]">{annotation.code}</span>
          {asset ? <p className="pt-2 text-sm">{annotation.text}</p> : <>
            <input className={input} aria-label={`Annotation ${annotation.code}`} required value={annotation.text}
              onChange={(event) => set('annotations', annotations.map((entry, i) => i === index ? { ...entry, text: event.target.value } : entry))} />
            <button type="button" className="mt-2 rounded p-1 text-red-700" aria-label={`Remove annotation ${annotation.code}`}
              onClick={() => set('annotations', annotations.filter((_, i) => i !== index))}><X size={16} /></button>
          </>}
        </div>)}
        {!asset && src && <button type="button" className={secondary} onClick={() => add(50, 50)}><Plus size={16} /> Add point</button>}
      </div>
    </div>
  </>;
}

function initialItem(type, asset, original) {
  if (original) return type === 'fits' && !original.cards?.length ? { ...original, cards: [blankCard()], unit: original.unit || 'cm' } : original;
  const item = { ...newItem(), assetId: asset?.id, name: asset?.name || '' };
  if (type === 'embellishmentPlacements') Object.assign(item, { side: 'front', type: 'embroidery', width: 10, height: 5, x: 50, y: 36 });
  if (type === 'fits') Object.assign(item, { unit: asset?.unit || 'cm', tolerances: list(asset?.tolerances), cards: asset?.measurementCards?.length ? asset.measurementCards : [blankCard()] });
  if (type === 'construction') item.annotations = list(asset?.construction?.annotations);
  if (type === 'fabrics') item.colorMode = asset?.palette?.length ? 'choose' : 'manual';
  return item;
}

function SectionEditor({ type, asset, original, close, save, saving, product, uploads, upload }) {
  const [item, setItem] = useState(() => initialItem(type, asset, original));
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(0);
  const [chartReview, setChartReview] = useState(false);
  const form = useId();
  const set = (field, value) => setItem((current) => ({ ...current, ...(typeof field === 'object' ? field : { [field]: value }) }));
  const trackedUpload = async (...args) => {
    setUploading((value) => value + 1);
    try {
      const uploaded = await upload(...args);
      if (!uploaded) setError('The file could not be used. Choose a supported file of 4 MB or smaller.');
      return uploaded;
    } finally { setUploading((value) => value - 1); }
  };
  const custom = !asset;
  const decorate = ['embellishmentPlacements', 'labels', 'packaging'].includes(type);
  const title = type === 'fits' ? 'Fit specification' : type === 'construction' ? 'Construction specification' : sectionLabel[type];
  const component = { embellishmentPlacements: ArtworkForm, labels: LabelForm, packaging: PackagingForm }[type];
  const { name, ...formItem } = item;
  async function submit(event) {
    event.preventDefault();
    let invalid = '';
    if (!name?.trim()) invalid = 'Enter a name before saving.';
    if (type === 'fabrics') invalid ||= validateFabricSelection(item, asset);
    if (type === 'fits' && list(item.cards).some((card) => new Set(card.sizes.map((size) => size.trim().toUpperCase())).size !== card.sizes.length)) invalid = 'Use distinct size names within each chart.';
    if (type === 'fits' && chartReview && item.cards?.some(({ suggested }) => suggested)) invalid = 'Check and confirm the suggested measurements before saving.';
    if (type === 'construction' && custom && !item.artwork) invalid = 'Upload a diagram or garment image for this card.';
    if (type === 'embellishmentPlacements' && !item.artwork && !item.image && !item.text) invalid = 'Add artwork or a text mark.';
    if (type === 'labels' && !item.kind) invalid = 'Choose a label type.';
    if (type === 'packaging' && !item.kind) invalid = 'Choose a packaging type.';
    if (type === 'labels' && item.kind === 'brand' && !item.artwork && !item.text) invalid = 'Add label artwork or a text mark.';
    if (type === 'labels' && item.kind === 'care' && !item.composition?.trim()) invalid = 'Enter the care label’s fabric composition.';
    if (type === 'packaging' && item.kind === 'polybag' && item.print === 'custom' && !item.front && !item.back) invalid = 'Upload artwork for the printed polybag.';
    if (type === 'packaging' && item.kind === 'hang-tag' && !list(item.cards).some((card) => card.front || card.back)) invalid = 'Upload artwork for at least one hang-tag card.';
    if (invalid) { setError(invalid); return; }
    setError('');
    const saved = await save({ ...formItem, ...(type === 'fits' ? { cards: list(item.cards).map(({ suggested, ...card }) => card) } : {}),
      imported: false, name: name.trim(), ...(item.tcx?.trim() ? { tcx: item.tcx.trim().toUpperCase().replace(/\s*TCX$/, '') + ' TCX' } : {}) });
    if (!saved) setError('The draft could not be saved. Your changes are still here.');
  }
  return <ProductDialog title={title} drawer={decorate || custom && type === 'construction'} busy={saving || uploading > 0} close={close}
    footer={<>
      {error && <p className="mr-auto self-center text-sm font-medium text-red-700" role="alert">{error}</p>}
      <button type="button" className={secondary} onClick={close} disabled={saving || uploading > 0}>Cancel</button>
      <button type="submit" form={form} className={action} disabled={saving || uploading > 0}>{saving ? 'Saving…' : original ? 'Save changes' : 'Add to tech pack'}</button>
    </>}>
    <form id={form} onSubmit={submit}>
      <fieldset className="space-y-4" disabled={saving}>
        {(type === 'fabrics' || type === 'trims') && <MaterialFields {...{ item, set, asset, type }} />}
        {type === 'fits' && <FitFields {...{ item, set, asset, uploads, chartReview, setChartReview, setUploading }} upload={trackedUpload} editing={custom || Boolean(original)} />}
        {type === 'construction' && <ConstructionFields {...{ item, set, asset, uploads }} upload={trackedUpload} />}
        {component && <DecorationFields component={component} item={item} set={set} product={product} uploads={uploads} upload={trackedUpload} />}
      </fieldset>
    </form>
  </ProductDialog>;
}

function DecorationFields({ component: Component, ...props }) {
  return <Component {...props} />;
}

function WashEditor({ starting, options, save, saving, uploads, upload }) {
  const [items, setItems] = useState(starting);
  const [busy, setBusy] = useState(0);
  const update = (id, field, value) => setItems((current) => current.map((item) => item.id === id ? { ...item, [field]: value } : item));
  return <form className="space-y-3" onSubmit={(event) => {
    event.preventDefault();
    void save(items);
  }}>
    {items.map((item, index) => <div key={item.id} className={`${inset} grid gap-3 sm:grid-cols-[1fr_11rem]`}>
      <div className="space-y-2">
        <Options label={`Wash or finish ${index + 1}`} required options={[...new Set([...options, item.name].filter(Boolean))]} value={item.name}
          change={(name) => update(item.id, 'name', name)} />
        <Comment item={item} label="Intensity or instructions" set={(field, value) => update(item.id, field, value)} />
      </div>
      <div className="space-y-2">
        {item.artwork && <Picture src={assetUrl(item.artwork, uploads)} alt="Wash reference" className="h-28 w-full" />}
        <FileChoice label="Reference image" upload={async (...args) => {
          setBusy((count) => count + 1);
          try { return await upload(...args); } finally { setBusy((count) => count - 1); }
        }} onChange={(artwork) => update(item.id, 'artwork', artwork)} disabled={saving} />
        <button className="block text-sm font-semibold text-red-700" type="button" disabled={saving} onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}>Remove wash</button>
      </div>
    </div>)}
    <div className="flex flex-wrap justify-between gap-2">
      {items.length < 3 && <button type="button" className={secondary} disabled={saving} onClick={() => setItems((current) => [...current, newItem()])}><Plus size={16} /> Add wash or finish</button>}
      {(items.length > 0 || starting.length > 0) && <button className={action} disabled={saving || busy > 0}>{saving ? 'Saving…' : 'Save washes'}</button>}
    </div>
  </form>;
}

function SummaryRows({ items, type, assets, uploads, saving, edit, remove }) {
  return <ul className="divide-y divide-[#edf1eb]">
    {items.map((item) => {
      const asset = assets.find((entry) => entry.id === item.assetId);
      const src = asset?.image || assetUrl(item.chartImage || item.artwork || item.front, uploads) || item.image;
      const details = [item.assetId, item.placement === 'Others' ? item.customPlacement : item.placement,
        item.color, item.tcx, item.comment, item.cards?.length && `${item.cards.length} ${type === 'fits' ? 'charts' : 'cards'}`,
        item.annotations?.length && `${item.annotations.length} annotations`].filter(Boolean);
      return <li key={item.id} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
        <Picture src={src} />
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-bold">{item.name}</p>
          <p className="break-words text-xs text-[#64748b]">{details.join(' · ')}</p>
        </div>
        <button type="button" className="rounded-lg p-2 text-[#367c35] hover:bg-[#f2f6ee]" aria-label={`Edit ${item.name}`} onClick={() => edit(item, asset)} disabled={saving}><Pencil size={16} /></button>
        <button type="button" className="rounded-lg p-2 text-[#64748b] hover:bg-red-50 hover:text-red-700" aria-label={`Remove ${item.name}`} onClick={() => remove(item)} disabled={saving}><X size={16} /></button>
      </li>;
    })}
  </ul>;
}

export function WorkflowSections({ product, catalog, materialPickers, saving, save, upload, uploads, open, setOpen }) {
  const [active, setActive] = useState(null);
  function start(type) {
    setActive({ type, stage: catalogKeys.includes(type) ? 'pick' : 'edit', item: null, asset: null });
  }
  const activeItems = active ? sectionItems(product, active.type, catalog[active.type] || []) : [];
  const materialStyle = getWorkflow(product).materialStyle || styleKey(product.styleName);
  const stock = materialPickers.get(materialStyle) || materialPickers.get(styleKey('Empty Tech Pack'));
  const hubs = active?.stage === 'pick' && active.type === 'fabrics' ? sharedFabricHubs(activeItems, catalog.fabrics) : null;
  const available = active ? stock?.[active.type] ?? catalog[active.type] ?? [] : [];
  const pickerAssets = hubs ? available.filter((asset) => asset.sourcingHubs.some((hub) => hubs.includes(hub))) : available;
  const productFitKeys = [product.category, product.styleName].filter(Boolean).map(styleKey);
  const categoryFits = active?.type === 'fits' ? available.filter((asset) =>
    [asset.category, asset.group, ...list(asset.memberships).map(({ category }) => category),
      ...list(asset.productCategories).flatMap(({ name, fit }) => [name, `${name} ${fit || ''}`])]
      .some((category) => category && productFitKeys.includes(styleKey(category)))) : [];
  return <>
    {productSections.map(([type, label]) => {
      const assets = catalog[type] || [];
      const items = sectionItems(product, type, assets);
      const wash = type === 'washFinishes';
      return <WorkflowSection key={type} label={label} items={items} open={open === type} toggle={() => setOpen(open === type ? '' : type)}
        add={wash ? null : () => start(type)} addLabel={addLabels[type]} disabled={saving}>
        {wash ? <WashEditor starting={items} options={assets.map((entry) => entry.name)}
          save={(next) => save(withSection(product, type, next))} saving={saving} {...{ upload, uploads }} />
          : <SummaryRows {...{ items, type, assets, uploads, saving }} edit={(item, asset) => setActive({ type, stage: 'edit', item, asset })}
            remove={(removed) => save(withSection(product, type, items.filter((item) => item.id !== removed.id)))} />}
      </WorkflowSection>;
    })}
    {active?.stage === 'pick' && <CatalogDrawer type={active.type} catalog={pickerAssets} hubs={hubs} categoryFits={categoryFits} close={() => setActive(null)}
      choose={(asset) => setActive((current) => ({ ...current, stage: 'edit', asset }))} />}
    {active?.stage === 'edit' && <SectionEditor type={active.type} asset={active.asset} original={active.item}
      close={() => setActive(active.item || !catalogKeys.includes(active.type) ? null : { ...active, stage: 'pick' })}
      {...{ saving, product, upload, uploads }}
      save={async (item) => {
        const next = active.item ? activeItems.map((existing) => existing.id === item.id ? item : existing) : [...activeItems, item];
        const saved = await save(withSection(product, active.type, next));
        if (saved) setActive(null);
        return saved;
      }} />}
  </>;
}
