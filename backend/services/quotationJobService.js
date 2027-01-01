import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { extractTechPackInfo, identifyLogosAndEmbellishments } from './geminiTechPackService.js';
import { FABRIC_RATES, GARMENT_RATES, generateQuotation } from './pricingEngine.js';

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
    ...(technique === 'screen_printing' ? { color_count:d.color_count } : {}) };
}

const allowed = new Set(['quantity','garment_type','material','gsm','sizes','decorations','destination_country','packed_weight_kg','notes']);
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
  return {techPackInfo:first.techPackInfo,decorations:second.decorations,summary:second.summary,viewsComplete:second.viewsComplete};
}

export function calculateJobQuote(facts,analysis) {
  const type=facts.garment_type==='zipup' ? 'hoodie' : facts.garment_type;
  const style=facts.garment_type==='zipup' ? 'Zip-up' : (analysis.techPackInfo?.styleName || type);
  const spec={garment_type:type,garment:{type,style},quantity:facts.quantity,sizes:facts.sizes,
    fabric:{name:facts.material,gsm:facts.gsm},decorations:facts.decorations,
    ...(facts.packed_weight_kg ? {packedWeightKg:facts.packed_weight_kg} : {})};
  const quotation=generateQuotation(spec,facts.quantity,{marginPct:30});
  const estimatedRate = fabricRateEstimate(facts.material);
  const assumptions=[
    ...(estimatedRate ? ['Fabric rate for '+facts.material.replace(/_/g,' ')+': estimated at PKR '+estimatedRate.rate_per_kg.toLocaleString('en-US')+'/kg using the standard factory fallback. Subject to supplier confirmation.'] : []),
    'Draft factory estimate; validity subject to manufacturer acceptance and physical sample.',
    'Taxes, import duties, customs fees and carrier surcharges are excluded; no tax rate has been assumed.',
    'Shipping uses the standard USD 10/kg estimate; destination-specific charges may differ.',
    ...(!facts.packed_weight_kg ? ['Packed weight estimated from garment type and GSM.'] : []),
    'Fabric consumption is estimated from the existing rate-card garment category.',
    ...(facts.garment_type==='zipup' ? ['Standard zip-up uses the existing hoodie production rate card.'] : []),
    'Quoted in USD at the pricing engine exchange rate of PKR 280/USD. Manufacturer gross margin 30% on production only.',
  ];
  return {quotation,assumptions,referenceStyle:style,productionRateCategory:type};
}

const ascii = s => String(s??'').normalize('NFKD').replace(/[^\x20-\x7e]/g,' ').replace(/\s+/g,' ').trim();
export async function renderQuotationPdf(job,facts,result) {
  const doc=await PDFDocument.create();
  const font=await doc.embedFont(StandardFonts.Helvetica), bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const green=rgb(.15,.35,.16), dark=rgb(.09,.14,.20), gray=rgb(.32,.37,.42);
  let page,y,pageNo=0;
  function addPage(){page=doc.addPage([595.28,841.89]);pageNo++;y=795;page.drawText('SAYRAB  |  RETROHOOD',{x:46,y,size:12,font:bold,color:green});y-=26;page.drawText('Manufacturing quotation',{x:46,y,size:22,font:bold,color:dark});y-=27;page.drawText(ascii('Reference: '+job._id+'  |  Page '+pageNo),{x:46,y,size:9,font,color:gray});y-=22;}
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
  line('INDICATIVE ESTIMATE - amounts in USD',{isBold:true,color:green});
  line('Garment: '+result.referenceStyle+' | '+facts.material.replace(/_/g,' ')+' | '+facts.gsm+' GSM');
  line('Quantity: '+facts.quantity+' | Sizes: '+facts.sizes.join(', ')+' | Ship to: '+facts.destination_country);
  line('Confirmed decorations',{size:13,isBold:true,color:green});
  if(!facts.decorations.length)line('None.');
  for(const d of facts.decorations) line(d.name+' / '+d.placement+' / '+d.technique.replace(/_/g,' ')+' / '+d.width_in+' x '+d.height_in+' in'+(d.color_count?' / '+d.color_count+' colors':''));
  const q=result.quotation.requestedOrder, costs=q.breakdownUsd, fmt=n=>'$'+Number(n).toFixed(2);
  line('Pricing per garment',{size:13,isBold:true,color:green});
  for(const [label,key] of [['Fabric','fabric'],['Construction','stitching'],['Pattern development','pattern'],['Embellishments','embroidery'],['Trims and packaging','trims'],['Distressing','distressing']]){
    if(costs[key] || key!=='distressing')line(label+': '+fmt(costs[key]||0));
  }
  line('Production / FOB (includes 30% gross margin): '+fmt(q.costing.fobUnitUsd),{isBold:true});
  line('Courier: '+q.costing.shippingWeightKg+' kg x $'+q.costing.shippingRatePerKgUsd+'/kg = '+fmt(q.costing.shippingUnitUsd));
  line('Estimated landed price per garment: '+fmt(q.unitPriceUsd),{size:14,isBold:true,color:green});
  line('Estimated order total ('+q.quantity+' units): '+fmt(q.totalPriceUsd),{size:16,isBold:true,color:green});
  line('Taxes/duties: excluded; not calculated.',{isBold:true});
  if(result.quotation.sample && q.quantity>1) line('Sample estimate: '+fmt(result.quotation.sample.unitPriceUsd)+' including standard courier.');
  line('Notes and assumptions',{size:13,isBold:true,color:green});
  for(const a of result.assumptions)line('- '+a,{color:gray});
  if(facts.notes)line('Customer notes: '+facts.notes,{color:gray});
  return Buffer.from(await doc.save());
}

export function quotationReview(analysis, answers = {}) {
  const {facts, missing} = evaluateReadiness(analysis, answers, {allowEstimatedFabric:true});
  const observations = (Array.isArray(analysis.decorations) ? analysis.decorations : []).slice(0, 30)
    .filter(item => item && typeof item === 'object');
  const candidates = observations.map(normalizeDecoration);
  const proposal = {...facts};
  if (!own(facts, 'decorations') && candidates.length && candidates.every(Boolean)) {
    proposal.decorations = candidates;
  }
  const observedFabric = analysis.techPackInfo?.fabric_appearance;
  const recommendedFabric = normalizeMaterial(observedFabric?.recommendation);
  return {
    proposal,
    fabric_options: fabricKeys,
    ...(fabricRateEstimate(proposal.material) ? {fabric_rate_estimate:fabricRateEstimate(proposal.material)} : {}),
    ...(!own(facts, 'material') && validText(observedFabric?.looks_like, 80) ? {
      fabric_suggestion: {appearance:observedFabric.looks_like.trim(), catalog_material:recommendedFabric}
    } : {}),
    missing: missing.filter(item => !own(proposal, item.field)).map(item => {
      if (item.field !== 'decorations') return item;
      if (!observations.length) return {...item, question:'Are there any logos or prints we should include? Say “no logos” if there are none.'};
      const details = observations.map((item, index) => {
        const needed = [];
        if (!validText(item.placement)) needed.push('placement');
        if (!validText(item.technique)) needed.push('print or embroidery technique');
        if (!number(item.width_in, 0.1, 100) || !number(item.height_in, 0.1, 100)) needed.push('width and height in inches');
        if (norm(item.technique) === 'screen_printing' && !number(item.color_count,1,20,true)) needed.push('number of ink colors');
        return needed.length ? 'Logo ' + (index + 1) + ' needs ' + needed.join(', ') : null;
      }).filter(Boolean);
      return {...item, question: details.length ? details.join('. ') + '.' : 'Please confirm the visible logos or tell us what to change.'};
    }),
    decorations_need_confirmation: !own(facts, 'decorations'),
    incomplete_views: analysis.viewsComplete !== true,
    visible_decorations: observations.map(item => ({
      name: validText(item.name) ? item.name.trim() : null,
      placement: validText(item.placement) ? item.placement.trim() : null,
      technique: validText(item.technique) ? item.technique.trim() : null,
      width_in: number(item.width_in, 0.1, 100) ? item.width_in : null,
      height_in: number(item.height_in, 0.1, 100) ? item.height_in : null,
      ...(number(item.color_count, 1, 20, true) ? {color_count:item.color_count} : {})
    }))
  };
}

export async function processQuotationJob(job,{analyze=analyzeAttachment,render=renderQuotationPdf}={}) {
  const analysis=job.analysis || await analyze(job);
  const {facts,missing}=evaluateReadiness(analysis,job.answers||{},{allowEstimatedFabric:job.reviewRequested===true});
  if(missing.length || (job.reviewRequested && !job.reviewConfirmed)) {
    return {status:'needs_input',analysis,missingFields:missing};
  }
  const result=calculateJobQuote(facts,analysis);
  if (job.reviewRequested && job.reviewConfirmed) {
    result.assumptions.push('Artwork and any estimated decoration sizes were reviewed for pricing. Final dimensions are subject to sample approval.');
  }
  const pdf=await render(job,facts,result);
  return {status:'completed',analysis,missingFields:[],facts,quote:result.quotation,assumptions:result.assumptions,pdf,
    filename:'sayrab-quotation-'+job._id+'.pdf'};
}
