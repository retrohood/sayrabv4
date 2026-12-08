const localCatalog = import.meta.glob([
  '../data/labwearos-details.json',
  '../data/labwearos-fabric-options.json',
  '../data/labwearos-material-compatibility.json',
], { eager: true, import: 'default' });

export const catalogDetails = localCatalog['../data/labwearos-details.json'] ?? [];
export const fabricOptions = localCatalog['../data/labwearos-fabric-options.json'] ?? {};
export const materialCompatibility = localCatalog['../data/labwearos-material-compatibility.json'] ?? {
  profiles: {},
  styles: {},
  fabricHubs: {},
};
