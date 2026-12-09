import { CatalogImage, CatalogStatus } from '../components/CatalogMedia';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, matchPath, useNavigate } from 'react-router-dom';
import {
  ArrowRight, Copy, DollarSign, FileText,
  MessageSquare, Package,
  Plus, RotateCcw, Search, Shirt, Sparkles, Truck, Upload, X,
} from 'lucide-react';
import { instantQuotationPath } from '../utils/brandWorkspaceRoutes.mjs';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import QuotationChatModal from '../components/QuotationChatModal';
import WorkspaceTemplateLibrary from '../components/WorkspaceTemplateLibrary';
import SavedStudioDesigns from '../components/SavedStudioDesigns';
import WorkspaceProductWorkflow, { imageTypes, ProductCatalog, ProductDialog, secondary } from '../components/WorkspaceProductWorkflow';
import { WorkflowSections } from '../components/WorkspaceProductSections';
import WorkspaceProductReadiness from '../components/WorkspaceProductReadiness';
import { getWorkflow, newWorkflow, productImage, productWorkspacePath, standardSizes, withWorkflow } from '../utils/productWorkflow.mjs';
import { useCatalogMetadata } from '../utils/catalogMetadata';
import { buildMaterialPickers, buildWorkspaceLibrary, styleKey, workspaceLibraryPath } from '../utils/workspaceLibrary.mjs';

const blankSpec = () => ({
  fabrics: [], trims: [], measurementFit: '', construction: [], washFinishes: [],
  embellishments: [], labels: [], packaging: [], notes: '',
});
const blankMeasurements = () => ({ unit: 'cm', sizes: standardSizes, points: [] });
const labelTemplates = [
  { id: 'sayrab-label-woven', group: 'Sayrab label templates', name: 'Woven neck label', style: 'woven' },
  { id: 'sayrab-label-care', group: 'Sayrab label templates', name: 'Care and composition label', style: 'care' },
  { id: 'sayrab-label-size', group: 'Sayrab label templates', name: 'Size pip', style: 'size' },
  { id: 'sayrab-label-hangtag', group: 'Sayrab label templates', name: 'Hang tag', style: 'hangtag' },
];
const washFinishOptions = [
  'Fadeout wash (PP)', 'Enzyme wash (anti-pilling)', 'Sunfade Spray (PP)', 'Pigment Spray (color)', 'Laser distressing/fading (denim only)',
  'Enzyme wash', 'Bio polish', 'Silicone softener', 'Garment dye',
  'Pigment dye', 'Stone wash', 'Acid wash', 'Brushed fleece',
  'Peach finish', 'Water-repellent finish', 'Anti-pilling finish', 'Pre-shrunk',
].map((name, index) => ({ id: `sayrab-finish-${index + 1}`, group: name.toLowerCase().includes('wash') || name.toLowerCase().includes('dye') ? 'Wash' : 'Finishes', name }));
// Local photos already bundled from the two visible example tech packs. The
// account's full Library photos are added by the signed-in export script.
const exampleMaterialImages = {
  fabrics: {
    polyesterwoven110gsm100polyester: '/labwearos/examples/track-jacket-green/fabric-polyester-woven-110gsm.png',
    polyesterwoven176gsm100polyester: '/labwearos/examples/track-jacket-green/fabric-polyester-woven-176gsm.png',
    polyesterwoven80gsm100polyester: '/labwearos/examples/track-jacket-green/fabric-polyester-woven-80gsm.png',
    twill200gsm100cotton: '/labwearos/examples/green-5-panel-cap/fabric-twill-200gsm.png',
  },
  trims: {
    ykkitaall: '/labwearos/examples/track-jacket-green/trim-ykk-ita.jpg',
    plasticzipper5mm: '/labwearos/examples/track-jacket-green/trim-plastic-zipper-5mm.png',
    metalbucklev1: '/labwearos/examples/green-5-panel-cap/trim-metal-buckle-v1.png',
  },
};

const normalizeAssetName = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function buildProductCatalog({ catalog, materials, construction, catalogDetails, fabricOptions, materialCompatibility }) {
  const catalogAssets = {
    fabrics: materials.fabrics.map(([id, group, name, image]) => ({ id, group, name, image: image || exampleMaterialImages.fabrics[normalizeAssetName(name)] })),
    trims: materials.trims.map(([id, group, name, image]) => ({ id, group, name, image: image || exampleMaterialImages.trims[normalizeAssetName(name)] })),
    labels: labelTemplates,
    washFinishes: washFinishOptions,
    construction,
    packaging: materials.packaging.map(([id, group, name, image]) => ({ id, group, name, image })),
  };
  const workspaceLibrary = buildWorkspaceLibrary(
    catalogAssets, catalogDetails, materials.explicitProductUses, catalog.styles, fabricOptions, materialCompatibility.fabricHubs,
  );
  const materialPickers = buildMaterialPickers(materialCompatibility, workspaceLibrary);
  const records = [...workspaceLibrary.values()];
  const productCatalog = {
    ...catalogAssets,
    fabrics: records.filter((asset) => asset.type === 'Fabrics'),
    trims: catalogAssets.trims.map((asset) => workspaceLibrary.get(asset.id) || asset),
    construction: catalogAssets.construction.map((asset) => workspaceLibrary.get(asset.id) || asset),
    fits: records.filter((asset) => asset.type === 'Fits' && asset.coverage === 'detail'),
  };
  return { workspaceLibrary, materialPickers, productCatalog };
}

const toList = (value) => Array.isArray(value) ? value : [];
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

export default function BrandWorkspace({ route }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { metadata, status: catalogStatus } = useCatalogMetadata();
  const { styles, exampleProducts: examples } = metadata.catalog;
  const { workspaceLibrary, materialPickers, productCatalog } = useMemo(() => buildProductCatalog(metadata), [metadata]);
  const libraryRoute = matchPath(`${workspaceLibraryPath}/:assetId?`, route.path);
  const productRoute = matchPath(`${productWorkspacePath}/:draftId?`, route.path);
  const productPage = productRoute?.params.draftId;
  const draftId = productPage === 'new' ? '' : productPage || '';
  const activeArea = route.section;
  const showWorkspaceHeader = activeArea !== 'products' && activeArea !== 'library';
  const [productTab, setProductTab] = useState('my');
  const [procurementTab, setProcurementTab] = useState('quotes');
  const [products, setProducts] = useState([]);
  const [quotes, setQuotes] = useState([]);
  const [orders, setOrders] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [uploads, setUploads] = useState([]);
  const [uploadsLoading, setUploadsLoading] = useState(true);
  const [uploadLoadFailed, setUploadLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState(null);
  const [editingId, setEditingId] = useState('');
  const [lastDraftId, setLastDraftId] = useState('');
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const [creationKey, setCreationKey] = useState('');
  const [notice, setNotice] = useState('');
  const [chatQuotation, setChatQuotation] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);

  if (productPage && draftId !== lastDraftId) setLastDraftId(draftId);

  const refreshWorkspace = useCallback(async (signal) => {
    const requestOptions = { timeout: 10000, signal };
    api.get('/uploads', { timeout: 45000, signal })
      .then(({ data }) => {
        setUploads(Array.isArray(data) ? data : []);
        setUploadLoadFailed(!Array.isArray(data));
      })
      .catch(() => { if (!signal?.aborted) setUploadLoadFailed(true); })
      .finally(() => { if (!signal?.aborted) setUploadsLoading(false); });

    try {
      const [productResult, quoteResult, orderResult, addressResult] = await Promise.allSettled([
        api.get('/techpacks/my', requestOptions),
        api.get('/quotations/my', requestOptions),
        api.get('/orders/my', requestOptions),
        api.get('/users/addresses', requestOptions),
      ]);
      if (signal?.aborted) return;
      if (productResult.status === 'fulfilled') {
        setProducts(Array.isArray(productResult.value.data) ? productResult.value.data : []);
        setLoadError('');
      } else setLoadError('Saved products could not be loaded. Check the API connection and try again.');
      if (quoteResult.status === 'fulfilled') setQuotes(Array.isArray(quoteResult.value.data) ? quoteResult.value.data : []);
      if (orderResult.status === 'fulfilled') setOrders(Array.isArray(orderResult.value.data) ? orderResult.value.data : []);
      if (addressResult.status === 'fulfilled') setAddresses(Array.isArray(addressResult.value.data?.addresses) ? addressResult.value.data.addresses : []);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refreshWorkspace(controller.signal);
    return () => controller.abort();
  }, [refreshWorkspace]);

  function showProducts(tab = 'my') {
    setProductTab(tab);
    navigate(tab === 'catalog' ? `${productWorkspacePath}/new` : productWorkspacePath);
  }

  const openStyleEditor = (style, example = null) => {
    const spec = example ? {
      fabrics: [...example.fabrics], trims: [...example.trims], measurementFit: example.measurementFit,
      construction: [...example.construction], washFinishes: [...example.washFinishes],
      embellishments: [...example.embellishments], labels: [...example.labels], packaging: [...example.packaging], notes: '',
    } : blankSpec();
    const front = example?.images.front || style?.image;
    const back = example?.images.back;
    setCreationKey(crypto.randomUUID());
    setEditingId('');
    setEditor({
      title: example?.name || '',
      collectionName: example?.collection || 'Untitled Collection',
      category: example?.category || style?.category || '',
      styleName: example?.category || style?.name || 'Custom garment',
      sku: example?.id || '',
      barcodes: [],
      description: '',
      previewImages: [front, back].filter(Boolean),
      files: [],
      measurements: blankMeasurements(),
      materials: [...spec.fabrics],
      brandSpec: { ...spec, workflow: { ...newWorkflow(front, back), materialStyle: styleKey(style?.name || 'Empty Tech Pack') } },
    });
    navigate(`${productWorkspacePath}/new`);
    setProductTab('builder');
    setNotice('');
  };

  const loadedDraft = draftId ? products.find((item) => item._id === draftId) : null;
  const activeProduct = draftId
    ? editingId === draftId ? editor : loadedDraft && editableProduct(loadedDraft)
    : productPage === 'new' && productTab === 'builder' && !editingId ? editor : null;
  const openLibraryDraftId = lastDraftId || editingId;
  const openLibraryDraft = openLibraryDraftId === editingId ? editor : products.find((product) => product._id === openLibraryDraftId);

  const saveProduct = async (product) => {
    if (!product?.title.trim() || !product?.styleName.trim()) {
      setNotice('Add a product name and style before saving.');
      return false;
    }
    if (saveLock.current) return false;
    saveLock.current = true;
    setSaving(true);
    setNotice('');
    const workflow = getWorkflow(product);
    const payload = {
      ...product,
      title: product.title.trim(),
      styleName: product.styleName.trim(),
      barcodes: toList(product.barcodes).map((value) => value.trim()).filter(Boolean),
      previewImages: [...new Set([
        workflow.mockups?.front?.src, workflow.mockups?.back?.src, ...toList(workflow.legacyPreviews),
        ...toList(workflow.extraVisuals).map((asset) => asset.src),
      ].filter(Boolean))],
    };
    try {
      const result = draftId
        ? await api.patch(`/techpacks/${draftId}`, payload)
        : await api.post('/techpacks', { ...payload, creationKey });
      const saved = result.data;
      setProducts((current) => [saved, ...current.filter((item) => item._id !== saved._id)]);
      setEditingId(saved._id);
      setEditor(editableProduct(saved));
      if (!draftId) navigate(`${productWorkspacePath}/${encodeURIComponent(saved._id)}`, { replace: true });
      setNotice('Draft saved.');
      return true;
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not save the draft. Your changes are still here.');
      return false;
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  async function archiveProduct() {
    if (saveLock.current || !archiveTarget) return;
    saveLock.current = true;
    setSaving(true);
    try {
      await api.delete(`/techpacks/${encodeURIComponent(archiveTarget._id)}`);
      setProducts((current) => current.filter(({ _id }) => _id !== archiveTarget._id));
      setNotice('Draft archived.');
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not archive this draft. Try again.');
    } finally {
      setArchiveTarget(null);
      saveLock.current = false;
      setSaving(false);
    }
  }

  async function uploadProductFile(file, imageOnly) {
    if (imageOnly && !imageTypes.split(',').includes(file.type)) {
      setNotice('Choose a PNG, JPEG, or WebP image.');
      return null;
    }
    if (file.size > 4 * 1024 * 1024) {
      setNotice('Files must be 4 MB or smaller.');
      return null;
    }
    try {
      const url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const { data } = await api.post('/uploads', {
        name: file.name, url, type: file.type || 'application/octet-stream', size: file.size, category: 'merchandise_asset',
      });
      setUploads((current) => [data, ...current]);
      return { uploadId: data._id, name: data.name };
    } catch (error) {
      setNotice(error.response?.data?.message || 'The upload did not complete. Choose the file again to retry.');
      return null;
    }
  }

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

  const useAssetInDraft = (upload) => {
    if (!openLibraryDraft) return;
    const ref = { uploadId: upload._id, name: upload.name };
    const draft = openLibraryDraftId === editingId ? openLibraryDraft : editableProduct(openLibraryDraft);
    setEditor(withWorkflow(draft, { extraVisuals: [...toList(getWorkflow(draft).extraVisuals), ref] }));
    setEditingId(openLibraryDraftId);
    setProductTab('builder');
    navigate(`${productWorkspacePath}/${openLibraryDraftId ? encodeURIComponent(openLibraryDraftId) : 'new'}`);
    setNotice(`${upload.name} added to the product visuals. Save details to keep the change.`);
  };

  const deleteUpload = async (upload) => {
    if (!window.confirm(`Delete “${upload.name}” from your library?`)) return;
    try {
      await api.delete(`/uploads/${upload._id}`);
      setUploads((current) => current.filter((file) => file._id !== upload._id));
      setNotice('Upload removed from your library.');
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not delete this upload.');
    }
  };

  return (
    <section aria-label="Brand Workspace" className="min-w-0 space-y-6 text-[#172033]">
      {showWorkspaceHeader && <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-black text-[#10182b]">Brand Workspace</h1>
        <div className="flex items-center gap-2">
          <button onClick={() => { setLoading(true); setUploadsLoading(true); refreshWorkspace(); }} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-[#e5e9e3] bg-white px-3 py-2.5 text-xs font-bold text-[#64748b] disabled:opacity-50" aria-label="Refresh workspace data">
            <RotateCcw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <Link to={instantQuotationPath} className="inline-flex items-center gap-2 rounded-xl bg-[#89ca2e] px-3.5 py-2.5 text-xs font-bold text-[#10182b] hover:bg-[#78b327]">
            <Sparkles size={14} /> Instant quotation
          </Link>
        </div>
      </div>}
      {notice && <div role="status" className="flex items-center justify-between rounded-xl border border-[#89ca2e]/40 bg-[#89ca2e]/10 px-4 py-3 text-xs font-bold text-[#367c35]">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss message"><X size={15} /></button></div>}
      {loadError && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800">{loadError}</div>}
      {activeArea === 'products' && (
        activeProduct ? <WorkspaceProductWorkflow
          key={draftId || creationKey}
          product={activeProduct} save={saveProduct} saving={saving} initial={!draftId}
          owner={user?.fullName || user?.name} upload={uploadProductFile} uploads={uploads}
          back={() => showProducts()}
          renderSections={({ open, setOpen }) => <WorkflowSections product={activeProduct} catalog={productCatalog} materialPickers={materialPickers}
            saving={saving} save={saveProduct} upload={uploadProductFile} uploads={uploads} open={open} setOpen={setOpen} />}
          renderAside={({ openSection }) => <WorkspaceProductReadiness product={activeProduct} catalog={productCatalog} openSection={openSection} />}
        /> : draftId ? <div role="status" className="rounded-2xl border border-[#e5e9e3] bg-white p-6 text-sm">
          {loading ? 'Loading tech pack…' : 'This tech pack is unavailable.'}
          {!loading && <button type="button" onClick={() => showProducts()} className="ml-3 font-semibold text-[#367c35]">Back to products</button>}
        </div> : <GuidedProducts
          tab={productPage === 'new' ? 'catalog' : ['builder', 'catalog'].includes(productTab) ? 'my' : productTab}
          show={showProducts} products={products} loading={loading} uploads={uploads}
          choose={openStyleEditor} examples={examples} styles={styles} onArchive={setArchiveTarget}
        />
      )}
      {activeArea === 'products' && archiveTarget && <ProductDialog title="Archive draft" busy={saving} close={() => setArchiveTarget(null)}
        footer={<><button type="button" className={secondary} disabled={saving} onClick={() => setArchiveTarget(null)}>Cancel</button>
          <button type="button" className={secondary} disabled={saving} onClick={archiveProduct}>Archive draft</button></>}>
        <p className="text-sm">Archive <strong>{archiveTarget.title}</strong> to remove it from My products. Its saved Design Studio versions will still be in History.</p>
      </ProductDialog>}
      {activeArea === 'library' && <LibraryView assetId={libraryRoute?.params.assetId} uploads={uploads} loading={uploadsLoading} uploadLoadFailed={uploadLoadFailed}
        catalog={workspaceLibrary} sourceIndex={metadata.libraryIndex.categories} examples={examples} catalogStatus={catalogStatus}
        query={query} setQuery={setQuery} uploading={uploading} uploadAsset={uploadAsset} onUseAsset={useAssetInDraft} hasOpenDraft={Boolean(openLibraryDraft)} onDeleteUpload={deleteUpload} />}
      {activeArea === 'procurement' && <ProcurementView tab={procurementTab} setTab={setProcurementTab} quotes={quotes} orders={orders} loading={loading} onChat={setChatQuotation} />}
      {activeArea === 'messages' && <MessagesView quotes={quotes} loading={loading} onChat={setChatQuotation} />}
      {activeArea === 'settings' && <SettingsView user={user} addresses={addresses} />}
      {chatQuotation && <QuotationChatModal quotation={chatQuotation} onClose={() => setChatQuotation(null)} />}
    </section>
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
    <div className="grid grid-cols-2 gap-2 bg-[#f7f9f5] p-3">{['front', 'back'].map((side) => <CatalogImage key={side} src={item.images[side]} alt={`${item.name} ${side}`} className="h-48 w-full rounded-xl bg-white object-contain p-3" />)}</div>
    <div className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[10px] font-black uppercase tracking-wider text-[#64748b]">{item.id} · {item.category}</p><h3 className="mt-1 text-lg font-black text-[#10182b]">{item.name}</h3><p className="mt-1 text-[10px] text-[#64748b]">Collection: {item.collection} · Fit: {item.measurementFit}</p></div><span className="rounded-full bg-[#89ca2e]/15 px-3 py-1 text-[10px] font-black text-[#367c35]">Imported example</span></div>
      <div className="mt-4 flex flex-wrap gap-2 text-[9px] font-black"><span className="rounded-full bg-[#f7f9f5] px-2.5 py-1 text-[#367c35]">{item.status}</span><span className="rounded-full bg-[#f7f9f5] px-2.5 py-1 text-[#64748b]">{item.completeness}% complete</span><span className="rounded-full bg-[#f7f9f5] px-2.5 py-1 text-[#64748b]">{item.sectionsComplete}/{item.sectionsTotal} sections captured</span></div>
      <div className="mt-4 divide-y divide-[#eef1eb] rounded-xl border border-[#eef1eb]">{specRows.map(([label, values])=><div key={label} className="grid gap-1 px-3 py-2.5 sm:grid-cols-[130px_1fr]"><span className="text-[9px] font-black uppercase tracking-wider text-[#64748b]">{label}</span><span className="text-[10px] leading-5 text-[#10182b]">{values.join(' · ')}</span></div>)}</div>
      {item.constructionItemsNotExposed > 0 && <p className="mt-2 text-[9px] text-[#64748b]">The source account showed {item.constructionItemsNotExposed} additional construction items whose names were not exposed in the captured view.</p>}
      {references.length > 0 && <details className="mt-4"><summary className="cursor-pointer text-[10px] font-black text-[#367c35]">View all {references.length} material, trim, label, and artwork files</summary><div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">{references.map(([name, url])=><div key={name} className="rounded-xl border border-[#eef1eb] p-2"><div className="flex aspect-square items-center justify-center rounded-lg bg-[#f7f9f5] p-1"><CatalogImage src={url} alt={name.replaceAll('-', ' ')} loading="lazy" className="h-full w-full object-contain" /></div><p className="mt-1 truncate text-[8px] font-bold capitalize text-[#64748b]">{name.replaceAll('-', ' ')}</p></div>)}</div></details>}
      <div className="mt-4 rounded-xl bg-[#f7f9f5] p-3"><p className="text-[9px] font-black uppercase tracking-wider text-[#64748b]">Example estimate · {item.pricingExample.origin}</p><p className="mt-1 text-xs font-black text-[#10182b]">{money(item.pricingExample.unitPriceRangeUsd[0])}–{money(item.pricingExample.unitPriceRangeUsd[1])} / unit · MOQ {item.pricingExample.minimumOrderQuantity}</p><p className="mt-1 text-[9px] leading-4 text-[#64748b]">Sample {money(item.pricingExample.samplePriceUsd)} · sample lead {item.pricingExample.sampleLeadTime} · production {item.pricingExample.productionLeadTime} · confidence {item.pricingExample.leadTimeConfidence}. Example estimate only; not a live Sayrab quote.</p></div>
      <button onClick={onDuplicate} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#d7e4d1] px-3 py-2 text-[10px] font-black text-[#367c35] hover:bg-[#f7f9f5]"><Copy size={13} /> Duplicate to my products</button>
    </div>
  </article>;
}

function editableProduct(product) {
  const spec = product.brandSpec || {};
  const workflow = spec.workflow || { ...getWorkflow(product), legacyPreviews: toList(product.previewImages).slice(2) };
  return {
    status: product.status || 'draft',
    title: product.title || '', collectionName: product.collectionName || '', category: product.category || '',
    styleName: product.styleName || 'Custom garment', sku: product.sku || '', barcodes: toList(product.barcodes),
    description: product.description || '', previewImages: toList(product.previewImages), materials: toList(product.materials),
    files: toList(product.files), measurements: product.measurements || blankMeasurements(),
    brandSpec: { ...blankSpec(), ...spec, workflow },
  };
}

function GuidedProducts({ tab, show, products, loading, uploads, choose, examples, styles, onArchive }) {
  return <>
    <SectionTitle eyebrow="Product studio" title="Products and tech packs"
      action={<button type="button" onClick={() => show('catalog')} className="inline-flex items-center gap-2 rounded-xl bg-[#89ca2e] px-4 py-3 text-sm font-bold text-[#10182b] transition-colors hover:bg-[#78b327]"><Plus size={16} /> New product</button>} />
    <nav aria-label="Product views" className="flex flex-wrap gap-1 rounded-2xl border border-[#e5e9e3] bg-white p-2">
      {[['my', 'My products'], ['examples', 'Examples'], ['catalog', 'Style catalog']].map(([id, label]) => <button key={id} type="button" aria-current={tab === id ? 'page' : undefined}
        onClick={() => show(id)} className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === id ? 'bg-[#10182b] text-white' : 'hover:bg-[#f3f6ef]'}`}>{label}</button>)}
    </nav>
    {tab === 'catalog' && <ProductCatalog styles={styles} choose={choose} />}
    {tab === 'examples' && <div className="grid gap-4 xl:grid-cols-2">
      {examples.map((item) => <ExampleProductCard key={item.id} item={item} onDuplicate={() => choose({ name: item.category, category: item.category, image: item.images.front }, item)} />)}
    </div>}
    {tab === 'my' && (loading ? <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#64748b]">Loading your products…</div> :
      products.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {products.map((item) => <article key={item._id} className="overflow-hidden rounded-2xl border border-[#e5e9e3] bg-white">
          <div className="relative aspect-[1.45] bg-[#f2f6ef]">
            <CatalogImage src={productImage(item, uploads) || '/sayrab.png'} alt="" className="h-full w-full object-contain p-5" />
            <span className="absolute top-3 left-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold capitalize text-[#64748b]">{item.status || 'draft'}</span>
          </div>
          <div className="space-y-1.5 p-4">
            <p className="text-xs text-[#64748b]">{item.category || 'Custom garment'}{item.sku ? ` · ${item.sku}` : ''}</p>
            <h3 className="truncate font-bold text-[#10182b]">{item.title}</h3>
            <p className="text-sm text-[#64748b]">{item.collectionName || 'Untitled Collection'}</p>
            <Link to={`${productWorkspacePath}/${encodeURIComponent(item._id)}`} className="inline-flex items-center gap-2 pt-2 text-sm font-bold text-[#367c35]">Open tech pack <ArrowRight size={15} /></Link>
            {item.status === 'draft' && <button type="button" onClick={() => onArchive(item)}
              className="ml-4 text-sm font-semibold text-[#526255] hover:underline">Archive draft</button>}
          </div>
        </article>)}
      </div> : <EmptyState icon={Shirt} title="No saved products yet" description="Choose a garment style, start blank, or duplicate an example."
        action={<button type="button" onClick={() => show('catalog')} className="rounded-xl bg-[#367c35] px-4 py-2.5 text-sm font-bold text-white">Browse styles</button>} />)}
  </>;
}

function AssetPreview({ asset, type, compact = false, fill = false }) {
  const [imageFailed, setImageFailed] = useState(false);
  if (asset.image && !imageFailed) {
    const image = <CatalogImage src={asset.image} alt={asset.name} loading="lazy" decoding="async" onError={() => setImageFailed(true)} className="h-full w-full object-contain" />;
    if (fill) return image;
    return <div className={`${compact ? 'h-9 w-9' : 'h-[76px] w-[88px]'} flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#eef1eb] bg-white p-1`}>{image}</div>;
  }
  if (type === 'fabrics') {
    const label = `${asset.group || ''} ${asset.name || ''}`.toLowerCase();
    const rib = label.includes('rib') || label.includes('ottoman');
    const mesh = label.includes('mesh') || label.includes('perforat');
    const denim = label.includes('denim') || label.includes('twill') || label.includes('canvas');
    const texture = mesh
      ? 'radial-gradient(circle, rgba(40,47,58,.32) 1px, transparent 1.8px)'
      : rib
        ? 'repeating-linear-gradient(90deg, rgba(33,42,48,.18) 0 2px, transparent 2px 6px)'
        : denim
          ? 'repeating-linear-gradient(135deg, rgba(25,47,69,.15) 0 1px, transparent 1px 4px), repeating-linear-gradient(45deg, rgba(255,255,255,.28) 0 1px, transparent 1px 4px)'
          : 'repeating-linear-gradient(0deg, rgba(55,60,61,.12) 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, rgba(55,60,61,.10) 0 1px, transparent 1px 4px)';
    const backgroundColor = denim ? '#8495a0' : mesh ? '#dce5e1' : rib ? '#bec2bd' : '#c9c7c1';
    return <div role="img" aria-label={`${asset.group} texture preview`} className={`${compact ? 'h-9 w-9' : 'h-[76px] w-[88px]'} shrink-0 rounded-lg border border-black/5 shadow-inner`} style={{ backgroundColor, backgroundImage: texture, backgroundSize: mesh ? '8px 8px' : 'auto' }} />;
  }
  if (type === 'washFinishes') return <div className={`${compact ? 'h-9 w-9' : 'h-[76px] w-[88px]'} flex shrink-0 items-center justify-center rounded-lg border border-[#cde2dc] bg-gradient-to-br from-[#e7f3ef] to-[#c9e3dc]`}><svg width={compact ? 19 : 33} height={compact ? 19 : 33} viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4c-5 7-10 12-10 19a10 10 0 0 0 20 0c0-7-5-12-10-19Z" fill="#62a998"/><path d="M15 24c0 3 2 5 5 5" fill="none" stroke="#eaf7f2" strokeWidth="2" strokeLinecap="round"/></svg></div>;
  if (type === 'labels') return <div className={`${compact ? 'h-9 w-9' : 'h-[76px] w-[88px]'} flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#f0eee8] p-2`}><LabelPreview style={asset.style} compact={compact} /></div>;
  return <div className={`${compact ? 'h-9 w-9' : 'h-[76px] w-[88px]'} flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#eef1eb] bg-gradient-to-br from-[#e8e9e6] to-[#c9cbc7] p-2`}><TrimPreview group={asset.group} compact={compact} /></div>;
}

function LabelPreview({ style = 'woven', compact = false }) {
  if (style === 'hangtag') return <div className="relative flex h-full w-4/5 flex-col items-center justify-center rounded-sm bg-[#d9c7a2] text-center shadow-md"><span className="absolute top-1 h-1 w-1 rounded-full border border-[#9c8969]"/><span className={`font-black tracking-[0.1em] text-[#263754] ${compact ? 'text-[4px]' : 'text-[7px]'}`}>SAYRAB</span><span className={`mt-0.5 text-[#6d624f] ${compact ? 'text-[3px]' : 'text-[5px]'}`}>GARMENT STUDIO</span></div>;
  if (style === 'size') return <div className="flex h-3/4 w-2/3 items-center justify-center rounded border border-[#cdd2d8] bg-white font-black text-[#263754] shadow-sm">{compact ? <span className="text-[8px]">M</span> : <span className="text-lg">M</span>}</div>;
  if (style === 'care') return <div className="flex h-full w-4/5 flex-col justify-center rounded bg-white px-1.5 text-left shadow-sm"><span className={`font-black text-[#263754] ${compact ? 'text-[4px]' : 'text-[6px]'}`}>WASH WITH LIKE</span><span className={`mt-1 text-[#64748b] ${compact ? 'text-[3px]' : 'text-[5px]'}`}>COTTON · MADE WITH CARE</span><span className="mt-1 border-t border-[#d7dce1] pt-1 text-[5px] text-[#64748b]">30°  ◇  ♨</span></div>;
  return <div className="flex h-3/4 w-4/5 flex-col items-center justify-center rounded bg-[#e9e4d8] px-1 text-center shadow-sm"><span className={`font-black tracking-[0.12em] text-[#263754] ${compact ? 'text-[4px]' : 'text-[7px]'}`}>SAYRAB</span><span className={`mt-0.5 text-[#6d7480] ${compact ? 'text-[3px]' : 'text-[5px]'}`}>ORIGINALS</span></div>;
}

function TrimPreview({ group = '', compact = false }) {
  const size = compact ? 18 : 34;
  if (group.toLowerCase().includes('zip')) return <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"><rect x="18" y="3" width="5" height="34" rx="2" fill="#515b63"/><path d="M15 7h11M15 13h11M15 19h11M15 25h11M15 31h11" stroke="#d3d8d9" strokeWidth="2"/><path d="M20 4v32" stroke="#f6f7f5" strokeWidth="1"/></svg>;
  if (group.toLowerCase().includes('button') || group.toLowerCase().includes('eyelet') || group.toLowerCase().includes('rivet')) return <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="13" fill="#bdc3c4" stroke="#65717a" strokeWidth="2"/><circle cx="16" cy="17" r="1.5" fill="#525d63"/><circle cx="24" cy="17" r="1.5" fill="#525d63"/><circle cx="16" cy="23" r="1.5" fill="#525d63"/><circle cx="24" cy="23" r="1.5" fill="#525d63"/></svg>;
  if (group.toLowerCase().includes('cord')) return <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"><path d="M8 5c13 2 10 28 24 30" fill="none" stroke="#404c54" strokeWidth="4" strokeLinecap="round"/><rect x="5" y="2" width="6" height="8" rx="2" fill="#c7ad83"/><rect x="29" y="30" width="7" height="8" rx="2" fill="#c7ad83"/></svg>;
  if (group.toLowerCase().includes('cap')) return <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"><path d="M8 12h19v14H8z" fill="#a9b0b0" stroke="#58636a" strokeWidth="2"/><path d="M27 17h7v5h-7" fill="none" stroke="#58636a" strokeWidth="2"/><circle cx="15" cy="19" r="2" fill="#65717a"/><circle cx="22" cy="19" r="2" fill="#65717a"/></svg>;
  return <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"><rect x="5" y="12" width="30" height="16" rx="7" fill="#c6cbc7" stroke="#69736e" strokeWidth="2"/><path d="M9 16h22M9 20h22M9 24h22" stroke="#eef0ed" strokeWidth="1.5"/></svg>;
}

function libraryExampleReferences(item, examples) {
  const type = item.type.toLowerCase();
  return examples.filter((example) =>
    toList(example[type]).some((name) => normalizeAssetName(name) === normalizeAssetName(item.name))
  );
}

function renderLibraryPreview(item) {
  return <AssetPreview asset={item} type={item.type.toLowerCase()} fill />;
}

function LibraryView({ assetId, uploads, loading, uploadLoadFailed, catalog, sourceIndex, examples, catalogStatus, query, setQuery, uploading, uploadAsset, onUseAsset, hasOpenDraft, onDeleteUpload }) {
  const [view, setView] = useState('templates');
  const search = query.trim().toLowerCase();
  const filtered = uploads.filter((upload) => upload.name.toLowerCase().includes(search));
  const emptyMessage = search && uploads.length > 0 ? 'No matching uploads.' : 'No uploads yet.';
  const templates = catalogStatus === 'ready' ? <WorkspaceTemplateLibrary
    assetId={assetId}
    catalog={catalog}
    sourceIndex={sourceIndex}
    renderPreview={renderLibraryPreview}
    getReferences={(item) => libraryExampleReferences(item, examples)}
  /> : <CatalogStatus status={catalogStatus} />;

  if (assetId) return templates;

  const tabClass = (id) => 'rounded-xl px-4 py-2.5 text-sm font-bold ' + (view === id ? 'bg-[#10182b] text-white' : 'text-[#64748b] hover:bg-[#f7f9f5]');
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-1 rounded-2xl border border-[#e5e9e3] bg-white p-1.5" aria-label="Library view">
        <button type="button" aria-pressed={view === 'templates'} onClick={() => setView('templates')} className={tabClass('templates')}>Catalog options</button>
        <button type="button" aria-pressed={view === 'files'} onClick={() => setView('files')} className={tabClass('files')}>Your uploads <span className="ml-1 opacity-70">{uploads.length}</span></button>
        <button type="button" aria-pressed={view === 'designs'} onClick={() => setView('designs')} className={tabClass('designs')}>Saved designs</button>
      </div>
      <label className={'inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#89ca2e] px-4 py-2.5 text-sm font-bold text-[#10182b] transition-colors hover:bg-[#78b327] ' + (uploading ? 'opacity-60' : '')}>
        <Upload size={15} />{uploading ? 'Uploading…' : 'Upload image'}
        <input type="file" accept="image/*" className="sr-only" disabled={uploading} onChange={uploadAsset} />
      </label>
    </div>
    {view === 'templates' && templates}
    {view === 'designs' && <SavedStudioDesigns />}
    {view === 'files' && <>
      <SectionTitle title="Your uploads" />
      {uploads.length > 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-[#e5e9e3] bg-white p-3">
          <Search size={16} className="ml-2 text-[#94a3b8]" aria-hidden="true" />
          <input type="search" aria-label="Search your uploads" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Search your uploads" className="w-full bg-transparent text-xs outline-none" />
          <span className="shrink-0 rounded-lg bg-[#f7f9f5] px-2 py-1 text-[10px] font-black text-[#64748b]">{filtered.length} files</span>
        </div>
      )}
      {filtered.length === 0 ? (
        <p role="status" className="rounded-2xl border border-[#e5e9e3] bg-white p-5 text-sm text-[#64748b]">
          {loading ? 'Loading uploads…' : uploadLoadFailed ? 'Your uploads could not be loaded.' : emptyMessage}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          {filtered.map((upload) => {
            const isImage = upload.type === 'image' || upload.type?.startsWith('image/') || upload.url?.startsWith('data:image/');
            return (
              <article key={upload._id} className="overflow-hidden rounded-2xl border border-[#e5e9e3] bg-white">
                <div className="flex aspect-square items-center justify-center bg-[#f7f9f5] p-3">
                  {isImage ? <CatalogImage src={upload.url} alt={upload.name} loading="lazy" className="h-full w-full object-contain" />
                    : <FileText size={36} aria-hidden="true" className="text-[#64748b]" />}
                </div>
                <div className="p-3">
                  <p className="truncate text-[11px] font-black text-[#10182b]">{upload.name}</p>
                  <div className="mt-3 flex flex-wrap gap-3">
                    {hasOpenDraft && isImage && <button type="button" onClick={() => onUseAsset(upload)} className="text-[10px] font-black text-[#367c35]">Add to open draft</button>}
                    <button type="button" onClick={() => onDeleteUpload(upload)} className="text-[10px] font-black text-red-600">Delete upload</button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>}
  </>;
}


function ProcurementView({ tab, setTab, quotes, orders, loading, onChat }) {
  const sampleQuotes = quotes.filter((quote) => quote.orderType === 'sample');
  const shipmentOrders = orders.filter((order) => order.trackingNumber || ['shipped', 'in_transit', 'delivered'].includes(order.shippingStatus) || ['shipped', 'delivered'].includes(order.orderStatus));
  return <>
    <SectionTitle eyebrow="Orders and sourcing" title="Procurement" description="Quotes, order payments, sample requests, and shipments come from Sayrab’s authenticated records." action={<Link to={instantQuotationPath} className="inline-flex items-center gap-2 rounded-xl bg-[#367c35] px-4 py-3 text-xs font-black text-white"><Plus size={15}/> Request estimate</Link>} />
    <div className="flex gap-1 overflow-x-auto rounded-2xl border border-[#e5e9e3] bg-white p-2">{[['quotes','Quotes'],['orders','Orders & payments'],['samples','Samples'],['shipments','Shipments']].map(([id,label])=><button key={id} onClick={()=>setTab(id)} className={`shrink-0 rounded-xl px-4 py-2.5 text-[11px] font-black ${tab===id?'bg-[#10182b] text-white':'text-[#64748b] hover:bg-[#f7f9f5]'}`}>{label}</button>)}</div>
    {loading ? <div className="rounded-2xl bg-white p-12 text-center text-sm text-[#64748b]">Loading procurement records…</div> : tab === 'quotes' ? (quotes.length ? <div className="overflow-hidden rounded-2xl border border-[#e5e9e3] bg-white"><div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-4 border-b border-[#e5e9e3] px-5 py-3 text-[9px] font-black uppercase tracking-wider text-[#64748b]"><span>Project</span><span>Status</span><span>Updated</span></div>{quotes.map((quote)=><div key={quote._id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 border-b border-[#f0f2ef] px-5 py-4 last:border-0"><div className="min-w-0"><p className="truncate text-xs font-black text-[#10182b]">{quote.projectName || quote.designSpec?.garment?.style || 'Untitled quotation'}</p><p className="mt-1 text-[10px] text-[#64748b]">{quote.orderType || 'bulk'} · {quote.quantity || '—'} units · {quote._id}</p></div><span className="rounded-full bg-[#f7f9f5] px-2.5 py-1 text-[9px] font-black capitalize text-[#367c35]">{String(quote.status || 'draft').replaceAll('_',' ')}</span><div className="text-right"><p className="text-[10px] font-bold text-[#64748b]">{safeDate(quote.updatedAt || quote.createdAt)}</p><button onClick={()=>onChat(quote)} className="mt-1 text-[10px] font-black text-[#367c35]">Open quote chat</button></div></div>)}</div> : <EmptyState icon={FileText} title="No quote requests yet" description="There were no LabwearOS quote requests in the captured account. Sayrab quotes will appear here after you submit an estimate." action={<Link to={instantQuotationPath} className="rounded-xl bg-[#367c35] px-4 py-2.5 text-xs font-black text-white">Open quotation tool</Link>} />) : tab === 'orders' ? (orders.length ? <div className="space-y-3">{orders.map((order)=><article key={order._id} className="rounded-2xl border border-[#e5e9e3] bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-wider text-[#64748b]">{order.orderType || 'bulk'} order · {order._id}</p><h2 className="mt-1 text-sm font-black text-[#10182b]">{order.products?.map((item)=>item.name).filter(Boolean).join(', ') || order.designSpec?.garment?.style || 'Production order'}</h2><p className="mt-1 text-[10px] text-[#64748b]">Placed {safeDate(order.createdAt)} · {order.products?.reduce((sum,item)=>sum + Number(item.quantity || 0),0) || '—'} units</p></div><span className="rounded-full bg-[#89ca2e]/15 px-3 py-1 text-[10px] font-black capitalize text-[#367c35]">{String(order.productionStatus || order.orderStatus || 'pending').replaceAll('_',' ')}</span></div><div className="mt-4 grid gap-3 border-t border-[#eef1eb] pt-4 sm:grid-cols-3"><p className="text-[10px] text-[#64748b]">Order status <strong className="ml-1 capitalize text-[#10182b]">{String(order.orderStatus || 'placed').replaceAll('_',' ')}</strong></p><p className="text-[10px] text-[#64748b]">Payment <strong className="ml-1 capitalize text-[#10182b]">{String(order.paymentStatus || 'pending').replaceAll('_',' ')}</strong></p><p className="text-[10px] text-[#64748b]">Total <strong className="ml-1 text-[#10182b]">{money(order.total, order.currency || 'USD')}</strong></p></div></article>)}</div> : <EmptyState icon={DollarSign} title="No orders or payment records" description="Sayrab orders appear here with their backend payment and production statuses. LabwearOS had no orders in the captured account." />) : tab === 'samples' ? (sampleQuotes.length ? <div className="space-y-3">{sampleQuotes.map((quote)=><article key={quote._id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5e9e3] bg-white p-5"><div><p className="text-xs font-black text-[#10182b]">{quote.projectName || 'Sample request'}</p><p className="mt-1 text-[10px] capitalize text-[#64748b]">{String(quote.status || 'draft').replaceAll('_',' ')} · {quote.quantity || 1} sample units</p></div><button onClick={()=>onChat(quote)} className="text-[10px] font-black text-[#367c35]">Open sample conversation</button></article>)}</div> : <EmptyState icon={Shirt} title="No sample requests" description="Sample requests will appear here when they are recorded in Sayrab. LabwearOS had no sample productions in the captured account." />) : (shipmentOrders.length ? <div className="space-y-3">{shipmentOrders.map((order)=><article key={order._id} className="rounded-2xl border border-[#e5e9e3] bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-black text-[#10182b]">{order.products?.map((item)=>item.name).filter(Boolean).join(', ') || 'Shipment'}</p><p className="mt-1 text-[10px] text-[#64748b]">{order.carrier || 'Carrier pending'}{order.trackingNumber ? ` · ${order.trackingNumber}` : ''}</p></div><span className="rounded-full bg-[#f7f9f5] px-3 py-1 text-[10px] font-black capitalize text-[#367c35]">{String(order.shippingStatus || order.orderStatus || 'pending').replaceAll('_',' ')}</span></div>{order.estimatedDelivery && <p className="mt-3 text-[10px] text-[#64748b]">Estimated delivery: {safeDate(order.estimatedDelivery)}</p>}</article>)}</div> : <EmptyState icon={Truck} title="No shipments to track" description="Tracking details will appear here after a Sayrab order ships. LabwearOS had no bulk shipments in the captured account." />)}
  </>;
}

function MessagesView({ quotes, loading, onChat }) {
  return <>
    <SectionTitle eyebrow="Production conversations" title="Messages" description="Private conversations are attached to quote requests and use Sayrab’s existing quotation chat." />
    {loading ? <div className="rounded-2xl bg-white p-12 text-center text-sm text-[#64748b]">Loading conversations…</div> : quotes.length ? <div className="space-y-3">{quotes.map((quote)=><button key={quote._id} onClick={()=>onChat(quote)} className="flex w-full items-center gap-4 rounded-2xl border border-[#e5e9e3] bg-white p-4 text-left hover:border-[#89ca2e]"><span className="rounded-xl bg-[#89ca2e]/15 p-3 text-[#367c35]"><MessageSquare size={18}/></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-black text-[#10182b]">{quote.projectName || 'Quotation conversation'}</span><span className="mt-1 block text-[10px] text-[#64748b]">{quote.assignedManufacturer?.companyName || 'Sayrab production team'} · {String(quote.status || 'draft').replaceAll('_',' ')}</span></span><ArrowRight size={16} className="text-[#367c35]"/></button>)}</div> : <EmptyState icon={MessageSquare} title="No conversations yet" description="Create a quotation first. Sayrab keeps each production conversation attached to its quote for context." action={<Link to={instantQuotationPath} className="rounded-xl bg-[#367c35] px-4 py-2.5 text-xs font-black text-white">Start a quotation</Link>} />}
  </>;
}

function SettingsView({ user, addresses }) {
  return <>
    <SectionTitle eyebrow="Workspace preferences" title="Settings" description="Sayrab profile and saved delivery addresses are used by existing account and checkout services." />
    <div className="grid gap-5 lg:grid-cols-2"><section className="rounded-2xl border border-[#e5e9e3] bg-white p-6"><h2 className="text-sm font-black text-[#10182b]">Account</h2><dl className="mt-4 space-y-3 text-xs"><div className="flex justify-between gap-4"><dt className="text-[#64748b]">Name</dt><dd className="text-right font-bold">{user?.fullName || user?.name || '—'}</dd></div><div className="flex justify-between gap-4"><dt className="text-[#64748b]">Email</dt><dd className="text-right font-bold">{user?.email || '—'}</dd></div><div className="flex justify-between gap-4"><dt className="text-[#64748b]">Role</dt><dd className="text-right font-bold capitalize">{user?.role || '—'}</dd></div></dl><Link to="/dashboard?tab=settings" className="mt-5 inline-flex items-center gap-2 text-[11px] font-black text-[#367c35]">Manage account details <ArrowRight size={14}/></Link></section><section className="rounded-2xl border border-[#e5e9e3] bg-white p-6"><h2 className="text-sm font-black text-[#10182b]">Shipping addresses</h2>{addresses.length ? <div className="mt-4 space-y-3">{addresses.map((address,index)=><div key={address._id || index} className="rounded-xl bg-[#f7f9f5] p-3 text-xs"><p className="font-black text-[#10182b]">{address.recipientName || address.fullName || 'Address'} {address.isDefault && <span className="ml-2 text-[9px] uppercase text-[#367c35]">Default</span>}</p><p className="mt-1 leading-5 text-[#64748b]">{[address.street,address.city,address.state,address.country].filter(Boolean).join(', ')}</p></div>)}</div> : <p className="mt-3 text-xs leading-5 text-[#64748b]">No saved shipping addresses are available. Add one in Account Settings before estimating landed cost.</p>}<Link to="/dashboard?tab=settings" className="mt-5 inline-flex items-center gap-2 text-[11px] font-black text-[#367c35]">Open address settings <ArrowRight size={14}/></Link></section></div>
  </>;
}
