import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import QuotationJob from '../models/QuotationJob.js';
import Quotation from '../models/Quotation.js';
import User from '../models/User.js';
import { JOB_LIMITS, processQuotationJob, quotationReview, validateAnswers } from './quotationJobService.js';

const MAX_ATTEMPTS=3, LEASE_MS=5*60*1000;
let indexes, indexConnection;
export async function readyQuotationStore() {
  if(mongoose.connection.readyState!==1) throw Object.assign(new Error('Quotation database unavailable.'),{status:503});
  if(!indexes || indexConnection!==mongoose.connection.db){
    indexConnection=mongoose.connection.db;
    indexes=Promise.all([QuotationJob.createIndexes(),
      User.collection.createIndex({whatsappPhone:1},{unique:true,sparse:true}),
    ]).catch(error=>{indexes=null;throw error;});
  }
  await indexes;
}
function active(id) {return {_id:id,expiresAt:{$gt:new Date()}};}

export const quotationJobStore={
  async submit({key,hash,bytes,mime,answers,reviewRequested=false,phone}){
    await readyQuotationStore();
    const owner = phone ? await whatsappCustomer(phone) : null;
    let job;
    try {
      job=await QuotationJob.create({_id:randomUUID(),idempotencyKey:key,requestHash:hash,fileBytes:bytes,mimeType:mime,
        answers,reviewRequested,status:'queued',expiresAt:new Date(Date.now()+JOB_LIMITS.retentionDays*86400000),
        ...(owner ? {owner,projectId:new mongoose.Types.ObjectId()} : {})});
    } catch(error){
      if(error.code!==11000) throw error;
      job=await QuotationJob.findOne({idempotencyKey:key}).select('status requestHash expiresAt').lean();
      if(!job || job.requestHash!==hash) throw Object.assign(new Error('Idempotency-Key was already used for different input.'),{status:409});
      if(new Date(job.expiresAt)<=new Date()) throw Object.assign(new Error('Previous job has expired; use a new idempotency key.'),{status:409});
    }
    return {_id:job._id,status:job.status};
  },
  async get(id){
    await readyQuotationStore();
    return QuotationJob.findOne(active(id)).lean();
  },
  async answer(id,answer,{confirmReview=false}={}){
    await readyQuotationStore();
    const job=await QuotationJob.findOne(active(id)).lean();
    if(!job) return null;
    const existing=job.answers||{};
    if (!confirmReview && Object.keys(answer).every(k=>JSON.stringify(existing[k])===JSON.stringify(answer[k]))) return job;
    if(job.status!=='needs_input') throw Object.assign(new Error('Job is not awaiting input.'),{status:409});
    if (confirmReview && !job.reviewRequested) throw Object.assign(new Error('This job has no review to confirm.'),{status:400});
    const proposal = confirmReview && job.reviewRequested && !job.reviewConfirmed
      ? quotationReview(job.analysis || {}, existing).proposal : {};
    const merged = validateAnswers({...existing,...proposal,...answer},{allowEstimatedFabric:job.reviewRequested===true});
    const next=await QuotationJob.findOneAndUpdate({...active(id),status:'needs_input',updatedAt:job.updatedAt},
      {$set:{answers:merged,reviewConfirmed:job.reviewConfirmed || (job.reviewRequested && confirmReview),status:'queued',missingFields:[],attempts:0},$unset:{error:1,leaseToken:1,leaseUntil:1}},
      {new:true}).lean();
    if(!next) throw Object.assign(new Error('Job changed; poll before retrying answers.'),{status:409});
    return next;
  },
  async getPdf(id){
    await readyQuotationStore();
    return QuotationJob.findOne({...active(id),status:'completed'}).select('filename +pdf').exec();
  },
  async getReviewProject(phone,id){
    await readyQuotationStore();
    const owner = await User.findOne({whatsappPhone:phone,status:'active'}).select('_id').lean();
    if (!owner) return null;
    const job = await QuotationJob.findOne({...active(id),owner:owner._id,
      status:'completed',projectId:{$exists:true}}).select('+fileBytes').exec();
    if (!job) return null;
    const source = 'data:'+job.mimeType+';base64,'+Buffer.from(job.fileBytes).toString('base64');
    await Quotation.updateOne({_id:job.projectId,owner:owner._id,status:'draft',techPackImage:''},
      {$set:{techPackImage:source}});
    return {owner:owner._id,projectId:job.projectId};
  },
};

async function whatsappCustomer(phone) {
  let user = await User.findOne({whatsappPhone:phone}).select('_id status').lean();
  try {
    user ??= await User.create({
      whatsappPhone:phone,phone,name:'WhatsApp customer',fullName:'WhatsApp customer',
      email:randomUUID()+'@whatsapp.invalid',password:randomUUID()+randomUUID(),
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    user = await User.findOne({whatsappPhone:phone}).select('_id status').lean();
  }
  if (user?.status === 'active') return user._id;
  throw Object.assign(new Error('WhatsApp profile is unavailable.'),{status:403});
}

async function saveProject(job,result) {
  const facts = result.facts;
  const style = result.analysis?.techPackInfo?.styleName || facts.garment_type;
  const garmentType = facts.garment_type === 'zipup' ? 'hoodie' : facts.garment_type;
  const fabric = {name:facts.material,gsm:facts.gsm};
  const designSpec = {quantity:facts.quantity,sizes:facts.sizes,
    garment_type:garmentType,garment:{type:garmentType,style},
    hasZipper:facts.has_zipper,effects:facts.effects,quotationGsmPricing:true,
    fabric,fabrics:[fabric],decorations:facts.decorations};
  const order = result.quote.requestedOrder;
  const calculation = {totals:{
    fobUnitUsd:order.costing.fobUnitUsd,shippingUnitUsd:order.costing.shippingUnitUsd,
    landedUnitUsd:order.unitPriceUsd,finalTotal:order.totalPricePkr,
    gsmSurchargeUsd:order.costing.gsmSurchargeUsd,
  }};
  await Quotation.updateOne({_id:job.projectId,owner:job.owner},{$setOnInsert:{
    projectName:style,orderType:facts.quantity === 1 ? 'sample' : 'bulk',quantity:facts.quantity,
    shippingAddress:facts.destination_country ? {country:facts.destination_country} : null,
    designSpec,calculation,status:'draft',techPackImage:'',source:'whatsapp',
    quoteContext:{channel:'whatsapp',quotationJobId:job._id},
  }},{upsert:true});
}

export async function runQuotationWorkerOnce({processJob=processQuotationJob}={}) {
  await readyQuotationStore();
  const now=new Date();
  await QuotationJob.updateMany({status:'processing',leaseUntil:{$lte:now},attempts:{$gte:MAX_ATTEMPTS}},
    {$set:{status:'failed',error:{code:'attempts_exhausted',message:'Quotation processing was interrupted repeatedly. Submit a new job.'}},$unset:{leaseToken:1,leaseUntil:1}});
  const token=randomUUID();
  const job=await QuotationJob.findOneAndUpdate({
    expiresAt:{$gt:now},attempts:{$lt:MAX_ATTEMPTS},
    $or:[{status:'queued'},{status:'processing',leaseUntil:{$lte:now}}],
  },{$set:{status:'processing',leaseToken:token,leaseUntil:new Date(Date.now()+LEASE_MS)},$inc:{attempts:1}},
  {new:true,sort:{createdAt:1}}).select('+fileBytes').exec();
  if(!job)return false;
  const owned={_id:job._id,status:'processing',leaseToken:token};
  try {
    const result=await processJob(job);
    if (result.status === 'completed' && job.owner && job.projectId) await saveProject(job,result);
    await QuotationJob.updateOne(owned,{$set:result,$unset:{leaseToken:1,leaseUntil:1,error:1}});
  } catch(error) {
    // One background retry covers a transient Gemini outage without asking for the file again.
    if (error?.status === 502 && job.attempts < 2) {
      console.warn('Quotation analysis retry scheduled');
      await QuotationJob.updateOne(owned,{$set:{status:'queued'},$unset:{leaseToken:1,leaseUntil:1,error:1}});
      return true;
    }
    console.warn('Quotation job failed', error?.status === 502 ? 'analysis_failed' : 'processing_failed');
    const msg=error?.status===502?'Gemini analysis unavailable. Verify the service and submit a new job.':'Quotation processing failed. Contact Sayrab support.';
    await QuotationJob.updateOne(owned,{$set:{status:'failed',error:{code:error?.status===502?'analysis_failed':'processing_failed',message:msg}},$unset:{leaseToken:1,leaseUntil:1}});
  }
  return true;
}

let timer,busy=false;
export function startQuotationWorker() {
  if(timer) return;
  const tick=async()=>{
    if(busy || !process.env.QUOTATION_API_KEY || mongoose.connection.readyState!==1)return;
    busy=true;
    try {await runQuotationWorkerOnce();}catch(error){console.warn('Quotation worker:',error.message);}finally{busy=false;}
  };
  timer=setInterval(tick,2000);timer.unref();void tick();
}
export function stopQuotationWorker(){if(timer)clearInterval(timer);timer=null;}
