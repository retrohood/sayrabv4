import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, FileText, Layers, Library, MapPin, Shirt, Sparkles } from 'lucide-react';
import api from '../../../api/client';
import { useCatalogMetadata } from '../../../utils/catalogMetadata';
import {
  designStudioPath, instantQuotationPath, productWorkspacePath, workspaceLibraryPath,
} from '../../../utils/brandWorkspaceRoutes.mjs';

const actions = [
  { label: 'Design Studio', href: designStudioPath, icon: Sparkles },
  { label: 'Create product', href: `${productWorkspacePath}/new`, icon: Shirt },
  { label: 'Browse library', href: workspaceLibraryPath, icon: Library },
  { label: 'Instant Quotation', href: instantQuotationPath, icon: Calculator },
];

export default function BrandWorkspaceSummary({ quoteCount, addressCount }) {
  const { metadata, status } = useCatalogMetadata();
  const [productCount, setProductCount] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/techpacks/my', { signal: controller.signal, timeout: 10000 })
      .then(({ data }) => { if (Array.isArray(data)) setProductCount(data.length); })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const stats = [
    { label: 'Your products', value: productCount, icon: Shirt },
    { label: 'Quotes requested', value: quoteCount, icon: FileText },
    { label: 'Catalog styles', value: status === 'ready' ? metadata.catalog.styles.length : null, icon: Layers },
    { label: 'Saved addresses', value: addressCount, icon: MapPin },
  ];

  return (
    <section aria-labelledby="brand-workspace-summary" className="space-y-4 rounded-2xl border border-[#e5e9e3] bg-white p-5 shadow-xs sm:p-6">
      <h2 id="brand-workspace-summary" className="text-base font-bold text-[#10182b]">Brand Workspace</h2>
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-xl border border-[#e5e9e3] bg-[#f7f9f5] p-3">
            <dt className="flex items-center gap-2 text-xs font-bold text-[#64748b]">
              <Icon size={15} aria-hidden="true" className="shrink-0 text-[#367c35]" />
              {label}
            </dt>
            <dd className="mt-2 text-xl font-black tabular-nums text-[#10182b]">{value ?? '—'}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        {actions.map(({ label, href, icon: Icon }) => (
          <Link key={href} to={href} className="inline-flex items-center gap-2 rounded-xl bg-[#89ca2e] px-3 py-2 text-xs font-bold text-[#10182b] transition-colors hover:bg-[#78b327]">
            <Icon size={15} aria-hidden="true" /> {label}
          </Link>
        ))}
      </div>
    </section>
  );
}
