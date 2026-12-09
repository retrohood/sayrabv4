import { CatalogImage } from './CatalogMedia';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ImagePlus, Layers, Rotate3D, Shirt } from 'lucide-react';
import { paintStrokes } from '../utils/mockupStudio';

const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));

export default function MockupStage({ mode, revision, draft, tool, showGuides, brushSize, layerId, setLayerId, onLayer, onStroke, onDrop, onUpload, onPreview, spin, setSpin, busy }) {
  const imageArea = useRef(null);
  const canvas = useRef(null);
  const gesture = useRef(null);
  const [marks, setMarks] = useState(null);
  const [moving, setMoving] = useState(null);
  const [over, setOver] = useState(false);
  const [ratio, setRatio] = useState(1);
  const [angle, setAngle] = useState(0);
  const spinGesture = useRef(null);
  const showSpin = spin && revision?.spin?.length;
  const frame = showSpin ? revision.spin[angle % revision.spin.length] : revision?.baseImage || revision?.image;

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const context = element.getContext('2d');
    context.clearRect(0, 0, element.width, element.height);
    if (showGuides) paintStrokes(context, marks ? [...draft.strokes, marks] : draft.strokes, element.width, element.height);
  }, [draft.strokes, marks, ratio, frame, showGuides]);

  function point(event) {
    const rect = imageArea.current.getBoundingClientRect();
    return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
  }

  function startStroke(event) {
    if (!tool || busy || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const stroke = { kind: tool, points: [point(event)], size: tool === 'line' ? 0.008 : brushSize / 100 };
    gesture.current = { stroke };
    setMarks(stroke);
  }

  function moveStroke(event) {
    if (!gesture.current?.stroke) return;
    const next = { ...gesture.current.stroke, points: [...gesture.current.stroke.points, point(event)] };
    gesture.current.stroke = next;
    setMarks(next);
  }

  function endStroke(event) {
    if (!gesture.current?.stroke) return;
    if (event.type !== 'pointercancel') onStroke(gesture.current.stroke);
    gesture.current = null;
    setMarks(null);
  }

  function startLayer(event, layer, action) {
    if (busy || event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setLayerId(layer.id);
    gesture.current = { layer, action, start: point(event), next: layer };
  }

  function moveLayer(event) {
    const drag = gesture.current;
    if (!drag?.layer) return;
    const current = point(event);
    const { layer, start, action } = drag;
    const dx = current.x - start.x;
    const dy = current.y - start.y;
    let next;
    if (action.startsWith('resize')) next = { ...layer, width: clamp(layer.width + dx * (action.endsWith('left') ? -2 : 2), 0.05, 1) };
    else if (action === 'rotate') {
      const angleAt = (p) => Math.atan2(p.y - layer.y, (p.x - layer.x) * ratio);
      const raw = layer.rotation + (angleAt(current) - angleAt(start)) * 180 / Math.PI;
      next = { ...layer, rotation: event.shiftKey ? raw : Math.round(raw / 15) * 15 };
    } else next = { ...layer, x: clamp(layer.x + dx), y: clamp(layer.y + dy) };
    drag.next = next;
    setMoving(next);
  }

  function endLayer(event) {
    if (!gesture.current?.layer) return;
    if (event.type !== 'pointercancel') onLayer(gesture.current.next);
    gesture.current = null;
    setMoving(null);
  }

  const handleDrop = (event) => {
    event.preventDefault();
    setOver(false);
    onDrop(event.dataTransfer, imageArea.current ? point(event) : { x: 0.5, y: 0.5 });
  };

  return (
    <div
      className={`studio-canvas relative grid place-items-center rounded-2xl ${over ? 'bg-[#e0efd8] ring-2 ring-[#367c35] ring-inset' : ''}`}
      onDragOver={(event) => { event.preventDefault(); setOver(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(false); }}
      onDrop={handleDrop}
    >
      {frame ? (
        <div className="grid w-full justify-items-center gap-3 p-2 sm:p-4">
          <div ref={imageArea} className="relative inline-block max-w-full rounded-xl bg-white shadow-sm" style={{ isolation: 'isolate' }}>
            {showSpin ? (
              <CatalogImage className="studio-canvas-image block max-w-full cursor-grab select-none rounded-xl object-contain touch-none" src={frame} alt={`Garment at ${angle * 45} degrees`} draggable={false}
                onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); spinGesture.current = { x: event.clientX, angle }; }}
                onPointerMove={(event) => { if (spinGesture.current) setAngle((spinGesture.current.angle + Math.round((event.clientX - spinGesture.current.x) / 28) % 8 + 8) % 8); }}
                onPointerUp={() => { spinGesture.current = null; }} onPointerCancel={() => { spinGesture.current = null; }} />
            ) : (
              <>
                <button type="button" disabled={Boolean(busy)} onClick={() => onPreview()} className="block cursor-zoom-in rounded-xl disabled:cursor-wait" aria-label="Open image and version details">
                  <CatalogImage className="studio-canvas-image block max-w-full rounded-xl object-contain" src={frame} alt={`${mode} result`} draggable={false}
                    onLoad={(event) => setRatio(event.target.naturalWidth / event.target.naturalHeight)} />
                </button>
                {draft.layers.filter((layer) => !layer.hidden).map((layer) => {
                  const visible = moving?.id === layer.id ? moving : layer;
                  const selected = layerId === layer.id;
                  return <div key={layer.id} className={`absolute touch-none ${selected ? 'z-10 outline-2 outline-[#367c35]' : ''}`} style={{ left: `${visible.x * 100}%`, top: `${visible.y * 100}%`, width: `${visible.width * 100}%`, transform: `translate(-50%, -50%) rotate(${visible.rotation}deg)` }}>
                    <button type="button" aria-label={`Move ${layer.name}`} disabled={Boolean(busy)} className="block w-full cursor-move touch-none" onPointerDown={(event) => startLayer(event, layer, 'move')} onPointerMove={moveLayer} onPointerUp={endLayer} onPointerCancel={endLayer}
                      onFocus={() => setLayerId(layer.id)} onKeyDown={(event) => {
                        const shifts = { ArrowUp: [0, -0.01], ArrowDown: [0, 0.01], ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0] };
                        const move = shifts[event.key];
                        if (move) { event.preventDefault(); onLayer({ ...layer, x: clamp(layer.x + move[0]), y: clamp(layer.y + move[1]) }); }
                      }}>
                      <CatalogImage src={layer.image} alt="" draggable={false} className="block w-full select-none" />
                    </button>
                    {selected && <>
                      {[['top left', '-top-2 -left-2 cursor-nwse-resize'], ['top right', '-top-2 -right-2 cursor-nesw-resize'], ['bottom left', '-bottom-2 -left-2 cursor-nesw-resize'], ['bottom right', '-bottom-2 -right-2 cursor-nwse-resize']].map(([corner, classes]) => <button type="button" key={corner} aria-label={`Resize artwork ${corner}`} className={`absolute size-4 touch-none rounded-full border-2 border-[#367c35] bg-white ${classes}`}
                        onPointerDown={(event) => startLayer(event, layer, `resize ${corner}`)} onPointerMove={moveLayer} onPointerUp={endLayer} onPointerCancel={endLayer}
                        onKeyDown={(event) => { if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); onLayer({ ...layer, width: clamp(layer.width + (event.key === 'ArrowRight' ? 0.02 : -0.02), 0.05, 1) }); } }} />)}
                      <button type="button" aria-label="Rotate artwork" title="Rotate artwork. Hold Shift for free rotation." className="absolute -top-6 left-1/2 -ml-2 size-4 cursor-grab touch-none rounded-full border-2 border-[#367c35] bg-white"
                        onPointerDown={(event) => startLayer(event, layer, 'rotate')} onPointerMove={moveLayer} onPointerUp={endLayer} onPointerCancel={endLayer}
                        onKeyDown={(event) => { if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); onLayer({ ...layer, rotation: layer.rotation + (event.key === 'ArrowRight' ? 15 : -15) }); } }} />
                    </>}
                  </div>;
                })}
                <canvas ref={canvas} width={1000} height={Math.max(1, Math.round(1000 / ratio))} aria-label="Image annotations"
                  className={`absolute inset-0 z-20 h-full w-full opacity-65 ${tool ? 'cursor-crosshair touch-none' : 'pointer-events-none'}`}
                  onPointerDown={startStroke} onPointerMove={moveStroke} onPointerUp={endStroke} onPointerCancel={endStroke} />
              </>
            )}
          </div>
          {showSpin ? <div className="flex flex-wrap items-center justify-center gap-2 text-xs"><Rotate3D size={16} /><span className="mr-1 text-[#64748b]">Drag to turn</span>{revision.spin.map((_, index) => <button type="button" key={index} onClick={() => setAngle(index)} aria-pressed={angle === index} className={`rounded-lg px-2 py-1.5 font-bold ${angle === index ? 'bg-[#367c35] text-white' : 'bg-white text-[#172033]'}`}>{index * 45}°</button>)}<button type="button" className="rounded-lg border border-[#d8e3d6] bg-white px-2 py-1.5 font-bold" onClick={() => onPreview(frame, `${angle * 45}° view`)}>View angle <ArrowUpRight size={13} className="inline" /></button></div>
            : revision.spin?.length > 0 && <button type="button" onClick={() => setSpin(true)} className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-bold text-[#367c35]"><Rotate3D size={16} /> View turntable</button>}
        </div>
      ) : !busy && (
        <div className="mx-4 max-w-sm px-4 py-5 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#eaf4e4] text-[#367c35]">{mode === 'Mockup' ? <Shirt size={24} /> : <Layers size={22} />}</span>
          <h2 className="mt-3 text-lg font-black text-[#10182b]">{mode === 'Mockup' ? 'Start a garment mockup' : `Start a ${mode.toLowerCase()} design`}</h2>
          <p className="mt-1 text-sm leading-6 text-[#64748b]">Write a prompt below, use a saved asset, or drop an image here to start editing.</p>
          <button type="button" onClick={onUpload} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#dce7d8] px-3 py-2 text-sm font-bold text-[#367c35] hover:bg-[#f7f9f5]"><ImagePlus size={17} /> Open an image</button>
        </div>
      )}
      {busy && <div className="absolute inset-0 z-30 grid place-items-center rounded-2xl bg-white/45" role="status"><span className="inline-flex items-center gap-2 rounded-xl border border-[#dce5d9] bg-white px-4 py-3 text-sm font-bold text-[#285f31] shadow-sm"><span className="size-4 animate-spin rounded-full border-2 border-[#cfe0c8] border-t-[#367c35]" aria-hidden="true" />{busy}</span></div>}
      {over && <div className="pointer-events-none absolute inset-x-3 bottom-3 z-30 rounded-xl bg-[#367c35] px-4 py-2 text-center text-xs font-bold text-white">Drop to use this asset on the stage</div>}
    </div>
  );
}
