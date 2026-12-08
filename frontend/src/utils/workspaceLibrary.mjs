import { Fabric } from './fabric.mjs';

export { workspaceLibraryPath } from './brandWorkspaceRoutes.mjs';
export const libraryTypes = ['Fits', 'Fabrics', 'Trims', 'Labels', 'Packaging', 'Construction'];

export function styleKey(value) {
  return (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function fitThumbnail(detail, styles) {
  if (detail.type !== 'Fits' || !detail.productCategories?.length) return undefined;
  const assignedStyles = new Set(detail.productCategories.flatMap(({ name, fit }) =>
    name && fit ? [styleKey(`${name} ${fit}`)] : []
  ));
  const images = new Set(styles.filter(({ name, image }) => image && assignedStyles.has(styleKey(name))).map(({ image }) => image));
  return images.size === 1 ? images.values().next().value : undefined;
}

export function buildWorkspaceLibrary(catalogAssets, details, explicitUses = [], styles = [], fabricDetails = {}, fabricHubs = {}) {
  const uses = new Map(explicitUses.map(({ assetId, use }) => [assetId, use]));
  const records = new Map();
  for (const type of libraryTypes) {
    for (const asset of catalogAssets[type.toLowerCase()] || []) {
      const key = asset.id.toUpperCase();
      const previous = records.get(key);
      const membership = { type, category: asset.group };
      if (previous) previous.memberships.push(membership);
      else records.set(key, {
        ...asset,
        type,
        category: asset.group,
        memberships: [membership],
        explicitUse: uses.get(asset.id),
        coverage: asset.id.startsWith('sayrab-') ? 'local' : 'card',
      });
    }
  }
  for (const detail of details) {
    const key = detail.id.toUpperCase();
    const previous = records.get(key);
    const memberships = new Map([
      ...(previous?.memberships || []),
      ...(detail.memberships?.length ? detail.memberships : [{ type: detail.type, category: detail.category }]),
    ].map((group) => [`${group.type}\0${group.category}`, group]));
    records.set(key, {
      ...previous,
      ...detail,
      group: previous?.group || detail.category,
      image: detail.image || previous?.image || fitThumbnail(detail, styles),
      memberships: [...memberships.values()],
    });
  }

  const fitImages = new Set(
    [...records.values()].filter(({ type }) => type === 'Fits').map(({ image }) => image)
  );
  for (const { name, category, image } of styles) {
    if (!image || category === 'Empty Tech Pack' || fitImages.has(image)) continue;
    const filename = image.slice(image.lastIndexOf('/') + 1);
    const id = `sayrab-fit-${filename.replace(/\.[^.]+$/, '')}`;
    records.set(id.toUpperCase(), {
      id,
      name,
      type: 'Fits',
      category,
      image,
      memberships: [{ type: 'Fits', category }],
      coverage: 'style',
    });
  }

  const fabricPalette = Object.freeze((fabricDetails['LWS-FB14']?.colors || []).map((color) => Object.freeze({ ...color })));
  for (const [id, record] of records) {
    if (record.type === 'Fabrics') records.set(id, new Fabric({ ...record, sourcingHubs: fabricHubs[id] }, fabricDetails[id], fabricPalette));
  }
  return records;
}

export function libraryGroups(records, type, query, sourceGroups = []) {
  const needle = query.trim().toLowerCase();
  const groups = new Map(sourceGroups.map(([name, sourceCount]) => [name, { name, sourceCount, items: [] }]));
  for (const record of records.values()) {
    for (const { type: membershipType, category } of record.memberships) {
      if (membershipType !== type) continue;
      if (!groups.has(category)) groups.set(category, { name: category, items: [] });
      const productNames = (record.productCategories || []).map(({ name }) => name);
      if ([record.name, record.id, category, ...productNames].join(' ').toLowerCase().includes(needle)) {
        groups.get(category).items.push(record);
      }
    }
  }
  return [...groups.values()].filter(({ items, sourceCount }) => items.length || (!needle && sourceCount > 0));
}

export function buildMaterialPickers(compatibility, records) {
  const profiles = new Map(Object.entries(compatibility.profiles).map(([id, profile]) => [
    id,
    Object.fromEntries(Object.entries(profile).map(([type, references]) => [
      type, references.map((reference) => records.get(reference)).filter(Boolean),
    ])),
  ]));
  return new Map(Object.entries(compatibility.styles).map(([style, { profile }]) => [style, profiles.get(profile)]));
}
