const el=id=>document.getElementById(id);
const cash=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const catalog=new Map([...cuts,...extras,...products].map(([name,p])=>[name,p*100]));
const escapeText=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state={bookings:[],sales:[]},cart=new Map(),linked=null,saleId=crypto.randomUUID(),saving=false,serial=0;
el('day').value=shopDay();
for(const p of profissionais)el('who').add(new Option(p));
let orderId=null, orderPrices=new Map(),discounts=new Map();
const unitPrice=n=>(orderPrices.get(n)??catalog.get(n))-(discounts.get(n)||0);
function notice(s){el('notice').textContent=s}
function tab(id){for(const b of document.querySelectorAll('[data-tab]')){const active=b.dataset.tab===id;el(b.dataset.tab).hidden=!active;b.setAttribute('aria-pressed',String(active))}}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>tab(b.dataset.tab);
function agenda(){
  const rows=agendaSource().filter(b=>!el('who').value||b.barber===el('who').value);
  el('list').innerHTML=rows.map(b=>{const status=b.receipt?'Pago':b.status;return '<article class="entry"><time>'+shortDate(b.day)+'<br>'+escapeText(b.hour)+'</time><div class="detail"><strong>'+escapeText(b.name)+'</strong><small>'+escapeText(b.service)+' · '+escapeText(b.barber)+' · '+escapeText(b.phone||'')+'</small></div><b>'+escapeText(status)+'</b>'+(status==='Bloqueado'?'<button data-action="cancel" data-id="'+b.id+'">Liberar</button>':'')+(status==='Agendado'?((activeUser.role!=='barbeiro')?'<button data-action="move" data-id="'+b.id+'">Remarcar</button>':'')+'<button data-action="start" data-id="'+b.id+'">Iniciar</button><button data-action="cancel" data-id="'+b.id+'">Cancelar</button>':'')+(['Em atendimento','Agendado'].includes(status)?'<button data-action="charge" data-id="'+b.id+'">Abrir comanda</button>':'')+'</article>'}).join('')||'<p class="empty">Nenhum agendamento para esta seleção.</p>';
}
const productNames=new Set(products.map(p=>p[0]));
const shortDate=d=>d.slice(8)+'/'+d.slice(5,7);
const agendaSource=()=>el('scope').value==='next'?(state.upcoming||[]):state.bookings;
let range=null;
function selectMonth(value){range=null;el('rangeFrom').value='';el('rangeTo').value='';el('month').value=value;el('reportMonth').value=value}
selectMonth(shopDay().slice(0,7));
for(const id of ['month','reportMonth'])el(id).onchange=()=>{selectMonth(el(id).value||shopDay().slice(0,7));refresh()};
el('scope').onchange=()=>{el('dayLabel').hidden=el('scope').value==='next';agenda()};
el('kind').onchange=menu;
el('seeAgenda').onclick=()=>{el('scope').value='next';el('scope').onchange();tab('agendaView')};
function grouped(rows,key){
  const groups=new Map();
  for(const row of rows){const name=key(row);groups.set(name,(groups.get(name)||0)+row.total)}
  return [...groups].sort((a,b)=>b[1]-a[1]);
}
function lines(pairs,empty){return pairs.map(([label,value])=>'<div class="reportline"><span>'+escapeText(label)+'</span><b>'+escapeText(value)+'</b></div>').join('')||'<p class="empty">'+empty+'</p>'}
function render(){
  const {sales,activity,month,upcoming}=state;
  const total=sales.reduce((sum,s)=>sum+s.total,0);
  el('count').textContent=activity.filter(a=>a.status!=='Cancelado').reduce((sum,a)=>sum+a.quantity,0);
  el('salesCount').textContent=sales.length;el('revenue').textContent=cash(total);el('avg').textContent=cash(sales.length?Math.round(total/sales.length):0);
  const from=range?.[0]||month+'-01', to=range?.[1]||new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).toISOString().slice(0,10);
  const days=Math.round((Date.parse(to)-Date.parse(from))/86400000)+1;
  const daily=Array(days).fill(0);
  const items=new Map();
  for(const sale of sales){
    daily[Math.round((Date.parse(sale.day)-Date.parse(from))/86400000)]+=sale.total;
    for(const item of JSON.parse(sale.items)){
      const line=items.get(item.name)||{qty:0,total:0};line.qty+=item.qty;line.total+=item.qty*item.unit;items.set(item.name,line);
    }
  }
  let goods=0;
  for(const sale of sales)for(const l of JSON.parse(sale.items))if(l.kind==='product'||(!l.kind&&products.some(p=>p[0]===l.name)))goods+=l.unit*l.qty;
  el('productTotal').textContent=cash(goods);el('serviceTotal').textContent=cash(total-goods);
  const peak=Math.max(1,...daily);
  el('chart').innerHTML=sales.length?'<div class="bars">'+daily.map((v,i)=>'<i title="Dia '+(i+1)+' · '+cash(v)+'" style="height:'+100*v/peak+'%"></i>').join('')+'</div><div class="axis"><span>'+shortDate(from)+'</span><span>Pico diário '+cash(peak)+'</span><span>'+shortDate(to)+'</span></div>':'<p class="empty">Ainda não há vendas registradas neste mês.</p>';
  el('upcoming').innerHTML=lines(upcoming.slice(0,5).map(b=>[shortDate(b.day)+' · '+b.hour+' · '+b.name,b.service+' / '+b.barber]),'Nenhum atendimento em aberto a partir de hoje.');
  el('methods').innerHTML=lines(grouped(sales,s=>s.method).map(([k,v])=>[k,cash(v)]),'Sem recebimentos.');
  el('workers').innerHTML=lines(grouped(sales,s=>s.barber||'Balcão avulso').map(([k,v])=>[k,cash(v)]),'Sem vendas.');
  el('ranking').innerHTML=lines([...items].sort((a,b)=>b[1].total-a[1].total).map(([n,v])=>[n+' · '+v.qty+' un.',cash(v.total)]),'Nenhum item vendido.');
  el('summary').textContent=sales.length+' venda(s) · Total recebido '+cash(total)+' · Ticket médio '+el('avg').textContent;
  el('csv').disabled=!sales.length;agenda();
  el('ledger').innerHTML=sales.map(s=>'<details><summary>'+shortDate(s.day)+' · '+new Date(s.stamp).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'})+' · '+escapeText(s.method)+' · '+cash(s.total)+'</summary>'+JSON.parse(s.items).map(i=>'<div class="item"><span>'+i.qty+' × '+escapeText(i.name)+'</span>'+cash(i.qty*i.unit)+'</div>').join('')+(activeUser.role==='admin'?'<button data-refund="'+html(s.id)+'">Estornar venda</button>':'')+'</details>').join('')||'<p class="empty">Nenhuma venda no período.</p>';
}
el('csv').onclick=()=>{
  const rows=[['Venda','Data','Profissional / origem','Pagamento','Item','Quantidade','Unitário (R$)','Subtotal (R$)']];
  const amount=n=>(n/100).toFixed(2).replace('.',',');
  for(const s of state.sales)for(const i of JSON.parse(s.items))rows.push([s.id,s.day,s.barber||'Balcão avulso',s.method,i.name,i.qty,amount(i.unit),amount(i.qty*i.unit)]);
  const text=rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(';')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='quadro-vendas-'+state.month+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
async function refresh(quiet=false){
  const seq=++serial,month=el('month').value,day=el('day').value||shopDay();
  if(!quiet){notice('Atualizando dados…');el('csv').disabled=true}
  try{
    const [report,schedule]=await Promise.all([request('overview?month='+encodeURIComponent(month)+(range?'&start='+range[0]+'&end='+range[1]:'')),request('desk?day='+encodeURIComponent(day))]);
    if(seq!==serial)return;state={...report,bookings:schedule.bookings};render();
    if(!quiet||el('notice').dataset.failed==='yes')notice('');el('notice').dataset.failed='';await loadOrders();
  }catch(e){if(seq===serial){el('csv').disabled=true;el('notice').dataset.failed='yes';notice('Dados não atualizados. '+e.message)}}
}

el('reload').onclick=()=>refresh();el('day').onchange=()=>refresh();el('who').onchange=agenda;
el('list').onclick=async e=>{const b=agendaSource().find(x=>x.id===e.target.dataset.id);if(!b)return;const act=e.target.dataset.action;
  if(act==='move'){const day=prompt('Nova data (AAAA-MM-DD)',b.day);if(!day)return;const hour=prompt('Novo horário (HH:MM)',b.hour);if(!hour)return;try{await request('reschedule',{id:b.id,day,hour,barber:b.barber});await refresh()}catch(err){notice(err.message)}return}
  if(act==='charge'){if(cart.size&&!confirm('Substituir a comanda aberta?'))return;orderId=null;orderPrices.clear();discounts.clear();if(b.unit!=null)orderPrices.set(b.service,b.unit);cart=new Map([[b.service,1]]);linked=b;saleId=crypto.randomUUID();basket();tab('pos');notice('');return}
  if(act==='cancel'&&!confirm('Cancelar o horário de '+b.name+'?'))return;
  try{await request('status',{id:b.id,status:act==='start'?'Em atendimento':'Cancelado'});await refresh()}catch(err){await refresh();notice(err.message)}
};
function menu(){const q=el('search').value.toLocaleLowerCase('pt-BR');el('menu').innerHTML=[...catalog].filter(([n])=>n.toLocaleLowerCase('pt-BR').includes(q)&&(el('kind').value==='Todos'||(el('kind').value==='Produtos')===productNames.has(n))).map(([n,p])=>'<div class="item"><span>'+html(n)+'</span><b>'+cash(p)+'</b><button aria-label="Adicionar '+html(n)+'" data-add="'+html(n)+'">+</button></div>').join('')||'<p>Nenhum item encontrado.</p>'}
function basket(){el('source').textContent=orderId?'Pedido '+orderId.slice(0,8):linked?'Atendimento de '+linked.name+' · '+linked.barber:'Venda avulsa no balcão';
  el('basket').innerHTML=[...cart].map(([n,q])=>'<div class="item"><span>'+html(n)+'<br><small>'+cash(q*unitPrice(n))+'</small></span><button data-discount="'+html(n)+'">Desconto</button><button aria-label="Diminuir '+html(n)+'" data-minus="'+html(n)+'" '+(linked?.service===n&&q===1?'disabled':'')+'>−</button>'+q+'<button aria-label="Adicionar '+html(n)+'" data-add="'+html(n)+'">+</button></div>').join('')||'<p class="empty">Adicione um serviço ou produto.</p>';
  el('total').textContent=cash([...cart].reduce((sum,[n,q])=>sum+q*unitPrice(n),0));el('finish').disabled=!cart.size||saving;
}
function change(e){if(saving)return;
  const d=e.target.dataset.discount;
  if(d){const value=prompt('Desconto em reais por unidade',((discounts.get(d)||0)/100).toFixed(2));if(value===null)return;const cents=Math.round(Number(value.replace(',','.'))*100);if(!Number.isFinite(cents)||cents<0||cents>(orderPrices.get(d)??catalog.get(d)))return notice('Desconto inválido.');discounts.set(d,cents);basket();if(orderId)saveDraft();return}
const n=e.target.dataset.add||e.target.dataset.minus;if(!catalog.has(n)&&!orderPrices.has(n))return;const q=(cart.get(n)||0)+(e.target.dataset.add?1:-1);if(q>99||q<0||(!q&&linked?.service===n))return;if(q)cart.set(n,q);else cart.delete(n);basket();if(orderId)saveDraft()}
el('menu').onclick=change;el('basket').onclick=change;el('search').oninput=menu;
function clearCart(){discounts.clear();orderId=null;orderPrices.clear();linked=null;cart.clear();saleId=crypto.randomUUID();basket()}
el('reset').onclick=()=>{if(!saving&&cart.size&&confirm('Limpar esta comanda?'))clearCart()};
el('finish').onclick=async()=>{if(saving||!cart.size)return;saving=true;basket();try{
await draftQueue;await request('sale',{id:saleId,order:orderId,booking:linked?.id||null,method:el('pay').value,items:[...cart].map(([name,qty])=>({name,qty,discount:discounts.get(name)||0}))});clearCart();el('day').value=shopDay();selectMonth(shopDay().slice(0,7));await refresh();tab('history');notice('Venda registrada no caixa.');}catch(e){notice(e.message)}finally{saving=false;basket()}};
tab('overview');menu();basket();refresh();setInterval(()=>{if(!document.hidden&&!saving)refresh(true)},30000);

el('applyRange').onclick=()=>{const a=el('rangeFrom').value,b=el('rangeTo').value;if(!a||!b||a>b||Date.parse(b)-Date.parse(a)>365*86400000)return notice('Selecione até um ano, com início e fim.');range=[a,b];refresh()};
el('todayRange').onclick=()=>{el('rangeFrom').value=el('rangeTo').value=shopDay();el('applyRange').click()};
