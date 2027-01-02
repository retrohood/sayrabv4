import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { extractTechPackInfo, identifyLogosAndEmbellishments } from './geminiTechPackService.js';
import { FABRIC_RATES, GARMENT_RATES, generateQuotation, heavyFabricShippingUsd } from './pricingEngine.js';
import { effectDescription, garmentEffects, hasGarmentZipper } from './garmentFinishes.js';

export const JOB_LIMITS = Object.freeze({ bytes: 5 * 1024 * 1024, pdfPages: 10, retentionDays: 7, downloadSeconds: 900, maxQuantity: 100000 });
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const rounded = value => Math.round(value * 100) / 100;
const norm = value => String(value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
const knownGarment = v => v !== 'default' && own(GARMENT_RATES, v);
const garmentKeys = [...Object.keys(GARMENT_RATES).filter(k => k !== 'default'), 'zipup'];
const fabricKeys = Object.keys(FABRIC_RATES).filter(k => k !== 'default');
const decorationTypes = ['flat_embroidery','chenille_embroidery','applique_embroidery','patch','screen_printing','dtf','dtg','rhinestone'];
const number = (v, min, max, integer = false) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max && (!integer || Number.isInteger(v));
function fail(message, status = 400) { return Object.assign(new Error(message), { status }); }

export function normalizeGarment(value) {
  const k = norm(value);
  if (['zip_up','zipup','zip_up_hoodie','zipper_hoodie','full_zip_hoodie'].includes(k)) return 'zipup';
  if (['t_shirt','tshirt','tee_shirt'].includes(k)) return 'tshirt';
  return knownGarment(k) ? k : null;
}
export function normalizeMaterial(value) {
  const k = norm(value).replace(/_fabric$/, '');
  return fabricKeys.includes(k) ? k : null;
}
function validText(value, max=120) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max; }

function normalizeDecoration(d) {
  if (!d || Array.isArray(d) || typeof d !== 'object') return null;
  let technique = norm(d.technique || d.type);
  if (technique === 'embroidery' || technique === 'regular_embroidery') technique = 'flat_embroidery';
  if (!decorationTypes.includes(technique) || !validText(d.name) || !validText(d.placement)) return null;
  if (!number(d.width_in,0.1,100) || !number(d.height_in,0.1,100)) return null;
  if (technique === 'screen_printing' && !number(d.color_count,1,20,true)) return null;
  return { name:d.name.trim(), placement:d.placement.trim(), technique, width_in:d.width_in, height_in:d.height_in,
    ...(validText(d.artwork_id,80) ? {artwork_id:d.artwork_id.trim()} : {}),
    ...(number(d.layer,1,12,true) ? {layer:d.layer} : {}),
    ...(technique === 'screen_printing' ? { color_count:d.color_count } : {}) };
}

const allowed = new Set(['quantity','garment_type','material','gsm','sizes','decorations','destination_country','packed_weight_kg','notes','has_zipper','effects']);
function estimatedFabricName(value) {
  if (!validText(value, 80)) return null;
  const name = norm(value).replace(/_fabric$/, '');
  if (!/^[a-z0-9][a-z0-9_./&%]*$/.test(name) || !/[a-z]/.test(name) || own(Object.prototype, name) ||
      ['default','unknown','unspecified','other','none','not_sure','n/a'].includes(name)) return null;
  return name;
}

function fabricRateEstimate(material) {
  if (!material || normalizeMaterial(material)) return undefined;
  return {rate_per_kg:FABRIC_RATES.default,currency:'PKR',source:'standard_factory_estimate'};
}

export function validateAnswers(input, {allowEstimatedFabric = false} = {}) {
  if (!input || Array.isArray(input) || typeof input !== 'object') throw fail('answers must be a JSON object.');
  for (const k of Object.keys(input)) if (!allowed.has(k)) throw fail('Unknown answer: ' + k);
  const out = {};
  for (const [k,v] of Object.entries(input)) {
    if (k==='quantity' && number(v,1,JOB_LIMITS.maxQuantity,true)) out[k]=v;
    else if (k==='garment_type' && normalizeGarment(v)) out[k]=normalizeGarment(v);
    else if (k==='material' && (normalizeMaterial(v) || (allowEstimatedFabric && estimatedFabricName(v)))) {
      out[k]=normalizeMaterial(v) || estimatedFabricName(v);
    }
    else if (k==='gsm' && number(v,50,1000)) out[k]=v;
    else if (k==='sizes' && Array.isArray(v) && v.length>=1 && v.length<=20 && v.every(s=>validText(s,24)) && new Set(v.map(s=>s.trim().toUpperCase())).size===v.length) out[k]=v.map(s=>s.trim());
    else if (k==='decorations' && Array.isArray(v) && v.length<=30 && v.every(d=>normalizeDecoration(d))) out[k]=v.map(normalizeDecoration);
    else if (k==='has_zipper' && typeof v==='boolean') out[k]=v;
    else if (k==='effects' && Array.isArray(v) && v.length<=12 && v.every(item=>garmentEffects([item]).length)) out[k]=garmentEffects(v);
    else if (k==='destination_country' && validText(v,100)) out[k]=v.trim();
    else if (k==='packed_weight_kg' && number(v,0.01,50)) out[k]=v;
    else if (k==='notes' && typeof v==='string' && v.length<=2000) out[k]=v;
    else throw fail('Invalid answer: ' + k);
  }
  return out;
}

export function validateDraftAnswers(input, options = {}) {
  if (!input || Array.isArray(input) || typeof input !== 'object') throw fail('answers must be a JSON object.');
  const accepted = {}, issues = {};
  for (const [field, value] of Object.entries(input)) {
    if (!allowed.has(field)) continue;
    try {
      Object.assign(accepted, validateAnswers({[field]:value},options));
    } catch {
      issues[field] = field === 'material' && validText(value)
        ? {code:'fabric_not_in_catalog',requested:value.trim(),choices:fabricKeys}
        : {code:'invalid_specification'};
    }
  }
  const fabric_rate_estimate = fabricRateEstimate(accepted.material);
  return {accepted, issues, ...(fabric_rate_estimate ? {fabric_rate_estimate} : {})};
}

export async function validateAttachment(file) {
  if (!file?.buffer?.length) throw fail('Upload one file using the file field.');
  const b=file.buffer;
  if (b.length>JOB_LIMITS.bytes) throw fail('File exceeds 5 MiB.',413);
  let mime;
  if (b[0]===255 && b[1]===216 && b[2]===255) mime='image/jpeg';
  else if (b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) mime='image/png';
  else if (b.subarray(0,5).toString()==='%PDF-') mime='application/pdf';
  else throw fail('Only JPEG, PNG and PDF files are supported.',415);
  if (file.mimetype !== mime && file.mimetype !== 'application/octet-stream') throw fail('File content does not match the declared media type.',415);
  if (mime==='application/pdf') {
    let pdf;
    try { pdf=await PDFDocument.load(b,{ignoreEncryption:false,updateMetadata:false}); }
    catch { throw fail('PDF is invalid or encrypted.',422); }
    if (pdf.getPageCount()<1 || pdf.getPageCount()>JOB_LIMITS.pdfPages) throw fail('PDF must have 1 to 10 pages.',422);
  }
  return mime;
}

export function requestFingerprint(bytes,mime,answers) {
  const stable=JSON.stringify(Object.keys(answers).sort().map(k=>[k,answers[k]]));
  return createHash('sha256').update(mime).update('\0').update(stable).update('\0').update(bytes).digest('hex');
}
export function signDownload(id,expiry,secret) {
  return createHmac('sha256',secret).update('quotation-pdf:' + id + ':' + expiry).digest('hex');
}
export function validDownload(id,expiry,signature,secret,now=Date.now()) {
  if (!/^\d{1,13}$/.test(String(expiry)) || !/^[a-f0-9]{64}$/.test(String(signature)) || Number(expiry)*1000<=now) return false;
  return timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(signDownload(id,expiry,secret),'hex'));
}

const question = (field, question, choices) => ({ field, question, ...(choices ? { choices } : {}) });
// Only accept explicitly documented facts or caller-confirmed structured answers.
// A size chart alone does not establish which sizes the customer intends to order.
export function evaluateReadiness(analysis, answers={}, {allowEstimatedFabric = false} = {}) {
  const info=analysis.techPackInfo || {}, evidence=info.evidence || {};
  const facts={...answers}, missing=[];
  if (!own(facts,'quantity') && evidence.quantity==='explicit' && number(info.totalUnits,1,JOB_LIMITS.maxQuantity,true)) facts.quantity=info.totalUnits;
  if (!own(facts,'garment_type') && ['explicit','visible'].includes(evidence.garment_type)) {
    const type=normalizeGarment(info.garmentType);
    if (type) facts.garment_type=type;
  }
  if (!own(facts,'material') && evidence.material==='explicit') {
    const material=normalizeMaterial(info.fabric?.name) || (allowEstimatedFabric && estimatedFabricName(info.fabric?.name));
    if (material) facts.material=material;
  }
  if (!own(facts,'gsm') && evidence.gsm==='explicit' && number(info.fabric?.gsm,50,1000)) facts.gsm=info.fabric.gsm;
  if (!own(facts,'sizes') && evidence.sizes==='explicit') {
    try { facts.sizes=validateAnswers({sizes:info.sizes}).sizes; } catch {}
  }
  if (!own(facts,'decorations') && analysis.viewsComplete===true && Array.isArray(analysis.decorations) && analysis.decorations.length<=30 &&
      analysis.decorations.every(d=>d.needs_confirmation===false && d.confidence==='HIGH' && normalizeDecoration(d))) {
    facts.decorations=analysis.decorations.map(normalizeDecoration);
  }
  if (!own(facts,'effects')) facts.effects=garmentEffects(info.effects,analysis.effects);
  if (!own(facts,'has_zipper')) facts.has_zipper=hasGarmentZipper({
    garment_type:facts.garment_type || info.garmentType,styleName:info.styleName,trims:info.trims,
    effects:facts.effects,hasZipper:analysis.has_zipper ?? info.has_zipper,
  });
  if (!own(facts,'quantity')) missing.push(question('quantity','How many garments would you like to order?'));
  if (!own(facts,'garment_type')) missing.push(question('garment_type','What garment style should we price?',garmentKeys));
  if (!own(facts,'material')) missing.push(question('material','Which fabric should we use?',fabricKeys));
  if (!own(facts,'gsm')) missing.push(question('gsm','What fabric weight in GSM is required?'));
  if (!own(facts,'sizes')) {
    if (facts.quantity===1 && validText(info.selectedSize,24) && evidence.sizes==='explicit') facts.sizes=[info.selectedSize];
    else missing.push(question('sizes','Which sizes are included in the order?'));
  }
  if (!own(facts,'decorations')) missing.push(question('decorations','Please confirm every logo or decoration, its placement, technique and dimensions in inches. If none, confirm an empty list.',decorationTypes));
  if (!own(facts,'destination_country')) missing.push(question('destination_country','Which country should the order be shipped to?'));
  return { facts,missing };
}

export async function analyzeAttachment(job) {
  const fileData=Buffer.from(job.fileBytes).toString('base64');
  const common={fileData,mimeType:job.mimeType,photoMode:true,strictQuotation:true};
  const first=await extractTechPackInfo({...common,signal:AbortSignal.timeout(90000)});
  if (first.provider!=='gemini' || !first.techPackInfo || first.techPackInfo.isHeuristicFallback) throw fail('Live Gemini specification analysis failed.',502);
  const second=await identifyLogosAndEmbellishments({...common,techPackInfo:first.techPackInfo,signal:AbortSignal.timeout(90000)});
  if (second.provider!=='gemini') throw fail('Live Gemini decoration analysis failed.',502);
  return {techPackInfo:first.techPackInfo,decorations:second.decorations,summary:second.summary,viewsComplete:second.viewsComplete,
    effects:second.effects,has_zipper:second.has_zipper};
}

export function calculateJobQuote(facts, analysis) {
  const type=facts.garment_type==='zipup' ? 'hoodie' : facts.garment_type;
  const style=facts.garment_type==='zipup' ? 'Zip-up' : (analysis.techPackInfo?.styleName || type);
  const spec={garment_type:type,garment:{type,style},quantity:facts.quantity,sizes:facts.sizes,
    effects:facts.effects,hasZipper:facts.has_zipper,
    fabric:{name:facts.material,gsm:facts.gsm},decorations:facts.decorations,
    ...(facts.packed_weight_kg ? {packedWeightKg:facts.packed_weight_kg} : {})};
  const quotation=generateQuotation(spec,facts.quantity,{marginPct:30, quotationGsmPricing:true});
  const estimatedRate = fabricRateEstimate(facts.material);
  const surcharge = heavyFabricShippingUsd(facts.gsm);
  const assumptions=[
    ...(estimatedRate ? ['Fabric rate for '+facts.material.replace(/_/g,' ')+': estimated at PKR '+estimatedRate.rate_per_kg.toLocaleString('en-US')+'/kg using the standard factory fallback. Subject to supplier confirmation.'] : []),
    'Draft factory estimate; validity subject to manufacturer acceptance and physical sample.',
    'Taxes, import duties, customs fees and carrier surcharges are excluded; no tax rate has been assumed.',
    'Shipping uses a USD 10/kg base estimate; destination-specific charges may differ.',
    ...(surcharge ? ['Heavy-fabric courier adjustment: USD '+surcharge+' per garment.'] : []),
    ...(!facts.destination_country ? ['Destination has not been specified. Courier pricing is indicative.'] : []),
    ...(!facts.packed_weight_kg ? ['Packed weight estimated from garment type and GSM.'] : []),
    'Fabric consumption is estimated from the existing rate-card garment category.',
    ...(facts.garment_type==='zipup' ? ['Standard zip-up uses the existing hoodie production rate card.'] : []),
    'Quoted in USD at the pricing engine exchange rate of PKR 280/USD.',
  ];
  return {quotation,assumptions,referenceStyle:style,productionRateCategory:type};
}

const ascii = s => String(s??'').normalize('NFKD').replace(/[^\x20-\x7e]/g,' ').replace(/\s+/g,' ').trim();
export async function renderQuotationPdf(job,facts,result) {
  const doc=await PDFDocument.create();
  const font=await doc.embedFont(StandardFonts.Helvetica), bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const green=rgb(.15,.35,.16), dark=rgb(.06,.09,.17), gray=rgb(.32,.37,.42);
  const amber=rgb(.52,.26,.06), paleAmber=rgb(1,.97,.87), rule=rgb(.87,.89,.93);
  const reference='SYR-QT-'+job._id.slice(0,8).toUpperCase();
  let page,y,pageNo=0;
  function addPage(){
    page=doc.addPage([595.28,841.89]);pageNo++;y=795;
    page.drawText('SAYRAB EXPORTS',{x:46,y,size:24,font:bold,color:dark});
    page.drawText('DRAFT QUOTATION',{x:432,y:y+4,size:11,font:bold,color:amber});
    y-=19;
    page.drawText('Garment Manufacturing & Export Hub | Sialkot, Pakistan',{x:46,y,size:9,font:bold,color:gray});
    page.drawText(reference,{x:432,y,size:10,font:bold,color:dark});
    y-=15;
    page.drawText('support@sayrab.com | www.sayrab.com',{x:46,y,size:9,font,color:gray});
    page.drawText(new Date(job.createdAt || Date.now()).toISOString().slice(0,10),{x:432,y,size:9,font,color:gray});
    y-=15;
    page.drawLine({start:{x:46,y},end:{x:549,y},color:rule,thickness:1});
    page.drawText('Page '+pageNo,{x:46,y:36,size:8,font,color:gray});
    y-=23;
  }
  function line(text,{size=10,isBold=false,color=dark,gap=5}={}) {
    const f=isBold?bold:font;
    let words=ascii(text).split(' '), current='';
    const lines=[];
    for(const word of words){
      let pieces=word.match(/.{1,72}/g)||[''];
      for(const piece of pieces){
        const next=(current+' '+piece).trim();
        if(f.widthOfTextAtSize(next,size)>500 && current){lines.push(current);current=piece;} else current=next;
      }
    }
    if(current)lines.push(current);
    for(const value of lines){if(y<65)addPage();page.drawText(value,{x:46,y,size,font:f,color});y-=size+4;}
    y-=gap;
  }
  addPage();
  page.drawRectangle({x:46,y:y-38,width:503,height:49,color:paleAmber});
  page.drawText('Draft quotation | USD',{x:57,y:y-4,size:11,font:bold,color:amber});
  page.drawText('A manufacturer will review the tech pack before issuing official pricing.',{x:57,y:y-23,size:10,font,color:amber});
  y-=61;
  line('Style & order specifications',{size:13,isBold:true});
  line(result.referenceStyle+' | '+facts.material.replace(/_/g,' ')+' | '+facts.gsm+' GSM');
  line('Quantity: '+facts.quantity+(facts.destination_country ? ' | Ship to: '+facts.destination_country : ''));
  line('Size range for costing: '+facts.sizes.join(', '));
  let drawing;
  const imageBytes = job.fileBytes && Buffer.from(job.fileBytes);
  const boundedPng = job.mimeType === 'image/png' && imageBytes?.length > 24 &&
    imageBytes.readUInt32BE(16) * imageBytes.readUInt32BE(20) <= 16000000;
  if (imageBytes && (boundedPng || job.mimeType === 'image/jpeg')) {
    try {
      drawing = boundedPng ? await doc.embedPng(imageBytes) : await doc.embedJpg(imageBytes);
    } catch { /* Omit the preview if the original cannot be embedded. */ }
  }
  if (drawing) {
    const {width,height}=drawing.scaleToFit(255,134);
    page.drawImage(drawing,{x:46,y:y-height,width,height});
    y-=height+10;
    line('Tech pack preview',{size:9,color:gray,gap:9});
  }
  line('Detected embellishments & trims',{size:13,isBold:true});
  if(!facts.decorations.length)line('No decorations included in this estimate.');
  for(const d of facts.decorations) line(d.name+' / '+d.placement+' / '+d.technique.replace(/_/g,' ')+' / '+d.width_in+' x '+d.height_in+' in'+(d.color_count?' / '+d.color_count+' colors':'')+(d.layer>1?' / layer '+d.layer:''));
  for(const effect of facts.effects || []) line('Finish: '+effectDescription(effect));
  const q=result.quotation.requestedOrder, costs=q.breakdownUsd, fmt=n=>'$'+Number(n).toFixed(2);
  line('Cost breakdown per garment',{size:13,isBold:true});
  for(const [label,key] of [['Fabric','fabric'],['Construction','stitching'],['Pattern development','pattern'],['Embellishments','embroidery'],['Trims and packaging','trims'],['Zipper','zipper'],['Finishes and effects','distressing'],['Fuel and miscellaneous charges','fuelMisc']]){
    if(costs[key])line(label+': '+fmt(costs[key]));
  }
  line('Production / FOB: '+fmt(q.costing.fobUnitUsd),{isBold:true});
  line('Estimated courier per garment: '+fmt(q.costing.shippingUnitUsd));
  line('Estimated landed price per garment: '+fmt(q.unitPriceUsd),{size:14,isBold:true,color:green});
  line('Estimated order total ('+q.quantity+' units): '+fmt(q.totalPriceUsd),{size:16,isBold:true,color:green});
  line('Taxes/duties: excluded; not calculated.',{isBold:true});
  if(result.quotation.sample && q.quantity>1) line('Sample estimate: '+fmt(result.quotation.sample.unitPriceUsd)+' including standard courier.');
  line('Terms & assumptions',{size:13,isBold:true});
  for(const a of result.assumptions)line('- '+a,{color:gray});
  if(facts.notes)line('Customer notes: '+facts.notes,{color:gray});
  return Buffer.from(await doc.save());
}

const garmentDefaults = {
  jacket: ['polyester', 300], hoodie: ['fleece', 320], zipup: ['fleece', 320],
  crewneck: ['fleece', 300], polo: ['cotton_poly_pique', 220],
  tshirt: ['single_jersey', 180], shorts: ['french_terry', 280],
};

export function quotationReview(analysis, answers = {}) {
  const {facts} = evaluateReadiness(analysis, answers, {allowEstimatedFabric:true});
  const info = analysis.techPackInfo || {};
  const appearance = info.fabric_appearance || {};
  const garment = facts.garment_type || normalizeGarment(info.garmentType) || 'polo';
  const [defaultFabric, defaultGsm] = garmentDefaults[garment] || ['cotton', 280];
  const draftMaterial = [info.fabric?.name, appearance.recommendation]
    .map(name => normalizeMaterial(name) || estimatedFabricName(name)).find(Boolean);
  const draftGsm = [info.fabric?.gsm,appearance.recommended_gsm].find(value => number(value,50,1000));
  const material = facts.material || draftMaterial || defaultFabric;
  const observations = Array.isArray(analysis.decorations) ? analysis.decorations.slice(0, 30) : [];
  const decorations = observations.filter(item => item && typeof item === 'object').map(item => {
    const isPrint = norm(item.technique) === 'screen_printing';
    return normalizeDecoration({
      ...item,
      width_in: item.width_in ?? item.dimensions?.width_in,
      height_in: item.height_in ?? item.dimensions?.height_in,
      ...(isPrint && !number(item.color_count,1,20,true) ? {color_count:4} : {}),
    });
  }).filter(Boolean);
  const proposal = {
    ...facts, garment_type:garment, material,
    gsm:facts.gsm || draftGsm || defaultGsm,
    sizes:facts.sizes || (facts.quantity === 1 ? ['M'] : ['XS','S','M','L','XL','2XL','3XL']),
    decorations:facts.decorations || decorations,
  };
  const estimate = fabricRateEstimate(material);
  return {
    proposal,
    fabric_options:fabricKeys,
    ...(!facts.material ? {fabric_suggestion:{appearance:appearance.looks_like, recommended_material:material}} : {}),
    ...(estimate ? {fabric_rate_estimate:estimate} : {}),
    missing: facts.quantity ? [] : [question('quantity','How many garments do you need?')],
    incomplete_views:analysis.viewsComplete !== true,
    decorations_need_confirmation:!own(facts,'decorations'),
    visible_decorations:decorations,
  };
}

export async function processQuotationJob(job,{analyze=analyzeAttachment,render=renderQuotationPdf}={}) {
  const analysis=job.analysis || await analyze(job);
  const review = job.reviewRequested && quotationReview(analysis,job.answers||{});
  const {facts,missing} = review ? {facts:review.proposal, missing:review.missing}
    : evaluateReadiness(analysis,job.answers||{});
  if(missing.length || (job.reviewRequested && !job.reviewConfirmed)) {
    return {status:'needs_input',analysis,missingFields:missing};
  }
  const result=calculateJobQuote(facts,analysis);
  if (job.reviewRequested && job.reviewConfirmed) {
    result.assumptions.push('Only detected decorations with usable measurements are priced. Fabric, decoration dimensions and ink counts may be estimated. The manufacturer will verify these against the original tech pack.');
  }
  const pdf=await render(job,facts,result);
  return {status:'completed',analysis,missingFields:[],facts,quote:result.quotation,assumptions:result.assumptions,pdf,
    filename:'sayrab-quotation-'+job._id+'.pdf'};
}
