import assert from 'node:assert/strict';
import { calculateSingleQuote, estimateShipping, generateQuotation } from '../services/pricingEngine.js';
import { generateGeminiMarketQuotation } from '../services/geminiTechPackService.js';
const spec = {garment: {type:'zip_up', style:'320 GSM cotton zip-up'}, fabric:{name:'cotton',gsm:320}, decorations:[]};
const shipping = estimateShipping(spec);
assert.equal(shipping.weightKg, 1);
assert.equal(shipping.unitUsd, 10);
assert.equal(estimateShipping({...spec, fabric:{gsm:400}}).unitUsd,12.5);
assert.equal(estimateShipping({...spec, packedWeightKg:1.25}).unitUsd,12.5);
for (const qty of [1, 3, 4, 30, 100]) {
  const q=calculateSingleQuote(spec,qty);
  assert.equal(q.costing.shippingUnitUsd,10);
  assert.equal(q.costing.shippingPkr,2800*qty);
  assert.equal(q.costing.marginPercent,30);
  assert.equal(q.unitPricePkr, Math.round(Math.round(q.costing.factoryCostPkr/qty)/0.7)+2800);
  assert.ok(Math.abs(q.unitPriceUsd-q.costing.fobUnitUsd-q.costing.shippingUnitUsd)<0.011);
}
const dual = generateQuotation(spec,100);
assert.equal(dual.sample.costing.shippingUnitUsd,10);
assert.equal(dual.requestedOrder.costing.shippingUnitUsd,10);
const originalKey=process.env.GEMINI_API_KEY;
const originalFetch=globalThis.fetch;
try {
  delete process.env.GEMINI_API_KEY;
  const fallback = await generateGeminiMarketQuotation({techPackInfo:{garmentType:'zipup',fabric:{gsm:320}},quantity:100});
  assert.equal(fallback.quotation.pricing.shippingUsd,10);
  assert.equal(fallback.quotation.pricing.grossMarginPercent,30);
  process.env.GEMINI_API_KEY='test-only';
  globalThis.fetch=async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({pricing:{manufacturingCostUsd:21,shippingUsd:1.79}})}]}}]})});
  const ai=await generateGeminiMarketQuotation({techPackInfo:{garmentType:'zip_up',fabric:{gsm:320}},quantity:100});
  assert.equal(ai.provider,'gemini');
  assert.equal(ai.quotation.pricing.fobPriceUsd,30);
  assert.equal(ai.quotation.pricing.shippingUsd,10);
  assert.equal(ai.quotation.pricing.landedUnitTotalUsd,40);
  assert.equal(ai.quotation.pricing.orderTotalUsd,4000);
} finally {
  globalThis.fetch=originalFetch;
  if(originalKey===undefined)delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY=originalKey;
}
console.log('Quotation shipping and margin checks passed');
