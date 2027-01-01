import express from 'express';
import {timingSafeEqual} from 'node:crypto';
import {InboxConversation,InboxMessage} from '../models/CallmakerInbox.js';
import QuotationJob from '../models/QuotationJob.js';
import User from '../models/User.js';
import Quotation from '../models/Quotation.js';
import {DEMO_USER_ID} from '../utils/demoAuth.js';

const phonePattern=/^[1-9]\d{6,14}$/;
const messagePattern=/^[A-Za-z0-9_.=:+/-]{1,240}$/;
const jobPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const types=new Set(['text','audio','image','document']);
const mimes={
  'image/jpeg':{ext:'jpg',valid:b=>b[0]===255&&b[1]===216&&b[2]===255},
  'image/png':{ext:'png',valid:b=>b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))},
  'application/pdf':{ext:'pdf',valid:b=>b.subarray(0,5).toString()==='%PDF-'},
  'audio/ogg':{ext:'ogg',valid:b=>b.subarray(0,4).toString()==='OggS'},
  'audio/mpeg':{ext:'mp3',valid:b=>b.subarray(0,3).toString()==='ID3'||(b[0]===255&&(b[1]&0xe0)===0xe0)},
  'audio/mp4':{ext:'m4a',valid:b=>b.subarray(4,8).toString()==='ftyp'},
};
const maxMedia=5*1024*1024;
const pageSize=40;
const noStore=(req,res,next)=>{res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});next();};
const action=fn=>async(req,res,next)=>{try{await fn(req,res);}catch(error){next(error);}};
const str=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
const literal=value=>({$literal:value});
const quoteStatus=job=>job && {id:job._id,status:job.status,projectId:job.projectId};

function serverOnly(req,res,next) {
  const secret=process.env.QUOTATION_API_KEY || '';
  const bearer=req.get('Authorization') || '';
  const expected=Buffer.from('Bearer '+secret);
  const supplied=Buffer.from(bearer);
  if(secret.length<32 || supplied.length!==expected.length || !timingSafeEqual(supplied,expected))
    return res.status(401).json({message:'Inbox access denied.'});
  next();
}

export const callmakerIngestRouter=express.Router();
callmakerIngestRouter.use(noStore,serverOnly);
callmakerIngestRouter.post('/messages',action(async(req,res)=>{
  const {id,phone,direction,type,at}=req.body || {};
  if (typeof id!=='string' || !messagePattern.test(id) || typeof phone!=='string' || !phonePattern.test(phone) || !['in','out'].includes(direction) ||
      !types.has(type) || !Number.isFinite(at) || at<=0 || at>Date.now()+60000)
    return res.status(400).json({message:'Invalid inbox message.'});
  const sentAt=new Date(at);
  const text=str(req.body.text,8000);
  const name=str(req.body.name,120);
  const hasAttachment=type!=='text' && req.body.hasAttachment===true;
  const filename=str(req.body.filename,120);
  const message=await InboxMessage.findOneAndUpdate({_id:id},{$setOnInsert:{phone,direction,type,sentAt,text,hasAttachment,filename}},
    {new:true,upsert:true}).select('phone direction type sentAt text attachmentMime').lean();
  if(message.phone!==phone || message.direction!==direction) return res.status(409).json({message:'Message identifier conflict.'});
  // Use immutable message values so a webhook retry cannot change the conversation preview.
  const newer={$or:[{$eq:[{$ifNull:['$lastId','']},'']},{$lt:['$lastAt',message.sentAt]},
    {$and:[{$eq:['$lastAt',message.sentAt]},{$lt:[{$ifNull:['$lastId','']},literal(id)]}]}]};
  const update={
    lastAt:{$cond:[newer,message.sentAt,'$lastAt']},
    lastId:{$cond:[newer,literal(id),'$lastId']},
    lastText:{$cond:[newer,literal(message.text),'$lastText']},
    lastType:{$cond:[newer,literal(message.type),'$lastType']},
    lastDirection:{$cond:[newer,literal(message.direction),'$lastDirection']},
  };
  if(name && direction==='in') {
    const latestName={$lte:[{$ifNull:['$nameAt',new Date(0)]},message.sentAt]};
    update.name={$cond:[latestName,literal(name),'$name']};
    update.nameAt={$cond:[latestName,message.sentAt,'$nameAt']};
  }
  await InboxConversation.updateOne({_id:phone},[{$set:update}],{upsert:true});
  res.json({archived:Boolean(message.attachmentMime)});
}));

callmakerIngestRouter.put('/messages/:id/attachment',express.raw({type:Object.keys(mimes),limit:maxMedia}),action(async(req,res)=>{
  const mime=str(req.get('Content-Type'),100).split(';')[0];
  const spec=Object.hasOwn(mimes,mime) ? mimes[mime] : undefined;
  if(!messagePattern.test(req.params.id) || !spec || !Buffer.isBuffer(req.body) || !spec.valid(req.body))
    return res.status(400).json({message:'Unsupported inbox attachment.'});
  const result=await InboxMessage.updateOne({_id:req.params.id,hasAttachment:true,attachmentMime:{$exists:false}},
    {$set:{attachmentMime:mime,attachmentBytes:req.body}});
  if (!result.matchedCount && !await InboxMessage.exists({_id:req.params.id,hasAttachment:true,attachmentMime:{$exists:true}}))
    return res.status(404).json({message:'Message attachment is unavailable.'});
  res.sendStatus(204);
}));

callmakerIngestRouter.post('/quote',action(async(req,res)=>{
  const {phone,jobId}=req.body || {};
  if(!phonePattern.test(phone || '') || !jobPattern.test(jobId || '')) return res.status(400).json({message:'Invalid quotation reference.'});
  const owner=await User.findOne({whatsappPhone:'+'+phone}).select('_id').lean();
  const job=owner && await QuotationJob.findOne({_id:jobId,owner:owner._id}).select('createdAt').lean();
  if(!job) return res.status(404).json({message:'Quotation was not found for this WhatsApp number.'});
  const newer={$lte:[{$ifNull:['$quoteAt',new Date(0)]},job.createdAt]};
  await InboxConversation.updateOne({_id:phone},[{$set:{
    lastAt:{$ifNull:['$lastAt',job.createdAt]},
    quoteJobId:{$cond:[newer,literal(jobId),'$quoteJobId']},
    quoteAt:{$cond:[newer,job.createdAt,'$quoteAt']},
  }}],{upsert:true});
  res.sendStatus(204);
}));

export const callmakerAdminRouter=express.Router();
callmakerAdminRouter.use(noStore,(req,res,next)=>{
  if(!req.user || String(req.user._id)===DEMO_USER_ID || req.user.status!=='active')
    return res.status(403).json({message:'Sign in with an active Sayrab admin account to view Callmaker chats.'});
  next();
});
async function withQuotes(threads) {
  const ids=threads.map(thread=>thread.quoteJobId).filter(Boolean);
  const jobs=ids.length?await QuotationJob.find({_id:{$in:ids}}).select('status projectId').lean():[];
  const byId=new Map(jobs.map(job=>[job._id,quoteStatus(job)]));
  // The WhatsApp job expires, while a completed Sayrab quote remains available.
  const expired=ids.filter(id=>!byId.has(id));
  const projectIds=jobs.filter(job=>job.status==='completed' && job.projectId).map(job=>job.projectId);
  if (expired.length || projectIds.length) {
    const projects=await Quotation.find({source:'whatsapp',$or:[
      {_id:{$in:projectIds}}, {'quoteContext.quotationJobId':{$in:expired}},
    ]})
      .select('quoteContext status').lean();
    for(const project of projects)byId.set(project.quoteContext.quotationJobId,{status:project.status,projectId:project._id});
  }
  return threads.map(thread=>({...thread,quote:byId.get(thread.quoteJobId)}));
}

callmakerAdminRouter.get('/threads',action(async(req,res)=>{
  const search=str(req.query.q,100);
  const digits=search.replace(/\D/g,'');
  const safe=search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const filter=search?{$or:[{name:{$regex:safe,$options:'i'}},...(digits?[{_id:{$regex:digits}}]:[])]}:{};
  const page=Math.min(10000,Math.max(0,Number.parseInt(req.query.page,10)||0));
  const threads=await InboxConversation.find(filter).select('-nameAt').sort({lastAt:-1,_id:1})
    .skip(page*pageSize).limit(pageSize+1).lean();
  res.json({threads:await withQuotes(threads.slice(0,pageSize)),hasMore:threads.length>pageSize});
}));

callmakerAdminRouter.get('/threads/:phone',action(async(req,res)=>{
  if(!phonePattern.test(req.params.phone)) return res.sendStatus(404);
  const thread=await InboxConversation.findById(req.params.phone).select('-nameAt').lean();
  if(!thread) return res.sendStatus(404);
  const filter={phone:req.params.phone};
  if(req.query.before){
    if(!messagePattern.test(req.query.before)) return res.sendStatus(400);
    const before=await InboxMessage.findOne({...filter,_id:req.query.before}).select('sentAt').lean();
    if(!before) return res.sendStatus(404);
    filter.$or=[{sentAt:{$lt:before.sentAt}},{sentAt:before.sentAt,_id:{$lt:before._id}}];
  }
  const messages=await InboxMessage.find(filter).sort({sentAt:-1,_id:-1}).limit(pageSize+1).lean();
  const latest=messages.slice(0,pageSize);
  const next=messages.length>pageSize?latest.at(-1)._id:null;
  res.json({thread:(await withQuotes([thread]))[0],messages:latest.reverse(),next});
}));

callmakerAdminRouter.get('/threads/:phone/messages/:id/attachment',action(async(req,res)=>{
  if(!phonePattern.test(req.params.phone) || !messagePattern.test(req.params.id)) return res.sendStatus(404);
  const message=await InboxMessage.findOne({_id:req.params.id,phone:req.params.phone}).select('attachmentMime +attachmentBytes').exec();
  const spec=message?.attachmentMime && Object.hasOwn(mimes,message.attachmentMime) && mimes[message.attachmentMime];
  if(!spec || !message.attachmentBytes) return res.sendStatus(404);
  res.set({'Content-Type':message.attachmentMime,'Content-Disposition':'attachment; filename="callmaker-attachment.'+spec.ext+'"'});
  res.send(Buffer.from(message.attachmentBytes));
}));
