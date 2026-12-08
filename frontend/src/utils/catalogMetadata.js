const localCatalog = import.meta.glob([
  '../data/labwearos-import.json',
  '../data/labwearos-library.json',
  '../data/labwearos-materials.json',
  '../data/labwearos-construction.js',
  '../data/labwearos-details.json',
  '../data/labwearos-fabric-options.json',
  '../data/labwearos-material-compatibility.json',
], { eager: true, import: 'default' });

const bundled = {
  catalog: localCatalog['../data/labwearos-import.json'] ?? { styles: [], exampleProducts: [] },
  libraryIndex: localCatalog['../data/labwearos-library.json'] ?? { categories: [] },
  materials: localCatalog['../data/labwearos-materials.json'] ?? { fabrics: [], trims: [], packaging: [], explicitProductUses: [] },
  construction: localCatalog['../data/labwearos-construction.js'] ?? [],
  catalogDetails: localCatalog['../data/labwearos-details.json'] ?? [],
  fabricOptions: localCatalog['../data/labwearos-fabric-options.json'] ?? {},
  materialCompatibility: localCatalog['../data/labwearos-material-compatibility.json'] ?? { profiles: {}, styles: {}, fabricHubs: {} },
};
import { useEffect, useSyncExternalStore } from 'react';
import api from '../api/client';


const listeners = new Set();
let snapshot = { metadata: bundled, status: Object.keys(localCatalog).length === Object.keys(bundled).length ? 'ready' : 'idle' };
let request = null;

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => snapshot;

function publish(metadata, status) {
  snapshot = { metadata, status };
  listeners.forEach((listener) => listener());
}

export function loadCatalogMetadata() {
  if (snapshot.status === 'ready') return;
  if (!request) {
    request = api.get('/catalog-media/metadata', { timeout: 10000 })
      .then(({ data }) => {
        const lists = [data?.catalog?.styles, data?.catalog?.exampleProducts, data?.libraryIndex?.categories,
          data?.materials?.fabrics, data?.materials?.trims, data?.materials?.packaging, data?.materials?.explicitProductUses,
          data?.construction, data?.catalogDetails];
        if (!lists.every(Array.isArray) || !data.fabricOptions || !data.materialCompatibility?.profiles || !data.materialCompatibility?.styles) {
          throw new Error('Unexpected catalog metadata');
        }
        publish(data, 'ready');
      })
      .catch(() => publish(bundled, 'unavailable'))
      .finally(() => { request = null; });
    publish(bundled, 'loading');
  }
  return request;
}

export function useCatalogMetadata() {
  const state = useSyncExternalStore(subscribe, getSnapshot);
  useEffect(() => { loadCatalogMetadata(); }, []);
  return state;
}
