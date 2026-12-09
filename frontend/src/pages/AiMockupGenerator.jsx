import { CatalogImage } from '../components/CatalogMedia';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, Brush, Camera, Check, ChevronRight, Download, Ellipsis, Eraser, Eye, EyeOff, FileText, History,
  Images, Layers, Link2, LoaderCircle, Mic, Palette, Pencil, Plus, Redo2, Rotate3D, Save,
  Shirt, SlidersHorizontal, Sparkles, Spline, Undo2, Upload, X,
} from 'lucide-react';
import api from '../api/client';
import MockupStage from '../components/MockupStage';
import StudioLibrary, { StudioAssetDetails } from '../components/StudioLibrary';
import { useAuth } from '../context/AuthContext';
import { canAccessBrandWorkspace } from '../utils/brandWorkspaceRoutes.mjs';
import { newWorkflow, productWorkspacePath, withSection } from '../utils/productWorkflow.mjs';
import { buildStudioCatalog, libraryCategories, specSections, techPackCatalogItem } from '../utils/mockupCatalog.mjs';
import { useCatalogMetadata } from '../utils/catalogMetadata';
import { loadAccountRevision, mergeAccountRevisions, putAccountRevision } from '../utils/studioRevisions';
import { defaultOpenAiSettings, openAiInputImage, requestStudioImages, sizeLabels, validOpenAiSize } from '../utils/openAiStudioSettings';
import './mockupGenerator.css';
import {
  combineMockupViews, compactImage, compositeImage, downloadImage, downloadTurntable, graphicStyles, imageMarkup, logoStyles, modes, newDraft,
  newStudio, readStudio, readUpload, removeWhiteBackground, saveStudio, splitImage, styles,
} from '../utils/mockupStudio';

const button = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-xl border border-[#dce5d9] bg-white px-3 py-2 text-xs font-bold text-[#172033] hover:bg-[#f1f7ee] disabled:cursor-not-allowed disabled:opacity-50';
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#367c35] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#2d692c] disabled:cursor-not-allowed disabled:opacity-50';
const field = 'w-full rounded-xl border border-[#dce5d9] bg-white px-3 py-2 text-sm text-[#172033] focus:border-[#367c35] focus:outline-none focus:ring-2 focus:ring-[#89ca2e]/35';
const assetRoles = { base: 'Garment base', fabric: 'Fabric', graphic: 'Graphic', avatar: 'Avatar' };
const revisionTag = (index) => index === 0 ? 'Original' : `V${index}`;
const uid = () => crypto.randomUUID();
const defaultRenderSizes = ['1K', '2K', '4K'];
const compactStudio = '(max-width: 1023px)';
const generators = [['mockup', Shirt], ['cad', Pencil], ['fabric', Layers], ['graphic', Palette]];
const assetTabs = ['fabric', 'graphic', 'base'].map((key) => ({
  ...libraryCategories.find((category) => category.key === key),
  ...(key === 'base' && { label: 'Bases' }),
}));
const drawingTools = [
  ['brush', 'Brush', Brush, 'Paint the region you want to change'],
  ['line', 'Line', Spline, 'Draw a guide for the seam or detail'],
  ['erase', 'Eraser', Eraser, 'Erase part of the painted region'],
];

function StudioControl({ icon: Icon, label, tip = label, caption, badge, ...props }) {
  const description = useId();
  const [dismissed, setDismissed] = useState(false);
  return <span className="studio-control" onPointerLeave={() => setDismissed(false)}>
    <button type="button" aria-label={label} aria-describedby={tip === label || dismissed ? undefined : description} {...props}
      onBlur={() => setDismissed(false)} onKeyDown={(event) => { if (event.key === 'Escape') setDismissed(true); }}>
      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
      {caption && <span>{caption}</span>}
      {badge > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-[#367c35] px-1 text-[10px] font-black text-white" aria-hidden="true">{badge}</span>}
    </button>
    <span id={description} role="tooltip" className="studio-tooltip" hidden={dismissed}>{tip}</span>
  </span>;
}

function Dialog({ title, onClose, children, wide = false }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} aria-label={title} className={`fixed m-auto max-h-[90vh] w-[calc(100%-2rem)] rounded-2xl border border-[#e5e9e3] bg-white p-0 text-[#172033] shadow-2xl backdrop:bg-[#10182b]/55 ${wide ? 'max-w-5xl' : 'max-w-lg'}`}
    onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="p-4 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg font-black tracking-tight text-[#10182b]">{title}</h2><button type="button" aria-label="Close" onClick={onClose} className={button}><X size={17} /></button></div>
      {children}
    </div>
  </dialog>;
}

function InspectorDrawer({ onClose, children }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} className="studio-drawer" aria-label="Studio inspector"
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    {children}
  </dialog>;
}

function SelectField({ label, value, options, onChange, disabled }) {
  const id = useId();
  return <div className="grid gap-1.5 text-xs font-bold text-[#475569]">
    <label htmlFor={id}>{label}</label>
    <select id={id} className={field} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
      {options.map((option) => typeof option === 'string' ? <option key={option}>{option}</option> : <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </div>;
}

const namedOptions = (values) => values.map((value) => ({
  value, label: value === 'xhigh' ? 'Extra high' : value[0].toUpperCase() + value.slice(1),
}));

function OpenAiSizeFields({ settings, change, capabilities }) {
  return <>
    <SelectField label="Size & orientation" value={settings.size}
      options={[...capabilities.sizes, 'custom'].map((value) => ({ value, label: sizeLabels[value] || 'Custom' }))}
      onChange={(size) => change({ size })} />
    {settings.size === 'custom' && <>
      <div className="grid grid-cols-2 gap-2">
        {['width', 'height'].map((dimension) => <label key={dimension} className="grid gap-1 text-xs font-bold capitalize text-[#475569]">
          {dimension} (px)
          <input className={field} type="number" min="16" max={capabilities.sizeLimits.edge} step={capabilities.sizeLimits.multiple}
            value={settings[dimension]} onChange={(event) => change({ [dimension]: event.target.value })} />
        </label>)}
      </div>
      {!validOpenAiSize(settings, capabilities.sizeLimits) && <p className="text-xs text-[#9c341d]">Use multiples of 16, up to 3840 px per side, with a 3:1 maximum aspect ratio and 655,360 to 8,294,400 pixels.</p>}
    </>}
  </>;
}

function OpenAiRenderSettings({ capabilities, settings, change, count, changeCount }) {
  return <div className="space-y-4">
    <label className="grid gap-1.5 text-xs font-bold text-[#475569]">Model<input className={field} readOnly value={capabilities.model} /></label>
    <fieldset className="grid gap-3 border-t border-[#e5e9e3] pt-2">
      <legend className="pr-2 text-sm font-extrabold">Image settings</legend>
      <OpenAiSizeFields {...{ capabilities, settings, change }} />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Quality" value={settings.quality} options={namedOptions(capabilities.qualities)} onChange={(quality) => change({ quality })} />
        <SelectField label="Complexity" value={settings.complexity} options={namedOptions(capabilities.complexities)} onChange={(complexity) => change({ complexity })} />
      </div>
      <label className="grid gap-1 text-xs font-bold text-[#475569]">
        <span className="flex justify-between">Number of images <output>{count}</output></span>
        <input type="range" min={1} max={3} value={count} onChange={(event) => changeCount(Number(event.target.value))} className="accent-[#367c35]" />
      </label>
    </fieldset>
    <fieldset className="grid grid-cols-2 gap-3 border-t border-[#e5e9e3] pt-2">
      <legend className="pr-2 text-sm font-extrabold">Advanced</legend>
      <SelectField label="Output format" value={settings.outputFormat} options={capabilities.formats.filter((format) => format !== 'jpeg' || settings.background !== 'transparent')
        .map((value) => ({ value, label: value === 'webp' ? 'WebP' : value.toUpperCase() }))} onChange={(outputFormat) => change({ outputFormat })} />
      <SelectField label="Background" value={settings.background} options={namedOptions(capabilities.backgrounds)} onChange={(background) =>
        change({ background, ...(background === 'transparent' && settings.outputFormat === 'jpeg' ? { outputFormat: 'png' } : {}) })} />
      <SelectField label="Moderation" value={settings.moderation} options={namedOptions(capabilities.moderationLevels)} onChange={(moderation) => change({ moderation })} />
      <SelectField label="Partial images" value={String(settings.partialImages)} options={[{ value: '0', label: 'None' }, '1', '2', '3']}
        onChange={(partialImages) => change({ partialImages: Number(partialImages) })} />
    </fieldset>
  </div>;
}

function RenderSettings({ mode, settings, change, editing, renderSizes }) {
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
    <SelectField label="Engine" value={settings.quality} options={[{ value: 'fast', label: 'Fast' }, { value: 'detail', label: 'Detail' }]} onChange={(value) => change({ quality: value })} />
    <SelectField label="Resolution" value={settings.size} options={renderSizes} onChange={(value) => change({ size: value })} />
    <SelectField label="Aspect ratio" value={settings.ratio} options={['1:1', '3:2', '2:3', '4:3', '16:9']} onChange={(value) => change({ ratio: value })} />
    <SelectField label="Images" value={editing ? '1' : String(settings.count)} options={['1', '2', '3']} disabled={editing} onChange={(value) => change({ count: Number(value) })} />
    {['mockup', 'campaign'].includes(mode) && <SelectField label="Background" value={settings.background} options={['White', 'Light gray', 'Black', 'Scene from prompt']} onChange={(value) => change({ background: value })} />}
    {mode === 'graphic' && <>
      <SelectField label="Graphic type" value={settings.type} options={['Placed', 'All-over', 'Logo']} onChange={(value) => change({ type: value, style: 'None' })} />
      <SelectField label="Graphic style" value={settings.style} options={settings.type === 'Logo' ? logoStyles : graphicStyles} onChange={(value) => change({ style: value })} />
    </>}
    {mode === 'campaign' && <>
      <SelectField label="Style" value={settings.style} options={styles} onChange={(value) => change({ style: value })} />
      <SelectField label="Model" value={settings.model} options={['Ghost mannequin', 'On model', 'Flat lay', 'Hanging']} onChange={(value) => change({ model: value })} />
      <SelectField label="View" value={settings.view} options={['Front', 'Back', 'Three-quarter', 'Detail']} onChange={(value) => change({ view: value })} />
    </>}
    {['fabric', 'graphic'].includes(mode) && <label className="grid gap-1.5 text-xs font-bold text-[#475569]">Color or Pantone TCX<input className={field} value={settings.color} placeholder="#667651 or TCX code" onChange={(event) => change({ color: event.target.value })} /></label>}
  </div>;
}

export default function AiMockupGenerator() {
  const { user, loading } = useAuth();
  const owner = !user ? 'guest' : user._id === 'demo-user-local' ? `${user._id}:${user.email || ''}` : user._id;
  if (loading) return <div className="p-12 text-center text-sm text-[#64748b]">Opening the design studio…</div>;
  return <Studio key={owner} owner={owner} user={user} />;
}

function Studio({ owner, user }) {
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const { metadata, status: catalogStatus } = useCatalogMetadata();
  const studioCatalog = useMemo(() => buildStudioCatalog(metadata), [metadata]);
  const [studio, setStudio] = useState(null);
  const [imageService, setImageService] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [partialPreview, setPartialPreview] = useState(null);
  const [panel, setPanel] = useState('assets');
  const [filter, setFilter] = useState('base');
  const [compact, setCompact] = useState(() => window.matchMedia(compactStudio).matches);
  const [inspectorExpanded, setInspectorExpanded] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tool, setTool] = useState(null);
  const [brushSize, setBrushSize] = useState(5);
  const [redo, setRedo] = useState([]);
  const [layerId, setLayerId] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [spin, setSpin] = useState(false);
  const pending = useRef(false);
  const input = useRef(null);
  const composer = useRef(null);
  const canvasArea = useRef(null);
  const uploadIntent = useRef({ role: 'base', use: 'source' });
  const saveQueue = useRef(Promise.resolve());
  const savedSnapshot = useRef(null);
  const pendingVersion = useRef(null);
  const canGenerate = canAccessBrandWorkspace(user);

  useEffect(() => {
    const query = window.matchMedia(compactStudio);
    const onResize = (event) => { setCompact(event.matches); setDrawerOpen(false); };
    query.addEventListener('change', onResize);
    return () => query.removeEventListener('change', onResize);
  }, []);

  useEffect(() => {
    let alive = true;
    const local = readStudio(owner).catch(() => {
      if (alive) setError('Browser storage is unavailable.');
      return newStudio();
    });
    const account = canGenerate ? api.get('/mockup-studio/revisions', { timeout: 7000 }).then(({ data }) => data).catch(() => []) : [];
    Promise.all([local, account]).then(([value, records]) => {
      if (!alive) return;
      setStudio({ ...value, projects: mergeAccountRevisions(value.projects, records) });
    });
    api.get('/mockup-studio/status')
      .then(({ data }) => { if (alive) setImageService(data); })
      .catch(() => { if (alive) setImageService({ configured: false }); });
    return () => { alive = false; };
  }, [owner, canGenerate]);

  useEffect(() => {
    const projectId = search.get('project');
    const revisionId = search.get('revision');
    if (!studio || !projectId || !revisionId) return;
    const entry = studio.projects.find(({ id }) => id === projectId);
    const selected = entry?.revisions.find(({ id }) => id === revisionId);
    setSearch({}, { replace: true });
    if (selected) chooseVersion(entry, selected);
    else setError('The original Studio version is unavailable. The product still has its saved mockup.');
  }, [search, studio]);

  useEffect(() => {
    if (!studio) return;
    const previous = savedSnapshot.current;
    savedSnapshot.current = studio;
    if (!previous || previous === studio) return;
    saveQueue.current = saveQueue.current.catch(() => {}).then(() => saveStudio(owner, studio, previous));
    saveQueue.current.catch(() => setError('The studio could not save this change to browser storage.'));
  }, [owner, studio]);

  if (!studio) return <div className="p-12 text-center text-sm text-[#64748b]">Opening the design studio…</div>;

  const { mode, projects, assets, drafts } = studio;
  const draft = drafts[mode] || newDraft(mode);
  const project = projects.find(({ id }) => id === draft.projectId);
  const revision = project?.revisions.find(({ id }) => id === draft.revisionId);
  const configured = imageService?.configured ?? null;
  const openAiCapabilities = imageService?.imageOptions;
  const useOpenAi = imageService?.provider === 'openai' && Boolean(openAiCapabilities);
  const renderSizes = imageService?.sizes ?? defaultRenderSizes;
  const renderSize = (requested) => renderSizes.includes(requested) ? requested : renderSizes.at(-1);
  const settings = { ...draft.settings, size: renderSize(draft.settings.size) };
  const openAiSettings = { ...defaultOpenAiSettings, ...draft.settings.openAi };
  const specs = draft.specs || revision?.specs || [];
  const activeShare = revision?.share && new Date(revision.share.expiresAt) > new Date() ? revision.share : null;
  const isDrawing = Boolean(tool);
  const lineCount = draft.strokes.filter(({ kind }) => kind === 'line').length;
  const brushMarks = draft.strokes.some(({ kind }) => kind === 'brush');
  const showMarkedPrompt = !spin && ((tool === 'line' && lineCount > 0) || (tool !== 'line' && tool !== null && brushMarks) || (!tool && brushMarks && lineCount === 0));
  const baseImage = draft.layers.some(({ hidden }) => !hidden) && revision;
  const renderedImage = () => revision.baseImage || baseImage
    ? compositeImage(revision.baseImage || revision.image, { layers: draft.layers })
    : revision.image;
  const allAssets = [...assets, ...projects.flatMap((item) => item.revisions.map((entry, index) => ({
    id: entry.id, projectId: item.id, name: `${item.title} · ${revisionTag(index)}`,
    role: ['fabric', 'graphic'].includes(item.mode) ? item.mode : 'base', kind: item.mode === 'cad' ? 'flat' : 'mockup',
    image: entry.image, revisionId: entry.id, cached: entry.cached, origin: 'Saved design',
  })).reverse()), ...studioCatalog];

  function updateDraft(change, target = mode) {
    setStudio((current) => {
      const previous = current.drafts[target] || newDraft(target);
      return { ...current, drafts: { ...current.drafts, [target]: typeof change === 'function' ? change(previous) : { ...previous, ...change } } };
    });
  }

  function resetTools() { setTool(null); setRedo([]); setLayerId(null); setSpin(false); }
  function openInspector() {
    if (compact) setDrawerOpen(true);
    else setInspectorExpanded(true);
  }

  function browseAssets(role = filter, reveal = false) {
    setFilter(role);
    setPanel('assets');
    if (reveal) openInspector();
  }

  function showStage() {
    if (compact) requestAnimationFrame(() => canvasArea.current?.scrollIntoView({ block: 'start' }));
  }

  function changeMode(next, carried = null) {
    resetTools(); setError(''); setNote('');
    browseAssets(next === 'fabric' || next === 'graphic' ? next : 'base');
    setStudio((current) => ({ ...current, mode: next, drafts: carried ? { ...current.drafts, [next]: { ...newDraft(next), refs: [carried], specs } } : current.drafts }));
  }
  function clearDraft(target = mode) {
    resetTools(); setError(''); setNote(''); setDrawerOpen(false);
    browseAssets(target === 'fabric' || target === 'graphic' ? target : 'base');
    setStudio((current) => ({ ...current, mode: target, drafts: { ...current.drafts, [target]: newDraft(target) } }));
    requestAnimationFrame(() => composer.current?.focus());
  }

  function addRevisions(images, { title, target = mode, sourceProject = null, parent = null, prompt = '', paired = false } = {}) {
    const time = new Date().toISOString();
    const id = sourceProject || uid();
    const next = images.map((image) => ({ id: uid(), image, parent, prompt, time, paired, specs }));
    const entryTitle = projects.find((item) => item.id === id)?.title || title || `${modes[target].label} study`;
    setStudio((current) => {
      const previous = current.projects.find((item) => item.id === id);
      const entry = { id, title: entryTitle, mode: target, time, revisions: [...(previous?.revisions || []), ...next] };
      const previousDraft = current.drafts[target] || newDraft(target);
      return { ...current, projects: [entry, ...current.projects.filter((item) => item.id !== id)], drafts: { ...current.drafts, [target]: {
        ...previousDraft, projectId: id, revisionId: next[0].id, prompt: '', refs: [], specs, strokes: [], layers: [],
      } } };
    });
    resetTools(); setPanel('versions');
    return { id, title: entryTitle, mode: target, revisions: next };
  }

  function chooseVersion(item, selected) {
    if (selected.cached === false) {
      return task('Opening design…', async () => {
        const full = await loadAccountRevision(item.id, selected);
        storeVersion(item.id, full);
        activateVersion(item, full);
      });
    }
    activateVersion(item, selected);
  }

  function activateVersion(item, selected) {
    resetTools(); setError(''); setNote('');
    setStudio((current) => {
      const previous = current.drafts[item.mode] || newDraft(item.mode);
      const same = previous.revisionId === selected.id && item.revisions.find(({ id }) => id === selected.id)?.cached !== false;
      const next = same ? previous : { ...newDraft(item.mode), settings: previous.settings, projectId: item.id, revisionId: selected.id, specs: selected.specs || [], layers: selected.layers || [] };
      return { ...current, mode: item.mode, drafts: { ...current.drafts, [item.mode]: next } };
    });
    setPanel('versions');
  }

  function storeVersion(projectId, entry) {
    setStudio((current) => ({ ...current, projects: current.projects.map((item) => {
      if (item.id !== projectId) return item;
      const known = item.revisions.some(({ id }) => id === entry.id);
      const revisions = known ? item.revisions.map((existing) => existing.id === entry.id ? entry : existing) : [...item.revisions, entry];
      return { ...item, time: revisions.at(-1).time, revisions };
    }) }));
  }

  async function saveCurrentVersion() {
    // A saved version is immutable. A changed or removed layer creates a child version.
    const changed = JSON.stringify(revision.layers || []) !== JSON.stringify(draft.layers) ||
      JSON.stringify(revision.specs || []) !== JSON.stringify(specs);
    let entry = revision;
    if (changed) {
      const retry = pendingVersion.current;
      if (retry?.revision === revision && retry?.layers === draft.layers && retry?.specs === specs) entry = retry.entry;
      else {
        entry = {
          id: uid(), parent: revision.id, time: new Date().toISOString(), prompt: revision.prompt, paired: revision.paired,
          image: await compactImage(await renderedImage(), 2048), baseImage: draft.layers.length ? revision.baseImage || revision.image : undefined,
          layers: draft.layers, specs,
        };
        pendingVersion.current = { revision, layers: draft.layers, specs, entry };
      }
    }
    for (const previous of project.revisions) {
      if (previous.id === entry.id || previous.synced) continue;
      storeVersion(project.id, await putAccountRevision(project, previous));
    }
    const saved = await putAccountRevision(project, entry);
    storeVersion(project.id, saved);
    updateDraft({ revisionId: saved.id, layers: saved.layers || [], specs: saved.specs || [] });
    pendingVersion.current = null;
    return saved;
  }

  function addReference(asset, role = asset.role === 'base' ? 'reference' : asset.role) {
    if (draft.refs.length >= 3 && !draft.refs.some((item) => item.id === asset.id && item.role === role)) { setError('You can attach up to three references.'); return; }
    updateDraft((previous) => ({ ...previous, refs: [...previous.refs.filter((item) => !(item.id === asset.id && item.role === role)), { ...asset, role }] }));
    setNote(`${asset.name} attached.`);
  }

  function addSpec(asset) {
    const entry = { id: asset.id, name: asset.name, role: asset.role };
    if (specs.some(({ id }) => id === entry.id)) return;
    const retained = asset.role === 'fit' ? specs.filter(({ role }) => role !== 'fit') : specs;
    if (retained.length >= 8) { setError('A design can include up to eight product specifications.'); return; }
    updateDraft({ specs: [...retained, entry] });
    setNote(`${asset.name} added to the product specifications.`);
  }

  function prepareRegion(mark) {
    const { asset, color, region, type } = dialog;
    const area = mark ? 'the marked area' : region;
    if (asset) {
      addReference(asset);
      if (asset.catalog) addSpec(asset);
    }
    updateDraft({ prompt: type === 'color' ? `Recolor ${area} to ${color}.` : `Apply the attached ${asset.name} fabric to ${area}.` });
    if (mark) { setTool('brush'); setSpin(false); showStage(); }
    setDialog(null);
    if (!mark) composer.current.focus();
  }

  function openSource(asset) {
    showStage();
    const saved = projects.find((item) => item.id === (asset.projectId || asset.id) && item.mode === mode);
    if (saved) chooseVersion(saved, asset.fullRevision || saved.revisions.find((item) => item.id === asset.revisionId) || saved.revisions.at(-1));
    else if (asset.backImage && mode === 'mockup') return task('Opening mockup…', async () => {
      addRevisions([await combineMockupViews(asset.image, asset.backImage)], { title: asset.name, paired: true });
    });
    else addRevisions([asset.image], { title: asset.name });
  }

  function placeGraphic(asset, point = { x: 0.5, y: 0.42 }) {
    const layer = { id: uid(), name: asset.name, image: asset.image, width: 0.25, rotation: 0, ...point, hidden: false };
    setTool(null); setSpin(false); setPanel('versions'); setLayerId(layer.id);
    updateDraft((previous) => ({ ...previous, layers: [...previous.layers, layer] }));
  }

  async function pickAsset(asset, point = null) {
    if (asset.cached === false) {
      try {
        const item = projects.find(({ id }) => id === asset.projectId);
        const full = await loadAccountRevision(item.id, item.revisions.find(({ id }) => id === asset.revisionId));
        storeVersion(item.id, full);
        asset = { ...asset, image: full.image, cached: true, fullRevision: full };
      } catch (ex) {
        setError(ex.response?.data?.message || 'Could not open the saved design.');
        return;
      }
    }
    setDrawerOpen(false);
    if (asset.catalog && Object.hasOwn(specSections, asset.role)) {
      if (point && asset.role === 'fabric' && revision && mode === 'mockup' && asset.image) return setDialog({ type: 'fabric', asset, region: '' });
      if (point) return addSpec(asset);
      return setDialog({ type: 'catalog', asset });
    }
    if (point) {
      if (asset.role === 'base') return mode === 'campaign' ? setDialog({ type: 'asset', asset }) : openSource(asset);
      if (asset.role === 'graphic' && mode === 'mockup' && revision) return placeGraphic(asset, point);
      if (asset.role === 'fabric' && mode === 'mockup' && revision) return setDialog({ type: 'fabric', asset, region: '' });
      return addReference(asset);
    }
    setDialog({ type: 'asset', asset });
  }

  function selectUpload(role, use) {
    uploadIntent.current = { role, use };
    input.current.click();
  }

  async function importFile(file, role, use) {
    if (!file) return;
    setError('');
    try {
      const asset = { id: uid(), role, name: file.name.replace(/\.[^.]+$/, '').slice(0, 100) || 'Untitled asset', image: await readUpload(file) };
      setStudio((current) => ({ ...current, assets: [asset, ...current.assets] }));
      if (use === 'source') openSource(asset);
      if (use === 'reference') addReference(asset);
      if (use === 'library') { browseAssets(role); setNote('Image added to your library.'); }
      setDialog(null);
    } catch (ex) { setError(ex.message); }
  }

  function onDrop(data, point) {
    if (pending.current) return;
    const asset = allAssets.find((item) => item.id === data.getData('application/x-sayrab-asset'));
    if (asset) pickAsset(asset, point);
    else if (data.files.length) importFile(data.files[0], 'base', 'source');
  }

  async function task(label, action) {
    if (pending.current) return;
    pending.current = true; setBusy(label); setError(''); setNote('');
    try { await action(); }
    catch (ex) { setError(ex.response?.data?.message || ex.message || 'Something went wrong. Try again.'); }
    finally { pending.current = false; setBusy(''); setPartialPreview(null); }
  }

  function requestRender(operation = revision ? 'edit' : 'generate', options = {}) {
    if (!canGenerate || !configured || pending.current) return;
    if (operation === 'edit' || operation === 'generate') setPanel('versions');
    const prompt = options.prompt ?? draft.prompt;
    return task(operation === 'spin' ? 'Creating turntable…' : 'Rendering…', async () => {
      const isSpin = operation === 'spin';
      const returning = isSpin || operation === 'upscale';
      const brief = [prompt, !useOpenAi && !returning && ['mockup', 'campaign'].includes(mode) && `Background: ${settings.background}.`,
        operation === 'edit' && lineCount > 0 && `The guide image has ${lineCount} numbered line guides. Match numbered directions to those lines and omit the guide marks and numbers from the result.`,
        !returning && mode === 'campaign' && `Style: ${settings.style}. Presentation: ${settings.model}. View: ${settings.view}.`,
        !returning && mode === 'graphic' && `Graphic type: ${settings.type}. Style: ${settings.style}.`,
        !returning && settings.color && `Target color: ${settings.color}.`, !returning && settings.placement && settings.placement,
        !returning && specs.length > 0 && `Product specifications: ${specs.map(({ role, name }) => `${role} — ${name}`).join('; ')}.`].filter(Boolean).join('\n').slice(0, 3000);
      const references = [];
      const encodeReference = useOpenAi ? openAiInputImage : compactImage;
      if (revision) {
        const source = await renderedImage();
        const inputImage = await encodeReference(source);
        references.push({ role: 'source', image: inputImage });
        if (operation === 'edit' && draft.strokes.length) {
          references.push(useOpenAi
            ? { role: 'markup', image: await imageMarkup(inputImage, draft.strokes) }
            : { role: 'guide', image: await compactImage(await compositeImage(source, { strokes: draft.strokes })) });
        }
      }
      if (!returning) for (const reference of draft.refs) references.push({ role: reference.role, image: await encodeReference(reference.image) });
      const count = ['generate', 'edit'].includes(operation) ? renderCount : 1;
      const ai = { ...openAiSettings, ...options.openAi };
      const imageSettings = useOpenAi ? {
        size: ai.size === 'custom' ? `${Number(ai.width)}x${Number(ai.height)}` : ai.size,
        quality: ai.quality, complexity: ai.complexity, outputFormat: ai.outputFormat,
        background: ai.background, moderation: ai.moderation, partialImages: ai.partialImages,
      } : { ratio: isSpin ? '3:2' : settings.ratio, size: renderSize(options.size || settings.size), quality: settings.quality };
      const data = await requestStudioImages({ mode, operation, prompt: brief, count, references, ...imageSettings }, setPartialPreview);
      setPartialPreview(null);
      if (isSpin) {
        const frames = await splitImage(data.images[0], 4, 2);
        setStudio((current) => ({ ...current, projects: current.projects.map((item) => item.id !== project.id ? item : { ...item, revisions: item.revisions.map((entry) => entry.id === revision.id ? { ...entry, spin: frames } : entry) }) }));
        setSpin(true);
        setNote('Eight generated angles are ready. Drag the preview to turn it.');
      } else {
        const result = addRevisions(data.images, { title: prompt.trim().split(/\n/)[0].slice(0, 64), sourceProject: project?.id, parent: revision?.id, prompt, paired: mode === 'mockup' && (!revision || revision.paired) });
        try {
          for (const entry of result.revisions) storeVersion(result.id, await putAccountRevision(result, entry));
          setNote(data.incomplete ? `Saved ${data.images.length} result(s). ${data.incomplete} render(s) failed.` : 'Result saved to your account.');
        } catch (saveError) {
          setError(saveError.message.startsWith('This version is too large')
            ? 'The full-resolution render is on this device and available to download. It is too large for account storage.'
            : 'The render is on this device. Use Save version to retry saving it to your account.');
        }
      }
    });
  }

  function saveLocalEdit(label, fn) {
    if (!revision) return;
    return task(label, async () => {
      const image = await fn();
      addRevisions([image], { sourceProject: project.id, parent: revision.id, prompt: label.replace(/…$/, ''), paired: revision.paired });
    });
  }

  function handoff(next) {
    if (!revision) return;
    return task('Preparing reference…', async () => {
      changeMode(next, { id: revision.id, name: project.title, image: await renderedImage(), role: ['fabric', 'graphic'].includes(mode) ? mode : 'reference' });
      setNote(`${project.title} attached to ${modes[next].label}.`);
    });
  }

  function setRevisionShare(share) {
    setStudio((current) => ({ ...current, projects: current.projects.map((item) => item.id !== project.id ? item : {
      ...item, revisions: item.revisions.map((entry) => entry.id === revision.id ? { ...entry, share } : entry),
    }) }));
  }

  function createShare(days) {
    return task('Creating link…', async () => {
      const { data } = await api.post('/mockup-studio/shares', { image: await compactImage(await renderedImage()), name: project.title, days });
      setRevisionShare(data);
    });
  }

  function revokeShare() {
    return task('Revoking link…', async () => {
      try { await api.delete(`/mockup-studio/shares/${activeShare.token}`); }
      catch (ex) { if (ex.response?.status !== 404) throw ex; }
      setRevisionShare(null);
    });
  }

  async function createTechPack() {
    if (!revision || !canGenerate) return;
    await task('Creating tech pack…', async () => {
      const saved = await saveCurrentVersion();
      const source = await compactImage(saved.image);
      const [front, back] = saved.paired ? await splitImage(source) : [source];
      let techPack = {
        creationKey: saved.id, title: project.title, styleName: project.title, description: saved.prompt,
        previewImages: [front, back].filter(Boolean), brandSpec: { workflow: { ...newWorkflow(front, back), mockupStudioSource: { projectId: project.id, revisionId: saved.id } } },
      };
      for (const [role, section] of Object.entries(specSections)) {
        const selections = specs.filter((item) => item.role === role).map((item) => techPackCatalogItem(item, studioCatalog));
        if (selections.length) techPack = withSection(techPack, section, selections);
      }
      const { data } = await api.post('/techpacks', techPack);
      navigate(`${productWorkspacePath}/${encodeURIComponent(data._id)}`);
    });
  }

  function dictate() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { setError('Dictation is unavailable in this browser.'); return; }
    const recognition = new Recognition();
    recognition.lang = 'en-US';
    recognition.onresult = ({ results }) => updateDraft((previous) => ({ ...previous, prompt: `${previous.prompt} ${results[0][0].transcript}`.trim().slice(0, 2500) }));
    recognition.onerror = () => setError('Dictation could not start. Check microphone permissions.');
    recognition.start();
  }

  function updateLayer(next) { updateDraft((previous) => ({ ...previous, layers: previous.layers.map((item) => item.id === next.id ? next : item) })); }
  function changeSettings(updates) { updateDraft((previous) => ({ ...previous, settings: { ...previous.settings, ...updates } })); }
  function changeOpenAiSettings(updates) { changeSettings({ openAi: { ...openAiSettings, ...updates } }); }

  const renderCount = revision && !useOpenAi ? 1 : settings.count;
  const openAiSizeValid = !useOpenAi || validOpenAiSize(openAiSettings, openAiCapabilities.sizeLimits);
  const ready = canGenerate && configured && !busy && openAiSizeValid && Boolean(draft.prompt.trim() || draft.refs.length || specs.length || baseImage);
  const dialogOpenAi = { ...openAiSettings,
    ...(dialog?.operation === 'spin' && { size: '1536x1024' }),
    ...(dialog?.operation === 'upscale' && { size: '2560x1440' }),
    ...dialog?.openAi,
  };
  const recent = [...projects].sort((a, b) => b.time.localeCompare(a.time));
  const fileRoles = ['base', 'fabric', 'graphic', 'avatar'];
  const previewRevision = project?.revisions.find(({ id }) => id === dialog?.revisionId) || revision;

  const inspectorVisible = compact ? drawerOpen : inspectorExpanded;
  const revisionCount = Math.max(0, (project?.revisions.length || 1) - 1);
  const rendering = busy === 'Rendering…';
  const inspectorTabs = mode === 'campaign' ? [...assetTabs, libraryCategories.find(({ key }) => key === 'avatar')] : assetTabs;
  const currentTab = inspectorTabs.find(({ key }) => key === filter) || assetTabs.at(-1);
  const spinAction = () => {
    setTool(null);
    if (revision.spin?.length) setSpin(true);
    else setDialog({ type: 'render', operation: 'spin', size: '2K' });
  };
  const clearMarks = () => {
    setRedo([...draft.strokes].reverse());
    updateDraft({ strokes: [] });
    setTool(null);
  };

  const inspector = <aside id="studio-inspector" className="studio-inspector" aria-label="Project inspector">
    <header className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-[#edf1eb] px-3">
      <h2 className="text-sm font-black text-[#10182b]">{panel === 'versions' ? 'Versions' : currentTab.label}
        {panel === 'versions' && <span className="ml-2 text-xs text-[#526255]">{revisionCount}</span>}
      </h2>
      <div className="flex items-center gap-0.5">
        {panel === 'assets' && <>
          <StudioControl icon={Upload} label={`Upload to ${currentTab.label}`} disabled={Boolean(busy)} onClick={() => selectUpload(currentTab.key, 'library')} />
          {currentTab.key !== 'avatar' && <StudioControl icon={Plus} caption="New" label={`New ${currentTab.key === 'base' ? 'base' : currentTab.key}`} disabled={Boolean(busy)}
            onClick={() => clearDraft(currentTab.key === 'base' ? 'mockup' : currentTab.key)} />}
        </>}
        <StudioControl icon={compact ? X : ChevronRight} label={compact ? 'Close inspector' : 'Fold inspector'}
          onClick={() => compact ? setDrawerOpen(false) : setInspectorExpanded(false)} />
      </div>
    </header>
    {panel === 'versions' ? <div className="studio-inspector-body p-3">
      {rendering && <p className="mb-2 flex items-center gap-2 rounded-xl bg-[#f1f5ee] p-3 text-xs font-semibold text-[#285f31]"><LoaderCircle size={15} className="animate-spin" />{revision ? 'Generating an edit…' : 'Generating the original…'}</p>}
      {draft.layers.length > 0 && <div className="mb-3 border-b border-[#e5e9e3] pb-2">
        <h3 className="mb-2 text-xs font-bold text-[#526255]">Placement layers</h3>
        {draft.layers.map((layer) => <div key={layer.id} className={`mb-1 flex items-center gap-1 rounded-xl border p-1.5 ${layerId === layer.id ? 'border-[#367c35] bg-[#f0f7ed]' : 'border-[#e5e9e3]'}`}>
          <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-bold" disabled={Boolean(busy)} onClick={() => { setLayerId(layer.id); setDrawerOpen(false); }}>
            <CatalogImage src={layer.image} alt="" className="size-9 shrink-0 rounded object-cover" />
            <span className="min-w-0"><span className="block truncate">{layer.name}</span><span className="text-[10px] font-semibold text-[#526255]">{layer.hidden ? 'Hidden' : 'Editing'}</span></span>
          </button>
          <StudioControl icon={layer.hidden ? EyeOff : Eye} label={layer.hidden ? 'Show layer' : 'Hide layer'} disabled={Boolean(busy)} onClick={() => updateLayer({ ...layer, hidden: !layer.hidden })} />
          <StudioControl icon={X} label="Remove layer" disabled={Boolean(busy)} onClick={() => updateDraft({ layers: draft.layers.filter((item) => item.id !== layer.id) })} />
        </div>)}
      </div>}
      {project ? <div className="grid gap-2">
        {project.revisions.map((item, index) => ({ item, index })).reverse().map(({ item, index }) => {
          const selected = item.id === revision?.id;
          return <button type="button" key={item.id} onClick={() => { chooseVersion(project, item); setDrawerOpen(false); }} disabled={Boolean(busy)} aria-pressed={selected}
            className={`flex min-w-0 items-center gap-2 rounded-xl border p-2 text-left ${selected ? 'border-[#77a367] bg-[#eef7eb]' : 'border-[#e5e9e3] hover:bg-[#f7f9f5]'}`}>
            <CatalogImage src={item.image} alt="" className="size-11 shrink-0 rounded-md bg-white object-cover" />
            <span className="min-w-0"><span className="block truncate text-xs font-black">{project.title} · {revisionTag(index)}</span>
              <span className="mt-0.5 line-clamp-2 text-[11px] text-[#526255]">{item.prompt || 'Starting image'}</span>
              {selected && <span className="mt-0.5 block text-[10px] font-bold text-[#285f31]">Active</span>}
            </span>
          </button>;
        })}
      </div> : !rendering && <p className="rounded-xl border border-dashed border-[#dce5d9] p-3 text-sm leading-6 text-[#526255]">Start with a prompt or image to create an original.</p>}
    </div> : <StudioLibrary key={currentTab.key} category={currentTab.key} assets={allAssets} catalogStatus={catalogStatus}
      selected={[...specs.map(({ id }) => id), ...draft.refs.map(({ id }) => id)]} onSelect={pickAsset} />}
    <p className="shrink-0 border-t border-[#e5e9e3] px-3 py-2 text-[11px] text-[#526255]">Saved versions are available when you sign in on another device.</p>
  </aside>;

  return <section className="mockup-studio mx-auto max-w-[1570px] min-w-0" aria-labelledby="mockup-title">
    <input type="file" ref={input} accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => { const file = event.target.files[0]; event.target.value = ''; importFile(file, uploadIntent.current.role, uploadIntent.current.use); }} />
    <div className="studio-layout" data-folded={!inspectorExpanded}>
      <nav className="studio-rail studio-phase-rail" aria-label="Studio workflow">
        <StudioControl icon={History} label="History" caption="History" tip="Reopen a recent design" disabled={Boolean(busy)} onClick={() => setDialog({ type: 'history' })} />
        <StudioControl icon={Plus} label="New design" caption="New" tip="Start a blank design" disabled={Boolean(busy)} onClick={() => clearDraft()} />
        <StudioControl icon={Pencil} label="Design" caption="Design" aria-pressed={mode !== 'campaign'} disabled={Boolean(busy)} onClick={() => { if (mode === 'campaign') changeMode('mockup'); else showStage(); }} />
        <StudioControl icon={FileText} label="Tech Pack" caption="Tech Pack" tip={revision ? 'Create a draft from this version' : 'Open a design to create a tech pack'} disabled={!revision || Boolean(busy)} onClick={() => setDialog({ type: 'techpack' })} />
        <StudioControl icon={Camera} label="Campaign" caption="Campaign" tip="Open Campaign Studio" aria-pressed={mode === 'campaign'} disabled={Boolean(busy)} onClick={() => { if (mode !== 'campaign') changeMode('campaign'); }} />
      </nav>

      <div className="min-w-0 space-y-3">
        <div ref={canvasArea} className="studio-scene scroll-mt-24 px-2 pt-3 sm:px-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <nav aria-label="Design generators" className="mx-auto flex max-w-full flex-wrap items-center gap-0.5 rounded-full border border-[#dce5d9] bg-white p-1">
              {generators.map(([id, Icon]) => <button type="button" key={id} onClick={() => changeMode(id)} disabled={Boolean(busy)} aria-pressed={id === mode}
                className={`flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold focus-visible:outline-2 focus-visible:outline-[#367c35] sm:px-3 ${id === mode ? 'bg-[#e1f1d2] text-[#285f31]' : 'text-[#475569] hover:bg-[#f1f5ee]'}`}>
                <Icon size={14} aria-hidden="true" />{modes[id].label}
              </button>)}
            </nav>
            {revision && mode === 'mockup' && <div role="group" aria-label="Mockup view" className="ml-auto flex gap-0.5 rounded-full border border-[#dce5d9] bg-white p-0.5">
              <button type="button" className="rounded-full px-2.5 py-1.5 text-xs font-bold aria-pressed:bg-[#e1f1d2]" aria-pressed={!spin} disabled={Boolean(busy)} onClick={() => setSpin(false)}>Image</button>
              <button type="button" className="rounded-full px-2.5 py-1.5 text-xs font-bold aria-pressed:bg-[#e1f1d2]" aria-pressed={spin} disabled={Boolean(busy)} onClick={spinAction}>360°</button>
            </div>}
          </div>

          <div className="studio-stage-wrap" data-has-image={Boolean(revision)}>
            {partialPreview ? <figure className="studio-canvas grid place-items-center gap-2 rounded-2xl bg-[#f7f9f5] p-3" aria-live="polite">
              <CatalogImage src={partialPreview.image} alt="Partial image preview" className="studio-canvas-image rounded-xl object-contain" />
              <figcaption className="text-xs font-semibold text-[#526255]">Rendering image {partialPreview.index + 1}…</figcaption>
            </figure> : <MockupStage mode={modes[mode].label} revision={revision} draft={draft} tool={tool}
              showGuides={isDrawing || showMarkedPrompt || Boolean(busy && draft.strokes.length)}
              brushSize={brushSize} layerId={layerId} setLayerId={setLayerId} onLayer={updateLayer}
              onStroke={(stroke) => { setRedo([]); updateDraft((previous) => ({ ...previous, strokes: [...previous.strokes, stroke] })); }}
              onDrop={onDrop} onUpload={() => selectUpload('base', 'source')} onPreview={(image, label) => {
                if (image || !revision?.baseImage && !baseImage) setDialog({ type: 'preview', image, label });
                else task('Opening preview…', async () => setDialog({ type: 'preview', liveImage: await renderedImage(), label }));
              }} spin={spin} setSpin={setSpin} busy={busy} />}

            {revision && <div className="studio-scene-tools">
              <div className="studio-rail" role="group" aria-label="Image tools">
                {drawingTools.filter(([id]) => id !== 'erase' || tool === 'brush' || tool === 'erase').map(([id, label, Icon, tip]) =>
                  <StudioControl key={id} icon={Icon} label={label} tip={tip} aria-pressed={tool === id} disabled={Boolean(spin || busy)}
                    onClick={() => setTool(tool === id ? null : id)} />)}
                <StudioControl icon={Undo2} label="Undo mark" disabled={!draft.strokes.length || Boolean(spin || busy)}
                  onClick={() => { setRedo([...redo, draft.strokes.at(-1)]); updateDraft({ strokes: draft.strokes.slice(0, -1) }); }} />
                <StudioControl icon={Redo2} label="Redo mark" disabled={!redo.length || Boolean(spin || busy)}
                  onClick={() => { updateDraft({ strokes: [...draft.strokes, redo.at(-1)] }); setRedo(redo.slice(0, -1)); }} />
                {isDrawing && <StudioControl icon={Check} label={tool === 'line' ? 'Done drawing lines' : 'Done marking'} disabled={Boolean(busy)} onClick={() => setTool(null)} />}
                <StudioControl icon={Download} label={spin ? 'Download turntable video' : 'Download image'} disabled={Boolean(busy)}
                  onClick={() => task(spin ? 'Exporting video…' : 'Exporting image…', async () => spin ? downloadTurntable(revision.spin, project.title) : downloadImage(await renderedImage(), project.title))} />
                <StudioControl icon={Save} label="Save version" disabled={!canGenerate || Boolean(busy)} onClick={() => task('Saving version…', async () => {
                  await saveCurrentVersion();
                  setNote('Version saved to your account.');
                })} />
                <StudioControl icon={Link2} label="Share link" disabled={Boolean(busy)} onClick={() => setDialog({ type: 'share', days: '1' })} />
              </div>
            </div>}

            {isDrawing && !showMarkedPrompt && !busy && <p className="studio-annotation-panel text-xs font-bold text-[#285f31]" role="status">
              {tool === 'line' ? 'Draw a guide where the seam or detail should go.' : 'Paint over the region you want to edit.'}
              {tool !== 'line' && <label className="ml-2 inline-flex items-center gap-1">Width<input aria-label="Brush width" type="range" min="1" max="12" value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))} className="w-16 accent-[#367c35]" /></label>}
            </p>}

            {showMarkedPrompt && !busy && <form className="studio-annotation-panel" aria-label="Marked edit"
              onSubmit={(event) => { event.preventDefault(); if (ready && draft.prompt.trim()) requestRender(); }}>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="studio-guide-prompt" className="text-xs font-bold text-[#10182b]">{tool === 'line' ? 'What should change along the guides?' : 'What should change in this region?'}</label>
                <button type="button" className="rounded p-1 text-[#526255] hover:bg-[#f1f5ee]" aria-label="Discard guide marks" onClick={clearMarks}><X size={14} /></button>
              </div>
              {tool === 'line' && <p className="mb-1 text-[11px] text-[#526255]">{lineCount} numbered {lineCount === 1 ? 'guide' : 'guides'} · one edit</p>}
              <div className="flex items-end gap-2">
                <textarea id="studio-guide-prompt" rows={2} value={draft.prompt} maxLength={2500}
                  placeholder={tool === 'line' ? '1. Add a seam. 2. Add a zipper.' : 'Describe the change to the marked area'}
                  className={`${field} resize-none text-xs`} onChange={(event) => updateDraft({ prompt: event.target.value })} />
                <button type="submit" className={`${primary} shrink-0 !min-h-9 !px-3 !py-1.5 text-xs`} disabled={!ready || !draft.prompt.trim()}>Apply edit</button>
              </div>
              {isDrawing && tool !== 'line' && <label className="mt-1 inline-flex items-center gap-2 text-[11px] font-semibold text-[#526255]">Width<input aria-label="Brush width" type="range" min="1" max="12" value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))} className="w-18 accent-[#367c35]" /></label>}
            </form>}

            {!isDrawing && !spin && lineCount > 0 && !busy && <div className="studio-annotation-panel flex items-center justify-between gap-2 text-xs">
              <span className="text-[#526255]">Your line guides are saved in this draft.</span>
              <button type="button" onClick={() => setTool('line')} className="shrink-0 font-bold text-[#285f31] hover:underline">Continue Line</button>
              <button type="button" aria-label="Discard guide marks" onClick={clearMarks} className="rounded p-1 hover:bg-[#f1f5ee]"><X size={14} /></button>
            </div>}
          </div>
        </div>

        {revision && <div className="flex min-w-0 items-center gap-2">
          <div className="studio-result-actions flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-1 [&>button]:shrink-0 [&>button]:whitespace-nowrap" aria-label="Result actions">
            {mode === 'mockup' ? <>
              <button type="button" className={button} disabled={Boolean(busy)} onClick={() => setDialog({ type: 'techpack' })}><FileText size={15} /> Tech pack</button>
              <button type="button" className={button} disabled={Boolean(busy)} onClick={spinAction}><Rotate3D size={15} /> 360° mockup</button>
              <button type="button" className={button} disabled={Boolean(busy)} onClick={() => handoff('cad')}><Pencil size={15} /> CAD</button>
              <button type="button" className={button} disabled={Boolean(busy)} onClick={() => handoff('campaign')}><Camera size={15} /> Campaign</button>
            </> : <button type="button" className={button} disabled={Boolean(busy)} onClick={() => handoff('mockup')}><Shirt size={16} /> Use in Mockup</button>}
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => setDialog({ type: 'color', color: '#367c35', region: '' })}><Palette size={15} /> Change color</button>
            {mode === 'fabric' && <button type="button" className={button} onClick={() => { updateDraft({ prompt: 'Change the fabric pattern to ' }); composer.current.focus(); }}>Change pattern</button>}
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => setDialog({ type: 'render', operation: 'upscale', size: '2K' })}>Upscale</button>
          </div>
          <StudioControl icon={Ellipsis} label="More result actions" disabled={Boolean(busy)} onClick={() => setDialog({ type: 'actions' })} />
        </div>}

        <form className="rounded-2xl border border-[#dce5d9] bg-white p-3 shadow-xs sm:p-4" onSubmit={(event) => { event.preventDefault(); if (ready) requestRender(); }}>
          <div className="flex flex-wrap items-center justify-between gap-2"><label htmlFor="studio-prompt" className="text-xs font-black text-[#10182b]">{revision ? 'Describe a change' : 'Design direction'}</label><span className="text-xs text-[#64748b]">{revision ? revisionTag(project.revisions.indexOf(revision)) : `${modes[mode].label} · ${settings.ratio}`}</span></div>
          {draft.refs.length > 0 && <div className="mt-3 flex flex-wrap gap-2" aria-label="Attached references">{draft.refs.map((asset) => <div key={`${asset.id}:${asset.role}`} className="flex max-w-full items-center gap-2 rounded-xl border border-[#e5e9e3] bg-[#f7f9f5] p-1.5 pr-2"><CatalogImage src={asset.image} alt="" className="size-9 rounded-lg object-cover" /><div className="min-w-0 text-xs"><p className="max-w-32 truncate font-bold">{asset.name}</p><p className="capitalize text-[#64748b]">{asset.role}</p></div><button type="button" aria-label={`Remove ${asset.name} reference`} onClick={() => updateDraft({ refs: draft.refs.filter((item) => !(item.id === asset.id && item.role === asset.role)) })}><X size={15} /></button></div>)}</div>}
          {specs.length > 0 && <div role="group" aria-label="Product specifications" className="mt-3 flex flex-wrap gap-1.5">{specs.map((spec) => <span key={spec.id} className="flex max-w-full items-center gap-2 rounded-lg border border-[#dce7d8] bg-[#f3f8ef] px-2.5 py-1.5 text-[11px] font-bold text-[#285f31]"><span className="truncate" title={spec.name}>{spec.name}</span><button type="button" className="shrink-0 rounded hover:bg-[#e4efde]" aria-label={`Remove ${spec.name} specification`} onClick={() => updateDraft({ specs: specs.filter(({ id }) => id !== spec.id) })}><X size={13} /></button></span>)}</div>}
          <textarea id="studio-prompt" ref={composer} className={`${field} mt-2 min-h-20 resize-y`} placeholder={revision ? 'Example: shorten the body and retain the existing sleeve and cuff construction' : modes[mode].hint}
            value={draft.prompt} maxLength={2500} disabled={Boolean(busy)} onChange={(event) => updateDraft({ prompt: event.target.value })} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => setDialog({ type: 'attach' })}><Plus size={16} /> <span className="hidden min-[420px]:inline">Add reference</span><span className="sr-only min-[420px]:hidden">Add reference</span></button>
            {useOpenAi ? <p className="ml-auto hidden text-xs font-semibold text-[#526255] min-[1200px]:block">Sunburst · {sizeLabels[openAiSettings.size] || 'Custom'} · {renderCount} {renderCount === 1 ? 'image' : 'images'}</p> :
            <div className="ml-auto hidden flex-wrap items-center gap-2 min-[1200px]:flex">
              <label className="flex items-center gap-1 text-[11px] font-semibold text-[#526255]">Engine
                <select className="rounded-lg border border-[#dce5d9] bg-[#f7f9f5] px-1.5 py-1 text-xs font-bold text-[#172033]" value={settings.quality} disabled={Boolean(busy)} onChange={(event) => changeSettings({ quality: event.target.value })}>
                  <option value="fast">Fast</option><option value="detail">Detail</option>
                </select>
              </label>
              <label className="flex items-center gap-1 text-[11px] font-semibold text-[#526255]">Size
                <select className="rounded-lg border border-[#dce5d9] bg-[#f7f9f5] px-1.5 py-1 text-xs font-bold text-[#172033]" value={settings.size} disabled={Boolean(busy)} onChange={(event) => changeSettings({ size: event.target.value })}>
                  {renderSizes.map((size) => <option key={size}>{size}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-1 text-[11px] font-semibold text-[#526255]">Count
                <select className="rounded-lg border border-[#dce5d9] bg-[#f7f9f5] px-1.5 py-1 text-xs font-bold text-[#172033]" value={renderCount} disabled={Boolean(revision || busy)} onChange={(event) => changeSettings({ count: Number(event.target.value) })}>
                  {[1, 2, 3].map((count) => <option key={count}>{count}</option>)}
                </select>
              </label>
            </div>}
            <div className="flex items-center gap-1 sm:gap-2">
              <StudioControl icon={SlidersHorizontal} label="Render settings"
                tip={useOpenAi ? 'Open image and advanced settings' : `${settings.quality === 'fast' ? 'Fast' : 'Detail'} · ${settings.size} · ${renderCount} ${renderCount === 1 ? 'image' : 'images'}`}
                disabled={Boolean(busy)} onClick={() => setDialog({ type: 'settings' })} />
              <StudioControl icon={Mic} label="Dictate prompt" disabled={Boolean(busy)} onClick={dictate} />
              <button type="submit" className={`${primary} shrink-0`} disabled={!ready}>{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />} {revision ? 'Generate edit' : 'Generate'}</button>
            </div>
          </div>
          {!canGenerate && <p className="mt-2 text-xs text-[#64748b]">Image generation is available to Sayrab campaign managers. {!user && <Link className="font-bold text-[#367c35] underline" to="/auth">Sign in</Link>}</p>}
          {canGenerate && configured === false && <p className="mt-2 text-xs text-[#64748b]">{useOpenAi
            ? 'Sunburst is waiting for the backend OpenAI configuration.'
            : 'Image generation is unavailable. You can still open and edit local images.'}</p>}
          {!openAiSizeValid && <p className="mt-2 text-xs text-[#9c341d]">Check the custom dimensions in Render settings.</p>}
          {error && <p className="mt-3 rounded-xl bg-[#fff2ee] px-3 py-2 text-sm text-[#9c341d]" role="alert">{error}</p>}
          {note && <p className="mt-2 text-xs font-medium text-[#367c35]" role="status">{note}</p>}
        </form>
      </div>

      {inspectorVisible && (compact
        ? <InspectorDrawer onClose={() => setDrawerOpen(false)}>{inspector}</InspectorDrawer>
        : inspector)}

      <nav className="studio-rail studio-inspector-rail" aria-label="Studio inspector tools">
        <StudioControl icon={Images} label="Versions" tip={`Versions · ${revisionCount}`} badge={revisionCount}
          aria-pressed={inspectorVisible && panel === 'versions'} aria-controls={inspectorVisible ? 'studio-inspector' : undefined}
          onClick={() => { setPanel('versions'); openInspector(); }} />
        {inspectorTabs.map(({ key, label, icon }) =>
          <StudioControl key={key} icon={icon} label={label} aria-pressed={inspectorVisible && panel === 'assets' && filter === key}
            aria-controls={inspectorVisible ? 'studio-inspector' : undefined}
            onClick={() => browseAssets(key, true)} />)}
      </nav>
    </div>

    {dialog?.type === 'settings' && <Dialog title="Render settings" onClose={() => setDialog(null)}>
      {useOpenAi ? <OpenAiRenderSettings capabilities={openAiCapabilities} settings={openAiSettings} change={changeOpenAiSettings}
        count={renderCount} changeCount={(count) => changeSettings({ count })} />
        : <RenderSettings mode={mode} settings={settings} change={changeSettings} editing={Boolean(revision)} renderSizes={renderSizes} />}
      <button type="button" className={`${primary} mt-4`} onClick={() => setDialog(null)}>Done</button>
    </Dialog>}
    {dialog?.type === 'actions' && revision && <Dialog title="Result actions" onClose={() => setDialog(null)}>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => { setDialog(null); saveLocalEdit('Remove white background…', async () => removeWhiteBackground(await renderedImage())); }}>Remove white background</button>
        {baseImage && <>
          <button type="button" className={button} onClick={() => { setDialog(null); saveLocalEdit('Merge layers…', renderedImage); }}>Merge layers</button>
          <button type="button" className={button} onClick={() => setDialog({ type: 'render', operation: 'blend', size: settings.size })}>Blend into fabric</button>
        </>}
      </div>
    </Dialog>}
    {dialog?.type === 'attach' && <Dialog title="Add a reference" onClose={() => setDialog(null)}><div className="grid grid-cols-2 gap-2">{fileRoles.map((role) => <button type="button" className={button} key={role} onClick={() => selectUpload(role, 'reference')}><Upload size={14} /> {assetRoles[role]}</button>)}</div><button type="button" className={`${button} mt-3`} onClick={() => { setDialog(null); browseAssets(filter, true); }}><Images size={15} /> Choose from asset library</button><p className="mt-3 text-xs text-[#64748b]">PNG, JPEG, or WebP up to 12 MB.</p>{error && <p role="alert" className="mt-2 text-sm text-[#9c341d]">{error}</p>}</Dialog>}
    {dialog?.type === 'asset' && <Dialog title={dialog.asset.name} onClose={() => setDialog(null)}><div className={`mb-4 grid gap-2 ${dialog.asset.backImage ? 'grid-cols-2' : ''}`}><CatalogImage src={dialog.asset.image} alt={dialog.asset.backImage ? `${dialog.asset.name}, front` : dialog.asset.name} className="max-h-60 w-full rounded-xl bg-[#f4f7f3] object-contain" />{dialog.asset.backImage && <CatalogImage src={dialog.asset.backImage} alt={`${dialog.asset.name}, back`} className="max-h-60 w-full rounded-xl bg-[#f4f7f3] object-contain" />}</div><div className="flex flex-wrap gap-2">
      <button type="button" className={primary} onClick={() => { addReference(dialog.asset); setDialog(null); }}>Use as reference</button>
      <button type="button" className={button} onClick={() => { openSource(dialog.asset); setDialog(null); }}>Use as starting point</button>
      {dialog.asset.role === 'graphic' && mode === 'mockup' && revision && <button type="button" className={button} onClick={() => { placeGraphic(dialog.asset); setDialog(null); }}>Place on garment</button>}
      {dialog.asset.role === 'fabric' && mode === 'mockup' && revision && <button type="button" className={button} onClick={() => setDialog({ type: 'fabric', asset: dialog.asset, region: '' })}>Apply fabric to region</button>}
    </div></Dialog>}
    {dialog?.type === 'catalog' && <Dialog title={dialog.asset.name} onClose={() => setDialog(null)}>
      <StudioAssetDetails asset={dialog.asset} />
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={primary} onClick={() => { addSpec(dialog.asset); setDialog(null); }}>Add to design</button>
        {dialog.asset.image && <button type="button" className={button} onClick={() => { addReference(dialog.asset, dialog.asset.role === 'fabric' ? 'fabric' : 'reference'); setDialog(null); }}>Use photo as reference</button>}
        {dialog.asset.role === 'fabric' && dialog.asset.image && revision && mode === 'mockup' && <button type="button" className={button} onClick={() => setDialog({ type: 'fabric', asset: dialog.asset, region: '' })}>Apply fabric to region</button>}
      </div>
    </Dialog>}
    {['fabric', 'color'].includes(dialog?.type) && <Dialog title={dialog.type === 'fabric' ? 'Apply fabric to a region' : 'Change garment color'} onClose={() => setDialog(null)}>
      {dialog.asset && <p className="mb-3 text-sm font-bold">{dialog.asset.name}</p>}
      {dialog.type === 'color' && <label className="mb-3 flex items-center gap-2 text-sm font-bold">Target color <input type="color" value={dialog.color} onChange={(event) => setDialog({ ...dialog, color: event.target.value })} /></label>}
      <label className="grid gap-1.5 text-sm font-bold">Region<input className={field} value={dialog.region} onChange={(event) => setDialog({ ...dialog, region: event.target.value })} placeholder="Sleeves, left chest or entire garment" /></label>
      <div className="mt-4 flex flex-wrap gap-2"><button type="button" className={primary} disabled={!dialog.region.trim()} onClick={() => prepareRegion(false)}>Prepare edit</button><button type="button" className={button} onClick={() => prepareRegion(true)}>Mark region on image</button></div>
    </Dialog>}
    {dialog?.type === 'render' && <Dialog title={{ spin: 'Create 360° turntable', upscale: 'Upscale this version', blend: 'Blend graphics into fabric' }[dialog.operation]} onClose={() => setDialog(null)}>
      <p className="mb-3 text-sm leading-6 text-[#64748b]">{dialog.operation === 'spin' ? 'Generate a sheet of eight angles for an image-based turntable.' : 'Render a new version using this image as the source.'}</p>
      {useOpenAi ? <OpenAiSizeFields capabilities={openAiCapabilities} settings={dialogOpenAi}
        change={(updates) => setDialog({ ...dialog, openAi: { ...dialog.openAi, ...updates } })} />
        : <SelectField label="Resolution" value={renderSize(dialog.size)} options={renderSizes} onChange={(value) => setDialog({ ...dialog, size: value })} />}
      <button type="button" className={`${primary} mt-4`} disabled={!canGenerate || !configured || (useOpenAi && !validOpenAiSize(dialogOpenAi, openAiCapabilities.sizeLimits))}
        onClick={() => { setDialog(null); requestRender(dialog.operation, { size: dialog.size, openAi: dialogOpenAi, prompt: '' }); }}>
        <Sparkles size={16} /> Generate one render
      </button>
      {(!canGenerate || !configured) && <p className="mt-2 text-xs text-[#64748b]">This action requires a connected image service and manager access.</p>}
    </Dialog>}
    {dialog?.type === 'techpack' && <Dialog title="Create a Sayrab tech pack" onClose={() => setDialog(null)}><p className="text-sm leading-6 text-[#64748b]">Start a draft from <strong>{project.title}</strong> and continue in the Brand Workspace to add materials, measurements, and construction details.</p><div className="mt-4 flex flex-wrap gap-2"><button type="button" className={primary} disabled={!canGenerate || Boolean(busy)} onClick={() => { setDialog(null); createTechPack(); }}>Create draft <ArrowRight size={15} /></button>{!user && <Link to="/auth" className={button}>Sign in</Link>}</div>{user && !canGenerate && <p className="mt-2 text-xs text-[#64748b]">A campaign manager account is required.</p>}</Dialog>}
    {dialog?.type === 'share' && revision && <Dialog title="Share this version" onClose={() => setDialog(null)}>
      <p className="mb-3 text-sm leading-6 text-[#64748b]">Anyone with the link can view and download a copy of this image until the link expires or you revoke it.</p>
      {activeShare ? <><input className={field} readOnly aria-label="Share link" value={`${window.location.origin}/design-preview/${activeShare.token}`} onFocus={(event) => event.target.select()} /><p className="my-2 text-xs text-[#64748b]">Expires {new Date(activeShare.expiresAt).toLocaleString()}.</p><div className="flex flex-wrap gap-2"><button type="button" className={primary} onClick={() => task('Copying link…', async () => { await navigator.clipboard.writeText(`${window.location.origin}/design-preview/${activeShare.token}`); setNote('Link copied.'); })}>Copy link</button><button type="button" className={button} disabled={Boolean(busy)} onClick={revokeShare}>Revoke link</button></div></> : <><SelectField label="Expires in" value={dialog.days} options={[{ value: '1', label: '24 hours' }, { value: '3', label: '3 days' }, { value: '7', label: '7 days' }]} onChange={(value) => setDialog({ ...dialog, days: value })} /><button type="button" className={`${primary} mt-3`} disabled={!canGenerate || Boolean(busy)} onClick={() => createShare(Number(dialog.days))}>Create link</button>{!canGenerate && <p className="mt-2 text-xs text-[#64748b]">A campaign manager account is required.</p>}</>}
      {error && <p className="mt-2 text-sm text-[#9c341d]" role="alert">{error}</p>}{note && <p className="mt-2 text-sm text-[#367c35]" role="status">{note}</p>}
    </Dialog>}
    {dialog?.type === 'history' && <Dialog title="Design history" onClose={() => setDialog(null)}>{recent.length ? <div className="grid max-h-[65vh] gap-2 overflow-y-auto">{recent.map((item) => <button type="button" key={item.id} className="flex items-center gap-3 rounded-xl border border-[#e5e9e3] p-2 text-left hover:bg-[#f4f7f3]" onClick={() => { chooseVersion(item, item.revisions.at(-1)); setDialog(null); }}><CatalogImage className="size-12 rounded-lg bg-[#f4f7f3] object-cover" src={item.revisions.at(-1).image} alt="" /><span className="min-w-0"><span className="block truncate text-sm font-bold">{item.title}</span><span className="text-xs text-[#64748b]">{modes[item.mode].label} · {item.revisions.length} {item.revisions.length === 1 ? 'version' : 'versions'}</span></span><ArrowRight className="ml-auto shrink-0" size={16} /></button>)}</div> : <p className="text-sm text-[#64748b]">No designs yet. Your recent designs appear after you open or generate an image.</p>}</Dialog>}
    {dialog?.type === 'preview' && previewRevision && <Dialog wide title={dialog.label || project.title} onClose={() => setDialog(null)}>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_240px]">
        <CatalogImage className="max-h-[58vh] w-full rounded-xl bg-[#f4f7f3] object-contain" src={dialog.image || (previewRevision.id === revision?.id && dialog.liveImage) || previewRevision.image} alt={dialog.label || 'Design preview'} />
        <div className="space-y-3">
          <p className="text-xs font-bold text-[#367c35]">{modes[mode].label} · {new Date(previewRevision.time).toLocaleDateString()}</p>
          <p className="text-sm leading-6 text-[#526255]">{previewRevision.prompt || 'Starting image'}</p>
          {!dialog.image && <>
            <h3 className="text-xs font-black text-[#172033]">Versions · {project.revisions.length}</h3>
            <div className="grid grid-cols-2 gap-2">
              {project.revisions.map((entry, index) => ({ entry, index })).reverse().map(({ entry, index }) =>
                <button type="button" key={entry.id} className={`overflow-hidden rounded-lg border p-1 text-left text-xs font-bold ${entry.id === previewRevision.id ? 'border-[#367c35] bg-[#eef7eb]' : 'border-[#dce5d9]'}`}
                  onClick={() => setDialog({ ...dialog, revisionId: entry.id })} aria-pressed={entry.id === previewRevision.id}>
                  <CatalogImage src={entry.image} alt="" className="aspect-[4/3] w-full rounded bg-white object-cover" />
                  <span className="block px-1 pt-1">{revisionTag(index)}{entry.id === project.revisions.at(-1).id && <span className="ml-1 text-[10px] text-[#526255]">Latest</span>}</span>
                </button>)}
            </div>
            {previewRevision.id !== revision.id && <button type="button" className={button} onClick={() => { chooseVersion(project, previewRevision); setDialog(null); }}>Edit this version</button>}
          </>}
          <button type="button" className={button} onClick={() => downloadImage(dialog.image || previewRevision.image, project.title)}><Download size={15} /> Download image</button>
        </div>
      </div>
    </Dialog>}
  </section>;
}
