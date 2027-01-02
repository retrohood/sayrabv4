import { createHmac, timingSafeEqual } from 'node:crypto';
import Manufacturer from '../models/Manufacturer.js';
import Quotation from '../models/Quotation.js';

const reviewable = ['assigned_to_manufacturer', 'manufacturer_reviewing'];
const visible = [...reviewable, 'manufacturer_proposal_sent', 'accepted_by_fundraiser', 'production_started', 'completed'];
const objectId = /^[a-f0-9]{24}$/i;
const days = 7;
const key = () => process.env.QUOTATION_API_KEY || '';
const error = (message,status) => Object.assign(new Error(message),{status});

function signature(quoteId,manufacturerId,expiry) {
  return createHmac('sha256',key()).update('sayrab-manufacturer-review:'+quoteId+':'+manufacturerId+':'+expiry).digest('base64url');
}

function expiryOf(quote) {
  return Math.floor(new Date(quote.manufacturerLinkExpiresAt).getTime()/1000);
}

export async function assignDirectReview({projectId,owner}) {
  const manufacturerId = process.env.QUOTATION_MANUFACTURER_ID || '';
  if (!objectId.test(manufacturerId)) throw error('The quotation manufacturer is not configured.',503);
  const manufacturer = await Manufacturer.findOne({_id:manufacturerId,status:{$ne:'inactive'}}).select('name contactPerson').lean();
  if (!manufacturer) throw error('The assigned manufacturer is unavailable.',503);
  const filter = {_id:projectId,owner,source:'whatsapp'};
  const updated = await Quotation.findOneAndUpdate({...filter,status:{$in:['draft','submitted_to_admin']},techPackImage:{$type:'string',$ne:''}},{$set:{
    assignedManufacturer:manufacturer._id,
    status:'assigned_to_manufacturer',
    manufacturerLinkExpiresAt:new Date(Date.now()+days*86400000),
  }},{new:true}).select('status').lean();
  if (updated) return {quotation_id:updated._id,status:updated.status,manufacturer:manufacturer.name};
  const previous = await Quotation.findOne({...filter,assignedManufacturer:manufacturer._id,status:{$in:visible}})
    .select('status manufacturerLinkExpiresAt').lean();
  if (!previous?.manufacturerLinkExpiresAt) throw error('This quotation cannot be assigned for review.',409);
  return {quotation_id:previous._id,status:previous.status,manufacturer:manufacturer.name};
}

export async function getManufacturerReviewLink(quotationId) {
  if (!objectId.test(quotationId) || key().length<32) throw error('Review link is unavailable.',404);
  const quote = await Quotation.findOne({_id:quotationId,source:'whatsapp',status:{$in:visible}})
    .select('assignedManufacturer manufacturerLinkExpiresAt').lean();
  const expiry = quote && expiryOf(quote);
  if (!quote?.assignedManufacturer || !expiry || expiry<=Date.now()/1000)
    throw error('This quotation has no active manufacturer review link.',404);
  const url = new URL('/v1/quotations/manufacturer-page',process.env.QUOTATION_PUBLIC_BASE_URL);
  if (url.protocol!=='https:' && process.env.NODE_ENV==='production') throw error('Review link is unavailable.',503);
  url.hash = [quote._id,expiry,signature(quote._id,quote.assignedManufacturer,expiry)].join('.');
  return {url:url.href,expires_at:new Date(expiry*1000).toISOString()};
}

export async function authenticateManufacturerReview(header) {
  const token = /^Bearer ([a-f0-9]{24})\.(\d{10,12})\.([A-Za-z0-9_-]{43})$/i.exec(header || '');
  if (!token || key().length<32 || Number(token[2])<=Date.now()/1000)
    throw error('This manufacturer review link is invalid or expired.',403);
  const [,id,exp,sig] = token;
  const quote = await Quotation.findOne({_id:id,source:'whatsapp',status:{$in:visible}})
    .select('assignedManufacturer manufacturerLinkExpiresAt status').lean();
  if (!quote?.assignedManufacturer || expiryOf(quote)!==Number(exp) ||
      !timingSafeEqual(Buffer.from(sig),Buffer.from(signature(id,quote.assignedManufacturer,exp))))
    throw error('This manufacturer review link is invalid or expired.',403);
  return quote;
}

function scope(quote) {
  return {_id:quote._id,source:'whatsapp',assignedManufacturer:quote.assignedManufacturer,
    manufacturerLinkExpiresAt:{$eq:quote.manufacturerLinkExpiresAt,$gt:new Date()}};
}

export async function readManufacturerReview(access) {
  const quote = await Quotation.findOne({...scope(access),status:{$in:visible}})
    .select('projectName quantity shippingAddress designSpec calculation status manufacturerProposal').lean();
  if (!quote) throw error('This quotation is no longer available.',404);
  const spec = quote.designSpec || {};
  const fabric = spec.fabric || spec.fabrics?.[0] || {};
  const totals = quote.calculation?.totals || {};
  const proposal = quote.manufacturerProposal || {};
  return {id:quote._id,project:quote.projectName,quantity:quote.quantity,destination:quote.shippingAddress?.country,
    garment:spec.garment?.style || spec.garment_type,fabric:fabric.name,gsm:fabric.gsm,sizes:spec.sizes,
    decorations:spec.decorations,effects:spec.effects,hasZipper:spec.hasZipper,
    production:totals.fobUnitUsd,shipping:totals.shippingUnitUsd,
    estimate:totals.landedUnitUsd,status:quote.status,editable:reviewable.includes(quote.status),
    proposal:{fabric:proposal.adjustedSpecifications?.fabric,gsm:proposal.adjustedSpecifications?.gsm,
      price:proposal.landedUnitUsd,leadDays:proposal.estimatedLeadDays,notes:proposal.customNotes}};
}

export async function readOriginalTechPack(access) {
  const quote = await Quotation.findOne({...scope(access),status:{$in:visible}}).select('techPackImage').lean();
  const attachment = /^data:(image\/png|image\/jpeg|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(quote?.techPackImage || '');
  if (!attachment) throw error('The original tech pack is unavailable.',404);
  return {mime:attachment[1],bytes:Buffer.from(attachment[2],'base64')};
}

export async function approveManufacturerReview(access,body) {
  const {price,leadDays,fabric,gsm,notes} = body || {};
  if (typeof price!=='number' || !Number.isFinite(price) || price<0.01 || price>100000 ||
      !Number.isInteger(leadDays) || leadDays<1 || leadDays>365 ||
      typeof fabric!=='string' || !fabric.trim() || fabric.length>120 ||
      !Number.isInteger(gsm) || gsm<50 || gsm>1000 ||
      typeof notes!=='string' || notes.length>2000) throw error('Check the price, lead time, fabric, GSM and notes.',400);
  const existing = await Quotation.findOne({...scope(access),status:{$in:reviewable}}).select('quantity').lean();
  if (!existing) throw error('This quotation has already been approved or is no longer editable.',409);
  const landedUnitUsd = Number(price.toFixed(2));
  const proposal = {landedUnitUsd,estimatedLeadDays:leadDays,customNotes:notes.trim(),
    totalPriceUsd:Number((landedUnitUsd*existing.quantity).toFixed(2)),
    adjustedSpecifications:{fabric:fabric.trim(),gsm},approvedAt:new Date(),source:'manufacturer_review_link'};
  const result = await Quotation.findOneAndUpdate({...scope(access),status:{$in:reviewable}},{$set:{
    manufacturerNotes:proposal.customNotes,manufacturerProposal:proposal,status:'manufacturer_proposal_sent',
  }},{new:true}).select('status').lean();
  if (!result) throw error('This quotation has already been approved or is no longer editable.',409);
  return {status:result.status};
}
