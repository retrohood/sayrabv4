import { CatalogImage } from './CatalogMedia';
import { useRef, useState } from 'react';
import { ChevronDown, ImagePlus, MoveDiagonal, Plus, X } from 'lucide-react';
import { assetUrl, getWorkflow, list } from '../utils/productWorkflow.mjs';
import { Field, FileChoice, input, secondary } from './WorkspaceProductWorkflow';

const panel = 'rounded-xl border border-[#e5e9e3] bg-white p-4';
const artworkTypes = 'image/png,image/jpeg,image/webp,image/svg+xml,.pdf,.ai,.eps';

const techniques = [
  ['embroidery', 'Embroidery'], ['chenille', 'Chenille embroidery'], ['screen_print', 'Screen print'],
  ['dtf', 'DTF print'], ['patch', 'Patch'],
];
const labelTypes = [['brand', 'Brand Label'], ['care', 'Care Label'], ['size', 'Size Tag']];
const brandAttachments = ['Stitched top & bottom', 'Inseam', 'Stitched left & right', 'Stitched all four corners', 'Stitched top two corners', 'Stitched all around'];
const careAttachments = ['Side seam', 'Waistband', 'Behind sweatband'];
const sizeAttachments = ['Neck tape, at the side', 'Attached to care label'];

function Select({ label, value, options, change, required = false }) {
  return <Field label={label}><select className={input} value={value ?? ''} required={required} onChange={(event) => change(event.target.value)}>
    <option value="">Choose an option</option>
    {options.map((option) => {
      const [id, name] = Array.isArray(option) ? option : [option, option];
      return <option key={id} value={id}>{name}</option>;
    })}
  </select></Field>;
}

function Tiles({ label, options, value, choose }) {
  return <div>
    <p className="mb-2 text-sm font-semibold text-[#435247]">{label}</p>
    <div className="flex flex-wrap gap-2">
      {options.map(([id, name]) => <button key={id} type="button" aria-pressed={id === value} onClick={() => choose(id)}
        className={`${secondary} aria-pressed:border-[#367c35] aria-pressed:bg-[#e8f0e3]`}>{name}</button>)}
    </div>
  </div>;
}

function Steps({ steps, active, choose, children }) {
  return <div className="space-y-2">
    {steps.map((label, index) => <details key={label} open={active === index} className="overflow-hidden rounded-xl border border-[#e5e9e3] bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-bold text-[#172033] [&::-webkit-details-marker]:hidden"
        onClick={(event) => { event.preventDefault(); choose(active === index ? -1 : index); }}>
        {label}<ChevronDown size={17} className={active === index ? 'rotate-180 text-[#367c35]' : 'text-[#64748b]'} aria-hidden="true" />
      </summary>
      <div className="space-y-3 border-t border-[#e5e9e3] px-4 py-3">{children[index]}</div>
    </details>)}
  </div>;
}

function UploadPreview({ asset, uploads, label, upload, change, imageOnly = false }) {
  const ref = uploads.find((file) => file._id === asset?.uploadId);
  const view = asset?.src || ref?.type?.startsWith('image/') && ref.url;
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <FileChoice label={label} accept={imageOnly ? undefined : artworkTypes} upload={upload} onChange={change} />
      {asset && <button type="button" className="rounded p-2 text-[#64748b] hover:bg-red-50" onClick={() => change(null)} aria-label={`Remove ${label.toLowerCase()}`}><X size={16} /></button>}
    </div>
    {asset && <div className="flex items-center gap-2 text-xs text-[#64748b]">
      {view && <CatalogImage src={view} alt="" className="size-9 rounded border border-[#e5e9e3] bg-white object-contain" />}
      <span>{asset.name || 'Artwork saved'}</span>
    </div>}
  </div>;
}

function MeasureFields({ width, height, set, lockedHeight, labelPrefix = '' }) {
  return <div className="grid grid-cols-2 gap-3">
    <Field label={`${labelPrefix}Width (cm)`} type="number" min="0.1" step="0.1" required value={width} onChange={(value) => set('width', value)} />
    <Field label={`${labelPrefix}Height (cm)`} type="number" min="0.1" step="0.1" required disabled={lockedHeight} value={height} onChange={(value) => set('height', value)} />
  </div>;
}

const previewWidthCm = 50;
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
const tenth = (value) => Math.round(value * 10) / 10;
const positive = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

function ArtworkCanvas({ mockup, side, art, caption, x, y, width, height, set, onDropArtwork, onArtworkLoad }) {
  const canvas = useRef(null);
  const artwork = useRef(null);
  const gesture = useRef(null);
  const [imageSize, setImageSize] = useState(null);
  const [dropping, setDropping] = useState(false);
  const aspect = imageSize?.src === mockup ? imageSize.aspect : 4 / 3;
  const heightCm = previewWidthCm / aspect;
  const artworkWidth = positive(width, 10);
  const artworkHeight = positive(height, 5);
  const previewScale = Math.min(1, previewWidthCm / artworkWidth, heightCm / artworkHeight);
  const w = Math.min(100, 100 * artworkWidth * previewScale / previewWidthCm);
  const h = Math.min(100, 100 * artworkHeight * previewScale / heightCm);
  const centerX = clamp(x, w / 2, 100 - w / 2);
  const centerY = clamp(y, h / 2, 100 - h / 2);
  const hasArtwork = Boolean(art || caption);

  function moveTo(nextX, nextY) {
    set({ x: tenth(clamp(nextX, w / 2, 100 - w / 2)), y: tenth(clamp(nextY, h / 2, 100 - h / 2)) });
  }

  function start(event, kind) {
    if (!event.isPrimary || event.button !== 0 || gesture.current) return;
    const board = canvas.current.getBoundingClientRect();
    const box = artwork.current.getBoundingClientRect();
    gesture.current = { kind, board, box, x: event.clientX, y: event.clientY, centerX, centerY,
      width: artworkWidth * previewScale, height: artworkHeight * previewScale };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function resizeFrom(origin, factor) {
    const { box, board } = origin;
    const left = box.left - board.left;
    const top = box.top - board.top;
    const maximum = Math.min((board.width - left) / box.width, (board.height - top) / box.height);
    const minimum = Math.min(maximum, Math.max(0.1 / origin.width, 0.1 / origin.height));
    const scale = clamp(factor, minimum, maximum);
    set({
      width: tenth(origin.width * scale),
      height: tenth(origin.height * scale),
      x: tenth((left + box.width * scale / 2) * 100 / board.width),
      y: tenth((top + box.height * scale / 2) * 100 / board.height),
    });
  }

  function update(event) {
    const current = gesture.current;
    if (!event.isPrimary || !current) return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (!dx && !dy) return;
    if (current.kind === 'move') {
      moveTo(current.centerX + dx * 100 / current.board.width, current.centerY + dy * 100 / current.board.height);
    } else {
      const { width: pxWidth, height: pxHeight } = current.box;
      resizeFrom(current, 1 + (dx * pxWidth + dy * pxHeight) / (pxWidth ** 2 + pxHeight ** 2));
    }
  }

  function finish(event) {
    if (!event.isPrimary) return;
    gesture.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  const pointerHandlers = {
    onPointerMove: update, onPointerUp: finish, onPointerCancel: finish,
    onLostPointerCapture: (event) => { if (event.isPrimary) gesture.current = null; },
  };

  function nudge(event) {
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 5 : 1;
    moveTo(centerX + step * direction[0], centerY + step * direction[1]);
  }

  function keyboardResize(event) {
    if (!['+', '=', '-', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const grow = ['+', '=', 'ArrowRight', 'ArrowDown'].includes(event.key);
    const change = event.shiftKey ? 0.2 : 0.05;
    resizeFrom({
      board: canvas.current.getBoundingClientRect(),
      box: artwork.current.getBoundingClientRect(),
      width: artworkWidth * previewScale,
      height: artworkHeight * previewScale,
    }, grow ? 1 + change : 1 - change);
  }

  return <>
    <div ref={canvas} role="group" aria-label="Artwork placement preview"
      className={`relative mx-auto w-fit max-w-full select-none rounded-xl bg-[#f2f6ee] ${dropping ? 'ring-2 ring-[#367c35]' : ''}`}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setDropping(true);
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropping(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDropping(false);
        const file = event.dataTransfer.files[0];
        if (file) void onDropArtwork(file);
      }}>
      {mockup ? <CatalogImage src={mockup} alt={`${side} garment mockup`} draggable={false}
        className="block h-auto max-h-80 w-auto max-w-full rounded-xl"
        onLoad={(event) => {
          const { naturalWidth, naturalHeight } = event.currentTarget;
          if (naturalHeight) setImageSize({ src: mockup, aspect: naturalWidth / naturalHeight });
        }} />
        : <div className="grid aspect-[4/3] w-80 max-w-full place-content-center justify-items-center gap-2 px-4 text-center text-sm text-[#64748b]">
          <ImagePlus size={24} aria-hidden="true" />
          Add a mockup to preview placement on the garment
        </div>}
      {hasArtwork && <>
        <button type="button" aria-label="Set artwork position on mockup" className="absolute inset-0 rounded-xl"
          onClick={(event) => {
            if (!event.detail) return;
            const board = canvas.current.getBoundingClientRect();
            moveTo((event.clientX - board.left) * 100 / board.width, (event.clientY - board.top) * 100 / board.height);
          }} onKeyDown={nudge} />
        <div ref={artwork} className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${centerX}%`, top: `${centerY}%`, width: `${w}%`, height: `${h}%` }}>
          <button type="button" aria-label="Move artwork" onPointerDown={(event) => start(event, 'move')} {...pointerHandlers}
            onKeyDown={nudge}
            className="absolute inset-0 touch-none cursor-grab rounded-sm border border-dashed border-[#367c35] outline-offset-2 active:cursor-grabbing">
            {art ? <CatalogImage src={art} alt="Placed artwork" draggable={false} className="pointer-events-none h-full w-full object-contain"
              onLoad={(event) => onArtworkLoad(event.currentTarget)} />
              : <span className="pointer-events-none block truncate bg-white/80 px-1 text-xs font-bold">{caption}</span>}
          </button>
          <button type="button" aria-label="Resize artwork" title="Drag to resize proportionally"
            onPointerDown={(event) => start(event, 'resize')} {...pointerHandlers} onKeyDown={keyboardResize}
            className="absolute right-0 bottom-0 grid size-7 translate-x-1/3 translate-y-1/3 touch-none cursor-nwse-resize place-items-center rounded-full border border-white bg-[#367c35] text-white shadow-sm">
            <MoveDiagonal size={15} aria-hidden="true" />
          </button>
        </div>
      </>}
    </div>
    <p className="text-xs leading-5 text-[#64748b]">
      {hasArtwork ? 'Drag the artwork to move it and pull the corner handle to resize it. Use the size fields for exact production dimensions.'
        : 'Drop a logo image onto the preview or upload one under Artwork.'}
    </p>
  </>;
}

export function ArtworkForm({ item, set, product, uploads, upload }) {
  const [step, setStep] = useState(0);
  const [dropError, setDropError] = useState('');
  const initialImage = useRef(null);
  const dropInFlight = useRef(false);
  const workflow = getWorkflow(product);
  const side = item.side || 'front';
  const mockup = assetUrl(item.mockup || workflow.mockups?.[side], uploads);
  const file = uploads.find((entry) => entry._id === item.artwork?.uploadId);
  const art = item.image || item.artwork?.src || (file?.type?.startsWith('image/') ? file.url : '');
  const x = item.x ?? 50;
  const y = item.y ?? 36;
  const width = item.width ?? (item.widthIn ? Number((item.widthIn * 2.54).toFixed(1)) : 10);
  const height = item.height ?? (item.heightIn ? Number((item.heightIn * 2.54).toFixed(1)) : 5);
  const changeArtwork = (value) => {
    initialImage.current = !item.artwork && !item.image && !item.text ? value?.uploadId : null;
    set({ artwork: value, image: undefined, fileName: value?.name });
  };
  async function dropArtwork(file) {
    if (dropInFlight.current) return;
    if (!artworkTypes.split(',').slice(0, 4).includes(file.type)) {
      setDropError('Drop a PNG, JPEG, WebP, or SVG image.');
      return;
    }
    setDropError('');
    dropInFlight.current = true;
    try {
      const value = await upload(file, false);
      if (value) changeArtwork(value);
    } finally {
      dropInFlight.current = false;
    }
  }
  return <div className="grid items-start gap-4 lg:grid-cols-[1.1fr_1fr]">
    <div className={`${panel} space-y-3`}>
      <Tiles label="Preview side" options={[[ 'front', 'Front' ], [ 'back', 'Back' ]]} value={side} choose={(value) => set('side', value)} />
      <ArtworkCanvas {...{ mockup, side, art, x, y, width, height, set }} caption={item.text || item.artwork?.name}
        onDropArtwork={dropArtwork} onArtworkLoad={({ naturalWidth, naturalHeight }) => {
          if (initialImage.current && initialImage.current === item.artwork?.uploadId && naturalWidth && naturalHeight) {
            initialImage.current = null;
            set('height', Math.max(0.1, tenth(positive(width, 10) * naturalHeight / naturalWidth)));
          }
        }} />
      {dropError && <p role="alert" className="text-sm text-red-700">{dropError}</p>}
      <UploadPreview asset={item.mockup} label="Use a different mockup" uploads={uploads} upload={upload} change={(value) => set('mockup', value)} imageOnly />
    </div>
    <Steps steps={['Artwork', 'Name & print technique', 'Placement', 'Logo size & color']} active={step} choose={setStep}>
      {[
        <div key="source" className="space-y-3">
          <UploadPreview asset={item.artwork} label="Upload artwork" uploads={uploads} upload={upload} change={changeArtwork} />
          <Field label="Text mark" value={item.text} onChange={(value) => set('text', value)} />
          <button type="button" className={secondary} onClick={() => setStep(1)}>Continue</button>
        </div>,
        <div key="technique" className="space-y-3">
          <Field label="Embellishment name" required value={item.name} onChange={(value) => set('name', value)} />
          <Select label="Technique" value={item.type || 'embroidery'} options={techniques} change={(value) => set('type', value)} required />
          <button type="button" className={secondary} onClick={() => setStep(2)}>Continue</button>
        </div>,
        <div key="placement" className="space-y-3">
          <Field label="Placement note" placeholder="e.g. Left chest" value={item.placement} onChange={(value) => set('placement', value)} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Horizontal position (%)" type="number" min="0" max="100" step="0.1" value={x} onChange={(value) => set('x', Number(value))} />
            <Field label="Vertical position (%)" type="number" min="0" max="100" step="0.1" value={y} onChange={(value) => set('y', Number(value))} />
          </div>
          <button type="button" className={secondary} onClick={() => setStep(3)}>Continue</button>
        </div>,
        <div key="size" className="space-y-3">
          <MeasureFields {...{ width, height, set }} />
          <Field label="Artwork color or color reference" value={item.color} onChange={(value) => set('color', value)} />
        </div>,
      ]}
    </Steps>
  </div>;
}

function labelDefaults(kind) {
  const name = labelTypes.find(([id]) => id === kind)[1];
  if (kind === 'brand') return { kind, name, material: 'Polyester', color: 'White', attachment: brandAttachments[0], width: 5, height: 3 };
  if (kind === 'care') return { kind, name, material: 'Polyester', color: 'Black', attachment: careAttachments[0], width: 3, height: 10 };
  return { kind, name, attachment: sizeAttachments[0] };
}

export function LabelForm({ item, set, uploads, upload }) {
  const [step, setStep] = useState(0);
  const kind = item.kind;
  const updateKind = (value) => {
    if (kind !== value) set({ attachment: '', composition: '', text: '', artwork: null, languages: '', ...labelDefaults(value) });
    setStep(0);
  };
  const isBrand = kind === 'brand';
  const brandInfo = <div className="space-y-2">
    <Select label="Label material" options={['Polyester', 'Cotton Canvas', 'Woven']} value={item.material} change={(value) => set({
      material: value, color: value === 'Polyester' ? 'White' : '', ...(value === 'Polyester' ? { height: 3 } : {}),
    })} required />
    {item.material === 'Polyester' ? <Tiles label="Label color" value={item.color} options={[[ 'White', 'White' ], [ 'Black', 'Black' ]]} choose={(value) => set('color', value)} />
      : <Field label="Label color" required value={item.color} onChange={(value) => set('color', value)} />}
  </div>;
  const attach = <Select label="Label attachment" options={isBrand ? brandAttachments : kind === 'care' ? careAttachments : sizeAttachments}
    value={item.attachment} change={(value) => set('attachment', value)} required />;
  const art = uploads.find((file) => file._id === item.artwork?.uploadId);
  return <div className="space-y-4">
    <Tiles label="Label type" options={labelTypes} value={kind} choose={updateKind} />
    {kind && <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.25fr]">
      <div className={`${panel} grid min-h-64 place-items-center bg-[#edf2eb]`}>
        <div className={`grid min-h-24 min-w-32 max-w-full place-items-center gap-2 rounded border p-4 text-center shadow-sm ${item.color === 'Black' ? 'bg-[#10182b] text-white' : 'bg-white'}`}>
          {art?.type?.startsWith('image/') && <CatalogImage src={art.url} alt="Label artwork" className="max-h-20 max-w-28 object-contain" />}
          <p className="max-w-48 break-words text-sm font-bold">{item.text || item.name}</p>
          {kind === 'care' && item.composition && <p className="max-w-48 break-words text-xs">{item.composition}</p>}
        </div>
      </div>
      <div className="space-y-3">
        <Field label="Label name" required value={item.name} onChange={(value) => set('name', value)} />
        {isBrand && <Steps steps={['Fabric & color', 'Attachment', 'Dimensions & design']} active={step} choose={setStep}>
          {[
            brandInfo,
            attach,
            <div key="design" className="space-y-3">
              <MeasureFields width={item.width} height={item.height} lockedHeight={item.material === 'Polyester'} set={set} />
              <UploadPreview asset={item.artwork} label="Upload label artwork" uploads={uploads} upload={upload} change={(value) => set('artwork', value)} />
              <Field label="Label text" value={item.text} onChange={(value) => set('text', value)} />
            </div>,
          ]}
        </Steps>}
        {kind === 'care' && <Steps steps={['Attachment', 'Color & composition', 'Brand logo', 'Languages & text']} active={step} choose={setStep}>
          {[
            attach,
            <div key="composition" className="space-y-3">
              <Tiles label="Label color" value={item.color} options={[[ 'White', 'White' ], [ 'Black', 'Black' ]]} choose={(value) => set('color', value)} />
              <Field label="Fabric composition" required placeholder="e.g. 100% cotton" value={item.composition} onChange={(value) => set('composition', value)} />
            </div>,
            <UploadPreview key="logo" asset={item.artwork} label="Upload brand logo" uploads={uploads} upload={upload} change={(value) => set('artwork', value)} />,
            <div key="language" className="space-y-3">
              <Field label="Languages" value={item.languages} onChange={(value) => set('languages', value)} />
              <Field label="Care instructions and additional text"><textarea className={input} value={item.text || ''} onChange={(event) => set('text', event.target.value)} rows={3} /></Field>
            </div>,
          ]}
        </Steps>}
        {kind === 'size' && attach}
      </div>
    </div>}
  </div>;
}

const packageTypes = [['polybag', 'Polybag'], ['hang-tag', 'Hang Tag']];
const blankTag = () => ({ id: crypto.randomUUID(), material: 'Standard card (300 GSM)', width: 5, height: 9, color: '' });
const polybag = { name: 'Plain polybag', print: 'plain', size: '30 × 40 cm', color: 'Transparent', closure: 'Tape', front: null, back: null };

export function PackagingForm({ item, set, uploads, upload }) {
  const [side, setSide] = useState('front');
  const [cardIndex, setCardIndex] = useState(0);
  const cards = list(item.cards);
  const card = cards[cardIndex];
  const printed = item.kind === 'polybag' && item.print === 'custom';
  const changeKind = (kind) => {
    if (item.kind === kind) return;
    set(kind === 'polybag' ? { kind, ...polybag, cards: [] }
      : { kind, name: 'Hang tag', cards: [blankTag()], front: null, back: null, print: '', size: '', color: '', closure: '' });
    setCardIndex(0);
    setSide('front');
  };
  const updateCard = (field, value) => set('cards', cards.map((entry, index) => index === cardIndex ? { ...entry, [field]: value } : entry));
  const currentArt = card ? card[side] : item[side];
  const file = uploads.find((entry) => entry._id === currentArt?.uploadId);
  return <div className="space-y-4">
    <Tiles label="Packaging type" options={packageTypes} value={item.kind} choose={changeKind} />
    {item.kind && <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.25fr]">
      <div className={`${panel} space-y-3`}>
        <Tiles label="Preview side" options={[[ 'front', 'Front' ], [ 'back', 'Back' ]]} value={side} choose={setSide} />
        <div className={`mx-auto grid min-h-52 w-40 place-items-center rounded-lg border-2 border-[#a6b1a3] p-2 text-center text-sm ${(card?.color || item.color) === 'Black' ? 'bg-[#10182b] text-white' : 'bg-[#f3f6ef] text-[#435247]'}`}>
          {file?.type?.startsWith('image/') ? <CatalogImage src={file.url} alt={`${side} packaging artwork`} className="max-h-48 w-full object-contain" />
            : <span>{file?.name || (card ? `Card ${cardIndex + 1}` : item.size)}<br />{side}</span>}
        </div>
      </div>
      <div className={`${panel} space-y-3`}>
        <Field label="Packaging name" required value={item.name} onChange={(value) => set('name', value)} />
        {item.kind === 'polybag' && <>
          <Tiles label="Print" value={item.print} options={[[ 'plain', 'Plain polybag' ], [ 'custom', 'Custom print' ]]} choose={(value) => set(value === 'plain'
            ? { print: value, name: 'Plain polybag', color: 'Transparent', closure: 'Tape', front: null, back: null }
            : { print: value, name: 'Printed polybag' })} />
          <Select label="Bag size" options={['30 × 40 cm', '35 × 45 cm']} value={item.size} change={(value) => set('size', value)} required />
          {printed && <>
            <Tiles label="Bag color" value={item.color} options={['Transparent', 'Frosted White', 'Black'].map((value) => [value, value])} choose={(value) => set('color', value)} />
            <Select label="Closing" options={['Tape', 'Zip lock']} value={item.closure} change={(value) => set('closure', value)} required />
          </>}
        </>}
        {item.kind === 'hang-tag' && card && <>
          <div className="flex flex-wrap gap-2">
            {cards.map((entry, index) => <button type="button" aria-pressed={index === cardIndex} key={entry.id}
              className={`${secondary} aria-pressed:border-[#367c35] aria-pressed:bg-[#e8f0e3]`} onClick={() => { setCardIndex(index); setSide('front'); }}>Card {index + 1}</button>)}
            {cards.length < 3 && <button className={secondary} type="button" onClick={() => { set('cards', [...cards, blankTag()]); setCardIndex(cards.length); setSide('front'); }}><Plus size={16} /> Add card</button>}
            {cards.length > 1 && <button className="text-sm font-semibold text-red-700" type="button" onClick={() => { set('cards', cards.filter((_, index) => index !== cardIndex)); setCardIndex(0); }}>Remove card</button>}
          </div>
          <Select label="Card material" options={['Standard card (300 GSM)', 'Kraft paper', 'Frosted transparent']} value={card.material} change={(value) => updateCard('material', value)} required />
          <MeasureFields width={card.width} height={card.height} set={updateCard} labelPrefix="Card " />
          <Field label="Card color" value={card.color} onChange={(value) => updateCard('color', value)} />
          <Field label="String color or material" value={item.string} onChange={(value) => set('string', value)} />
        </>}
        {(printed || card) && ['front', 'back'].map((face) => <UploadPreview key={face} label={`Upload ${face} artwork`}
          asset={(card || item)[face]} {...{ uploads, upload }} change={(value) => card ? updateCard(face, value) : set(face, value)} />)}
      </div>
    </div>}
  </div>;
}
