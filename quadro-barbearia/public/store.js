let stock=[],basketItems=new Map(),orderKey=crypto.randomUUID(),sending=false;
function changed(){
  orderKey=crypto.randomUUID();by('sendLink').hidden=true;by('bagMessage').textContent='';
  drawBag();
}
function drawBag(){
  const lines=[...basketItems].map(([id,qty])=>({item:stock.find(x=>x.id===id),qty}));
  by('bagLines').innerHTML=lines.map(({item,qty})=>'<p>'+html(item.name)+' × '+qty+' <button data-remove="'+html(item.id)+'">Retirar uma unidade</button></p>').join('')||'Seu carrinho está vazio.';
  by('bagTotal').textContent=currency(lines.reduce((n,{item,qty})=>n+item.price*qty,0)/100);
  by('viewCart').textContent='Carrinho ('+lines.reduce((n,l)=>n+l.qty,0)+')';
  by('sendOrder').hidden=!lines.length;
}
by('bagLines').onclick=e=>{const id=e.target.dataset.remove;if(!id||sending)return;const n=basketItems.get(id)-1;if(n)basketItems.set(id,n);else basketItems.delete(id);changed()};
by('viewCart').onclick=()=>{drawBag();by('bag').showModal()};
by('dismissBag').onclick=()=>by('bag').close();
by('sendOrder').oninput=()=>{if(!sending)changed()};
by('sendOrder').onsubmit=async e=>{
  e.preventDefault();if(sending)return;sending=true;
  try{
    const name=by('buyer').value.trim(),barber=by('recipient').value;
    const order=await request('order',{id:orderKey,name,phone:by('buyerPhone').value.replace(/\D/g,''),barber,items:[...basketItems].map(([id,qty])=>({id,qty}))});
    const message=['Olá, '+barber+'! Pedido '+order.id.slice(0,8),'Cliente: '+name,...order.items.map(l=>l.qty+' × '+l.name+' — '+currency(l.qty*l.unit/100)),by('bagTotal').textContent].join('\n');
    const link=by('sendLink');link.href='https://wa.me/'+order.whatsapp+'?text='+encodeURIComponent(message);link.hidden=false;link.focus();by('bagMessage').textContent='Pedido salvo. Toque abaixo para enviar.';
  }catch(err){by('bagMessage').textContent=err.message}finally{sending=false}
};
by('navToggle').onclick=()=>{const open=by('nav').classList.toggle('open');by('navToggle').setAttribute('aria-expanded',open)};
async function storefront(){
  const data=await request('store');stock=data.items;
  barber.replaceChildren(...data.barbers.map(n=>new Option(n)));
  const info=data.site;
  if(info.name){document.title=info.name;document.querySelector('.brand span').textContent=info.name}
  if(info.address){
    by('shopAddress').textContent=info.address;by('addressNote').hidden=true;
    document.querySelector('footer iframe').src='https://maps.google.com/maps?q='+encodeURIComponent(info.address)+'&output=embed';
    document.querySelector('a[href*="maps/search"]').href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(info.address);
  }
  if(info.instagram){by('instagramLink').href=info.instagram;by('instagramLink').hidden=false}
  if(info.review&&info.author){by('reviews').hidden=false;by('reviewList').innerHTML=(info.reviewPhoto?'<img width="64" alt="" src="'+html(info.reviewPhoto)+'">':'')+'<blockquote>'+html(info.review)+'</blockquote><p>'+html(info.author)+' · '+html(info.rating)+'/5</p>'}
  service.replaceChildren();
  for(const item of stock.filter(x=>x.kind!=='product'))service.add(new Option(item.name+' · '+currency(item.price/100),item.name));
  const picture=r=>r.image?'<img loading="lazy" src="'+html(r.image)+'" alt="'+html(r.name)+'">':'';
  function card(r){
    const action=r.kind==='product'?'<label>Quantidade<input type="number" min="1" max="'+Math.min(r.stock,99)+'" value="1"></label><button data-add-product="'+html(r.id)+'" '+(r.stock?'':'disabled')+'>'+(r.stock?'Adicionar ao carrinho':'Indisponível')+'</button>':'<button data-book="'+html(r.name)+'">Agendar este corte</button>';
    return '<article class="card"><div class="pic">'+picture(r)+'</div><h3>'+html(r.name)+'</h3><p class="cutdesc">'+html(r.description)+'</p><strong>'+currency(r.price/100)+'</strong>'+(r.kind!=='product'?' · '+r.minutes+' min':'')+'<div>'+action+'</div></article>';
  }
  by('cuts').innerHTML=stock.filter(r=>r.kind==='cut').map(card).join('');
  by('extras').innerHTML=stock.filter(r=>r.kind==='extra').map(r=>'<article class="extraService">'+picture(r)+'<h3>'+html(r.name)+'</h3><p>'+html(r.description)+'</p><b>'+currency(r.price/100)+'</b><button data-book="'+html(r.name)+'">Agendar serviço</button></article>').join('');

  by('goods').innerHTML=stock.filter(r=>r.kind==='product').map(card).join('');
  by('team').innerHTML=data.barbers.map((n,i)=>'<button data-barber="'+html(n)+'">'+(data.profiles[n]?.photo?'<img width="100" alt="" src="'+html(data.profiles[n].photo)+'"><br>':'')+html(n)+'<small>'+html(data.profiles[n]?.bio||'')+'</small><small>Ver horários</small></button>').join('');
  by('recipient').replaceChildren(...data.barbers.filter(n=>data.phones[n]).map(n=>new Option(n)));
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.book)openBooking(b.dataset.book);
    if(b.dataset.barber){barber.value=b.dataset.barber;openBooking()}
    if(b.dataset.addProduct&&!sending){
      const id=b.dataset.addProduct,item=stock.find(i=>i.id===id);
      const qty=Number(b.parentElement.querySelector('input').value)+(basketItems.get(id)||0);
      if(Number.isInteger(qty)&&qty>0&&qty<=Math.min(item.stock,99)){basketItems.set(id,qty);changed()}else{by('bagMessage').textContent='Selecione uma quantidade dentro do estoque.'}
      by('bag').showModal();
    }
  });drawBag();if(location.hash==='#agendar')openBooking();
}
storefront().catch(e=>{by('cuts').textContent=e.message});
if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('in-view');observer.unobserve(entry.target)}});
  for(const section of document.querySelectorAll('.content'))observer.observe(section);
}
