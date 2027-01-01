import express from 'express';
import multer from 'multer';
import { timingSafeEqual } from 'node:crypto';
import { JOB_LIMITS, quotationReview, validateAnswers, validateDraftAnswers, validateAttachment, requestFingerprint, signDownload, validDownload } from '../services/quotationJobService.js';
import { quotationJobStore } from '../services/quotationJobQueue.js';
import { assignDirectReview, authenticateManufacturerReview, readManufacturerReview, readOriginalTechPack, approveManufacturerReview } from '../services/manufacturerReviewLink.js';
import { fileURLToPath } from 'node:url';

const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:JOB_LIMITS.bytes,files:1,fields:1,fieldSize:32768,parts:3}}).single('file');
const jobId=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const whatsappPhone=v=>typeof v==='string'&&/^\+[1-9]\d{6,14}$/.test(v);
function equal(a,b){if(typeof a!=='string'||typeof b!=='string')return false;const A=Buffer.from(a),B=Buffer.from(b);return A.length===B.length&&timingSafeEqual(A,B);}
function apiKey(){return process.env.QUOTATION_API_KEY||'';}
function baseUrl(){
  try{
    const url=new URL(process.env.QUOTATION_PUBLIC_BASE_URL||'');
    if(url.username||url.password||url.search||url.hash||url.pathname!=='/'||!(url.protocol==='https:'||(process.env.NODE_ENV!=='production'&&url.protocol==='http:')))return null;
    return url.origin;
  }catch{return null;}
}
const asyncRoute=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
export function createQuotationJobRouter(store=quotationJobStore){
  const router=express.Router();
  const windows=new Map();
  function rateLimit(kind,max,req,res,next){
    const now=Date.now();let item=windows.get(kind);
    if(!item||now>=item.end){item={count:0,end:now+60000};windows.set(kind,item);}
    if(++item.count>max){res.set('Retry-After',String(Math.max(1,Math.ceil((item.end-now)/1000))));return res.status(429).json({message:'Rate limit exceeded.'});}
    next();
  }
  function authorize(req,res,next){
    if(apiKey().length<32 || !baseUrl())return res.status(503).json({message:'Quotation API is not configured.'});
    const bearer=req.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if(!equal(bearer||req.get('X-API-Key'),apiKey()))return res.status(401).json({message:'Invalid quotation API key.'});
    res.set('Cache-Control','no-store');next();
  }
  const reviewPage = name => fileURLToPath(new URL('../views/'+name,import.meta.url));
  function protectReviewPage(req,res,next) {
    res.set({
      'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer',
      'X-Content-Type-Options':'nosniff', 'X-Robots-Tag':'noindex, nofollow',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    });
    next();
  }
  router.get('/manufacturer-page',protectReviewPage,(req,res)=>res.sendFile(reviewPage('manufacturerReview.html'),{cacheControl:false}));
  router.get('/manufacturer-page.js',protectReviewPage,(req,res)=>res.sendFile(reviewPage('manufacturerReview.js'),{cacheControl:false}));
  router.use('/manufacturer-access',protectReviewPage,
    (req,res,next)=>rateLimit('manufacturer-access',120,req,res,next),
    asyncRoute(async(req,res,next)=>{
      req.reviewAccess=await authenticateManufacturerReview(req.get('Authorization'));
      next();
    }));
  router.get('/manufacturer-access',asyncRoute(async(req,res)=>res.json(await readManufacturerReview(req.reviewAccess))));
  router.get('/manufacturer-access/tech-pack',asyncRoute(async(req,res)=>{
    const attachment=await readOriginalTechPack(req.reviewAccess);
    const ext={'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'}[attachment.mime];
    res.set({'Content-Type':attachment.mime,'Content-Disposition':'attachment; filename="original-tech-pack.'+ext+'"'});
    res.send(attachment.bytes);
  }));
  router.post('/manufacturer-access/approve',asyncRoute(async(req,res)=>res.json(await approveManufacturerReview(req.reviewAccess,req.body))));
  function publicStatus(job){
    const result={job_id:job._id,status:job.status};
    if (!job.analysis && ((job.status==='queued' && job.attempts===1) ||
        (job.status==='processing' && job.attempts===2))) result.analysis_retrying=true;
    if(job.status==='needs_input'){result.missing_fields=(job.missingFields||[]).map(f=>f.field);result.questions=job.missingFields||[];}
    if (job.status==='needs_input' && job.reviewRequested && !job.reviewConfirmed) {
      const review = quotationReview(job.analysis || {}, job.answers || {});
      result.review = review;
      result.missing_fields = review.missing.map(item => item.field);
      result.questions = review.missing;
    }
    if(job.status==='failed')result.error=job.error;
    if(job.status==='completed'){
      const exp=Math.min(Math.floor(Date.now()/1000)+JOB_LIMITS.downloadSeconds,Math.floor(new Date(job.expiresAt).getTime()/1000));
      const sig=signDownload(job._id,exp,apiKey());
      const order=job.quote?.requestedOrder;
      Object.assign(result,{quotation_reference:job._id,filename:job.filename,official_review_available:Boolean(job.projectId),
        pdf_download_url:baseUrl()+'/v1/quotations/'+job._id+'/pdf?expires='+exp+'&signature='+sig,
        pdf_download_expires_at:new Date(exp*1000).toISOString(),
        currency:'USD',quote:job.owner && order
          ? {quantity:order.quantity,unitPriceUsd:order.unitPriceUsd,totalPriceUsd:order.totalPriceUsd}
          : order,
        assumptions:(job.assumptions||[]).map(note=>note.replace(/ Manufacturer gross margin 30% on production only\./g,''))});
    }
    return result;
  }
  // Signed links deliberately need no login or API key; they expire after at most 15 minutes.
  router.get('/:jobId/pdf',asyncRoute(async(req,res)=>{
    if(apiKey().length<32||!baseUrl())return res.status(503).json({message:'Quotation API is not configured.'});
    const id=req.params.jobId;
    if(!jobId(id)||!validDownload(id,req.query.expires,req.query.signature,apiKey()))return res.status(403).json({message:'Invalid or expired PDF link.'});
    const job=await store.getPdf(id);
    if(!job?.pdf)return res.status(404).json({message:'Quotation PDF unavailable.'});
    res.set({'Cache-Control':'private, no-store','Content-Type':'application/pdf','Content-Disposition':'attachment; filename="sayrab-quotation-'+id+'.pdf"','Referrer-Policy':'no-referrer'});
    res.send(Buffer.from(job.pdf));
  }));
  router.use(authorize);
  router.post('/',(req,res,next)=>rateLimit('submit',10,req,res,next),
    (req,res,next)=>{
      if(!process.env.GEMINI_API_KEY)return res.status(503).json({message:'Gemini API is not configured.'});
      if(!req.is('multipart/form-data'))return res.status(415).json({message:'Use multipart/form-data with one file.'});
      const key=req.get('Idempotency-Key');
      if(typeof key!=='string'||!/^[A-Za-z0-9_.:-]{1,128}$/.test(key))return res.status(400).json({message:'Supply a unique Idempotency-Key (1-128 safe characters).'});
      upload(req,res,next);
    },
    asyncRoute(async(req,res)=>{
      const mime=await validateAttachment(req.file);
      if(Object.keys(req.body||{}).some(k=>k!=='answers'))return res.status(400).json({message:'Only the optional answers form field is supported.'});
      let parsed={};
      if(req.body?.answers){try{parsed=JSON.parse(req.body.answers);}catch{return res.status(400).json({message:'answers must be valid JSON.'});}}
      const reviewRequested = req.get('X-Quotation-Review') === '1';
      const answers=validateAnswers(parsed,{allowEstimatedFabric:reviewRequested});
      const phone=req.get('X-WhatsApp-Customer');
      if (phone && (!reviewRequested || !whatsappPhone(phone))) return res.status(400).json({message:'Invalid WhatsApp customer.'});
      const hash=requestFingerprint(req.file.buffer,mime,answers) + (reviewRequested ? ':review' : '') + (phone || '');
      const job=await store.submit({key:req.get('Idempotency-Key'),hash,bytes:req.file.buffer,mime,answers,reviewRequested,phone});
      res.status(202).json({job_id:job._id,status:job.status});
    }));
  router.post('/manufacturer-review',(req,res,next)=>rateLimit('manufacturer-review',20,req,res,next),asyncRoute(async(req,res)=>{
    const phone=req.get('X-WhatsApp-Customer');
    const id=req.body?.job_id;
    if(!whatsappPhone(phone)||!jobId(id||'')) return res.status(400).json({message:'Supply the WhatsApp customer and quotation job.'});
    const project=await store.getReviewProject(phone,id);
    if(!project) return res.status(404).json({message:'Quotation is unavailable for review.'});
    return res.json(await assignDirectReview(project));
  }));
  router.get('/:jobId',(req,res,next)=>rateLimit('poll',120,req,res,next),asyncRoute(async(req,res)=>{
    if(!jobId(req.params.jobId))return res.status(404).json({message:'Quotation job not found.'});
    const job=await store.get(req.params.jobId);
    if(!job)return res.status(404).json({message:'Quotation job not found or expired.'});
    res.json(publicStatus(job));
  }));
  router.post('/:jobId/draft/validate',(req,res,next)=>rateLimit('draft',30,req,res,next),asyncRoute(async(req,res)=>{
    if (!jobId(req.params.jobId)) return res.status(404).json({message:'Quotation job not found.'});
    const job = await store.get(req.params.jobId);
    if (!job || job.status !== 'needs_input') return res.status(409).json({message:'Job is not awaiting input.'});
    res.json(validateDraftAnswers(req.body?.answers,{allowEstimatedFabric:job.reviewRequested===true}));
  }));
  router.post('/:jobId/answers',(req,res,next)=>rateLimit('answers',20,req,res,next),asyncRoute(async(req,res)=>{
    if(!jobId(req.params.jobId))return res.status(404).json({message:'Quotation job not found.'});
    const current=await store.get(req.params.jobId);
    if (!current) return res.status(404).json({message:'Quotation job not found.'});
    const answers=validateAnswers(req.body?.answers,{allowEstimatedFabric:current.reviewRequested===true});
    const confirmReview = req.body?.confirm_review === true;
    if(!Object.keys(answers).length && !confirmReview)return res.status(400).json({message:'Supply at least one structured answer.'});
    const job=await store.answer(req.params.jobId,answers,{confirmReview});
    if(!job)return res.status(404).json({message:'Quotation job not found or expired.'});
    res.status(202).json({job_id:job._id,status:job.status});
  }));
  router.use((error,req,res,next)=>{
    if(error instanceof multer.MulterError)return res.status(error.code==='LIMIT_FILE_SIZE'?413:400).json({message:'Upload one file (max 5 MiB) and optional answers JSON.'});
    const status=error.status||500;
    if(status===500)console.error('Quotation API error:',error.message);
    res.status(status).json({message:status===500?'Quotation API failed.':error.message});
  });
  return router;
}
export default createQuotationJobRouter();
