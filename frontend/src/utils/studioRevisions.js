import api from '../api/client';
import { compactImage, splitImage } from './mockupStudio';

const getPath = (projectId, revisionId) => `/mockup-studio/projects/${encodeURIComponent(projectId)}/revisions/${encodeURIComponent(revisionId)}`;

export function mergeAccountRevisions(localProjects, records) {
  const projects = new Map(localProjects.map((project) => [project.id, project]));
  for (const { projectId, revisionId, title, mode, time, parent, prompt, paired, thumbnail } of records) {
    const previous = projects.get(projectId);
    const revisions = [...(previous?.revisions || [])];
    const index = revisions.findIndex(({ id }) => id === revisionId);
    if (index < 0) revisions.push({ id: revisionId, time, parent, prompt, paired, image: thumbnail, cached: false, synced: true });
    else revisions[index] = { ...revisions[index], synced: true };
    revisions.sort((a, b) => a.time.localeCompare(b.time));
    projects.set(projectId, { id: projectId, title, mode, time: revisions.at(-1).time, revisions });
  }
  return [...projects.values()];
}

export async function loadAccountRevision(projectId, entry) {
  if (entry.cached !== false) return entry;
  const { data } = await api.get(getPath(projectId, entry.id), { timeout: 15_000 });
  return { ...entry, ...data.content, cached: true };
}

export async function getSavedMockupViews({ projectId, revisionId, paired }) {
  const entry = await loadAccountRevision(projectId, { id: revisionId, cached: false });
  const preview = await compactImage(entry.image);
  const [front, back] = paired ? await splitImage(preview) : [preview];
  return { front: { src: front }, back: back ? { src: back } : null };
}

const isImageData = (src) => /^data:image\/(?:png|jpeg|webp);base64,/.test(src);
const materialize = (src) => isImageData(src) && src.length <= 1_800_000 ? src : compactImage(src, 1600);

export async function putAccountRevision(project, revision) {
  if (revision.synced) return revision;
  const { id, time, parent, prompt, paired, image, baseImage, layers = [], specs = [], spin } = revision;
  const content = {
    image: isImageData(image) ? image : await materialize(image),
    baseImage: baseImage ? await materialize(baseImage) : undefined,
    layers: await Promise.all(layers.map(async (layer) => ({ ...layer, image: await materialize(layer.image) }))),
    specs,
    spin,
  };
  const thumbnail = await compactImage(content.image, 240);
  const payload = { title: project.title, mode: project.mode, time, parent, prompt, paired, thumbnail, content };
  if (JSON.stringify(payload).length > 9_500_000) throw new Error('This version is too large to save to your account. Reduce the image size or the number of artwork layers.');
  await api.put(getPath(project.id, id), payload, { timeout: 30_000 });
  return { ...revision, ...content, synced: true };
}
