import { Box, Layers, Palette, Ruler, Scissors, Shirt, UserRound } from 'lucide-react';
import { buildWorkspaceLibrary, styleKey } from './workspaceLibrary.mjs';

const materialCards = (items) => items.map(([id, group, name, image]) => ({ id, group, name, image }));
const roles = { Fits: 'fit', Construction: 'construction', Trims: 'trim', Fabrics: 'fabric' };

export const libraryCategories = [
  { key: 'base', label: 'Mockups', icon: Shirt },
  { key: 'fit', label: 'Fits', icon: Ruler },
  { key: 'construction', label: 'Construction', icon: Box },
  { key: 'trim', label: 'Trims', icon: Scissors },
  { key: 'fabric', label: 'Fabrics', icon: Layers },
  { key: 'graphic', label: 'Graphics', icon: Palette },
  { key: 'avatar', label: 'Avatars', icon: UserRound },
];

const featuredGarments = [
  'Bomber Jacket Regular', 'T-Shirt Regular', 'Track Jacket Raglan', 'Hoodie Regular',
].map(styleKey);

export function buildStudioCatalog({ catalog, materials, construction, catalogDetails, fabricOptions }) {
  const records = buildWorkspaceLibrary({
    fabrics: materialCards(materials.fabrics),
    trims: materialCards(materials.trims),
    construction,
  }, catalogDetails, materials.explicitProductUses, catalog.styles, fabricOptions);
  const garments = catalog.styles.filter(({ image }) => image).map(({ name, image, category }) => ({
    id: `studio-base-${styleKey(name)}`, name, image, category, role: 'base', catalog: true,
  }));

  return [
    ...catalog.exampleProducts.filter(({ images }) => images?.front).map(({ id, name, images }) => ({
      id: `studio-example-${id}`, name, image: images.front, backImage: images.back,
      category: 'Workspace example', role: 'base', catalog: true,
    })),
    ...featuredGarments.flatMap((key) => garments.filter(({ name }) => styleKey(name) === key)),
    ...garments.filter(({ name }) => !featuredGarments.includes(styleKey(name))),
    ...Array.from(records.values()).filter(({ type }) => Object.hasOwn(roles, type)).map((record) => ({
      ...record,
      role: roles[record.type],
      catalog: true,
      image: record.image || record.measurementCards?.flatMap(({ images = [] }) => images)[0]?.src,
    })),
  ];
}

export const specSections = { fit: 'fits', construction: 'construction', trim: 'trims', fabric: 'fabrics' };
export function techPackCatalogItem(selection, studioCatalog) {
  if (selection.role === 'fit') {
    const asset = studioCatalog.find(({ id }) => id === selection.id);
    return { id: selection.id, assetId: selection.id, name: selection.name, unit: asset?.unit || 'cm', cards: asset?.measurementCards || [] };
  }
  return { assetId: selection.id, name: selection.name };
}
