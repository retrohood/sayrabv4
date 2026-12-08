export { productWorkspacePath } from './brandWorkspaceRoutes.mjs';
export const standardSizes = ['XS', 'S', 'M', 'L', 'XL'];
export const productSections = [
  ['fabrics', 'Fabrics'], ['trims', 'Trims'], ['fits', 'Measurements'], ['washFinishes', 'Wash & Finishes'],
  ['construction', 'Construction'], ['embellishmentPlacements', 'Embellishments'], ['labels', 'Labels'], ['packaging', 'Packaging'],
];

export const list = (value) => Array.isArray(value) ? value : [];
const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function newWorkflow(front, back) {
  return { setup: 'mockups', mockups: { front: front ? { src: front } : null, back: back ? { src: back } : null } };
}

export function getWorkflow(product) {
  return product.brandSpec?.workflow || {
    ...newWorkflow(product.previewImages?.[0], product.previewImages?.[1]),
    setup: 'materials',
  };
}

export function assetUrl(asset, uploads) {
  return asset?.src || uploads.find((upload) => upload._id === asset?.uploadId)?.url || '';
}

export function productImage(product, uploads) {
  const { mockups } = getWorkflow(product);
  return assetUrl(mockups?.front, uploads) || assetUrl(mockups?.back, uploads) || product.previewImages?.find(Boolean) || '';
}

export function sectionItems(product, section, catalog) {
  const spec = product.brandSpec || {};
  const items = getWorkflow(product)[section];
  if (section === 'fabrics' && Array.isArray(items)) {
    return items.map((item, index) => {
      const fabric = catalog.find((asset) => asset.id === item.assetId);
      const name = fabric?.name || item.name || spec.fabrics?.[index] || item.assetId;
      return { ...item, name };
    });
  }
  if (Array.isArray(items)) return items;
  if (section === 'embellishmentPlacements') {
    return list(spec.embellishmentPlacements).map((item) => ({ ...item, name: item.name || item.fileName || item.text || 'Artwork' }));
  }
  if (section === 'fits') {
    const { fit, unit, sizes, points } = product.measurements || {};
    const name = spec.measurementFit || fit;
    if (!name && !list(points).length) return [];
    return [{
      id: 'legacy-fit', name: name || 'Custom measurements', unit: unit || 'cm', imported: true,
      cards: list(points).length ? [{ name: 'Measurements', sizes: sizes || standardSizes, rows: points.map(({ name: label, values }) => ({
        label, values: (sizes || standardSizes).map((size) => values?.[size] ?? ''),
      })) }] : [],
    }];
  }
  const names = list(spec[section]);
  const ids = list(spec[`${section}AssetIds`]);
  return names.map((name, index) => {
    const asset = catalog.find((entry) => entry.id === ids[index] || normalize(entry.name) === normalize(name));
    return { id: `legacy-${section}-${index}`, assetId: asset?.id || ids[index], name, imported: true };
  });
}

export function withWorkflow(product, updates) {
  return { ...product, brandSpec: { ...product.brandSpec, workflow: { ...getWorkflow(product), ...updates } } };
}

export function withSection(product, key, items) {
  // Catalog data is resolved from each fabric reference. Custom fabrics keep their own name.
  const records = key === 'fabrics' ? items.map(({ name, ...item }) =>
    item.assetId ? item : { ...item, name }) : items;
  const next = withWorkflow(product, { [key]: records });
  if (key === 'fits') {
    const fit = items[0];
    const chart = fit?.cards?.[0];
    next.brandSpec.measurementFit = fit?.name || '';
    next.measurements = {
      ...product.measurements, fit: fit?.name || '', unit: fit?.unit || 'cm', sizes: chart?.sizes || standardSizes,
      points: list(chart?.rows).map((row) => ({
        name: row.label, values: Object.fromEntries(chart.sizes.map((size, i) => [size, row.values[i]])),
      })),
    };
  } else if (key === 'embellishmentPlacements') {
    next.brandSpec.embellishmentPlacements = items;
  } else {
    next.brandSpec[key] = items.map((item) => item.name);
    next.brandSpec[`${key}AssetIds`] = items.map((item) => item.assetId || null);
    if (key === 'fabrics') next.materials = next.brandSpec.fabrics;
  }
  return next;
}

export function hasFitMeasurements(items) {
  return items.some((fit) => list(fit.cards).some((card) => list(card.rows).some((row) =>
    row.label?.trim() && list(row.values).some((value) => value !== '' && value != null && Number.isFinite(Number(value))))));
}
