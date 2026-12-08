export const bodyFabricPlacement = 'Body / Main Fabric';
export const fabricPlacements = Object.freeze([
  bodyFabricPlacement, 'Sleeves', 'Collar', 'Cuffs', 'Collar & Cuffs', 'Lining', 'Binding', 'Others',
]);

const rateKeys = [
  [/^single jersey\b/i, 'single_jersey'], [/^fleece\b/i, 'fleece'],
  [/^french terry\b/i, 'french_terry'], [/^pique\b/i, 'pique'], [/^double knit\b/i, 'double_knit'],
];

export class Fabric {
  #estimateColors;

  constructor(asset, recorded = {}, palette = []) {
    const titleParts = asset.name.split(',').map((part) => part.trim());
    const weight = titleParts.find((part) => /^\d+(?:\.\d+)?\s*gsm$/i.test(part));
    const composition = titleParts.filter((part) => /^\d+(?:\.\d+)?\s*%/.test(part))
      .map((part) => part.replace(/\s*\([^)]*\)\s*$/, ''))
      .join(' / ');
    const fields = new Map((asset.specification || []).map((field) => [field.label.toUpperCase(), field]));
    const sourcingHubs = Object.freeze([...(asset.sourcingHubs || [])]);
    this.#estimateColors = new Set(recorded.colors?.map(({ name }) => name));
    Object.assign(this, asset, {
      composition: recorded.composition || asset.composition || fields.get('COMPOSITION')?.value || composition || null,
      gsm: recorded.gsm || asset.gsm || (weight ? Number.parseFloat(weight) : null),
      hub: sourcingHubs.join(', ') || recorded.hub || asset.hub || fields.get('HUB')?.value || null,
      sourcingHubs,
      manualTcx: recorded.manualTcx ?? null,
      palette,
      memberships: Object.freeze((asset.memberships || []).map((membership) => Object.freeze({ ...membership }))),
    });
    for (const [label, value] of [['Composition', this.composition], ['Weight', this.gsm && `${this.gsm} GSM`], ['Hub', this.hub]]) {
      const key = label.toUpperCase();
      if (value && !fields.has(key)) fields.set(key, { label, value });
    }
    this.specification = Object.freeze([...fields.values()].map((field) => Object.freeze({ ...field })));
    Object.freeze(this);
  }

  get summary() {
    return [this.composition, this.gsm && `${this.gsm} GSM`, this.hub].filter(Boolean);
  }

  offersColor(name) {
    return this.palette.some((color) => color.name === name);
  }

  toEstimateSpec(selection) {
    if (selection.colorMode !== 'stock' || !this.#estimateColors.has(selection.color) || !this.gsm) return null;
    const name = rateKeys.find(([pattern]) => pattern.test(this.name))?.[1];
    return name ? { name, gsm: this.gsm, composition: this.composition } : null;
  }
}

export function sharedFabricHubs(selections, fabrics) {
  let shared = null;
  for (const { assetId } of selections) {
    const hubs = fabrics.find((fabric) => fabric.id === assetId)?.sourcingHubs;
    if (!hubs?.length) continue;
    shared = shared ? shared.filter((hub) => hubs.includes(hub)) : hubs;
  }
  return shared;
}

export function validateFabricSelection(selection, fabric) {
  if (!fabricPlacements.includes(selection.placement)) return 'Choose where this fabric will be used.';
  if (selection.placement === 'Others' && !selection.customPlacement?.trim()) return 'Enter a custom fabric placement.';
  if (selection.colorMode === 'stock') {
    return fabric?.offersColor(selection.color) ? '' : 'Choose a color from the fabric palette.';
  }
  if (!selection.color?.trim() && !selection.tcx?.trim()) return 'Choose a palette color or enter a color name or TCX code.';
  if (selection.tcx?.trim() && !/^\d{2}-\d{4}(?:\s*TCX)?$/i.test(selection.tcx.trim())) return 'Enter a TCX code in the format 19-4052 TCX.';
  return '';
}
