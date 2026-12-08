import { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import api from '../api/client';
import { bodyFabricPlacement } from '../utils/fabric.mjs';
import { getWorkflow, hasFitMeasurements, list, productSections, sectionItems } from '../utils/productWorkflow.mjs';
import { input } from './WorkspaceProductWorkflow';

const money = new Intl.NumberFormat('en-US', { currency: 'USD', style: 'currency' });
const box = 'rounded-2xl border border-[#e5e9e3] bg-white p-4';
const garmentRates = [
  [/reversible.*zip/i, 'reversible_zipup'], [/rugby.*polo/i, 'rugby_polo'],
  [/polo/i, 'polo'], [/hoodie/i, 'hoodie'], [/crewneck/i, 'crewneck'],
  [/sweater/i, 'sweater'], [/jacket|windbreaker/i, 'jacket'],
  [/^(?:activewear )?t-shirt/i, 'tshirt'],
];

function productionReview(product, catalog) {
  const items = Object.fromEntries(productSections.map(([type]) => [type, sectionItems(product, type, catalog[type] || [])]));
  const bodyFabrics = items.fabrics.filter((item) => item.placement === bodyFabricPlacement);
  const body = bodyFabrics[0];
  const missing = {
    fabrics: !body ? 'Add a fabric for Body / Main Fabric.' : !body.color && !body.tcx ? 'Choose a color for the body fabric.' : '',
    fits: hasFitMeasurements(items.fits) ? '' : 'Add a fit with garment measurements.',
  };
  const workflow = getWorkflow(product);
  const rows = [{
    key: 'mockups', label: 'Mockups', status: workflow.mockups?.front || workflow.mockups?.back ? 'Complete' : 'Optional',
  }, ...productSections.map(([key, label]) => ({
    key, label, status: missing[key] ? 'Needs input' : items[key].length ? 'Complete' : 'Optional', detail: missing[key],
  }))];
  const style = garmentRates.find(([pattern]) => pattern.test(product.styleName))?.[1];
  const asset = catalog.fabrics.find((entry) => entry.id === body?.assetId);
  const fabric = asset?.toEstimateSpec(body);
  const custom = bodyFabrics.length !== 1 || items.fabrics.length > 1 ||
    items.fabrics.some((item) => item.colorMode !== 'stock') ||
    items.trims.some((item) => !item.assetId) ||
    items.construction.some((item) => !item.assetId) ||
    items.packaging.some((item) => item.print === 'custom' || item.kind === 'hang-tag');
  const ready = Boolean(product.title.trim() && !missing.fabrics && !missing.fits);
  if (!ready) return { rows, message: 'Measurements and a body fabric unlock the estimate.' };
  if (custom || !style || !fabric) return { rows, ready, message: 'This configuration needs a staff estimate.' };
  const sizes = [...new Set(items.fits.flatMap((fit) => list(fit.cards).flatMap((card) => list(card.sizes))))];
  const designSpec = {
    garment_type: style,
    garment: { type: style, style: product.styleName },
    fabric,
    sizes,
    decorations: items.embellishmentPlacements.map((item) => ({
      type: item.type || 'embroidery', name: item.name, placement: item.placement || item.side,
      width: item.width != null ? Number(item.width) / 2.54 : item.widthIn,
      height: item.height != null ? Number(item.height) / 2.54 : item.heightIn,
    })),
    distressing: items.washFinishes.some((item) => /stone|acid|distress/i.test(item.name)),
  };
  return { rows, ready, designSpec };
}

export default function WorkspaceProductReadiness({ product, catalog, openSection }) {
  const review = useMemo(() => productionReview(product, catalog), [product, catalog]);
  const [quantity, setQuantity] = useState('100');
  const count = Number(quantity);
  const valid = Number.isInteger(count) && count >= 1;
  const request = review.designSpec && valid ? JSON.stringify([review.designSpec, count]) : '';
  const [estimate, setEstimate] = useState(null);
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const [designSpec, amount] = JSON.parse(request);
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.post('/quotations/preview', { designSpec, quantity: amount }, { signal: controller.signal });
        if (!controller.signal.aborted) setEstimate({ request, value: data.estimate?.requestedOrder });
      } catch {
        if (!controller.signal.aborted) setEstimate({ request, value: null });
      }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [request]);
  const completed = review.rows.filter((row) => row.status === 'Complete').length;
  const outstanding = review.rows.filter((row) => row.status === 'Needs input').length;
  const value = request && estimate?.request === request ? estimate.value : null;
  return <>
    <section className={box}>
      <details>
        <summary className="flex cursor-pointer list-none items-center justify-between font-extrabold text-[#10182b] [&::-webkit-details-marker]:hidden">
          Tech-pack completeness <ChevronDown size={16} className="text-[#64748b]" aria-hidden="true" />
        </summary>
        <ul className="mt-3 divide-y divide-[#edf1eb]">
          {review.rows.map(({ key, label, status, detail }) => <li key={key} className="py-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              {key === 'mockups' ? <span className="font-semibold">{label}</span>
                : <button type="button" onClick={() => openSection(key)} className="text-left font-semibold text-[#367c35] hover:underline">{label}</button>}
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${status === 'Needs input' ? 'bg-amber-50 text-amber-800' : status === 'Complete' ? 'bg-[#e8f0e3] text-[#275a43]' : 'text-[#64748b]'}`}>{status}</span>
            </div>
            {detail && <p className="mt-1 text-xs text-[#64748b]">{detail}</p>}
          </li>)}
        </ul>
      </details>
      <progress aria-label="Required sections complete" value={2 - outstanding} max={2} className="mt-3 h-2 w-full accent-[#367c35]" />
      <p className="mt-1 text-sm text-[#64748b]">{review.ready ? 'Ready for review' : `${outstanding} required ${outstanding === 1 ? 'section' : 'sections'} need input`} · {completed} complete</p>
    </section>
    <section className={`${box} space-y-3`}>
      <h2 className="font-extrabold text-[#10182b]">Production estimate</h2>
      <label className="block text-sm font-semibold text-[#435247]">Order quantity
        <input className={input} type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
      </label>
      <input type="range" aria-label="Adjust order quantity" min="1" max={Math.max(1000, valid ? count : 1)} step="1"
        value={valid ? count : 1} onChange={(event) => setQuantity(event.target.value)} className="w-full accent-[#367c35]" />
      <div aria-live="polite">
        {value && Number.isFinite(value.unitPriceUsd) && Number.isFinite(value.totalPriceUsd) ?
          <div className="rounded-xl bg-[#edf4e9] p-3">
            <p className="text-xs font-semibold text-[#435247]">Indicative unit price</p>
            <p className="text-2xl font-extrabold text-[#10182b]">{money.format(value.unitPriceUsd)}</p>
            <p className="text-sm text-[#435247]">{money.format(value.totalPriceUsd)} estimated total</p>
          </div> : <p className="text-sm text-[#64748b]">{review.message || (!valid ? 'Enter a positive whole quantity.'
            : estimate?.request === request ? 'The estimate is temporarily unavailable.' : 'Calculating…')}</p>}
      </div>
    </section>
  </>;
}
