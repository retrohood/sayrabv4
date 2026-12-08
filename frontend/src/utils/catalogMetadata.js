const localCatalog = import.meta.glob([
  '../data/labwearos-import.json',
  '../data/labwearos-library.json',
  '../data/labwearos-materials.json',
  '../data/labwearos-construction.js',
  '../data/labwearos-details.json',
  '../data/labwearos-fabric-options.json',
  '../data/labwearos-material-compatibility.json',
], { eager: true, import: 'default' });

export const catalog = localCatalog['../data/labwearos-import.json'] ?? { styles: [], exampleProducts: [] };
export const libraryIndex = localCatalog['../data/labwearos-library.json'] ?? { categories: [] };
export const materials = localCatalog['../data/labwearos-materials.json'] ?? {
  fabrics: [],
  trims: [],
  packaging: [],
  explicitProductUses: [],
};
export const construction = localCatalog['../data/labwearos-construction.js'] ?? [];
export const catalogDetails = localCatalog['../data/labwearos-details.json'] ?? [];
export const fabricOptions = localCatalog['../data/labwearos-fabric-options.json'] ?? {};
export const materialCompatibility = localCatalog['../data/labwearos-material-compatibility.json'] ?? {
  profiles: {},
  styles: {},
  fabricHubs: {},
};
