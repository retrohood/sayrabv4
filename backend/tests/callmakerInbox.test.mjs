import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import adminRoutes from '../routes/adminRoutes.js';
import {callmakerIngestRouter} from '../routes/callmakerInboxRoutes.js';
import {InboxConversation,InboxMessage} from '../models/CallmakerInbox.js';
import User from '../models/User.js';

test('inbox requires admin access and only returns attachments belonging to the selected conversation',async t=>{
  const messages=new Map();
  const phone='12025550123';
  process.env.QUOTATION_API_KEY='synthetic-test-inbox-key-123456789';
  process.env.JWT_SECRET='synthetic-sign-in-key-for-test-only';
  const jwtFor=(id,extra={})=>jwt.sign({id,...extra},process.env.JWT_SECRET);
  const admin={_id:'test-admin',role:'admin',status:'active'};
  t.mock.method(User,'findById',id=>({select:async()=>id==='admin'?admin:{_id:'customer',role:'customer',status:'active'}}));
  t.mock.method(InboxConversation,'updateOne',async()=>({matchedCount:1}));
  t.mock.method(InboxMessage,'findOneAndUpdate',(filter,update)=>({select(){return this;},lean:async()=>{
    if(!messages.has(filter._id)) messages.set(filter._id,{...update.$setOnInsert});
    return messages.get(filter._id);
  }}));
  t.mock.method(InboxMessage,'updateOne',async(filter,update)=>{
    const record=messages.get(filter._id);
    if(!record?.hasAttachment || record.attachmentMime)return {matchedCount:0};
    Object.assign(record,update.$set);
    return {matchedCount:1};
  });
  t.mock.method(InboxMessage,'findOne',filter=>({select(){return this;},exec:async()=>{
    const record=messages.get(filter._id);
    return record?.phone===filter.phone?record:null;
  }}));
  const app=express();
  app.use(express.json());
  app.use('/ingest',callmakerIngestRouter);
  app.use('/admin',adminRoutes);
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  const token=process.env.QUOTATION_API_KEY;
  const message={id:'wamid.test',phone,type:'document',hasAttachment:true,at:Date.now(),direction:'in',text:'original caption'};
  const record=(body,authorization)=>fetch(base+'/ingest/messages',{method:'POST',headers:{
    'Content-Type':'application/json',Authorization:'Bearer '+authorization,
  },body:JSON.stringify(body)});
  assert.equal((await record(message,'wrong-key')).status,401);
  assert.equal((await record(message,token)).status,200);
  assert.equal((await record({...message,text:'changed on retry'},token)).status,200);
  assert.equal(messages.get(message.id).text,'original caption');
  const file=Buffer.from('%PDF-test-original');
  const upload=await fetch(base+'/ingest/messages/'+message.id+'/attachment',{method:'PUT',headers:{
    'Content-Type':'application/pdf',Authorization:'Bearer '+token,
  },body:file});
  assert.equal(upload.status,204);
  const mediaUrl=sender=>base+'/admin/callmaker-inbox/threads/'+sender+'/messages/'+message.id+'/attachment';
  assert.equal((await fetch(mediaUrl(phone))).status,401);
  const open=(sender,adminToken)=>fetch(mediaUrl(sender),{headers:{Authorization:'Bearer '+adminToken}});
  assert.equal((await open(phone,jwtFor('customer'))).status,403);
  assert.equal((await open(phone,jwtFor('demo',{demo:true,user:{role:'admin'}}))).status,403);
  assert.equal((await open('12025550124',jwtFor('admin'))).status,404);
  const available=await open(phone,jwtFor('admin'));
  assert.equal(available.status,200);
  assert.deepEqual(Buffer.from(await available.arrayBuffer()),file);
});
