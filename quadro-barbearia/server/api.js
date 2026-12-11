const OWNER_HASH="6af50773b93abe3ce4ee77794d90bf17363a94b04b49d115cfbfb48820d65eab";
const money=new Map([...cuts,...extras,...products].map(([n,p])=>[n,p*100]));
const services=new Set([...cuts,...extras].map(x=>x[0]));
const fail=(msg,status=400)=>{throw Object.assign(new Error(msg),{status})};
const response=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const timeNow=()=>new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}).format(new Date());
const validDay=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
function validSlot(day,hour){
  return validDay(day)&&day>=today()&&Date.parse(day)-Date.parse(today())<30*86400000&&new Date(day).getUTCDay()>=2&&/^(09|1[0-8]):(00|15|30|45)$/.test(hour)&&(day!==today()||hour>timeNow());
}
async function admin(req){
  const email=req.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  if(!email)return false;
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email)));
  return [...digest].map(n=>n.toString(16).padStart(2,'0')).join('')===OWNER_HASH;
}
async function api(req,env,url){
  const sql=(q,...v)=>env.DB.prepare(q).bind(...v);
  const path=url.pathname,method=req.method;
  if(method==='POST'&&req.headers.get('origin')!==url.origin)fail('Origem inválida.',403);
  if(!['GET','POST'].includes(method))fail('Método indisponível.',405);
  if(!['/api/slots','/api/book','/api/desk','/api/status','/api/sale','/api/overview'].includes(path)){
    const result=await operations(req,env,url,sql);if(result)return result;fail('Recurso indisponível.',404);
  }
  if(path==='/api/slots'&&method==='GET'){
    const b=url.searchParams.get('barber');
    if(!(await roster(sql)).includes(b))fail('Selecione um profissional.');
    return response((await sql("SELECT day,hour,minutes FROM bookings WHERE barber=? AND day>=? AND status!='Cancelado'",b,today()).all()).results);
  }
  if(path==='/api/book'&&method==='POST'){
    const {name,service,barber,day,hour,phone}=await req.json();
    const item=(await inventory(sql)).find(r=>r.name===service&&r.kind!=='product'&&r.published);
    if(typeof name!=='string'||name.trim().length<2||name.length>70||!item||!/^\d{10,13}$/.test(phone)||!(await roster(sql)).includes(barber)||!validSlot(day,hour)||clock(hour)+item.minutes>1140)fail('Confira o nome, o serviço e o horário.');
    const id=crypto.randomUUID();
    let r;try{
      [r]=await env.DB.batch([sql('INSERT INTO bookings(id,name,service,barber,day,hour,phone,minutes,unit) VALUES(?,?,?,?,?,?,?,?,?)',id,name.trim(),service,barber,day,hour,phone,item.minutes,item.price),sql('INSERT INTO customers VALUES(?,?) ON CONFLICT(phone) DO UPDATE SET name=excluded.name',phone,name.trim())]);
    }catch(err){if(!/overlap|UNIQUE/i.test(err.message))throw err;fail('Horário ocupado. Escolha outro.',409)}
    if(!r.meta.changes)fail('Horário ocupado. Escolha outro.',409);
    return response({id},201);
  }
  const user=await identity(req,sql);must(user,['admin','recepcao','barbeiro']);
  const limited=user.role==='barbeiro';
  const bfilter=limited?' AND b.barber=?':'', bargs=limited?[user.barber]:[];
  if(path==='/api/desk'&&method==='GET'){
    const day=url.searchParams.get('day')||today();if(!validDay(day))fail('Data inválida.');
    const bookings=(await sql("SELECT b.*,s.id AS receipt FROM bookings b LEFT JOIN sales s ON s.booking=b.id WHERE b.day=?"+bfilter+" ORDER BY hour,barber",day,...bargs).all()).results;
    const sales=limited?[]:(await sql('SELECT * FROM sales WHERE day=? ORDER BY stamp DESC',day).all()).results;
    return response({bookings,sales});
  }
  if(path==='/api/overview'&&method==='GET'){
    const month=url.searchParams.get('month')||today().slice(0,7);
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))fail('Mês inválido.');
    const start=url.searchParams.get('start')||month+'-01',to=url.searchParams.get('end'),end=to&&validDay(to)?new Date(Date.parse(to)+86400000).toISOString().slice(0,10):month+'-32';
    if(!validDay(start)||(to&&!validDay(to))||start>=end)fail('Período inválido.');
    const [sales,activity,upcoming]=await env.DB.batch([
      sql('SELECT s.*,COALESCE(b.barber,o.barber) AS barber FROM sales s LEFT JOIN bookings b ON b.id=s.booking LEFT JOIN orders o ON o.id=s.order_id WHERE NOT EXISTS(SELECT 1 FROM refunds WHERE sale=s.id) AND s.day>=? AND s.day<? '+(limited?'AND COALESCE(b.barber,o.barber)=? ':'')+'ORDER BY s.stamp DESC',start,end,...bargs),
      sql('SELECT b.status,COUNT(*) AS quantity FROM bookings b WHERE day>=? AND day<? '+bfilter+' GROUP BY status',start,end,...bargs),
      sql("SELECT b.*,NULL AS receipt FROM bookings b WHERE day>=? AND status NOT IN ('Cancelado','Bloqueado') AND NOT EXISTS(SELECT 1 FROM sales s WHERE s.booking=b.id) "+bfilter+" ORDER BY day,hour,barber",today(),...bargs)
    ]);
    return response({month,sales:sales.results,activity:activity.results,upcoming:upcoming.results});
  }
  if(path==='/api/status'&&method==='POST'){
    const {id,status}=await req.json();if(!['Em atendimento','Cancelado'].includes(status))fail('Status inválido.');
    const r=await sql("UPDATE bookings SET status=? WHERE id=? AND status IN ('Agendado','Bloqueado') AND NOT EXISTS(SELECT 1 FROM sales WHERE booking=bookings.id)"+(limited?" AND barber=?":""),status,id,...bargs).run();
    if(!r.meta.changes)fail('O atendimento foi atualizado. Recarregue a agenda.',409);
    return response({ok:true});
  }
  if(path==='/api/sale'&&method==='POST'){
    const {id,booking=null,order=null,method:pay,items}=await req.json();
    if(!validId(id)||!['Pix','Dinheiro','Cartão','Crédito','Débito'].includes(pay)||!Array.isArray(items)||!items.length||items.length>80||booking&&order)fail('Confira os itens e o pagamento.');
    const previous=await sql('SELECT id FROM sales WHERE id=?',id).first();
    if(previous)return response(previous);
    const ticket=order&&await sql("SELECT * FROM orders WHERE id=? AND status='Em atendimento'",order).first();
    const visit=booking&&await sql("SELECT * FROM bookings WHERE id=? AND status!='Cancelado'",booking).first();
    if((order&&!ticket)||(booking&&!visit)||(limited&&(ticket||visit)?.barber!==user.barber))fail('Comanda indisponível.',409);
    const original=ticket?JSON.parse(ticket.items):[];
    const catalog=await inventory(sql),seen=new Set();
    const lines=items.map(x=>{
      let saved=original.find(r=>r.name===x.name);
      if(!saved&&visit?.service===x.name&&visit.unit!=null)saved={name:visit.service,unit:visit.unit};

      const r=catalog.find(r=>saved?.id?r.id===saved.id:r.name===x.name)||(saved&&visit?{id:'booking-'+visit.id,name:x.name,kind:'cut'}:null);
      if(!r||(!saved&&!r.published)||seen.has(r.id)||!Number.isInteger(x.qty)||x.qty<1||x.qty>99)fail('Confira o catálogo e as quantidades.');
      const base=saved?saved.unit:r.price,discount=x.discount??0;
      if(!Number.isInteger(discount)||discount<0||discount>base)fail('Confira o desconto por unidade.');
      seen.add(r.id);return {id:r.id,name:saved?.name||r.name,kind:r.kind,qty:x.qty,base,discount,unit:base-discount};
    });
    if(visit&&!lines.some(l=>l.name===visit.service))fail('Inclua o serviço agendado.');
    const total=lines.reduce((v,l)=>v+l.qty*l.unit,0);
    const closed=await sql('SELECT closed FROM cash_days WHERE day=?',today()).first();if(closed?.closed)fail('Caixa do dia já fechado.',409);
    const statements=[sql('INSERT INTO sales(id,booking,order_id,day,stamp,method,total,items) VALUES(?,?,?,?,?,?,?,?)',id,booking,order,today(),new Date().toISOString(),pay,total,JSON.stringify(lines))];
    for(const l of lines.filter(l=>l.kind==='product')){
      const r=catalog.find(x=>x.id===l.id);
      if(r.stock<l.qty)fail('Estoque insuficiente para '+r.name+'.',409);
      statements.push(sql('UPDATE catalog SET stock=stock-? WHERE id=?',l.qty,l.id));
    }
    if(order)statements.push(sql("UPDATE orders SET status='Finalizado' WHERE id=?",order));
    try{await env.DB.batch(statements)}catch(err){
      const completed=await sql('SELECT id FROM sales WHERE id=?',id).first();
      if(completed)return response(completed);
      fail('Venda não concluída. Confira o estoque e se a comanda já foi paga.',409);
    }
    return response({id},201);
  }
  fail('Recurso indisponível.',404);
}
export default {async fetch(req,env){
  const u=new URL(req.url);
  try{
    if(u.pathname.startsWith('/api/'))return await api(req,env,u);
    const p=u.pathname==='/'?'/index.html':u.pathname==='/admin'||u.pathname==='/admin/'?'/admin.html':u.pathname;
    if(!assets[p]||!Object.hasOwn(assets,p))return new Response('Página indisponível',{status:404});
    const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',webp:'image/webp',ttf:'font/ttf'};
    return new Response(Uint8Array.from(atob(assets[p]),c=>c.charCodeAt(0)),{headers:{'Content-Type':mime[p.split('.').pop()],'Cache-Control':p.endsWith('.webp')?'public, max-age=3600':'no-cache'}});
  }catch(e){return response({error:e.status?e.message:'Falha ao processar. Tente novamente.'},e.status||500)}
}};
