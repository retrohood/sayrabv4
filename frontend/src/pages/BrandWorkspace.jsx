import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, ChevronLeft, Copy, DollarSign, FileText,
  ImagePlus, LayoutDashboard, Layers, Library, MessageSquare, Package,
  Plus, RotateCcw, Ruler, Save, Search, Settings, Shirt, Sparkles, Truck, Upload, X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import QuotationChatModal from '../components/QuotationChatModal';
import importedCatalog from '../data/labwearos-import.json';
import importedLibraryIndex from '../data/labwearos-library.json';
import importedMaterials from '../data/labwearos-materials.json';
import importedConstruction from '../data/labwearos-construction.js';

const navItems = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Shirt },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'procurement', label: 'Procurement', icon: Truck },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const blankSpec = () => ({
  fabrics: [], trims: [], measurementFit: '', construction: [], washFinishes: [],
  embellishments: [], labels: [], packaging: [], notes: '',
});
const standardSizes = ['XS', 'S', 'M', 'L', 'XL'];
const blankMeasurements = () => ({ unit: 'cm', sizes: standardSizes, points: [] });

const normalizeAssetName = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const catalogAssets = {
  fabrics: importedMaterials.fabrics.map(([id, group, name, image]) => ({ id, group, name, image })),
  trims: importedMaterials.trims.map(([id, group, name, image]) => ({ id, group, name, image })),
  construction: importedConstruction,
  packaging: importedMaterials.packaging.map(([id, group, name, image]) => ({ id, group, name, image })),
};

const toList = (value) => Array.isArray(value) ? value : [];
const asText = (value) => toList(value).join(', ');
const safeDate = (value) => value ? new Date(value).toLocaleDateString() : '—';
const money = (value, currency = 'USD') => {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(number);
};

function SectionTitle({ eyebrow, title, description, action }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#367c35]">{eyebrow}</p>}
        <h1 className="mt-1 text-2xl font-black tracking-tight text-[#10182b] sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-[#64748b]">{description}</p>}
      </div>
      {action}
    </div>
  );
}

function EmptyState({ icon: Icon = Package, title, description, action }) {
  return (
    <div className="rounded-3xl border border-dashed border-[#d5dfd0] bg-white px-6 py-14 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#89ca2e]/10 text-[#367c35]"><Icon size={24} /></div>
      <h3 className="mt-4 text-base font-black text-[#10182b]">{title}</h3>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[#64748b]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export default function BrandWorkspace() {
  const { user } = useAuth();
  const [activeArea, setActiveArea] = useState('overview');
  const [productTab, setProductTab] = useState('my');
  const [procurementTab, setProcurementTab] = useState('quotes');
  const [products, setProducts] = useState([]);
  const [quotes, setQuotes] = useState([]);
  const [orders, setOrders] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [uploads, setUploads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All styles');
  const [editor, setEditor] = useState(null);
  const [editingId, setEditingId] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [chatQuotation, setChatQuotation] = useState(null);
  const [uploading, setUploading] = useState(false);

  const refreshWorkspace = useCallback(async () => {
    const requestOptions = { timeout: 10000 };
    try {
      const [productResult, quoteResult, orderResult, addressResult, uploadResult] = await Promise.allSettled([
        api.get('/techpacks/my', requestOptions),
        api.get('/quotations/my', requestOptions),
        api.get('/orders/my', requestOptions),
        api.get('/users/addresses', requestOptions),
        api.get('/uploads', requestOptions),
      ]);
      if (productResult.status === 'fulfilled') {
        setProducts(Array.isArray(productResult.value.data) ? productResult.value.data : []);
        setLoadError('');
      } else setLoadError('Saved products could not be loaded. Check the API connection and try again.');
      if (quoteResult.status === 'fulfilled') setQuotes(Array.isArray(quoteResult.value.data) ? quoteResult.value.data : []);
      if (orderResult.status === 'fulfilled') setOrders(Array.isArray(orderResult.value.data) ? orderResult.value.data : []);
      if (addressResult.status === 'fulfilled') setAddresses(Array.isArray(addressResult.value.data?.addresses) ? addressResult.value.data.addresses : []);
      if (uploadResult.status === 'fulfilled') setUploads(Array.isArray(uploadResult.value.data) ? uploadResult.value.data : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refreshWorkspace(); }, [refreshWorkspace]);

  const categories = useMemo(() => ['All styles', ...importedCatalog.categories.filter((item) => item.count).map((item) => item.name)], []);
  const visibleStyles = useMemo(() => importedCatalog.styles.filter((style) => {
    const matchesCategory = category === 'All styles' || style.category === category;
    const matchesQuery = `${style.name} ${style.category}`.toLowerCase().includes(query.toLowerCase());
    return matchesCategory && matchesQuery;
  }), [category, query]);
  const sampleAssets = useMemo(() => importedCatalog.exampleProducts.flatMap((product) =>
    Object.entries(product.images).map(([name, url]) => ({ name: name.replaceAll('-', ' '), url, group: product.name }))
  ), []);
  const ownedAssets = useMemo(() => uploads.map((upload) => ({ name: upload.name, url: upload.url, group: 'Your uploads', id: upload._id })), [uploads]);
  const libraryAssets = useMemo(() => [
    ...importedCatalog.styles.map((style) => ({ name: style.name, url: style.image, group: style.category })),
    ...sampleAssets,
    ...ownedAssets,
  ], [ownedAssets, sampleAssets]);

  const openStyleEditor = (style, example = null) => {
    const spec = example ? {
      fabrics: [...example.fabrics], trims: [...example.trims], measurementFit: example.measurementFit,
      construction: [...example.construction], washFinishes: [...example.washFinishes],
      embellishments: [...example.embellishments], labels: [...example.labels], packaging: [...example.packaging], notes: '',
    } : blankSpec();
    setEditingId('');
    setEditor({
      title: example?.name || style.name,
      collectionName: example?.collection || 'Untitled Collection',
      category: example?.category || style.category,
      styleName: example?.category || style.name,
      sku: example?.id || '',
      barcodes: [],
      description: '',
      previewImages: example ? Object.values(example.images).slice(0, 2) : [style.image],
      files: [],
      measurements: blankMeasurements(),
      materials: [...spec.fabrics],
      brandSpec: spec,
    });
    setActiveArea('products');
    setProductTab('builder');
    setNotice('');
  };

  const editSavedProduct = (product) => {
    setEditingId(product._id);
    setEditor({
      title: product.title || '', collectionName: product.collectionName || '', category: product.category || '',
      styleName: product.styleName || '', sku: product.sku || '', barcodes: toList(product.barcodes), description: product.description || '',
      previewImages: toList(product.previewImages), materials: toList(product.materials),
      files: toList(product.files), measurements: product.measurements || blankMeasurements(),
      brandSpec: { ...blankSpec(), ...(product.brandSpec || {}) },
    });
    setProductTab('builder');
  };

  const updateSpecList = (field, value) => {
    setEditor((current) => ({ ...current, brandSpec: { ...current.brandSpec, [field]: value.split(',').map((item) => item.trim()).filter(Boolean) } }));
  };

  const updateCatalogSelection = (field, selected) => {
    setEditor((current) => ({
      ...current,
      brandSpec: {
        ...current.brandSpec,
        [field]: selected.map((asset) => asset.name),
        [`${field}AssetIds`]: selected.map((asset) => asset.id),
      },
    }));
  };

  const addMeasurementPoint = () => setEditor((current) => ({
    ...current,
    measurements: {
      ...blankMeasurements(), ...current.measurements,
      points: [...toList(current.measurements?.points), { name: '', values: Object.fromEntries((current.measurements?.sizes || standardSizes).map((size) => [size, ''])) }],
    },
  }));

  const updateMeasurementPoint = (index, key, value) => setEditor((current) => ({
    ...current,
    measurements: { ...blankMeasurements(), ...current.measurements, points: current.measurements.points.map((point, pointIndex) => pointIndex === index ? (key === 'name' ? { ...point, name: value } : { ...point, values: { ...point.values, [key]: value } }) : point) },
  }));

  const removeMeasurementPoint = (index) => setEditor((current) => ({
    ...current, measurements: { ...blankMeasurements(), ...current.measurements, points: current.measurements.points.filter((_, pointIndex) => pointIndex !== index) },
  }));

  const attachProductFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { setNotice('Tech-pack files must be 4 MB or smaller.'); return; }
    try {
      const url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      setEditor((current) => ({ ...current, files: [...toList(current.files), { name: file.name, url, fileType: file.type || 'application/octet-stream', size: file.size }] }));
      setNotice(`${file.name} attached to this product draft.`);
    } catch {
      setNotice('Could not read that file. Please try another file.');
    }
  };

  const saveDraft = async (event) => {
    event?.preventDefault();
    if (!editor?.title.trim() || !editor?.styleName.trim()) {
      setNotice('Add a product name and choose a style before saving.');
      return;
    }
    setSaving(true);
    setNotice('');
    const payload = {
      ...editor,
      title: editor.title.trim(),
      styleName: editor.styleName.trim(),
      materials: toList(editor.brandSpec?.fabrics),
    };
    try {
      const result = editingId
        ? await api.patch(`/techpacks/${editingId}`, payload)
        : await api.post('/techpacks', payload);
      const saved = result.data;
      setProducts((current) => editingId ? current.map((item) => item._id === editingId ? saved : item) : [saved, ...current]);
      setEditingId(saved._id);
      setNotice('Draft saved to your Sayrab account.');
      setProductTab('my');
      setTimeout(() => setNotice(''), 3500);
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not save the product draft. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const uploadAsset = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setNotice('Choose an image file for the library.'); return; }
    if (file.size > 4 * 1024 * 1024) { setNotice('Images must be 4 MB or smaller for this upload flow.'); return; }
    setUploading(true);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const result = await api.post('/uploads', { name: file.name, url: dataUrl, type: file.type, size: file.size, category: 'merchandise_asset' });
      setUploads((current) => [result.data, ...current]);
      setNotice('Image added to your library.');
    } catch (error) {
      setNotice(error.response?.data?.message || 'Upload failed. Check the API connection and try again.');
    } finally {
      setUploading(false);
    }
  };

  const useAssetInDraft = (asset) => {
    if (!editor) return;
    setEditor((current) => ({ ...current, previewImages: [...new Set([...toList(current.previewImages), asset.url])] }));
    setActiveArea('products');
    setProductTab('builder');
    setNotice(`${asset.name} added to the product visuals. Save the draft to keep the change.`);
  };

  const deleteUpload = async (asset) => {
    if (!asset.id || !window.confirm(`Delete “${asset.name}” from your library?`)) return;
    try {
      await api.delete(`/uploads/${asset.id}`);
      setUploads((current) => current.filter((upload) => upload._id !== asset.id));
      setNotice('Image removed from your library.');
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not delete this image.');
    }
  };

  const statCards = [
    { label: 'Your products', value: products.length, icon: Shirt },
    { label: 'Quotes requested', value: quotes.length, icon: FileText },
    { label: 'Catalog styles', value: importedCatalog.styles.length, icon: Layers },
    { label: 'Saved addresses', value: addresses.length, icon: Truck },
  ];

  return (
    <div className="min-h-screen bg-[#f7f9f5] text-[#172033]">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 flex-col justify-between bg-[#10182b] text-white lg:flex">
          <div>
            <div className="border-b border-white/10 px-6 py-6">
              <Link to="/" className="inline-flex items-center gap-3">
                <img src="/sayrab.png" alt="Sayrab" className="h-12 w-auto rounded-md bg-white p-1" />
                <span className="text-sm font-black tracking-tight">Product workspace</span>
              </Link>
              <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Design · source · produce</p>
            </div>
            <nav className="space-y-1 px-3 py-5">
              {navItems.map(({ id, label, icon: Icon }) => (
                <button key={id} onClick={() => { setActiveArea(id); if (id === 'products') setProductTab('my'); }} className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-xs font-bold transition ${activeArea === id ? 'bg-[#89ca2e] text-[#10182b]' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}>
                  <Icon size={17} />{label}
                  {id === 'products' && products.length > 0 && <span className="ml-auto rounded-full bg-white/20 px-2 py-0.5 text-[10px]">{products.length}</span>}
                </button>
              ))}
            </nav>
          </div>
          <div className="border-t border-white/10 p-4">
            <div className="rounded-2xl bg-white/5 p-3">
              <p className="truncate text-xs font-bold">{user?.fullName || user?.name || 'Sayrab user'}</p>
              <p className="mt-1 truncate text-[10px] text-white/50">{user?.email}</p>
              <Link to="/dashboard" className="mt-3 inline-flex items-center gap-2 text-[10px] font-bold text-[#b4df76] hover:text-white"><ChevronLeft size={13} /> Back to Sayrab</Link>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#e5e9e3] bg-white/95 px-4 py-3 backdrop-blur sm:px-7">
            <div className="flex items-center gap-3 lg:hidden">
              <img src="/sayrab.png" alt="Sayrab" className="h-9 w-auto" />
              <span className="text-xs font-black">Product workspace</span>
            </div>
            <div className="hidden lg:block">
              <p className="text-[10px] font-black uppercase tracking-[0.15em] text-[#64748b]">Sayrab manufacturing</p>
              <p className="mt-1 text-xs font-bold text-[#10182b]">{navItems.find((item) => item.id === activeArea)?.label || 'Product workspace'}</p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => { setLoading(true); refreshWorkspace(); }} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-[#e5e9e3] px-3 py-2.5 text-[11px] font-black text-[#64748b] hover:bg-[#f7f9f5] disabled:opacity-50" aria-label="Refresh workspace data"><RotateCcw size={14} className={loading ? 'animate-spin' : ''} /><span className="hidden sm:inline">Refresh</span></button>
              <Link to="/instant-quotation" className="inline-flex items-center gap-2 rounded-xl bg-[#10182b] px-3.5 py-2.5 text-[11px] font-black text-white transition hover:bg-[#263754]"><Sparkles size={14} /> Instant quotation</Link>
              <div className="hidden h-9 w-9 items-center justify-center rounded-full bg-[#89ca2e]/20 text-xs font-black text-[#367c35] sm:flex">{(user?.fullName || user?.name || 'S').slice(0, 1).toUpperCase()}</div>
            </div>
          </header>

          <div className="border-b border-[#e5e9e3] bg-white px-3 py-2 lg:hidden">
            <div className="flex gap-1 overflow-x-auto">
              {navItems.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => setActiveArea(id)} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-[10px] font-bold ${activeArea === id ? 'bg-[#89ca2e]/15 text-[#367c35]' : 'text-[#64748b]'}`}><Icon size={14} />{label}</button>)}
            </div>
          </div>

          <div className="mx-auto max-w-7xl space-y-7 px-4 py-7 sm:px-7 lg:px-10 lg:py-10">
            {notice && <div role="status" className="flex items-center justify-between rounded-xl border border-[#89ca2e]/40 bg-[#89ca2e]/10 px-4 py-3 text-xs font-bold text-[#367c35]">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss message"><X size={15} /></button></div>}
            {loadError && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800">{loadError}</div>}
            {activeArea === 'overview' && (
              <OverviewView stats={statCards} loading={loading} products={products} onGo={setActiveArea} onNew={() => openStyleEditor(importedCatalog.styles[0])} />
            )}
            {activeArea === 'products' && (
              <ProductsView
                tab={productTab} setTab={setProductTab} products={products} loading={loading} query={query} setQuery={setQuery}
                category={category} setCategory={setCategory} categories={categories} visibleStyles={visibleStyles}
                openStyleEditor={openStyleEditor} editSavedProduct={editSavedProduct} editor={editor} setEditor={setEditor}
                editingId={editingId} saveDraft={saveDraft} saving={saving} examples={importedCatalog.exampleProducts}
                updateSpecList={updateSpecList} addMeasurementPoint={addMeasurementPoint} updateMeasurementPoint={updateMeasurementPoint}
                updateCatalogSelection={updateCatalogSelection} removeMeasurementPoint={removeMeasurementPoint} attachProductFile={attachProductFile}
              />
            )}
            {activeArea === 'library' && <LibraryView assets={libraryAssets} query={query} setQuery={setQuery} uploading={uploading} uploadAsset={uploadAsset} onUseAsset={useAssetInDraft} hasOpenDraft={Boolean(editor)} onDeleteUpload={deleteUpload} />}
            {activeArea === 'procurement' && <ProcurementView tab={procurementTab} setTab={setProcurementTab} quotes={quotes} orders={orders} loading={loading} onChat={setChatQuotation} />}
            {activeArea === 'messages' && <MessagesView quotes={quotes} loading={loading} onChat={setChatQuotation} />}
            {activeArea === 'settings' && <SettingsView user={user} addresses={addresses} />}
          </div>
        </main>
      </div>
      {chatQuotation && <QuotationChatModal quotation={chatQuotation} onClose={() => setChatQuotation(null)} />}
    </div>
  );
}

function OverviewView({ stats, loading, products, onGo, onNew }) {
  const examples = importedCatalog.exampleProducts;
  return (
    <>
      <SectionTitle eyebrow="Your apparel operations" title="From product idea to production" description="Build tech packs, organize product references, and follow real quote requests through Sayrab." action={<button onClick={onNew} className="inline-flex items-center gap-2 rounded-xl bg-[#367c35] px-4 py-3 text-xs font-black text-white hover:bg-[#2f6a2f]"><Plus size={16} /> Create product</button>} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => <div key={label} className="rounded-2xl border border-[#e5e9e3] bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-xs font-bold text-[#64748b]">{label}</span><span className="rounded-xl bg-[#89ca2e]/15 p-2 text-[#367c35]"><Icon size={17} /></span></div><p className="mt-4 text-3xl font-black text-[#10182b]">{loading ? '—' : value}</p></div>)}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.85fr]">
        <section className="rounded-3xl border border-[#e5e9e3] bg-white p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-black uppercase tracking-[0.15em] text-[#367c35]">Get started</p><h2 className="mt-2 text-xl font-black text-[#10182b]">Your first product, start to finish</h2><p className="mt-2 text-xs leading-5 text-[#64748b]">Follow the same product workflow you saw in LabwearOS, connected to Sayrab’s current quotation and manufacturing services.</p></div><span className="rounded-full bg-[#f7f9f5] px-3 py-1 text-[10px] font-black text-[#64748b]">{products.length ? 'In progress' : '0 of 4 complete'}</span></div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {[
              ['01', 'Create a product', 'Choose a garment style and prepare a tech pack.', 'products'],
              ['02', 'Request a quote', 'Use the live Sayrab quotation workflow.', 'procurement'],
              ['03', 'Review sampling', 'Follow sample milestones when a quote becomes an order.', 'procurement'],
              ['04', 'Track production', 'Keep order and shipment status together.', 'procurement'],
            ].map(([num, title, text, area]) => <button key={num} onClick={() => onGo(area)} className="group flex gap-3 rounded-2xl border border-[#e5e9e3] p-4 text-left transition hover:border-[#89ca2e] hover:bg-[#f7f9f5]"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#89ca2e]/15 text-[10px] font-black text-[#367c35]">{num}</span><span><span className="block text-xs font-black text-[#10182b]">{title}</span><span className="mt-1 block text-[11px] leading-5 text-[#64748b]">{text}</span></span><ArrowRight className="ml-auto mt-1 shrink-0 text-[#b6c1b0] transition group-hover:translate-x-1 group-hover:text-[#367c35]" size={15} /></button>)}
          </div>
        </section>
        <section className="rounded-3xl bg-[#10182b] p-6 text-white sm:p-7">
          <div className="flex items-center gap-2 text-[#b4df76]"><Sparkles size={17} /><p className="text-[10px] font-black uppercase tracking-[0.16em]">Sayrab tools</p></div>
          <h2 className="mt-3 text-xl font-black">Need a production estimate?</h2>
          <p className="mt-2 text-xs leading-6 text-white/65">Use Sayrab’s existing instant-quotation service to extract specifications and calculate an estimate from its rate data.</p>
          <Link to="/instant-quotation" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#89ca2e] px-4 py-3 text-xs font-black text-[#10182b] hover:bg-[#b4df76]">Open instant quotation <ArrowRight size={15} /></Link>
          <div className="mt-7 border-t border-white/10 pt-5"><p className="text-[10px] font-black uppercase tracking-[0.15em] text-white/50">Imported account examples</p><div className="mt-3 space-y-2">{examples.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 text-xs"><span className="truncate font-bold">{item.name}</span><span className="shrink-0 text-white/55">{item.id}</span></div>)}</div><p className="mt-3 text-[10px] leading-4 text-white/45">Reference examples only. They are not live Sayrab orders or quotes.</p></div>
        </section>
      </div>
    </>
  );
}

function ExampleProductCard({ item, onDuplicate }) {
  const references = Object.entries(item.images).filter(([name]) => !['front', 'back'].includes(name));
  const specRows = [
    ['Materials', item.fabrics], ['Trims', item.trims], ['Construction', item.construction],
    ['Wash & finishes', item.washFinishes], ['Embellishments', item.embellishments],
    ['Labels', item.labels], ['Packaging', item.packaging],
  ].filter(([, values]) => values?.length);
  return <article className="overflow-hidden rounded-2xl border border-[#e5e9e3] bg-white shadow-sm">
    <div className="grid grid-cols-2 gap-2 bg-[#f7f9f5] p-3">{['front', 'back'].map((side) => <img key={side} src={item.images[side]} alt={`${item.name} ${side}`} className="h-48 w-full rounded-xl bg-white object-contain p-3" />)}</div>
    <div className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[10px] font-black uppercase tracking-wider text-[#64748b]">{item.id} · {item.category}</p><h3 className="mt-1 text-lg font-black text-[#10182b]">{item.name}</h3><p className="mt-1 text-[10px] text-[#64748b]">Collection: {item.collection} · Fit: {item.measurementFit}</p></div><span className="rounded-full bg-[#89ca2e]/15 px-3 py-1 text-[10px] font-black text-[#367c35]">Imported example</span></div>
      <div className="mt-4 flex flex-wrap gap-2 text-[9px] font-black"><span className="rounded-full bg-[#f7f9f5] px-2.5 py-1 text-[#367c35]">{item.status}</span><span className="rounded-full bg-[#f7f9f5] px-2.5 py-1 text-[#64748b]">{item.completeness}% complete</span><span className="rounded-full bg-[#f7f9f5] px-2.5 py-1 text-[#64748b]">{item.sectionsComplete}/{item.sectionsTotal} sections captured</span></div>
      <div className="mt-4 divide-y divide-[#eef1eb] rounded-xl border border-[#eef1eb]">{specRows.map(([label, values])=><div key={label} className="grid gap-1 px-3 py-2.5 sm:grid-cols-[130px_1fr]"><span className="text-[9px] font-black uppercase tracking-wider text-[#64748b]">{label}</span><span className="text-[10px] leading-5 text-[#10182b]">{values.join(' · ')}</span></div>)}</div>
      {item.constructionItemsNotExposed > 0 && <p className="mt-2 text-[9px] text-[#64748b]">The source account showed {item.constructionItemsNotExposed} additional construction items whose names were not exposed in the captured view.</p>}
      {references.length > 0 && <details className="mt-4"><summary className="cursor-pointer text-[10px] font-black text-[#367c35]">View all {references.length} material, trim, label, and artwork files</summary><div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">{references.map(([name, url])=><div key={name} className="rounded-xl border border-[#eef1eb] p-2"><div className="flex aspect-square items-center justify-center rounded-lg bg-[#f7f9f5] p-1"><img src={url} alt={name.replaceAll('-', ' ')} loading="lazy" className="h-full w-full object-contain" /></div><p className="mt-1 truncate text-[8px] font-bold capitalize text-[#64748b]">{name.replaceAll('-', ' ')}</p></div>)}</div></details>}
      <div className="mt-4 rounded-xl bg-[#f7f9f5] p-3"><p className="text-[9px] font-black uppercase tracking-wider text-[#64748b]">Example estimate · {item.pricingExample.origin}</p><p className="mt-1 text-xs font-black text-[#10182b]">{money(item.pricingExample.unitPriceRangeUsd[0])}–{money(item.pricingExample.unitPriceRangeUsd[1])} / unit · MOQ {item.pricingExample.minimumOrderQuantity}</p><p className="mt-1 text-[9px] leading-4 text-[#64748b]">Sample {money(item.pricingExample.samplePriceUsd)} · sample lead {item.pricingExample.sampleLeadTime} · production {item.pricingExample.productionLeadTime} · confidence {item.pricingExample.leadTimeConfidence}. Example estimate only; not a live Sayrab quote.</p></div>
      <button onClick={onDuplicate} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#d7e4d1] px-3 py-2 text-[10px] font-black text-[#367c35] hover:bg-[#f7f9f5]"><Copy size={13} /> Duplicate to my products</button>
    </div>
  </article>;
}

function ProductsView({ tab, setTab, products, loading, query, setQuery, category, setCategory, categories, visibleStyles, openStyleEditor, editSavedProduct, editor, setEditor, editingId, saveDraft, saving, examples, updateSpecList, updateCatalogSelection, addMeasurementPoint, updateMeasurementPoint, removeMeasurementPoint, attachProductFile }) {
  return (
    <>
      <SectionTitle eyebrow="Product studio" title={tab === 'builder' ? (editingId ? 'Edit product tech pack' : 'Build a product tech pack') : 'Products and tech packs'} description={tab === 'builder' ? 'Record product identity and manufacturing details. Drafts are saved to your authenticated Sayrab account.' : 'Start from a local style template, duplicate an account example, or continue one of your saved drafts.'} action={tab === 'builder' ? <button onClick={() => setTab('my')} className="inline-flex items-center gap-2 rounded-xl border border-[#e5e9e3] bg-white px-4 py-3 text-xs font-black text-[#10182b]"><ChevronLeft size={15} /> Back to products</button> : <button onClick={() => setTab('catalog')} className="inline-flex items-center gap-2 rounded-xl bg-[#367c35] px-4 py-3 text-xs font-black text-white"><Plus size={16} /> New product</button>} />
      {tab !== 'builder' && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5e9e3] bg-white p-3">
        <div className="flex gap-1 overflow-x-auto">{[['my','My products'],['examples','Examples'],['catalog','Style catalog']].map(([id,label]) => <button key={id} onClick={() => setTab(id)} className={`shrink-0 rounded-xl px-3.5 py-2.5 text-[11px] font-black ${tab===id?'bg-[#10182b] text-white':'text-[#64748b] hover:bg-[#f7f9f5]'}`}>{label}</button>)}</div>
        {(tab==='catalog') && <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row"><label className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94a3b8]" /><input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Search styles" className="w-full rounded-xl border border-[#e5e9e3] py-2.5 pl-9 pr-3 text-xs outline-none focus:border-[#89ca2e] sm:w-56" /></label><select value={category} onChange={(e)=>setCategory(e.target.value)} className="rounded-xl border border-[#e5e9e3] bg-white px-3 py-2.5 text-xs font-bold outline-none focus:border-[#89ca2e]">{categories.map((item)=><option key={item}>{item}</option>)}</select></div>}
      </div>}
      {tab === 'my' && (loading ? <div className="rounded-2xl bg-white p-12 text-center text-sm text-[#64748b]">Loading your products…</div> : products.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{products.map((item)=><article key={item._id} className="overflow-hidden rounded-2xl border border-[#e5e9e3] bg-white shadow-sm"><div className="relative aspect-[1.45] bg-[#f7f9f5]"><img src={item.previewImages?.[0] || '/sayrab.png'} alt={item.title} className="h-full w-full object-contain p-5" /><span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-[9px] font-black uppercase text-[#64748b]">{item.status || 'draft'}</span></div><div className="p-4"><p className="text-[10px] font-bold text-[#64748b]">{item.category || 'Uncategorized'} {item.sku ? `· ${item.sku}` : ''}</p><h3 className="mt-1 truncate text-sm font-black text-[#10182b]">{item.title}</h3><p className="mt-1 truncate text-[11px] text-[#64748b]">{item.collectionName || 'Untitled Collection'}</p><button onClick={()=>editSavedProduct(item)} className="mt-4 inline-flex items-center gap-2 text-[11px] font-black text-[#367c35]">Open tech pack <ArrowRight size={14} /></button></div></article>)}</div> : <EmptyState icon={Shirt} title="No saved products yet" description="Choose one of the 50 imported garment styles or duplicate an example tech pack to create your first Sayrab product." action={<button onClick={()=>setTab('catalog')} className="rounded-xl bg-[#367c35] px-4 py-2.5 text-xs font-black text-white">Browse the style catalog</button>} />)}
      {tab === 'examples' && <div className="grid gap-4 xl:grid-cols-2">{examples.map((item)=><ExampleProductCard key={item.id} item={item} onDuplicate={()=>openStyleEditor({name:item.category,category:item.category,image:item.images.front},item)} />)}</div>}
      {tab === 'catalog' && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{visibleStyles.map((style)=><button key={style.name} onClick={()=>openStyleEditor(style)} className="group overflow-hidden rounded-2xl border border-[#e5e9e3] bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#89ca2e] hover:shadow-md"><div className="flex aspect-[1.15] items-center justify-center bg-[#f7f9f5] p-4"><img src={style.image} alt={style.name} className="h-full w-full object-contain transition group-hover:scale-[1.03]" loading="lazy" /></div><div className="flex items-center justify-between gap-2 p-3.5"><span><span className="block text-[9px] font-bold uppercase tracking-wider text-[#64748b]">{style.category}</span><span className="mt-1 block text-xs font-black text-[#10182b]">{style.name}</span></span><span className="rounded-full bg-[#89ca2e]/15 p-2 text-[#367c35]"><Plus size={15} /></span></div></button>)}</div>}
      {tab === 'builder' && editor && <form onSubmit={saveDraft} className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#e5e9e3] bg-white p-5 sm:p-6"><div className="flex items-center gap-3"><span className="rounded-xl bg-[#89ca2e]/15 p-2.5 text-[#367c35]"><FileText size={18} /></span><div><h2 className="text-sm font-black text-[#10182b]">Product details</h2><p className="mt-1 text-[10px] text-[#64748b]">Collection, product identity, and style</p></div></div><div className="mt-5 grid gap-4 sm:grid-cols-2"><Field label="Product name" value={editor.title} onChange={(value)=>setEditor({...editor,title:value})} required /><Field label="Collection" value={editor.collectionName} onChange={(value)=>setEditor({...editor,collectionName:value})} /><Field label="Category" value={editor.category} onChange={(value)=>setEditor({...editor,category:value})} /><Field label="Style" value={editor.styleName} onChange={(value)=>setEditor({...editor,styleName:value})} required /><Field label="SKU" value={editor.sku} onChange={(value)=>setEditor({...editor,sku:value})} /><Field label="Barcodes" value={asText(editor.barcodes)} onChange={(value)=>setEditor({...editor,barcodes:value.split(',').map((item)=>item.trim()).filter(Boolean)})} /><label className="text-[10px] font-black text-[#64748b]">Description<textarea value={editor.description} onChange={(e)=>setEditor({...editor,description:e.target.value})} rows={3} className="mt-1.5 w-full resize-y rounded-xl border border-[#e5e9e3] px-3 py-2.5 text-xs font-medium text-[#10182b] outline-none focus:border-[#89ca2e]" /></label></div></section>
          <section className="rounded-2xl border border-[#e5e9e3] bg-white p-5 sm:p-6"><div className="flex items-center gap-3"><span className="rounded-xl bg-[#89ca2e]/15 p-2.5 text-[#367c35]"><Ruler size={18} /></span><div><h2 className="text-sm font-black text-[#10182b]">Manufacturing specifications</h2><p className="mt-1 text-[10px] text-[#64748b]">Choose captured fabrics, trims, construction, and packaging. Source groups and observed example matches are shown with each option.</p></div></div><div className="mt-5 grid gap-4 sm:grid-cols-2"><CatalogPicker label="Fabrics" type="fabrics" assets={catalogAssets.fabrics} selectedNames={toList(editor.brandSpec.fabrics)} selectedIds={toList(editor.brandSpec.fabricsAssetIds)} product={editor} examples={examples} onChange={(items)=>updateCatalogSelection('fabrics',items)} /><CatalogPicker label="Trims" type="trims" assets={catalogAssets.trims} selectedNames={toList(editor.brandSpec.trims)} selectedIds={toList(editor.brandSpec.trimsAssetIds)} product={editor} examples={examples} onChange={(items)=>updateCatalogSelection('trims',items)} /><CatalogPicker label="Construction" type="construction" assets={catalogAssets.construction} selectedNames={toList(editor.brandSpec.construction)} selectedIds={toList(editor.brandSpec.constructionAssetIds)} product={editor} examples={examples} onChange={(items)=>updateCatalogSelection('construction',items)} /><CatalogPicker label="Packaging" type="packaging" assets={catalogAssets.packaging} selectedNames={toList(editor.brandSpec.packaging)} selectedIds={toList(editor.brandSpec.packagingAssetIds)} product={editor} examples={examples} onChange={(items)=>updateCatalogSelection('packaging',items)} /><SpecField label="Wash & finishes" value={asText(editor.brandSpec.washFinishes)} onChange={(v)=>updateSpecList('washFinishes',v)} hint="Enter wash, color, and finish requirements for this garment." /><SpecField label="Embellishments" value={asText(editor.brandSpec.embellishments)} onChange={(v)=>updateSpecList('embellishments',v)} hint="Add artwork, embroidery, patches, or other decoration details." suggestions={[...new Set(examples.flatMap((example)=>example.embellishments))]} /><SpecField label="Labels" value={asText(editor.brandSpec.labels)} onChange={(v)=>updateSpecList('labels',v)} hint="No label templates were listed in the captured Library; the example tech packs include label names for reference." suggestions={[...new Set(examples.flatMap((example)=>example.labels))]} /><Field label="Measurement fit" value={editor.brandSpec.measurementFit} onChange={(value)=>setEditor({...editor,brandSpec:{...editor.brandSpec,measurementFit:value},measurements:{...blankMeasurements(),...editor.measurements,fit:value}})} /></div><label className="mt-4 block text-[10px] font-black text-[#64748b]">Additional notes<textarea value={editor.brandSpec.notes} onChange={(e)=>setEditor({...editor,brandSpec:{...editor.brandSpec,notes:e.target.value}})} rows={3} className="mt-1.5 w-full resize-y rounded-xl border border-[#e5e9e3] px-3 py-2.5 text-xs font-medium text-[#10182b] outline-none focus:border-[#89ca2e]" /></label></section>
          <section className="rounded-2xl border border-[#e5e9e3] bg-white p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="rounded-xl bg-[#89ca2e]/15 p-2.5 text-[#367c35]"><Ruler size={18}/></span><div><h2 className="text-sm font-black text-[#10182b]">Size measurements</h2><p className="mt-1 text-[10px] text-[#64748b]">Optional point-of-measure chart; values are saved with this product.</p></div></div><div className="flex items-center gap-2"><select value={editor.measurements?.unit || 'cm'} onChange={(e)=>setEditor({...editor,measurements:{...blankMeasurements(),...editor.measurements,unit:e.target.value}})} className="rounded-lg border border-[#e5e9e3] bg-white px-2 py-2 text-[10px]"><option value="cm">cm</option><option value="in">in</option></select><button type="button" onClick={addMeasurementPoint} className="rounded-lg bg-[#367c35] px-3 py-2 text-[10px] font-black text-white">Add measurement</button></div></div>
            {editor.measurements?.points?.length ? <div className="mt-4 overflow-x-auto rounded-xl border border-[#e5e9e3]"><table className="w-full min-w-[680px] border-collapse text-left"><thead className="bg-[#f7f9f5]"><tr><th className="p-2 text-[9px] font-black uppercase text-[#64748b]">Point of measure</th>{(editor.measurements.sizes || standardSizes).map((size)=><th key={size} className="p-2 text-[9px] font-black uppercase text-[#64748b]">{size}</th>)}<th className="p-2" /></tr></thead><tbody>{editor.measurements.points.map((point,index)=><tr key={index} className="border-t border-[#eef1eb]"><td className="p-2"><input value={point.name || ''} onChange={(e)=>updateMeasurementPoint(index,'name',e.target.value)} placeholder="e.g. Chest width" className="w-40 rounded-lg border border-[#e5e9e3] px-2 py-2 text-[10px]" /></td>{(editor.measurements.sizes || standardSizes).map((size)=><td key={size} className="p-2"><input type="number" step="0.1" value={point.values?.[size] ?? ''} onChange={(e)=>updateMeasurementPoint(index,size,e.target.value)} className="w-16 rounded-lg border border-[#e5e9e3] px-2 py-2 text-[10px]" aria-label={`${point.name || 'Measurement'} ${size}`} /></td>)}<td className="p-2"><button type="button" onClick={()=>removeMeasurementPoint(index)} aria-label="Remove measurement" className="rounded-lg p-2 text-red-600 hover:bg-red-50"><X size={13}/></button></td></tr>)}</tbody></table></div> : <div className="mt-4 rounded-xl border border-dashed border-[#d5dfd0] px-4 py-5 text-center text-[10px] text-[#64748b]">No measurement points added.</div>}
          </section>
          <section className="rounded-2xl border border-[#e5e9e3] bg-white p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="rounded-xl bg-[#89ca2e]/15 p-2.5 text-[#367c35]"><FileText size={18}/></span><div><h2 className="text-sm font-black text-[#10182b]">Tech-pack files and barcode artwork</h2><p className="mt-1 text-[10px] text-[#64748b]">Attach supporting documents to this draft. Maximum 4 MB per file.</p></div></div><label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#d7e4d1] px-3 py-2 text-[10px] font-black text-[#367c35]"><Upload size={13}/> Add file<input type="file" accept=".pdf,.png,.jpg,.jpeg,.svg,.eps,.ai,.csv,.xls,.xlsx,.zip" className="hidden" onChange={attachProductFile}/></label></div>
            {editor.files?.length ? <div className="mt-4 space-y-2">{editor.files.map((file,index)=><div key={`${file.name}-${index}`} className="flex items-center justify-between gap-3 rounded-xl bg-[#f7f9f5] px-3 py-2"><a href={file.url} download={file.name} className="truncate text-[10px] font-bold text-[#367c35]">{file.name}</a><button type="button" onClick={()=>setEditor({...editor,files:editor.files.filter((_,i)=>i!==index)})} className="shrink-0 rounded-lg p-2 text-red-600 hover:bg-red-50" aria-label={`Remove ${file.name}`}><X size={13}/></button></div>)}</div> : <p className="mt-3 text-[10px] text-[#64748b]">No files attached.</p>}
          </section>
          <section className="rounded-2xl border border-[#e5e9e3] bg-white p-5 sm:p-6"><div className="flex items-center gap-3"><span className="rounded-xl bg-[#89ca2e]/15 p-2.5 text-[#367c35]"><ImagePlus size={18} /></span><div><h2 className="text-sm font-black text-[#10182b]">Product visuals</h2><p className="mt-1 text-[10px] text-[#64748b]">Local catalog images stay inside this project</p></div></div><div className="mt-4 flex flex-wrap gap-3">{editor.previewImages.map((url,index)=><div key={`${url}-${index}`} className="relative flex h-32 w-32 items-center justify-center rounded-xl bg-[#f7f9f5] p-2"><img src={url} alt={`${editor.title} preview ${index+1}`} className="h-full w-full object-contain" /><button type="button" onClick={()=>setEditor({...editor,previewImages:editor.previewImages.filter((_,i)=>i!==index)})} className="absolute right-1 top-1 rounded-full bg-white p-1 text-[#64748b] hover:text-red-600" aria-label="Remove preview"><X size={13}/></button></div>)}</div><p className="mt-3 text-[10px] text-[#64748b]">Upload additional images in the Library tab. They can be added to a tech pack after upload.</p></section>
        </div>
        <aside className="space-y-4"><div className="rounded-2xl bg-[#10182b] p-5 text-white"><p className="text-[10px] font-black uppercase tracking-wider text-[#b4df76]">Draft</p><h3 className="mt-2 text-base font-black">Save your product</h3><p className="mt-2 text-[11px] leading-5 text-white/65">This creates a private tech-pack draft owned by your Sayrab account. It does not submit a quote or start production.</p><button type="submit" disabled={saving} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#89ca2e] px-4 py-3 text-xs font-black text-[#10182b] disabled:opacity-60"><Save size={15} />{saving ? 'Saving…' : editingId ? 'Save changes' : 'Save draft'}</button></div><div className="rounded-2xl border border-[#e5e9e3] bg-white p-5"><p className="text-[10px] font-black uppercase tracking-wider text-[#64748b]">Next step</p><h3 className="mt-2 text-sm font-black text-[#10182b]">Generate an estimate</h3><p className="mt-2 text-[11px] leading-5 text-[#64748b]">Use the existing Sayrab quotation flow for rate-engine calculations and review.</p><Link to="/instant-quotation" className="mt-4 inline-flex items-center gap-2 text-[11px] font-black text-[#367c35]">Open quotation tool <ArrowRight size={14} /></Link></div></aside>
      </form>}
    </>
  );
}

function Field({ label, value, onChange, required = false }) {
  return <label className="block text-[10px] font-black text-[#64748b]">{label}{required && <span className="ml-1 text-red-500">*</span>}<input required={required} value={value || ''} onChange={(e)=>onChange(e.target.value)} className="mt-1.5 w-full rounded-xl border border-[#e5e9e3] px-3 py-2.5 text-xs font-medium text-[#10182b] outline-none focus:border-[#89ca2e]" /></label>;
}

function CatalogPicker({ label, type, assets, selectedNames, selectedIds, product, examples, onChange }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('All categories');
  const selected = assets.filter((asset) => selectedIds.includes(asset.id) || selectedNames.some((name) => normalizeAssetName(name) === normalizeAssetName(asset.name)));
  const groups = [...new Set(assets.map((asset) => asset.group))];
  const filtered = assets.filter((asset) => {
    const matchesGroup = group === 'All categories' || asset.group === group;
    const matchesSearch = `${asset.id} ${asset.name} ${asset.group}`.toLowerCase().includes(search.toLowerCase());
    return matchesGroup && matchesSearch;
  });
  const explicitUses = new Map(importedMaterials.explicitProductUses.map((item) => [item.assetId, item.use]));
  const matchesExample = (asset) => examples.filter((example) => toList(example[type]).some((name) => normalizeAssetName(name) === normalizeAssetName(asset.name)));
  const productContext = normalizeAssetName(`${product.title} ${product.category} ${product.styleName}`);
  const exampleMatchesCurrentProduct = (example) => {
    const exampleCategory = normalizeAssetName(example.category);
    return exampleCategory.length > 3 && productContext.includes(exampleCategory);
  };
  const changeAsset = (asset, checked) => {
    const next = checked ? [...selected, asset] : selected.filter((item) => item.id !== asset.id);
    onChange([...new Map(next.map((item) => [item.id, item])).values()]);
  };
  return <section className="rounded-xl border border-[#e5e9e3] p-3">
    <div className="flex items-start justify-between gap-3"><div><h3 className="text-[10px] font-black text-[#64748b]">{label}</h3><p className="mt-1 text-[9px] leading-4 text-[#64748b]">{selected.length} selected · {assets.length} captured options</p></div><button type="button" onClick={() => setOpen((value) => !value)} className="shrink-0 rounded-lg border border-[#d7e4d1] px-2.5 py-1.5 text-[9px] font-black text-[#367c35]">{open ? 'Close options' : 'Browse catalog'}</button></div>
    {selected.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{selected.map((asset) => <span key={asset.id} className="rounded-full bg-[#89ca2e]/15 px-2 py-1 text-[8px] font-bold text-[#367c35]">{asset.id} · {asset.name}</span>)}</div>}
    {open && <div className="mt-3 border-t border-[#eef1eb] pt-3">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${label.toLowerCase()} by name or ID`} className="rounded-lg border border-[#e5e9e3] px-3 py-2 text-[10px] outline-none focus:border-[#89ca2e]"/><select value={group} onChange={(event) => setGroup(event.target.value)} className="rounded-lg border border-[#e5e9e3] bg-white px-2 py-2 text-[10px]"><option>All categories</option>{groups.map((item) => <option key={item}>{item}</option>)}</select></div>
      <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-[#eef1eb]">{filtered.map((asset) => {
        const checked = selected.some((item) => item.id === asset.id);
        const exampleUses = matchesExample(asset);
        const explicitUse = explicitUses.get(asset.id);
        const productUseMatches = explicitUse && productContext.includes(normalizeAssetName(explicitUse));
        return <label key={asset.id} className="flex cursor-pointer items-start gap-2.5 border-b border-[#f0f2ef] px-3 py-2.5 last:border-0 hover:bg-[#f7f9f5]">
          <input type="checkbox" checked={checked} onChange={(event) => changeAsset(asset, event.target.checked)} className="mt-0.5 accent-[#367c35]"/>
          {asset.image && <img src={asset.image} alt="" className="h-10 w-10 shrink-0 rounded-md bg-white object-contain p-1" loading="lazy" />}
          <span className="min-w-0"><span className="block text-[10px] font-black text-[#10182b]">{asset.name}</span><span className="mt-0.5 block text-[9px] text-[#64748b]">{asset.id} · {asset.group}</span>
            {explicitUse && <span className="mt-1 block text-[8px] font-bold text-[#367c35]">Source label: for {explicitUse}</span>}
            {productUseMatches && <span className="mt-1 block text-[8px] font-bold text-[#367c35]">Source use matches this product</span>}
            {exampleUses.map((example) => <span key={example.id} className="mt-1 block text-[8px] font-bold text-[#367c35]">{exampleMatchesCurrentProduct(example) ? 'Matched example' : 'Seen in example'}: {example.name}</span>)}
          </span>
        </label>;
      })}{filtered.length === 0 && <p className="p-4 text-center text-[9px] text-[#64748b]">No catalog items match that search.</p>}</div>
      <p className="mt-2 text-[8px] leading-4 text-[#64748b]">Product links are shown only where the source label or a captured example provided evidence. Other catalog entries remain selectable without an assumed product match.</p>
    </div>}
  </section>;
}

function SpecField({ label, value, onChange, hint, suggestions = [] }) {
  const present = normalizeAssetName(value);
  return <label className="block text-[10px] font-black text-[#64748b]">{label}<textarea value={value || ''} onChange={(e)=>onChange(e.target.value)} rows={2} className="mt-1.5 w-full resize-y rounded-xl border border-[#e5e9e3] px-3 py-2.5 text-xs font-medium text-[#10182b] outline-none focus:border-[#89ca2e]" />{hint && <span className="mt-1 block text-[9px] font-medium text-[#94a3b8]">{hint}</span>}{suggestions.filter((item)=>!present.includes(normalizeAssetName(item))).map((item)=><button key={item} type="button" onClick={()=>onChange(value ? `${value}, ${item}` : item)} className="mr-1 mt-2 rounded-full bg-[#89ca2e]/10 px-2 py-1 text-[8px] font-bold text-[#367c35]">+ {item}</button>)}</label>;
}

function LibraryView({ assets, query, setQuery, uploading, uploadAsset, onUseAsset, hasOpenDraft, onDeleteUpload }) {
  const [view, setView] = useState('files');
  const [templateCategory, setTemplateCategory] = useState('Fabrics');
  const [expandedGroup, setExpandedGroup] = useState('');
  const filtered = assets.filter((asset) => `${asset.name} ${asset.group}`.toLowerCase().includes(query.toLowerCase()));
  const currentCategory = importedLibraryIndex.categories.find((item) => item.name === templateCategory);
  const matchingAssets = (group) => assets.filter((asset) => `${asset.name} ${asset.group}`.toLowerCase().includes(group.toLowerCase()));
  const structuredItems = templateCategory === 'Fabrics' ? catalogAssets.fabrics
    : templateCategory === 'Trims' ? catalogAssets.trims
      : templateCategory === 'Construction' ? catalogAssets.construction
        : templateCategory === 'Packaging' ? catalogAssets.packaging : [];
  const resourceType = templateCategory === 'Fabrics' ? 'fabrics'
    : templateCategory === 'Trims' ? 'trims'
      : templateCategory === 'Construction' ? 'construction'
        : templateCategory === 'Packaging' ? 'packaging' : '';
  const relevantProducts = (item, type) => importedCatalog.exampleProducts.filter((example) => toList(example[type]).some((name) => normalizeAssetName(name) === normalizeAssetName(item.name)));
  const explicitUses = new Map(importedMaterials.explicitProductUses.map((item) => [item.assetId, item.use]));
  return <>
    <SectionTitle eyebrow="Reference files" title="Library" description="Browse the local style catalog, your uploads, and captured fabric and trim options with their source IDs and observed product references." action={<label className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#367c35] px-4 py-3 text-xs font-black text-white ${uploading?'opacity-60':''}`}><Upload size={15}/>{uploading?'Uploading…':'Upload image'}<input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={uploadAsset}/></label>} />
    <div className="flex gap-1 rounded-2xl border border-[#e5e9e3] bg-white p-2"><button onClick={()=>setView('files')} className={`rounded-xl px-4 py-2.5 text-[11px] font-black ${view==='files'?'bg-[#10182b] text-white':'text-[#64748b]'}`}>Local files <span className="ml-1 opacity-70">{assets.length}</span></button><button onClick={()=>setView('templates')} className={`rounded-xl px-4 py-2.5 text-[11px] font-black ${view==='templates'?'bg-[#10182b] text-white':'text-[#64748b]'}`}>Catalog options</button></div>
    {view === 'templates' ? <div className="grid gap-5 xl:grid-cols-[220px_1fr]"><nav className="flex gap-1 overflow-x-auto rounded-2xl border border-[#e5e9e3] bg-white p-2 xl:flex-col">{importedLibraryIndex.categories.map((item)=><button key={item.name} onClick={()=>{setTemplateCategory(item.name);setExpandedGroup('');}} className={`shrink-0 rounded-xl px-3 py-2.5 text-left text-[11px] font-black ${templateCategory===item.name?'bg-[#89ca2e]/20 text-[#367c35]':'text-[#64748b] hover:bg-[#f7f9f5]'}`}>{item.name}</button>)}</nav><div className="space-y-2">{currentCategory?.groups.map(([group, count])=>{const related = matchingAssets(group); const open = expandedGroup===group; const resources = structuredItems.filter((item) => item.group === group); return <section key={group} className="overflow-hidden rounded-2xl border border-[#e5e9e3] bg-white"><button onClick={()=>setExpandedGroup(open?'':group)} className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left"><span className="text-xs font-black text-[#10182b]">{group}</span><span className="rounded-lg bg-[#f7f9f5] px-2.5 py-1 text-[9px] font-black text-[#64748b]">{count} template assets</span></button>{open&&<div className="border-t border-[#eef1eb] px-4 py-3">{resources.length>0?<div className="divide-y divide-[#eef1eb] rounded-xl border border-[#eef1eb]">{resources.map((item)=><div key={item.id} className="grid gap-1 px-3 py-3 sm:grid-cols-[110px_1fr]"><span className="text-[9px] font-black text-[#367c35]">{item.id} · {item.group}</span><span><span className="block text-[10px] font-bold text-[#10182b]">{item.name}</span>{explicitUses.has(item.id)&&<span className="mt-1 block text-[9px] text-[#367c35]">Source label says: for {explicitUses.get(item.id)}</span>}{relevantProducts(item,resourceType).map((example)=><span key={example.id} className="mt-1 block text-[9px] font-bold text-[#367c35]">Observed in: {example.name}</span>)}</span></div>)}</div>:<p className="text-[10px] leading-5 text-[#64748b]">This source group lists {count} assets. Individual names are not in the captured product examples.</p>}{related.length>0&&<div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{related.map((asset,index)=><div key={`${asset.url}-${index}`} className="flex items-center gap-3 rounded-xl bg-[#f7f9f5] p-2"><img src={asset.url} alt={asset.name} className="h-12 w-12 rounded-lg bg-white object-contain p-1"/><span className="min-w-0"><span className="block truncate text-[10px] font-black text-[#10182b]">{asset.name}</span><span className="block truncate text-[9px] text-[#64748b]">Local file</span></span></div>)}</div>}{!resources.length&&templateCategory!=='Fabrics'&&templateCategory!=='Trims'&&<p className="mt-2 text-[10px] text-[#64748b]">No individual template entries were exposed for this source group.</p>}</div>}</section>;})}</div></div> : <>
    <div className="flex items-center gap-3 rounded-2xl border border-[#e5e9e3] bg-white p-3"><Search size={16} className="ml-2 text-[#94a3b8]"/><input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Search products, materials, trims, labels…" className="w-full bg-transparent py-2 text-xs outline-none"/><span className="shrink-0 rounded-lg bg-[#f7f9f5] px-2 py-1 text-[10px] font-black text-[#64748b]">{filtered.length} files</span></div>
    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">{filtered.map((asset,index)=><article key={`${asset.url}-${index}`} className="overflow-hidden rounded-2xl border border-[#e5e9e3] bg-white"><div className="flex aspect-square items-center justify-center bg-[#f7f9f5] p-3"><img src={asset.url} alt={asset.name} loading="lazy" className="h-full w-full object-contain" /></div><div className="p-3"><p className="truncate text-[11px] font-black capitalize text-[#10182b]">{asset.name}</p><p className="mt-1 truncate text-[9px] font-bold uppercase tracking-wider text-[#64748b]">{asset.group}</p><div className="mt-3 flex flex-wrap gap-3">{hasOpenDraft && <button onClick={()=>onUseAsset(asset)} className="text-[10px] font-black text-[#367c35]">Add to open draft</button>}{asset.id && <button onClick={()=>onDeleteUpload(asset)} className="text-[10px] font-black text-red-600">Delete upload</button>}</div></div></article>)}</div>
    </>}
  </>;
}

function ProcurementView({ tab, setTab, quotes, orders, loading, onChat }) {
  const sampleQuotes = quotes.filter((quote) => quote.orderType === 'sample');
  const shipmentOrders = orders.filter((order) => order.trackingNumber || ['shipped', 'in_transit', 'delivered'].includes(order.shippingStatus) || ['shipped', 'delivered'].includes(order.orderStatus));
  return <>
    <SectionTitle eyebrow="Orders and sourcing" title="Procurement" description="Quotes, order payments, sample requests, and shipments come from Sayrab’s authenticated records." action={<Link to="/instant-quotation" className="inline-flex items-center gap-2 rounded-xl bg-[#367c35] px-4 py-3 text-xs font-black text-white"><Plus size={15}/> Request estimate</Link>} />
    <div className="flex gap-1 overflow-x-auto rounded-2xl border border-[#e5e9e3] bg-white p-2">{[['quotes','Quotes'],['orders','Orders & payments'],['samples','Samples'],['shipments','Shipments']].map(([id,label])=><button key={id} onClick={()=>setTab(id)} className={`shrink-0 rounded-xl px-4 py-2.5 text-[11px] font-black ${tab===id?'bg-[#10182b] text-white':'text-[#64748b] hover:bg-[#f7f9f5]'}`}>{label}</button>)}</div>
    {loading ? <div className="rounded-2xl bg-white p-12 text-center text-sm text-[#64748b]">Loading procurement records…</div> : tab === 'quotes' ? (quotes.length ? <div className="overflow-hidden rounded-2xl border border-[#e5e9e3] bg-white"><div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-4 border-b border-[#e5e9e3] px-5 py-3 text-[9px] font-black uppercase tracking-wider text-[#64748b]"><span>Project</span><span>Status</span><span>Updated</span></div>{quotes.map((quote)=><div key={quote._id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 border-b border-[#f0f2ef] px-5 py-4 last:border-0"><div className="min-w-0"><p className="truncate text-xs font-black text-[#10182b]">{quote.projectName || quote.designSpec?.garment?.style || 'Untitled quotation'}</p><p className="mt-1 text-[10px] text-[#64748b]">{quote.orderType || 'bulk'} · {quote.quantity || '—'} units · {quote._id}</p></div><span className="rounded-full bg-[#f7f9f5] px-2.5 py-1 text-[9px] font-black capitalize text-[#367c35]">{String(quote.status || 'draft').replaceAll('_',' ')}</span><div className="text-right"><p className="text-[10px] font-bold text-[#64748b]">{safeDate(quote.updatedAt || quote.createdAt)}</p><button onClick={()=>onChat(quote)} className="mt-1 text-[10px] font-black text-[#367c35]">Open quote chat</button></div></div>)}</div> : <EmptyState icon={FileText} title="No quote requests yet" description="There were no LabwearOS quote requests in the captured account. Sayrab quotes will appear here after you submit an estimate." action={<Link to="/instant-quotation" className="rounded-xl bg-[#367c35] px-4 py-2.5 text-xs font-black text-white">Open quotation tool</Link>} />) : tab === 'orders' ? (orders.length ? <div className="space-y-3">{orders.map((order)=><article key={order._id} className="rounded-2xl border border-[#e5e9e3] bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-wider text-[#64748b]">{order.orderType || 'bulk'} order · {order._id}</p><h2 className="mt-1 text-sm font-black text-[#10182b]">{order.products?.map((item)=>item.name).filter(Boolean).join(', ') || order.designSpec?.garment?.style || 'Production order'}</h2><p className="mt-1 text-[10px] text-[#64748b]">Placed {safeDate(order.createdAt)} · {order.products?.reduce((sum,item)=>sum + Number(item.quantity || 0),0) || '—'} units</p></div><span className="rounded-full bg-[#89ca2e]/15 px-3 py-1 text-[10px] font-black capitalize text-[#367c35]">{String(order.productionStatus || order.orderStatus || 'pending').replaceAll('_',' ')}</span></div><div className="mt-4 grid gap-3 border-t border-[#eef1eb] pt-4 sm:grid-cols-3"><p className="text-[10px] text-[#64748b]">Order status <strong className="ml-1 capitalize text-[#10182b]">{String(order.orderStatus || 'placed').replaceAll('_',' ')}</strong></p><p className="text-[10px] text-[#64748b]">Payment <strong className="ml-1 capitalize text-[#10182b]">{String(order.paymentStatus || 'pending').replaceAll('_',' ')}</strong></p><p className="text-[10px] text-[#64748b]">Total <strong className="ml-1 text-[#10182b]">{money(order.total, order.currency || 'USD')}</strong></p></div></article>)}</div> : <EmptyState icon={DollarSign} title="No orders or payment records" description="Sayrab orders appear here with their backend payment and production statuses. LabwearOS had no orders in the captured account." />) : tab === 'samples' ? (sampleQuotes.length ? <div className="space-y-3">{sampleQuotes.map((quote)=><article key={quote._id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5e9e3] bg-white p-5"><div><p className="text-xs font-black text-[#10182b]">{quote.projectName || 'Sample request'}</p><p className="mt-1 text-[10px] capitalize text-[#64748b]">{String(quote.status || 'draft').replaceAll('_',' ')} · {quote.quantity || 1} sample units</p></div><button onClick={()=>onChat(quote)} className="text-[10px] font-black text-[#367c35]">Open sample conversation</button></article>)}</div> : <EmptyState icon={Shirt} title="No sample requests" description="Sample requests will appear here when they are recorded in Sayrab. LabwearOS had no sample productions in the captured account." />) : (shipmentOrders.length ? <div className="space-y-3">{shipmentOrders.map((order)=><article key={order._id} className="rounded-2xl border border-[#e5e9e3] bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-black text-[#10182b]">{order.products?.map((item)=>item.name).filter(Boolean).join(', ') || 'Shipment'}</p><p className="mt-1 text-[10px] text-[#64748b]">{order.carrier || 'Carrier pending'}{order.trackingNumber ? ` · ${order.trackingNumber}` : ''}</p></div><span className="rounded-full bg-[#f7f9f5] px-3 py-1 text-[10px] font-black capitalize text-[#367c35]">{String(order.shippingStatus || order.orderStatus || 'pending').replaceAll('_',' ')}</span></div>{order.estimatedDelivery && <p className="mt-3 text-[10px] text-[#64748b]">Estimated delivery: {safeDate(order.estimatedDelivery)}</p>}</article>)}</div> : <EmptyState icon={Truck} title="No shipments to track" description="Tracking details will appear here after a Sayrab order ships. LabwearOS had no bulk shipments in the captured account." />)}
  </>;
}

function MessagesView({ quotes, loading, onChat }) {
  return <>
    <SectionTitle eyebrow="Production conversations" title="Messages" description="Private conversations are attached to quote requests and use Sayrab’s existing quotation chat." />
    {loading ? <div className="rounded-2xl bg-white p-12 text-center text-sm text-[#64748b]">Loading conversations…</div> : quotes.length ? <div className="space-y-3">{quotes.map((quote)=><button key={quote._id} onClick={()=>onChat(quote)} className="flex w-full items-center gap-4 rounded-2xl border border-[#e5e9e3] bg-white p-4 text-left hover:border-[#89ca2e]"><span className="rounded-xl bg-[#89ca2e]/15 p-3 text-[#367c35]"><MessageSquare size={18}/></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-black text-[#10182b]">{quote.projectName || 'Quotation conversation'}</span><span className="mt-1 block text-[10px] text-[#64748b]">{quote.assignedManufacturer?.companyName || 'Sayrab production team'} · {String(quote.status || 'draft').replaceAll('_',' ')}</span></span><ArrowRight size={16} className="text-[#367c35]"/></button>)}</div> : <EmptyState icon={MessageSquare} title="No conversations yet" description="Create a quotation first. Sayrab keeps each production conversation attached to its quote for context." action={<Link to="/instant-quotation" className="rounded-xl bg-[#367c35] px-4 py-2.5 text-xs font-black text-white">Start a quotation</Link>} />}
  </>;
}

function SettingsView({ user, addresses }) {
  return <>
    <SectionTitle eyebrow="Workspace preferences" title="Settings" description="Sayrab profile and saved delivery addresses are used by existing account and checkout services." />
    <div className="grid gap-5 lg:grid-cols-2"><section className="rounded-2xl border border-[#e5e9e3] bg-white p-6"><h2 className="text-sm font-black text-[#10182b]">Account</h2><dl className="mt-4 space-y-3 text-xs"><div className="flex justify-between gap-4"><dt className="text-[#64748b]">Name</dt><dd className="text-right font-bold">{user?.fullName || user?.name || '—'}</dd></div><div className="flex justify-between gap-4"><dt className="text-[#64748b]">Email</dt><dd className="text-right font-bold">{user?.email || '—'}</dd></div><div className="flex justify-between gap-4"><dt className="text-[#64748b]">Role</dt><dd className="text-right font-bold capitalize">{user?.role || '—'}</dd></div></dl><Link to="/dashboard?tab=settings" className="mt-5 inline-flex items-center gap-2 text-[11px] font-black text-[#367c35]">Manage account details <ArrowRight size={14}/></Link></section><section className="rounded-2xl border border-[#e5e9e3] bg-white p-6"><h2 className="text-sm font-black text-[#10182b]">Shipping addresses</h2>{addresses.length ? <div className="mt-4 space-y-3">{addresses.map((address,index)=><div key={address._id || index} className="rounded-xl bg-[#f7f9f5] p-3 text-xs"><p className="font-black text-[#10182b]">{address.recipientName || address.fullName || 'Address'} {address.isDefault && <span className="ml-2 text-[9px] uppercase text-[#367c35]">Default</span>}</p><p className="mt-1 leading-5 text-[#64748b]">{[address.street,address.city,address.state,address.country].filter(Boolean).join(', ')}</p></div>)}</div> : <p className="mt-3 text-xs leading-5 text-[#64748b]">No saved shipping addresses are available. Add one in Account Settings before estimating landed cost.</p>}<Link to="/dashboard?tab=settings" className="mt-5 inline-flex items-center gap-2 text-[11px] font-black text-[#367c35]">Open address settings <ArrowRight size={14}/></Link></section></div>
  </>;
}
