import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import api from '../api/client';
import { downloadImage } from '../utils/mockupStudio';

export default function SharedDesign() {
  const { token } = useParams();
  const [result, setResult] = useState({ token, design: null, error: '' });
  useEffect(() => {
    const controller = new AbortController();
    api.get(`/mockup-studio/shares/${encodeURIComponent(token)}`, { signal: controller.signal })
      .then(({ data }) => setResult({ token, design: data, error: '' }))
      .catch((error) => { if (!controller.signal.aborted) setResult({ token, design: null, error: error.response?.data?.message || 'Could not open this shared image.' }); });
    return () => controller.abort();
  }, [token]);
  const { design, error } = result.token === token ? result : {};
  return <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
    <Link to="/ai-mockup-generator" className="text-sm font-bold text-[#367c35]">Sayrab Design Studio</Link>
    <h1 className="mt-2 text-3xl font-black text-[#10182b]">{design?.name || 'Shared design'}</h1>
    {error ? <p className="mt-4 rounded-xl border border-[#e5e9e3] bg-white p-4 text-sm" role="alert">{error}</p> : design ? <>
      <div className="my-5 rounded-2xl border border-[#e5e9e3] bg-white p-3"><img src={design.image} alt={design.name} className="mx-auto max-h-[70vh] max-w-full rounded-xl object-contain" /></div>
      <button type="button" className="inline-flex items-center gap-2 rounded-xl bg-[#367c35] px-4 py-2.5 text-sm font-bold text-white" onClick={() => downloadImage(design.image, design.name)}><Download size={16} /> Download image</button>
    </> : <p className="mt-4 text-sm text-[#64748b]" role="status">Loading the shared design…</p>}
  </section>;
}
