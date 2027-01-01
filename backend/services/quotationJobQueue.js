import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import QuotationJob from '../models/QuotationJob.js';
import { JOB_LIMITS, processQuotationJob, quotationReview, validateAnswers } from './quotationJobService.js';

const MAX_ATTEMPTS=3, LEASE_MS=5*60*1000;
let indexes, indexConnection;
export async function readyQuotationStore() {
  if(mongoose.connection.readyState!==1) throw Object.assign(new Error('Quotation database unavailable.'),{status:503});
  if(!indexes || indexConnection!==mongoose.connection.db){
    indexConnection=mongoose.connection.db;
    indexes=QuotationJob.createIndexes().catch(error=>{indexes=null;throw error;});
  }
  await indexes;
}
function active(id) {return {_id:id,expiresAt:{$gt:new Date()}};}

export const quotationJobStore={
  async submit({key,hash,bytes,mime,answers,reviewRequested=false}){
    await readyQuotationStore();
    let job;
    try {
      job=await QuotationJob.create({_id:randomUUID(),idempotencyKey:key,requestHash:hash,fileBytes:bytes,mimeType:mime,
        answers,reviewRequested,status:'queued',expiresAt:new Date(Date.now()+JOB_LIMITS.retentionDays*86400000)});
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
};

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
