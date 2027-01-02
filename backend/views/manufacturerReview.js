const token = location.hash.slice(1);
const status = document.querySelector('#status');
const error = document.querySelector('#error');
const original = document.querySelector('#original');
const form = document.querySelector('#review-form');
const approve = form.querySelector('button');
const endpoint = './manufacturer-access';
const usd = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD'});

async function request(path='', options={}) {
  const response = await fetch(endpoint+path,{
    ...options, redirect:'error', cache:'no-store',
    headers:{...options.headers,Authorization:'Bearer '+token},
  });
  if (!response.ok) {
    const details = await response.json().catch(()=>null);
    throw new Error(details?.message || 'Could not load the quotation.');
  }
  return response;
}

function listDetails(selector, pairs) {
  const list = document.querySelector(selector);
  for (const [label,value] of pairs) {
    const item = document.createElement('div');
    const name = document.createElement('dt');
    const description = document.createElement('dd');
    name.textContent=label;
    description.textContent=value ?? 'To be confirmed';
    item.append(name,description);
    list.append(item);
  }
}

function showApproval() {
  for (const field of form.elements) field.disabled=true;
  approve.hidden=true;
  status.textContent='The manufacturer quotation has been approved and saved in Sayrab.';
}

async function openQuote() {
  if (!token) throw new Error('Open the full review link shared with you.');
  const quote = await (await request()).json();
  document.querySelector('#title').textContent=quote.project;
  listDetails('#specifications',[
    ['Reference',quote.id],['Garment',quote.garment],['Quantity',quote.quantity],
    ['Fabric',quote.fabric],['Fabric weight',quote.gsm ? quote.gsm+' GSM' : null],
    ['Size range',quote.sizes?.join(', ')],['Ship to',quote.destination],
    ...(quote.hasZipper ? [['Closure','Zipper']] : []),
    ...(quote.effects?.length ? [['Finishes',quote.effects.map(effect=>effect.name+(effect.target==='zipper'?' (zipper)':'')).join(', ')]] : []),
  ]);
  listDetails('#estimate',[
    ['Production per garment',quote.production == null ? null : usd.format(quote.production)],
    ['Shipping per garment',quote.shipping == null ? null : usd.format(quote.shipping)],
    ['Estimated landed price per garment',quote.estimate == null ? null : usd.format(quote.estimate)],
    ['Estimated order total',quote.estimate == null ? null : usd.format(quote.estimate*quote.quantity)],
  ]);
  const details = Array.isArray(quote.decorations) ? quote.decorations : [];
  const decorations = document.querySelector('#decorations');
  for (const item of details) {
    const row = document.createElement('li');
    row.textContent=[item.name,item.placement?.replaceAll('_',' '),item.technique?.replaceAll('_',' '),
      item.width_in && item.height_in ? item.width_in+' × '+item.height_in+' in' : '',
      item.color_count ? item.color_count+' ink colors' : '',item.layer>1 ? 'Layer '+item.layer : ''].filter(Boolean).join(' · ');
    decorations.append(row);
  }
  if (!details.length) decorations.textContent='No decorations included in the estimate.';
  form.elements.fabric.value=quote.proposal.fabric ?? quote.fabric ?? '';
  form.elements.gsm.value=quote.proposal.gsm ?? quote.gsm ?? '';
  form.elements.price.value=quote.proposal.price ?? quote.estimate ?? '';
  form.elements.leadDays.value=quote.proposal.leadDays ?? '';
  form.elements.notes.value=quote.proposal.notes ?? '';
  status.textContent='';
  if (!quote.editable) showApproval();
  document.querySelector('#quote').hidden=false;
}

original.addEventListener('click',async()=>{
  original.disabled=true;
  error.textContent='';
  try {
    const response=await request('/tech-pack');
    const name=response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] || 'original-tech-pack';
    const url=URL.createObjectURL(await response.blob());
    const link=document.createElement('a');
    link.href=url;
    link.download=name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  } catch (err) { error.textContent=err.message; }
  finally { original.disabled=false; }
});

form.addEventListener('submit',async event=>{
  event.preventDefault();
  if (approve.disabled) return;
  approve.disabled=true;
  error.textContent='';
  const values=new FormData(form);
  try {
    await request('/approve',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({fabric:values.get('fabric'),gsm:Number(values.get('gsm')),price:Number(values.get('price')),
        leadDays:Number(values.get('leadDays')),notes:values.get('notes')}),
    });
    showApproval();
  } catch (err) {
    error.textContent=err.message;
    approve.disabled=false;
  }
});

openQuote().catch(err=>{status.textContent='';error.textContent=err.message;});
