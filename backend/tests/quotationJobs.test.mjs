import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import express from 'express';
import { createQuotationJobRouter } from '../routes/quotationJobRoutes.js';
import { JOB_LIMITS, calculateJobQuote, quotationReview, validateAttachment, validateAnswers, evaluateReadiness, processQuotationJob, signDownload, validDownload } from '../services/quotationJobService.js';
import { calculateSingleQuote } from '../services/pricingEngine.js';

const fixtureAnalysis = {
  techPackInfo:{styleName:'Demo zip-up',garmentType:'zipup',totalUnits:50,fabric:{name:'cotton',gsm:320},sizes:['S','M','L'],
    evidence:{quantity:'explicit',garment_type:'explicit',material:'explicit',gsm:'explicit',sizes:'explicit'}},
  decorations:[{name:'Left chest logo',placement:'left_chest',technique:'flat_embroidery',width_in:2,height_in:2,confidence:'HIGH',needs_confirmation:false}],
  viewsComplete:true
};
const incompleteAnalysis = {techPackInfo:{styleName:'Demo zip-up',garmentType:'zipup',fabric:{name:null,gsm:null},evidence:{garment_type:'visible'}},decorations:[],viewsComplete:false};
const allAnswers={quantity:50,garment_type:'zipup',material:'cotton',gsm:320,sizes:['S','M','L'],decorations:fixtureAnalysis.decorations.map(({confidence,needs_confirmation,...d})=>d),destination_country:'United States'};
const demoPdf=await PDFDocument.create();
const pg=demoPdf.addPage();const font=await demoPdf.embedFont(StandardFonts.Helvetica);
for(const [i,line] of ['SYNTHETIC TECH PACK — COMPLETE','Style: standard full-zip hoodie','Fabric: cotton, 320 GSM','Quantity: 50 units; sizes S, M, L','Decoration: left chest flat embroidery, 2 x 2 inches','All other garment surfaces: plain, no decorations','Ship to: United States'].entries())pg.drawText(line,{x:35,y:740-i*24,size:12,font});
const pdfBytes=Buffer.from(await demoPdf.save());
assert.equal(await validateAttachment({mimetype:'application/pdf',buffer:pdfBytes}),'application/pdf');
const many=await PDFDocument.create();for(let i=0;i<11;i++)many.addPage();
const oversized=Buffer.from(await many.save());
await assert.rejects(()=>validateAttachment({mimetype:'application/pdf',buffer:oversized}),/1 to 10 pages/);
assert.throws(()=>validateAnswers({quantity:0}),/Invalid answer/);
assert.throws(()=>validateAnswers({material:'unlisted_material'}),/Invalid answer/);
assert.deepEqual(evaluateReadiness(fixtureAnalysis,{destination_country:'US'}).missing,[]);
assert.ok(evaluateReadiness(incompleteAnalysis,{}).missing.some(x=>x.field==='quantity'));
const incomplete=await processQuotationJob({_id:randomUUID(),answers:{},analysis:incompleteAnalysis});
assert.equal(incomplete.status,'needs_input');
const complete=await processQuotationJob({_id:randomUUID(),answers:allAnswers,analysis:incompleteAnalysis});
assert.equal(complete.status,'completed');
assert.equal(complete.quote.requestedOrder.costing.shippingUnitUsd,10);
assert.equal(complete.quote.requestedOrder.costing.marginPercent,30);
assert.ok((await PDFDocument.load(complete.pdf)).getPageCount()>=1);
const satinAnalysis = {
  techPackInfo:{styleName:'Satin bomber',garmentType:'jacket',fabric_appearance:{recommendation:'satin',recommended_gsm:350}},
  decorations:[{name:'Crest',placement:'left_chest',technique:'screen_printing',width_in:3,height_in:4,color_count:5}],
};
assert.deepEqual(quotationReview(satinAnalysis).missing.map(item=>item.field),['quantity']);
const satin = quotationReview(satinAnalysis,{quantity:16}).proposal;
assert.equal(satin.material,'satin');
assert.equal(satin.sizes.length,7);
assert.equal(satin.decorations[0].color_count,5);
const extractionWithoutEvidence = quotationReview({
  techPackInfo:{garmentType:'jacket',fabric:{name:'satin',gsm:400}},
});
assert.deepEqual(extractionWithoutEvidence.missing.map(item=>item.field),['quantity']);
assert.equal(extractionWithoutEvidence.proposal.material,'satin');
assert.equal(extractionWithoutEvidence.proposal.gsm,400);
const priceAt = gsm => calculateJobQuote({...satin,gsm},satinAnalysis).quotation.requestedOrder;
assert.equal(priceAt(374).costing.shippingUnitUsd,priceAt(350).costing.shippingUnitUsd);
assert.equal(priceAt(375).costing.shippingUnitUsd-priceAt(350).costing.shippingUnitUsd,2);
assert.equal(priceAt(400).costing.shippingUnitUsd-priceAt(350).costing.shippingUnitUsd,4);
const fabricBaseAt = gsm => calculateSingleQuote({garment_type:'jacket',fabric:{name:'satin',gsm,consumption_kg:1}},
  16,{quotationGsmPricing:true}).debugLines.find(line=>line.component==='Fabric').unitCostPkr;
assert.equal(fabricBaseAt(375),1498);
assert.equal(fabricBaseAt(400),1596);
const layeredTechPack = {
  techPackInfo:{garmentType:'zipup',styleName:'Sunfade zip-up',has_zipper:true,
    effects:[{name:'Sun fade',target:'garment'},{name:'Custom aged coating',target:'garment'}]},
  effects:[{name:'Sunfaded',target:'garment'},{name:'Custom aged coating',target:'zipper'}],
  decorations:[
    {name:'Crest ink base',artwork_id:'crest',layer:1,technique:'screen_printing',placement:'left_chest',width_in:6,height_in:6,color_count:2},
    {name:'Primary stitching',artwork_id:'crest',layer:2,technique:'flat_embroidery',placement:'left_chest',width_in:4,height_in:2},
    {name:'Secondary stitching',artwork_id:'crest',layer:3,technique:'flat_embroidery',placement:'left_chest',width_in:2,height_in:2},
  ],
};
const layeredReview=quotationReview(layeredTechPack,{quantity:16,gsm:400});
assert.deepEqual(layeredReview.missing,[]);
assert.equal(layeredReview.proposal.has_zipper,true);
assert.deepEqual(layeredReview.proposal.effects,[{name:'Sunfade',target:'garment'},{name:'Custom aged coating',target:'zipper'}]);
const layered=await processQuotationJob({_id:randomUUID(),answers:{quantity:16,gsm:400},reviewRequested:true,reviewConfirmed:true,analysis:layeredTechPack});
assert.equal(layered.status,'completed');
assert.deepEqual(layered.facts.decorations.map(d=>d.layer),[1,2,3]);
const breakdown=layered.quote.debug.requestedDebug;
const artwork=breakdown.find(line=>line.component==='Embellishments & Embroidery');
assert.deepEqual(artwork.details.map(line=>line.layer),[1,2,3]);
assert.ok(artwork.details.every(line=>line.unitCostPkr>0));
assert.equal(breakdown.find(line=>line.component==='Zipper').unitCostPkr,120);
assert.deepEqual(breakdown.filter(line=>line.component==='Garment effect').map(line=>line.unitCostPkr),[500,500]);
assert.equal(breakdown.find(line=>line.component==='Fuel and miscellaneous charges').unitCostPkr,150);
assert.equal(layered.quote.requestedOrder.costing.gsmSurchargeUsd,4);
const satinJob=await processQuotationJob({_id:randomUUID(),answers:{quantity:16,gsm:400},reviewRequested:true,reviewConfirmed:true,analysis:satinAnalysis});
assert.equal(satinJob.status,'completed');
assert.equal(satinJob.facts.gsm,400);
assert.ok(satinJob.assumptions.every(note=>!/gross margin/i.test(note)));
const sigExpiry=Math.floor(Date.now()/1000)+10;
assert.ok(validDownload('job',sigExpiry,signDownload('job',sigExpiry,'secret'),'secret'));
assert.ok(!validDownload('job',1,signDownload('job',1,'secret'),'secret'));

// Exercise HTTP contract using an isolated in-memory repository and the real PDF
// and quotation logic, with deterministic Gemini extraction fixtures.
const jobs=new Map(), keys=new Map();
let submits=0, analysisCalls=0;
const store={
  async submit({key,hash,bytes,mime,answers}){
    if(keys.has(key)){
      const job=jobs.get(keys.get(key));
      if(job.requestHash!==hash)throw Object.assign(new Error('conflicting input'),{status:409});
      return job;
    }
    submits++;
    const job={_id:randomUUID(),status:'queued',requestHash:hash,fileBytes:bytes,mimeType:mime,answers,expiresAt:new Date(Date.now()+86400000)};
    jobs.set(job._id,job);keys.set(key,job._id);return job;
  },
  async get(id){return jobs.get(id)||null;},
  async answer(id,answers){const job=jobs.get(id);if(!job)return null;job.answers={...job.answers,...answers};job.status='queued';return job;},
  async getPdf(id){return jobs.get(id)||null;}
};
const app=express();app.use(express.json());app.use('/v1/quotations',createQuotationJobRouter(store));
process.env.QUOTATION_API_KEY='test-quotation-key-32-characters-123456';
process.env.GEMINI_API_KEY='test-only';
const server=app.listen(0,'127.0.0.1');
await new Promise(resolve=>server.once('listening',resolve));
const base='http://127.0.0.1:'+server.address().port;
process.env.QUOTATION_PUBLIC_BASE_URL=base;
const auth={Authorization:'Bearer '+process.env.QUOTATION_API_KEY};
const submit=async (key,answers={})=>{
  const form=new FormData();form.append('file',new Blob([pdfBytes],{type:'application/pdf'}),'tech-pack.pdf');form.append('answers',JSON.stringify(answers));
  return fetch(base+'/v1/quotations',{method:'POST',headers:{...auth,'Idempotency-Key':key},body:form});
};
try{
  assert.equal((await fetch(base+'/v1/quotations/'+randomUUID())).status,401);
  let res=await submit('wa-msg-1');
  assert.equal(res.status,202,await res.clone().text());const first=await res.json();
  assert.equal(first.status,'queued');assert.equal(analysisCalls,0);
  const retry=await submit('wa-msg-1');assert.equal(retry.status,202);assert.equal((await retry.json()).job_id,first.job_id);assert.equal(submits,1);
  assert.equal((await submit('wa-msg-1',{quantity:51})).status,409);
  const job=jobs.get(first.job_id);Object.assign(job,await processQuotationJob(job,{analyze:async()=>{analysisCalls++;return incompleteAnalysis;}}));
  res=await fetch(base+'/v1/quotations/'+first.job_id,{headers:auth});
  let status=await res.json();assert.equal(status.status,'needs_input');assert.ok(status.questions.some(q=>q.field==='material'));
  res=await fetch(base+'/v1/quotations/'+first.job_id+'/answers',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({answers:allAnswers})});
  assert.equal(res.status,202,await res.clone().text());assert.equal((await res.json()).job_id,first.job_id);
  Object.assign(job,await processQuotationJob(job,{analyze:async()=>{throw new Error('analysis should be reused');}}));
  status=await (await fetch(base+'/v1/quotations/'+first.job_id,{headers:auth})).json();
  assert.equal(status.status,'completed');assert.equal(status.quote.costing.shippingUnitUsd,10);
  const downloaded=await fetch(status.pdf_download_url);assert.equal(downloaded.status,200);assert.equal(downloaded.headers.get('content-type'),'application/pdf');
  assert.ok((await PDFDocument.load(await downloaded.arrayBuffer())).getPageCount()>=1);
  const bad=new URL(status.pdf_download_url);bad.searchParams.set('signature','a'.repeat(64));assert.equal((await fetch(bad)).status,403);
  // A complete pack and confirmed destination needs no follow-up.
  res=await submit('wa-msg-2',{destination_country:'US'});assert.equal(res.status,202);
  const second=jobs.get((await res.json()).job_id);
  Object.assign(second,await processQuotationJob(second,{analyze:async()=>fixtureAnalysis}));
  assert.equal(second.status,'completed');
  // Save deterministic fixtures for local review only when requested.
  if(process.env.WRITE_QUOTATION_FIXTURES==='1'){
    const root=new URL('./fixtures/',import.meta.url);
    await mkdir(root,{recursive:true});
    await writeFile(new URL('complete-tech-pack.pdf',root),pdfBytes);
    const partialPack=await PDFDocument.create();
    const partialPage=partialPack.addPage();const partialFont=await partialPack.embedFont(StandardFonts.Helvetica);
    partialPage.drawText('SYNTHETIC TECH PACK - INCOMPLETE\nStyle: full-zip hoodie\nOther specifications: to be confirmed.',{x:35,y:740,size:12,font:partialFont,lineHeight:24});
    await writeFile(new URL('needs-input-tech-pack.pdf',root),await partialPack.save());
    await writeFile(new URL('example-completed-quotation.pdf',root),second.pdf);
    await writeFile(new URL('expected-outputs.json',root),JSON.stringify({complete:{status:'completed',shipping_unit_usd:10,manufacturer_margin_percent:30},incomplete:{status:'needs_input',missing_fields:evaluateReadiness(incompleteAnalysis,{}).missing}},null,2)+'\n');
  }
}finally{await new Promise(resolve=>server.close(resolve));}
console.log('Async quotation HTTP, validation, readiness, PDF and resume tests passed.');
