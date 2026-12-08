import { CatalogImage } from '../components/CatalogMedia';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, Brush, Check, ChevronDown, Download, Eraser, Eye, EyeOff, FileText, History,
  ImagePlus, Images, Layers, Link2, LoaderCircle, Mic, Palette, Pencil, Plus, Redo2, Rotate3D,
  Shirt, Sparkles, Undo2, Upload, X,
} from 'lucide-react';
import api from '../api/client';
import MockupStage from '../components/MockupStage';
import StudioLibrary, { StudioAssetDetails } from '../components/StudioLibrary';
import { useAuth } from '../context/AuthContext';
import { canAccessBrandWorkspace } from '../utils/brandWorkspaceRoutes.mjs';
import { newWorkflow, productWorkspacePath, withSection } from '../utils/productWorkflow.mjs';
import { buildStudioCatalog, libraryCategories, specSections, techPackCatalogItem } from '../utils/mockupCatalog.mjs';
import { useCatalogMetadata } from '../utils/catalogMetadata';
import {
  combineMockupViews, compactImage, compositeImage, downloadImage, downloadTurntable, graphicStyles, logoStyles, modes, newDraft,
  newStudio, readStudio, readUpload, removeWhiteBackground, saveStudio, splitImage, styles,
} from '../utils/mockupStudio';

const button = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-xl border border-[#dce5d9] bg-white px-3 py-2 text-xs font-bold text-[#172033] hover:bg-[#f1f7ee] disabled:cursor-not-allowed disabled:opacity-50';
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#367c35] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#2d692c] disabled:cursor-not-allowed disabled:opacity-50';
const field = 'w-full rounded-xl border border-[#dce5d9] bg-white px-3 py-2 text-sm text-[#172033] focus:border-[#367c35] focus:outline-none focus:ring-2 focus:ring-[#89ca2e]/35';
const assetRoles = { base: 'Garment base', fabric: 'Fabric', graphic: 'Graphic', avatar: 'Avatar' };
const revisionTag = (index) => index === 0 ? 'Original' : `V${index}`;
const uid = () => crypto.randomUUID();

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

function SelectField({ label, value, options, onChange, disabled }) {
  return <label className="grid gap-1.5 text-xs font-bold text-[#475569]">{label}
    <select className={field} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
      {options.map((option) => typeof option === 'string' ? <option key={option}>{option}</option> : <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
}

function RenderSettings({ mode, settings, change, editing }) {
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
    <SelectField label="Engine" value={settings.quality} options={[{ value: 'fast', label: 'Fast' }, { value: 'detail', label: 'Detail' }]} onChange={(value) => change({ quality: value })} />
    <SelectField label="Resolution" value={settings.size} options={['1K', '2K', '4K']} onChange={(value) => change({ size: value })} />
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
  const { metadata, status: catalogStatus } = useCatalogMetadata();
  const studioCatalog = useMemo(() => buildStudioCatalog(metadata), [metadata]);
  const [studio, setStudio] = useState(null);
  const [configured, setConfigured] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [panel, setPanel] = useState('assets');
  const [filter, setFilter] = useState('base');
  const [tool, setTool] = useState(null);
  const [brushSize, setBrushSize] = useState(5);
  const [redo, setRedo] = useState([]);
  const [layerId, setLayerId] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [spin, setSpin] = useState(false);
  const pending = useRef(false);
  const input = useRef(null);
  const composer = useRef(null);
  const library = useRef(null);
  const canvasArea = useRef(null);
  const uploadIntent = useRef({ role: 'base', use: 'source' });
  const saveQueue = useRef(Promise.resolve());
  const savedSnapshot = useRef(null);
  const canGenerate = canAccessBrandWorkspace(user);

  useEffect(() => {
    let alive = true;
    readStudio(owner).then((value) => { if (alive) setStudio(value); }).catch(() => {
      if (alive) { setStudio(newStudio()); setError('Browser storage is unavailable. Save your images before closing the studio.'); }
    });
    api.get('/mockup-studio/status').then(({ data }) => { if (alive) setConfigured(data.configured); }).catch(() => { if (alive) setConfigured(false); });
    return () => { alive = false; };
  }, [owner]);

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
  const { settings } = draft;
  const specs = draft.specs || revision?.specs || [];
  const activeShare = revision?.share && new Date(revision.share.expiresAt) > new Date() ? revision.share : null;
  const isDrawing = Boolean(tool);
  const baseImage = draft.layers.some(({ hidden }) => !hidden) && revision;
  const allAssets = [...assets, ...projects.map((item) => {
    const latest = item.revisions.at(-1);
    return { id: item.id, name: item.title, role: ['fabric', 'graphic'].includes(item.mode) ? item.mode : 'base', image: latest.image, revisionId: latest.id, origin: 'Saved design' };
  }), ...studioCatalog];

  function updateDraft(change, target = mode) {
    setStudio((current) => {
      const previous = current.drafts[target] || newDraft(target);
      return { ...current, drafts: { ...current.drafts, [target]: typeof change === 'function' ? change(previous) : { ...previous, ...change } } };
    });
  }

  function resetTools() { setTool(null); setRedo([]); setLayerId(null); setSpin(false); }
  function browseAssets(role = filter, focus = false) {
    setFilter(role);
    setPanel('assets');
    if (focus && window.matchMedia('(max-width: 1023px)').matches) {
      library.current?.focus({ preventScroll: true });
      library.current?.scrollIntoView({ block: 'start' });
    }
  }

  function showStage() {
    if (window.matchMedia('(max-width: 1023px)').matches) requestAnimationFrame(() => canvasArea.current?.scrollIntoView({ block: 'start' }));
  }

  function changeMode(next, carried = null) {
    resetTools(); setError(''); setNote('');
    browseAssets(next === 'fabric' || next === 'graphic' ? next : 'base');
    setStudio((current) => ({ ...current, mode: next, drafts: carried ? { ...current.drafts, [next]: { ...newDraft(next), refs: [carried], specs } } : current.drafts }));
  }
  function clearDraft() {
    resetTools(); setError(''); setNote(''); browseAssets(mode === 'fabric' || mode === 'graphic' ? mode : 'base');
    setStudio((current) => ({ ...current, drafts: { ...current.drafts, [mode]: newDraft(mode) } }));
  }

  function addRevisions(images, { title, target = mode, sourceProject = null, parent = null, prompt = '', paired = false } = {}) {
    const time = new Date().toISOString();
    const id = sourceProject || uid();
    const next = images.map((image) => ({ id: uid(), image, parent, prompt, time, paired, specs }));
    setStudio((current) => {
      const previous = current.projects.find((item) => item.id === id);
      const entry = { id, title: previous?.title || title || `${modes[target].label} study`, mode: target, time, revisions: [...(previous?.revisions || []), ...next] };
      const previousDraft = current.drafts[target] || newDraft(target);
      return { ...current, projects: [entry, ...current.projects.filter((item) => item.id !== id)], drafts: { ...current.drafts, [target]: {
        ...previousDraft, projectId: id, revisionId: next[0].id, prompt: '', refs: [], specs, strokes: [], layers: [],
      } } };
    });
    resetTools(); setPanel('versions');
  }

  function chooseVersion(item, selected) {
    resetTools(); setError(''); setNote('');
    setStudio((current) => {
      const previous = current.drafts[item.mode] || newDraft(item.mode);
      const same = previous.revisionId === selected.id;
      const next = same ? previous : { ...newDraft(item.mode), settings: previous.settings, projectId: item.id, revisionId: selected.id, specs: selected.specs || [] };
      return { ...current, mode: item.mode, drafts: { ...current.drafts, [item.mode]: next } };
    });
    setPanel('versions');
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
    const saved = projects.find((item) => item.id === asset.id && item.mode === mode);
    if (saved) chooseVersion(saved, saved.revisions.find((item) => item.id === asset.revisionId) || saved.revisions.at(-1));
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

  function pickAsset(asset, point = null) {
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
    finally { pending.current = false; setBusy(''); }
  }

  function requestRender(operation = revision ? 'edit' : 'generate', options = {}) {
    if (!canGenerate || !configured) return;
    const prompt = options.prompt ?? draft.prompt;
    return task(operation === 'spin' ? 'Creating turntable…' : 'Rendering…', async () => {
      const isSpin = operation === 'spin';
      const returning = isSpin || operation === 'upscale';
      const brief = [prompt, !returning && ['mockup', 'campaign'].includes(mode) && `Background: ${settings.background}.`,
        !returning && mode === 'campaign' && `Style: ${settings.style}. Presentation: ${settings.model}. View: ${settings.view}.`,
        !returning && mode === 'graphic' && `Graphic type: ${settings.type}. Style: ${settings.style}.`,
        !returning && settings.color && `Target color: ${settings.color}.`, !returning && settings.placement && settings.placement,
        !returning && specs.length > 0 && `Product specifications: ${specs.map(({ role, name }) => `${role} — ${name}`).join('; ')}.`].filter(Boolean).join('\n').slice(0, 3000);
      const references = [];
      if (revision) {
        const source = baseImage && !returning ? await compositeImage(revision.image, { layers: draft.layers }) : revision.image;
        references.push({ role: 'source', image: await compactImage(source) });
        if (operation === 'edit' && draft.strokes.length) references.push({ role: 'guide', image: await compactImage(await compositeImage(source, { strokes: draft.strokes })) });
      }
      if (!returning) for (const reference of draft.refs) references.push({ role: reference.role, image: await compactImage(reference.image) });
      const { data } = await api.post('/mockup-studio/generate', {
        mode, operation, prompt: brief, ratio: isSpin ? '3:2' : settings.ratio, size: options.size || settings.size,
        quality: settings.quality, count: revision ? 1 : settings.count, references,
      }, { timeout: 165_000 });
      if (isSpin) {
        const frames = await splitImage(data.images[0], 4, 2);
        setStudio((current) => ({ ...current, projects: current.projects.map((item) => item.id !== project.id ? item : { ...item, revisions: item.revisions.map((entry) => entry.id === revision.id ? { ...entry, spin: frames } : entry) }) }));
        setSpin(true);
        setNote('Eight generated angles are ready. Drag the preview to turn it.');
      } else {
        addRevisions(data.images, { title: prompt.trim().split(/\n/)[0].slice(0, 64), sourceProject: project?.id, parent: revision?.id, prompt, paired: mode === 'mockup' && (!revision || revision.paired) });
        setNote(data.incomplete ? `Saved ${data.images.length} result(s). ${data.incomplete} render(s) failed.` : 'Result saved to this device.');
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
    changeMode(next, { id: revision.id, name: project.title, image: revision.image, role: ['fabric', 'graphic'].includes(mode) ? mode : 'reference' });
    setNote(`${project.title} attached to ${modes[next].label}.`);
  }

  function setRevisionShare(share) {
    setStudio((current) => ({ ...current, projects: current.projects.map((item) => item.id !== project.id ? item : {
      ...item, revisions: item.revisions.map((entry) => entry.id === revision.id ? { ...entry, share } : entry),
    }) }));
  }

  function createShare(days) {
    return task('Creating link…', async () => {
      const { data } = await api.post('/mockup-studio/shares', { image: await compactImage(revision.image), name: project.title, days });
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
      const source = await compactImage(revision.image);
      const [front, back] = revision.paired ? await splitImage(source) : [source];
      let techPack = {
        creationKey: revision.id, title: project.title, styleName: project.title, description: revision.prompt,
        previewImages: [front, back].filter(Boolean), brandSpec: { workflow: { ...newWorkflow(front, back), mockupStudioSource: { projectId: project.id, revisionId: revision.id } } },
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

  const renderCount = revision ? 1 : settings.count;
  const ready = canGenerate && configured && !busy && Boolean(draft.prompt.trim() || draft.refs.length || specs.length || baseImage);
  const recent = [...projects].sort((a, b) => b.time.localeCompare(a.time));
  const fileRoles = ['base', 'fabric', 'graphic', 'avatar'];

  return <section className="@container mx-auto max-w-[1510px] min-w-0" aria-labelledby="mockup-title">
    <input type="file" ref={input} accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => { const file = event.target.files[0]; event.target.value = ''; importFile(file, uploadIntent.current.role, uploadIntent.current.use); }} />
    <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div><p className="mb-1 text-[10px] font-black uppercase tracking-[0.18em] text-[#367c35]">Sayrab Design Studio</p><h1 id="mockup-title" className="text-2xl font-black tracking-tight text-[#10182b] sm:text-3xl">{mode === 'mockup' ? 'AI Mockup Generator' : mode === 'campaign' ? 'Campaign Studio' : `AI ${modes[mode].label} Generator`}</h1></div>
      <div className="flex flex-wrap items-center gap-2"><button type="button" className={button} onClick={() => setDialog({ type: 'history' })}><History size={16} /> History</button><button type="button" className={`${button} lg:hidden`} onClick={() => browseAssets(filter, true)}><Layers size={16} /> Library</button><button type="button" className={primary} onClick={clearDraft} disabled={Boolean(busy)}><Plus size={16} /> New design</button></div>
    </header>
    <div className="grid min-w-0 items-start gap-3 @min-[760px]:grid-cols-[minmax(0,1fr)_300px] @min-[950px]:grid-cols-[minmax(0,1fr)_338px] @min-[1150px]:grid-cols-[minmax(0,1fr)_390px] @min-[1150px]:gap-4">
      <div className="min-w-0 space-y-3">
        <div ref={canvasArea} className="scroll-mt-24 rounded-2xl border border-[#e5e9e3] bg-white p-2 sm:p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
            <nav aria-label="Design generators" className="flex flex-wrap gap-1 rounded-xl bg-[#f0f5ee] p-1">
              {Object.entries(modes).map(([id, item]) => <button type="button" key={id} onClick={() => changeMode(id)} disabled={Boolean(busy)} aria-pressed={id === mode} className={`rounded-lg px-3 py-2 text-xs font-bold ${id === mode ? 'bg-[#10182b] text-white shadow-sm' : 'text-[#475569] hover:bg-white'}`}>{item.label}</button>)}
            </nav>
            {revision?.spin?.length > 0 && <div className="flex gap-1"><button type="button" className={button} aria-pressed={!spin} onClick={() => setSpin(false)}>Image</button><button type="button" className={button} aria-pressed={spin} onClick={() => setSpin(true)}><Rotate3D size={14} /> 360°</button></div>}
          </div>
          <MockupStage mode={modes[mode].label} revision={revision} draft={draft} tool={tool} brushSize={brushSize} layerId={layerId} setLayerId={setLayerId} onLayer={updateLayer}
            onStroke={(stroke) => { setRedo([]); updateDraft((previous) => ({ ...previous, strokes: [...previous.strokes, stroke] })); }}
            onDrop={onDrop} onUpload={() => selectUpload('base', 'source')} onPreview={(image, label) => setDialog({ type: 'preview', image, label })} spin={spin} setSpin={setSpin} />
          {revision && <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Image tools">
            {[['brush', 'Brush', Brush], ['line', 'Line', Pencil], ['erase', 'Eraser', Eraser]].map(([id, label, Icon]) => <button type="button" className={`${button} ${tool === id ? '!border-[#367c35] !bg-[#e9f4e5]' : ''}`} key={id} aria-pressed={tool === id} disabled={Boolean(spin || busy)} onClick={() => setTool(tool === id ? null : id)}><Icon size={15} /> {label}</button>)}
            <button type="button" className={button} title="Undo last mark" aria-label="Undo last mark" disabled={!draft.strokes.length || Boolean(busy)} onClick={() => { setRedo([...redo, draft.strokes.at(-1)]); updateDraft({ strokes: draft.strokes.slice(0, -1) }); }}><Undo2 size={15} /></button>
            <button type="button" className={button} title="Redo mark" aria-label="Redo mark" disabled={!redo.length || Boolean(busy)} onClick={() => { updateDraft({ strokes: [...draft.strokes, redo.at(-1)] }); setRedo(redo.slice(0, -1)); }}><Redo2 size={15} /></button>
            {isDrawing && <><label className="inline-flex items-center gap-2 px-2 text-xs font-bold">Width<input aria-label="Brush width" type="range" min="1" max="12" value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))} className="w-20 accent-[#367c35]" /></label><button type="button" className={button} onClick={() => setTool(null)}><Check size={15} /> Done marking</button></>}
            {draft.strokes.length > 0 && <button type="button" className={button} onClick={() => { setRedo([...draft.strokes].reverse()); updateDraft({ strokes: [] }); }}>Clear marks</button>}
            <button type="button" className={`${button} ml-auto`} onClick={() => setDialog({ type: 'share', days: '1' })}><Link2 size={15} /> Share</button>
            {spin && revision.spin?.length > 0 ? <button type="button" className={button} disabled={Boolean(busy)} onClick={() => task('Exporting video…', () => downloadTurntable(revision.spin, project.title))}><Download size={15} /> Turntable video</button> : <button type="button" className={button} onClick={() => downloadImage(revision.image, project.title)}><Download size={15} /> Download</button>}
          </div>}
        </div>

        {revision && <div className="flex flex-wrap gap-2" aria-label="Result actions">
          {mode === 'mockup' ? <>
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => setDialog({ type: 'techpack' })}><FileText size={15} /> Tech pack</button>
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => handoff('cad')}>CAD flat <ArrowRight size={14} /></button>
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => handoff('campaign')}>Campaign <ArrowRight size={14} /></button>
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => revision.spin?.length ? setSpin(!spin) : setDialog({ type: 'render', operation: 'spin', size: '2K' })}><Rotate3D size={16} /> 360° view</button>
          </> : <button type="button" className={button} disabled={Boolean(busy)} onClick={() => handoff('mockup')}><Shirt size={16} /> Use in Mockup</button>}
          <button type="button" className={button} disabled={Boolean(busy)} onClick={() => setDialog({ type: 'color', color: '#367c35', region: '' })}><Palette size={15} /> Change color</button>
          {mode === 'fabric' && <button type="button" className={button} onClick={() => { updateDraft({ prompt: 'Change the fabric pattern to ' }); composer.current.focus(); }}>Change pattern</button>}
          <button type="button" className={button} disabled={Boolean(busy)} onClick={() => setDialog({ type: 'render', operation: 'upscale', size: '2K' })}>Upscale</button>
          <button type="button" className={button} disabled={Boolean(busy)} onClick={() => saveLocalEdit('Remove white background…', () => removeWhiteBackground(revision.image))}>Remove white background</button>
          {baseImage && <><button type="button" className={button} onClick={() => saveLocalEdit('Merge layers…', () => compositeImage(revision.image, { layers: draft.layers }))}><Layers size={15} /> Merge layers</button><button type="button" className={button} onClick={() => setDialog({ type: 'render', operation: 'blend', size: settings.size })}>Blend into fabric</button></>}
        </div>}

        <form className="rounded-2xl border border-[#e5e9e3] bg-white p-3 shadow-sm sm:p-4" onSubmit={(event) => { event.preventDefault(); if (ready) requestRender(); }}>
          <div className="flex flex-wrap items-center justify-between gap-2"><label htmlFor="studio-prompt" className="text-sm font-black text-[#10182b]">{revision ? 'Describe a change' : 'Design direction'}</label><span className="text-xs text-[#64748b]">{revision ? 'Edit the selected version' : `${modes[mode].label} · ${settings.ratio}`}</span></div>
          {draft.refs.length > 0 && <div className="mt-3 flex flex-wrap gap-2" aria-label="Attached references">{draft.refs.map((asset) => <div key={`${asset.id}:${asset.role}`} className="flex max-w-full items-center gap-2 rounded-xl border border-[#e5e9e3] bg-[#f7f9f5] p-1.5 pr-2"><CatalogImage src={asset.image} alt="" className="size-9 rounded-lg object-cover" /><div className="min-w-0 text-xs"><p className="max-w-32 truncate font-bold">{asset.name}</p><p className="capitalize text-[#64748b]">{asset.role}</p></div><button type="button" aria-label={`Remove ${asset.name} reference`} onClick={() => updateDraft({ refs: draft.refs.filter((item) => !(item.id === asset.id && item.role === asset.role)) })}><X size={15} /></button></div>)}</div>}
          {specs.length > 0 && <div role="group" aria-label="Product specifications" className="mt-3 flex flex-wrap gap-1.5">{specs.map((spec) => <span key={spec.id} className="flex max-w-full items-center gap-2 rounded-lg border border-[#dce7d8] bg-[#f3f8ef] px-2.5 py-1.5 text-[11px] font-bold text-[#285f31]"><span className="truncate" title={spec.name}>{spec.name}</span><button type="button" className="shrink-0 rounded hover:bg-[#e4efde]" aria-label={`Remove ${spec.name} specification`} onClick={() => updateDraft({ specs: specs.filter(({ id }) => id !== spec.id) })}><X size={13} /></button></span>)}</div>}
          <textarea id="studio-prompt" ref={composer} className={`${field} mt-2 min-h-20 resize-y`} placeholder={revision ? 'Example: shorten the body and retain the existing sleeve and cuff construction' : modes[mode].hint}
            value={draft.prompt} maxLength={2500} disabled={Boolean(busy)} onChange={(event) => updateDraft({ prompt: event.target.value })} />
          <div className="mt-2 flex flex-wrap items-center gap-2"><button type="button" className={button} onClick={() => setDialog({ type: 'attach' })}><ImagePlus size={16} /> Add reference</button><button type="button" className={button} onClick={() => setDialog({ type: 'settings' })}>{settings.quality === 'fast' ? 'Fast' : 'Detail'} · {settings.size} · {renderCount} {renderCount === 1 ? 'image' : 'images'} <ChevronDown size={15} /></button><button type="button" className={button} aria-label="Dictate prompt" onClick={dictate}><Mic size={16} /></button>
            <button type="submit" className={`${primary} ml-auto`} disabled={!ready}>{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />} {busy || (revision ? 'Generate edit' : 'Generate')}</button></div>
          {!canGenerate && <p className="mt-2 text-xs text-[#64748b]">Image generation is available to Sayrab campaign managers. {!user && <Link className="font-bold text-[#367c35] underline" to="/auth">Sign in</Link>}</p>}
          {canGenerate && configured === false && <p className="mt-2 text-xs text-[#64748b]">Image generation is unavailable. You can still open and edit local images.</p>}
          {error && <p className="mt-3 rounded-xl bg-[#fff2ee] px-3 py-2 text-sm text-[#9c341d]" role="alert">{error}</p>}
          {note && <p className="mt-2 text-xs font-medium text-[#367c35]" role="status">{note}</p>}
        </form>
      </div>

      <aside ref={library} tabIndex={-1} className="min-w-0 scroll-mt-24 overflow-hidden rounded-2xl border border-[#dce5d9] bg-white shadow-sm @min-[760px]:sticky @min-[760px]:top-24" aria-label="Project inspector">
        <div className="flex min-w-0 items-center justify-between gap-1.5 border-b border-[#e5e9e3] bg-[#f0f5ee] px-3 py-3 sm:px-4">
          <h2 className="flex items-center gap-2 text-sm font-black text-[#10182b]"><Layers size={16} className="shrink-0 text-[#367c35]" /> Studio library</h2>
          <button type="button" aria-pressed={panel === 'versions'} onClick={() => setPanel('versions')} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${panel === 'versions' ? 'border-[#367c35] bg-[#367c35] text-white' : 'border-[#dce5d9] bg-white text-[#367c35] hover:bg-[#e8f2e5]'}`}><History size={13} /> Versions{project ? ` (${project.revisions.length})` : ''}</button>
        </div>
        <nav className="grid grid-cols-2 gap-1.5 border-b border-[#e5e9e3] px-3 py-3 sm:grid-cols-3 sm:px-4 lg:grid-cols-2 xl:grid-cols-3" aria-label="Studio library categories">
          {libraryCategories.map(({ key, label, icon: Icon }) => {
            const active = panel === 'assets' && filter === key;
            return <button key={key} type="button" aria-pressed={active} onClick={() => browseAssets(key)} className={`flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-2 text-left text-[11px] font-bold ${active ? 'bg-[#e7f2e3] text-[#285f31]' : 'text-[#475569] hover:bg-[#f4f7f2]'}`}><Icon size={14} className="shrink-0" /> {label}</button>;
          })}
        </nav>
        {panel === 'versions' ? <div className="max-h-[min(540px,60svh)] overflow-y-auto p-3 sm:p-4">
          {draft.layers.length > 0 && <div className="mb-4 border-b border-[#e5e9e3] pb-3"><h2 className="mb-2 text-xs font-black text-[#10182b]">Placement layers · {draft.layers.length}</h2>{draft.layers.map((layer) => <div key={layer.id} className={`mb-1 flex items-center gap-1 rounded-xl border p-1.5 ${layerId === layer.id ? 'border-[#367c35] bg-[#f0f7ed]' : 'border-[#e5e9e3]'}`}><button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-bold" onClick={() => setLayerId(layer.id)}><CatalogImage src={layer.image} alt="" className="size-8 rounded object-cover"/><span className="truncate">{layer.name}</span></button><button type="button" className="p-1.5" aria-label={layer.hidden ? 'Show layer' : 'Hide layer'} onClick={() => updateLayer({ ...layer, hidden: !layer.hidden })}>{layer.hidden ? <EyeOff size={15} /> : <Eye size={15} />}</button><button type="button" className="p-1.5" aria-label="Remove layer" onClick={() => updateDraft({ layers: draft.layers.filter((item) => item.id !== layer.id) })}><X size={15} /></button></div>)}</div>}
          <h2 className="text-sm font-black text-[#10182b]">{project?.title || 'Design versions'}</h2>
          {project ? <div className="mt-3 grid gap-2">{project.revisions.map((item, index) => ({ item, index })).reverse().map(({ item, index }) => <button type="button" key={item.id} onClick={() => chooseVersion(project, item)} disabled={Boolean(busy)} aria-pressed={item.id === revision.id} className={`flex items-center gap-2 rounded-xl border p-2 text-left ${item.id === revision.id ? 'border-[#367c35] bg-[#eef7eb]' : 'border-[#e5e9e3] hover:bg-[#f7f9f5]'}`}><CatalogImage src={item.image} alt="" className="size-11 shrink-0 rounded-lg bg-white object-cover" /><span className="min-w-0"><span className="block text-xs font-black">{revisionTag(index)}{item.id === revision.id ? ' · Active' : ''}</span><span className="mt-0.5 block truncate text-xs text-[#64748b]">{item.prompt || 'Starting image'}</span></span></button>)}</div> : <p className="mt-2 rounded-xl border border-dashed border-[#dce5d9] p-3 text-sm leading-6 text-[#64748b]">Start with a prompt or image. Your original and later versions will appear here.</p>}
        </div> : <StudioLibrary key={filter} category={filter} assets={allAssets} catalogStatus={catalogStatus} selected={[...specs.map(({ id }) => id), ...draft.refs.map(({ id }) => id)]} onSelect={pickAsset} onUpload={() => selectUpload(filter, 'library')} />}
        <div className="border-t border-[#e5e9e3] bg-[#f7f9f5] px-3 py-2.5 text-[11px] text-[#64748b] sm:px-4">Designs and drafts are saved on this device.</div>
      </aside>
    </div>

    {dialog?.type === 'settings' && <Dialog title="Render settings" onClose={() => setDialog(null)}><RenderSettings mode={mode} settings={settings} change={changeSettings} editing={Boolean(revision)} /><button type="button" className={`${primary} mt-4`} onClick={() => setDialog(null)}>Done</button></Dialog>}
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
    {dialog?.type === 'render' && <Dialog title={{ spin: 'Create 360° turntable', upscale: 'Upscale this version', blend: 'Blend graphics into fabric' }[dialog.operation]} onClose={() => setDialog(null)}><p className="mb-3 text-sm leading-6 text-[#64748b]">{dialog.operation === 'spin' ? 'Generate a sheet of eight angles for an image-based turntable.' : 'Render a new version using this image as the source.'}</p><SelectField label="Resolution" value={dialog.size} options={['1K', '2K', '4K']} onChange={(value) => setDialog({ ...dialog, size: value })} /><button type="button" className={`${primary} mt-4`} disabled={!canGenerate || !configured} onClick={() => { setDialog(null); requestRender(dialog.operation, { size: dialog.size, prompt: '' }); }}><Sparkles size={16} /> Generate one render</button>{(!canGenerate || !configured) && <p className="mt-2 text-xs text-[#64748b]">This action requires a connected image service and manager access.</p>}</Dialog>}
    {dialog?.type === 'techpack' && <Dialog title="Create a Sayrab tech pack" onClose={() => setDialog(null)}><p className="text-sm leading-6 text-[#64748b]">Start a draft from <strong>{project.title}</strong> and continue in the Brand Workspace to add materials, measurements, and construction details.</p><div className="mt-4 flex flex-wrap gap-2"><button type="button" className={primary} disabled={!canGenerate || Boolean(busy)} onClick={() => { setDialog(null); createTechPack(); }}>Create draft <ArrowRight size={15} /></button>{!user && <Link to="/auth" className={button}>Sign in</Link>}</div>{user && !canGenerate && <p className="mt-2 text-xs text-[#64748b]">A campaign manager account is required.</p>}</Dialog>}
    {dialog?.type === 'share' && revision && <Dialog title="Share this version" onClose={() => setDialog(null)}>
      <p className="mb-3 text-sm leading-6 text-[#64748b]">Anyone with the link can view and download a copy of this image until the link expires or you revoke it.</p>
      {activeShare ? <><input className={field} readOnly aria-label="Share link" value={`${window.location.origin}/design-preview/${activeShare.token}`} onFocus={(event) => event.target.select()} /><p className="my-2 text-xs text-[#64748b]">Expires {new Date(activeShare.expiresAt).toLocaleString()}.</p><div className="flex flex-wrap gap-2"><button type="button" className={primary} onClick={() => task('Copying link…', async () => { await navigator.clipboard.writeText(`${window.location.origin}/design-preview/${activeShare.token}`); setNote('Link copied.'); })}>Copy link</button><button type="button" className={button} disabled={Boolean(busy)} onClick={revokeShare}>Revoke link</button></div></> : <><SelectField label="Expires in" value={dialog.days} options={[{ value: '1', label: '24 hours' }, { value: '3', label: '3 days' }, { value: '7', label: '7 days' }]} onChange={(value) => setDialog({ ...dialog, days: value })} /><button type="button" className={`${primary} mt-3`} disabled={!canGenerate || Boolean(busy)} onClick={() => createShare(Number(dialog.days))}>Create link</button>{!canGenerate && <p className="mt-2 text-xs text-[#64748b]">A campaign manager account is required.</p>}</>}
      {error && <p className="mt-2 text-sm text-[#9c341d]" role="alert">{error}</p>}{note && <p className="mt-2 text-sm text-[#367c35]" role="status">{note}</p>}
    </Dialog>}
    {dialog?.type === 'history' && <Dialog title="Design history" onClose={() => setDialog(null)}>{recent.length ? <div className="grid max-h-[65vh] gap-2 overflow-y-auto">{recent.map((item) => <button type="button" key={item.id} className="flex items-center gap-3 rounded-xl border border-[#e5e9e3] p-2 text-left hover:bg-[#f4f7f3]" onClick={() => { chooseVersion(item, item.revisions.at(-1)); setDialog(null); }}><CatalogImage className="size-12 rounded-lg bg-[#f4f7f3] object-cover" src={item.revisions.at(-1).image} alt="" /><span className="min-w-0"><span className="block truncate text-sm font-bold">{item.title}</span><span className="text-xs text-[#64748b]">{modes[item.mode].label} · {item.revisions.length} {item.revisions.length === 1 ? 'version' : 'versions'}</span></span><ArrowRight className="ml-auto shrink-0" size={16} /></button>)}</div> : <p className="text-sm text-[#64748b]">No designs yet. Your recent designs appear after you open or generate an image.</p>}</Dialog>}
    {dialog?.type === 'preview' && revision && <Dialog wide title={dialog.label || project.title} onClose={() => setDialog(null)}><div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_250px]"><CatalogImage className="max-h-[65vh] w-full rounded-xl bg-[#f4f7f3] object-contain" src={dialog.image || revision.image} alt={dialog.label || 'Design preview'} /><div className="space-y-3"><p className="text-xs font-bold text-[#367c35]">{modes[mode].label} · {new Date(revision.time).toLocaleDateString()}</p><p className="text-sm leading-6 text-[#64748b]">{revision.prompt || 'Starting image'}</p><div className="flex flex-wrap gap-2">{!dialog.image && project.revisions.map((item, index) => <button type="button" className={`${button} ${item.id === revision.id ? '!border-[#367c35] !bg-[#eef7eb]' : ''}`} key={item.id} onClick={() => chooseVersion(project, item)} aria-pressed={item.id === revision.id}>{revisionTag(index)}</button>)}</div><button type="button" className={button} onClick={() => downloadImage(dialog.image || revision.image, dialog.label || project.title)}><Download size={15} /> Download image</button></div></div></Dialog>}
  </section>;
}
