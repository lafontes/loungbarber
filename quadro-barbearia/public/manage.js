const get=id=>document.getElementById(id);
let records=[],activeUser,orderRows=[];
const report=e=>get('notice').textContent=e.message||String(e);
async function loadOrders(){
  orderRows=await request('orders');
  get('orderList').innerHTML=orderRows.map(o=>'<article class="entry"><div class="detail"><strong>'+html(o.name)+' · '+html(o.id.slice(0,8))+'</strong><small>'+html(o.barber)+' · '+html(o.phone)+' · '+html(o.status)+'</small></div><b>'+cash(JSON.parse(o.items).reduce((v,l)=>v+l.qty*l.unit,0))+'</b><button data-open="'+html(o.id)+'">Abrir no PDV</button><button data-cancel="'+html(o.id)+'">Cancelar</button></article>').join('')||'<p>Nenhum carrinho pendente.</p>';
}
get('orderList').onclick=async e=>{
  const id=e.target.dataset.open||e.target.dataset.cancel,o=orderRows.find(x=>x.id===id);if(!o)return;
  try{
    if(e.target.dataset.cancel){if(!confirm('Cancelar este pedido?'))return;await request('orders',{id,action:'cancel'});await loadOrders();return}
    if(cart.size&&orderId!==id&&!confirm('Substituir a comanda aberta?'))return;
    await request('orders',{id,action:'open'});if(orderId!==id){clearCart();orderId=id;saleId=crypto.randomUUID();for(const l of JSON.parse(o.items))orderPrices.set(l.name,l.unit);for(const l of JSON.parse(o.draft||o.items)){cart.set(l.name,l.qty);discounts.set(l.name,l.discount||0)}}basket();tab('pos');await loadOrders();
  }catch(err){report(err)}
};
async function syncCatalog(){
  records=activeUser.role==='admin'?await request('catalog'):(await request('store')).items;
  catalog.clear();productNames.clear();
  for(const r of records){if(r.published)catalog.set(r.name,r.price);if(r.kind==='product')productNames.add(r.name)}
  const select=get('itemSelect'),old=select.value;
  select.replaceChildren(new Option('Cadastrar novo item',''),...records.map(r=>new Option(r.name,r.id)));
  if(records.some(r=>r.id===old))select.value=old;select.onchange();menu();renderStock();
}
get('itemSelect').onchange=()=>{
  const r=records.find(x=>x.id===get('itemSelect').value),f=get('editCatalog');
  f.reset();const preview=get('catalogPreview');preview.hidden=!r?.image;if(r?.image)preview.src=r.image;else preview.removeAttribute('src');
  for(const key of ['kind','name','description','stock','minutes'])if(r)f.elements[key].value=r[key];
  f.elements.price.value=r?(r.price/100).toFixed(2):'';f.elements.published.checked=r?!!r.published:true;
};
async function photograph(file,limit=850){
  const bmp=await createImageBitmap(file),ratio=Math.min(1,limit/bmp.width,limit/bmp.height);
  const canvas=document.createElement('canvas');canvas.width=Math.round(bmp.width*ratio);canvas.height=Math.round(bmp.height*ratio);
  canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height);bmp.close();return canvas.toDataURL('image/jpeg',.72);
}
get('editCatalog').onsubmit=async e=>{
  e.preventDefault();const f=e.target,row=Object.fromEntries(new FormData(f)),r=records.find(x=>x.id===get('itemSelect').value);
  try{
    const file=get('itemPhoto').files[0];
    f.querySelector('button').disabled=true;
    await request('catalog',{...row,id:r?.id||crypto.randomUUID(),price:Math.round(Number(row.price)*100),stock:Number(row.stock),previousStock:r?.stock??0,minutes:Number(row.minutes),published:f.elements.published.checked,image:file?await photograph(file):r?.image||''});
    await syncCatalog();report('Item salvo. A vitrine já usa os novos dados.');
  }catch(err){report(err)}finally{f.querySelector('button').disabled=false}
};
for(const [id,path] of [['phoneForm','settings'],['staffForm','staff']])get(id).onsubmit=async e=>{e.preventDefault();try{await request(path,Object.fromEntries(new FormData(e.target)));e.target.reset();report('Configuração salva.')}catch(err){report(err)}};
for(const s of document.querySelectorAll('.workerOptions'))s.replaceChildren(...profissionais.map(n=>new Option(n)));
get('loginForm').onsubmit=async e=>{e.preventDefault();try{await request('login',Object.fromEntries(new FormData(e.target)));location.reload()}catch(err){get('loginMessage').textContent=err.message}};
get('signout').onclick=async()=>{await request('logout',{});location.reload()};
async function startDesk(){
  activeUser=await request('me');
  if(!activeUser.role){get('loginBox').hidden=false;return}
  document.querySelector('.sidebar').hidden=false;document.querySelector('main').hidden=false;
  get('signout').hidden=!!activeUser.owner;
  for(const el of document.querySelectorAll('[data-admin]'))el.hidden=activeUser.role!=='admin';
  for(const node of document.querySelectorAll('[data-office]'))node.hidden=activeUser.role==='barbeiro';
  const store=await request('store');profissionais.splice(0,profissionais.length,...store.barbers);
  for(const select of document.querySelectorAll('.workerOptions'))select.replaceChildren(...profissionais.map(n=>new Option(n)));
  for(const [k,v] of Object.entries(store.site))if(get('siteForm').elements[k])get('siteForm').elements[k].value=v;
  const s=document.createElement('script');s.src='/desk.js';s.onload=()=>syncCatalog().catch(report);document.body.append(s);
}
startDesk().catch(err=>{get('loginBox').hidden=false;get('loginMessage').textContent=err.message});
let clientRows=[];
function listClients(){
  const term=get('clientFilter').value.toLowerCase();
  get('clientList').innerHTML=clientRows.filter(c=>(c.name+c.phone).toLowerCase().includes(term)).map(c=>'<div class="item"><strong>'+html(c.name)+'</strong><span>'+html(c.phone)+'</span></div>').join('')||'<p>Nenhum cliente encontrado.</p>';
}
get('clientFilter').oninput=listClients;
async function loadCash(){
  const r=await request('cash');get('cashBalance').textContent=r.session?
    'Troco inicial '+cash(r.session.opening)+' · Dinheiro recebido '+cash(r.cash)+' · Retiradas '+cash(r.withdrawals)+' · Esperado '+cash(r.session.opening+r.cash-r.withdrawals)+(r.session.closed?' · Fechado. Contado '+cash(r.session.counted):' · Aberto'):'Caixa ainda não aberto.';
}
document.addEventListener('click',async e=>{
  try{
    if(e.target.dataset.tab==='cashView')await loadCash();
    if(e.target.dataset.tab==='clientsView'){clientRows=await request('clients');listClients()}
    if(e.target.dataset.refund){const reason=prompt('Motivo do estorno');if(reason){await request('refund',{id:e.target.dataset.refund,reason,restock:confirm('Os produtos foram devolvidos ao estoque?')});await refresh()}}
  }catch(err){report(err)}
});
for(const [id,path] of [['siteForm','site'],['rosterForm','roster'],['clientForm','clients'],['cashForm','cash']])get(id).onsubmit=async e=>{
  e.preventDefault();const payload=Object.fromEntries(new FormData(e.target));
  if(path==='cash'){if(payload.action==='close'&&!confirm('Fechar o caixa de hoje com este valor?'))return;payload.amount=Math.round(Number(payload.amount)*100);payload.id=crypto.randomUUID()}
  try{if(path==='roster'&&get('workerPhoto').files[0])payload.photo=await photograph(get('workerPhoto').files[0]);await request(path,payload);report('Dados salvos.');if(path==='roster')location.reload();if(path==='clients'){clientRows=await request('clients');listClients()}if(path==='cash')await loadCash()}catch(err){report(err)}
};
let draftQueue=Promise.resolve();
function saveDraft(){
  const payload={id:orderId,items:[...cart].map(([name,qty])=>({name,qty,discount:discounts.get(name)||0}))};
  draftQueue=draftQueue.catch(()=>{}).then(()=>request('draft',payload));draftQueue.catch(report);
}
get('deleteItem').onclick=async()=>{const id=get('itemSelect').value;if(id&&confirm('Excluir da vitrine e preservar o histórico?'))try{await request('catalog',{id,remove:true});await syncCatalog();report('Item retirado do catálogo.')}catch(err){report(err)}};
get('backup').onclick=async()=>{try{const data=await request('backup');const u=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='quadro-operacao-'+shopDay()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)}catch(err){report(err)}};
get('blockForm').onsubmit=async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(e.target));p.minutes=Number(p.minutes);try{await request('block',p);await refresh();report('Horário bloqueado.')}catch(err){report(err)}};
