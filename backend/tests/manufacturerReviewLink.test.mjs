import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import Manufacturer from '../models/Manufacturer.js';
import Quotation from '../models/Quotation.js';
import {createQuotationJobRouter} from '../routes/quotationJobRoutes.js';
import {getManufacturerReviewLink} from '../services/manufacturerReviewLink.js';

test('approved request assigns Retrohood and the scoped link submits one manufacturer proposal', async t => {
  const owner='111111111111111111111111';
  const manufacturer='222222222222222222222222';
  const id='333333333333333333333333';
  const jobId='12345678-1234-4000-a000-0123456789ab';
  const attachment=Buffer.from('%PDF-original-user-fixture');
  const quote={_id:id,owner,source:'whatsapp',status:'draft',projectName:'Bomber jacket',
    quantity:16,techPackImage:'data:application/pdf;base64,'+attachment.toString('base64'),
    designSpec:{fabric:{name:'Satin',gsm:350}},calculation:{totals:{landedUnitUsd:25}}};
  const replacement='444444444444444444444444';
  const query=read=>({select(){return this;},lean:async()=>read()});
  const matches=filter=>Object.entries(filter).every(([field,value])=>{
    if (value?.$in) return value.$in.includes(quote[field]);
    if (value?.$eq) return +value.$eq===+quote[field] && quote[field]>value.$gt;
    if (value?.$type) return typeof quote[field]===value.$type && quote[field]!==value.$ne;
    return quote[field]===value;
  });
  t.mock.method(Manufacturer,'findOne',filter=>query(()=>filter._id===manufacturer?{_id:manufacturer,name:'Retrohood'}:null));
  t.mock.method(Quotation,'findOne',filter=>query(()=>matches(filter)?{...quote}:null));
  t.mock.method(Quotation,'findOneAndUpdate',(filter,update)=>query(()=>matches(filter)?{...Object.assign(quote,update.$set)}:null));
  process.env.QUOTATION_API_KEY='manufacturer-review-test-key-only-12345';
  process.env.QUOTATION_MANUFACTURER_ID=manufacturer;

  const app=express();
  app.use(express.json());
  app.use('/v1/quotations',createQuotationJobRouter({
    getReviewProject:async (phone,job)=>phone==='+15550100123' && job===jobId ? {owner,projectId:id} : null,
  }));
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  process.env.QUOTATION_PUBLIC_BASE_URL=base;
  const endpoint=base+'/v1/quotations';
  const assign=phone=>fetch(endpoint+'/manufacturer-review',{method:'POST',
    headers:{Authorization:'Bearer '+process.env.QUOTATION_API_KEY,'X-WhatsApp-Customer':phone,'Content-Type':'application/json'},
    body:JSON.stringify({job_id:jobId}),
  });
  assert.equal((await assign('+15550100124')).status,404);
  const assigned=await assign('+15550100123');
  assert.equal(assigned.status,200,await assigned.clone().text());
  assert.equal((await assigned.json()).status,'assigned_to_manufacturer');
  assert.equal(quote.assignedManufacturer,manufacturer);
  const shared=new URL((await getManufacturerReviewLink(id)).url);
  const token=shared.hash.slice(1);
  const page=await fetch(shared);
  assert.equal(page.status,200);
  assert.match(await page.text(),/Approve manufacturer quotation/);
  assert.equal(page.headers.get('referrer-policy'),'no-referrer');

  const access=(capability,suffix='',options={})=>fetch(endpoint+'/manufacturer-access'+suffix,{
    ...options,headers:{...options.headers,Authorization:'Bearer '+capability},
  });
  assert.equal((await access(token.slice(0,-1)+(token.endsWith('A')?'B':'A'))).status,403);
  quote.assignedManufacturer=replacement;
  assert.equal((await access(token)).status,403);
  quote.assignedManufacturer=manufacturer;
  const details=await (await access(token)).json();
  assert.equal(details.editable,true);
  assert.equal(details.quantity,16);
  assert.equal(details.owner,undefined);
  const downloaded=await access(token,'/tech-pack');
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),attachment);
  const approve=body=>access(token,'/approve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await approve({price:0})).status,400);
  const approved=await approve({price:26.5,leadDays:14,fabric:'Cotton satin',gsm:375,notes:'Confirm the lining on the sample.'});
  assert.equal(approved.status,200,await approved.clone().text());
  assert.equal(quote.status,'manufacturer_proposal_sent');
  assert.equal(quote.manufacturerProposal.totalPriceUsd,424);
  assert.equal(quote.manufacturerProposal.adjustedSpecifications.gsm,375);
  assert.equal((await approve({price:26.5,leadDays:14,fabric:'Cotton satin',gsm:375,notes:''})).status,409);
  assert.equal((await (await access(token)).json()).editable,false);
  quote.manufacturerLinkExpiresAt=new Date(Date.now()-1000);
  assert.equal((await access(token)).status,403);
});
