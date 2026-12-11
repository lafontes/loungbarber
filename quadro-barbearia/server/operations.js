const validId=v=>typeof v==='string' && /^[a-f0-9-]{36}$/.test(v);
const safeText=(v,max)=>typeof v==='string' && v.trim().length>0 && v.length<=max;
const hex=buf=>Array.from(new Uint8Array(buf),v=>v.toString(16).padStart(2,'0')).join('');
async function passwordDigest(password,salt){
  const enc=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:100000,salt:enc.encode(salt)},key,256));
}
async function identity(req,sql){
  if(await admin(req))return {role:'admin',owner:true,barber:''};
  const token=req.headers.get('Cookie')?.match(/(?:^|; )quadro_sid=([a-f0-9-]{36})/);
  return token && await sql('SELECT staff.email,staff.role,staff.barber FROM sessions JOIN staff USING(email) WHERE token=? AND expires>?',token[1],Date.now()).first();
}
function defaults(){
  return [[cuts,'cut'],[extras,'extra'],[products,'product']].flatMap(([rows,kind])=>rows.map(([name,p,category],i)=>({id:kind+(i+1),kind,name,price:p*100,description:kind==='cut'?detalhesDosCortes[i]:category||'',image:kind==='extra'?'':'/img/'+kind+(i+1)+'.webp',stock:0,published:1,minutes:60})));
}
async function inventory(sql){
  const rows=(await sql('SELECT * FROM catalog ORDER BY rowid').all()).results;
  return rows.length?rows:defaults();
}
function must(user,roles){if(!user||!roles.includes(user.role))fail('Entre com uma conta autorizada.',403)}
const clock=h=>Number(h.slice(0,2))*60+Number(h.slice(3));
async function roster(sql){
  const setting=await sql("SELECT value FROM settings WHERE key='roster'").first();
  return setting?JSON.parse(setting.value):profissionais;
}
async function operations(req,env,url,sql){
  const path=url.pathname.slice(5),post=req.method==='POST';
  const photoSlots=['hero','space1','space2'];
  if(path==='photo' && !post){
    const slot=url.searchParams.get('slot');
    if(!photoSlots.includes(slot))fail('Foto inválida.');
    const row=await sql('SELECT value FROM settings WHERE key=?','photo:'+slot).first();
    if(!row)return Response.redirect(new URL('/img/'+slot+'.webp',url),302);
    const raw=atob(row.value.split(',')[1]);
    return new Response(Uint8Array.from(raw,c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/jpeg','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }
  if(path==='store'&&!post){
    const rows=await inventory(sql);
    const phones=Object.fromEntries((await sql("SELECT key,value FROM settings WHERE key LIKE 'phone:%'").all()).results.map(r=>[r.key.slice(6),r.value]));
    const info=await sql("SELECT value FROM settings WHERE key='site'").first();
    const profiles=Object.fromEntries((await sql("SELECT key,value FROM settings WHERE key LIKE 'profile:%'").all()).results.map(r=>[r.key.slice(8),JSON.parse(r.value)]));
    return response({items:rows.filter(x=>x.published),phones,profiles,barbers:await roster(sql),site:info?JSON.parse(info.value):{}});
  }
  if(path==='login'&&post){
    const {email,password}=await req.json();
    if(!safeText(email,160)||!safeText(password,200))fail('Confira os dados.');
    const normalized=email.trim().toLowerCase(), now=Date.now(),ip=req.headers.get('cf-connecting-ip')||'shared';
    const rate=await sql('INSERT INTO login_limits(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires<? THEN 1 ELSE count+1 END,expires=CASE WHEN expires<? THEN excluded.expires ELSE expires END RETURNING count',ip,now+900000,now,now).first();
    if(rate.count>20)fail('Aguarde 15 minutos e tente novamente.',429);
    const staff=await sql('SELECT * FROM staff WHERE email=?',normalized).first();
    const digest=await passwordDigest(password,staff?.salt||'quadro-login');
    if(!staff||digest!==staff.digest)fail('E-mail ou senha inválidos.',401);
    const token=crypto.randomUUID();
    await sql('INSERT INTO sessions VALUES(?,?,?)',token,normalized,now+28800000).run();
    return Response.json({ok:true},{headers:{'Set-Cookie':'quadro_sid='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800','Cache-Control':'no-store'}});
  }
  if(path==='order'&&post){
    const {id,name,phone,barber,items}=await req.json();
    if(!validId(id)||!safeText(name,70)||typeof phone!=='string'||!/^\d{10,13}$/.test(phone)||!(await roster(sql)).includes(barber)||!Array.isArray(items)||!items.length||items.length>40)fail('Confira o cliente, o barbeiro e os produtos.');
    const target=await sql('SELECT value FROM settings WHERE key=?','phone:'+barber).first();
    if(!target?.value)fail('WhatsApp deste barbeiro ainda não configurado.');
    const catalog=await inventory(sql), seen=new Set();
    const lines=items.map(({id,qty})=>{
      const row=catalog.find(r=>r.id===id&&r.published&&r.kind==='product');
      if(!row||seen.has(id)||!Number.isInteger(qty)||qty<1||qty>99||qty>row.stock)fail('Confira a disponibilidade dos produtos.',409);
      seen.add(id);return {id,name:row.name,qty,unit:row.price,kind:row.kind};
    });
    await sql('INSERT OR IGNORE INTO orders(id,name,phone,barber,items,stamp) VALUES(?,?,?,?,?,?)',id,name.trim(),phone,barber,JSON.stringify(lines),new Date().toISOString()).run();
    const row=await sql('SELECT * FROM orders WHERE id=?',id).first();
    if(row.name!==name.trim()||row.phone!==phone||row.barber!==barber||row.items!==JSON.stringify(lines))fail('O carrinho foi alterado. Abra um novo pedido.',409);
    return response({id,items:lines,whatsapp:target.value});
  }
  const user=await identity(req,sql);
  if(path==='me')return response(user||{role:null});
  if(path==='logout'&&post){
    const token=req.headers.get('Cookie')?.match(/(?:^|; )quadro_sid=([a-f0-9-]{36})/);
    if(token)await sql('DELETE FROM sessions WHERE token=?',token[1]).run();
    return Response.json({ok:true},{headers:{'Set-Cookie':'quadro_sid=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0'}});
  }
  if(path==='staff'&&post){
    must(user,['admin']);const {email,password,role,barber=''}=await req.json();
    if(!safeText(email,160)||!/^\S+@\S+\.\S+$/.test(email)||!safeText(password,200)||password.length<12||!['admin','recepcao','barbeiro'].includes(role)||(role==='barbeiro'&&!(await roster(sql)).includes(barber)))fail('Confira o e-mail, função e senha de pelo menos 12 caracteres.');
    const salt=crypto.randomUUID(),addr=email.trim().toLowerCase();
    await env.DB.batch([sql('INSERT INTO staff VALUES(?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET salt=excluded.salt,digest=excluded.digest,role=excluded.role,barber=excluded.barber',addr,salt,await passwordDigest(password,salt),role,barber),sql('DELETE FROM sessions WHERE email=?',addr)]);
    return response({ok:true});
  }
  if(path==='settings'&&post){
    must(user,['admin']);const {barber,phone}=await req.json();if(!(await roster(sql)).includes(barber)||!/^\d{12,13}$/.test(phone))fail('Informe o número com 55 e DDD.');
    await sql('INSERT OR REPLACE INTO settings VALUES(?,?)','phone:'+barber,phone).run();return response({ok:true});
  }
  if(path==='photo' && post){
    must(user,['admin']);
    const {slot,image}=await req.json();
    if(!photoSlots.includes(slot))fail('Selecione uma foto da página inicial.');
    if(image===null){await sql('DELETE FROM settings WHERE key=?','photo:'+slot).run();return response({ok:true})}
    if(typeof image!=='string'||image.length>1200000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(image))fail('Escolha uma imagem JPEG, PNG ou WebP menor.');
    await sql('INSERT OR REPLACE INTO settings VALUES(?,?)','photo:'+slot,image).run();
    return response({ok:true});
  }
  if(path==='catalog'){
    must(user,['admin']);
    if(!post)return response((await inventory(sql)).filter(r=>!r.archived));
    const row=await req.json();
    if(row.remove&&safeText(row.id,60)){
      const existing=(await inventory(sql)).find(x=>x.id===row.id);if(!existing)fail('Item indisponível.');
      await env.DB.batch([...defaults().map(r=>sql('INSERT OR IGNORE INTO catalog(id,kind,name,price,description,image) VALUES(?,?,?,?,?,?)',r.id,r.kind,r.name,r.price,r.description,r.image)),sql('UPDATE catalog SET published=0,archived=1 WHERE id=?',row.id)]);return response({ok:true})}
    if(!safeText(row.id,60)||!safeText(row.name,80)||!['product','cut','extra'].includes(row.kind)||!Number.isInteger(row.price)||row.price<0||row.price>10000000||!Number.isInteger(row.stock)||row.stock<0||row.stock>100000||typeof row.description!=='string'||row.description.length>500||typeof row.image!=='string'||!(row.image===''||/^\/img\/[\w.-]+$/.test(row.image)||/^https:\/\//.test(row.image)||/^data:image\/(?:jpeg|webp|png);base64,[a-zA-Z0-9+/=]+$/.test(row.image))||row.image.length>380000)fail('Confira nome, preço, saldo e foto.');
    if(row.previousStock!=null&&(!Number.isInteger(row.previousStock)||row.previousStock<0))fail('Saldo anterior inválido.');
    if(!Number.isInteger(row.minutes)||row.minutes<15||row.minutes>240||row.minutes%15!==0)fail('Use durações de 15 em 15 minutos.');
    const upsert=r=>sql('INSERT INTO catalog(id,kind,name,price,description,image,stock,published,minutes) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,name=excluded.name,price=excluded.price,description=excluded.description,image=excluded.image,stock=catalog.stock+excluded.stock-?,published=excluded.published,minutes=excluded.minutes',r.id,r.kind,r.name,r.price,r.description,r.image,r.stock,r.published?1:0,r.minutes,r.previousStock??r.stock);
    const seed=defaults().map(r=>sql('INSERT OR IGNORE INTO catalog(id,kind,name,price,description,image) VALUES(?,?,?,?,?,?)',r.id,r.kind,r.name,r.price,r.description,r.image));
    await env.DB.batch([...seed,upsert(row)]);return response({ok:true});
  }
  if(path==='orders'){
    must(user,['admin','recepcao','barbeiro']);
    const filter=user.role==='barbeiro'?' AND barber=?':'', args=filter?[user.barber]:[];
    if(!post)return response((await sql("SELECT * FROM orders WHERE status IN ('Pendente','Em atendimento')"+filter+" ORDER BY stamp DESC",...args).all()).results);
    const {id,action}=await req.json();
    if(!['open','cancel'].includes(action))fail('Ação inválida.');
    const r=await sql("UPDATE orders SET status=? WHERE id=? AND status IN ('Pendente','Em atendimento')"+filter,action==='open'?'Em atendimento':'Cancelado',id,...args).run();
    if(!r.meta.changes)fail('Pedido indisponível.',409);return response({ok:true});
  }
  if(path==='draft'&&post){
    must(user,['admin','recepcao','barbeiro']);const {id,items}=await req.json();
    if(!validId(id)||!Array.isArray(items)||items.length>80||items.some(l=>!safeText(l.name,80)||!Number.isInteger(l.qty)||l.qty<1||l.qty>99))fail('Comanda inválida.');
    const result=await sql("UPDATE orders SET draft=? WHERE id=? AND status='Em atendimento'"+(user.role==='barbeiro'?" AND barber=?":""),JSON.stringify(items),id,...(user.role==='barbeiro'?[user.barber]:[])).run();
    if(!result.meta.changes)fail('Pedido indisponível.',409);return response({ok:true});
  }
  if(path==='block'&&post){
    must(user,['admin','recepcao']);const {day,hour,barber,minutes}=await req.json();
    if(!validSlot(day,hour)||!(await roster(sql)).includes(barber)||!Number.isInteger(minutes)||minutes<15||minutes%15||clock(hour)+minutes>1140)fail('Confira o período.');
    try{await sql("INSERT INTO bookings(id,name,service,barber,day,hour,status,minutes) VALUES(?,?,?,?,?,?,'Bloqueado',?)",crypto.randomUUID(),'Bloqueio','Indisponível',barber,day,hour,minutes).run()}catch{fail('Horário ocupado.',409)}return response({ok:true});
  }
  if(path==='backup'&&!post){
    must(user,['admin']);const out={};
    for(const table of ['bookings','sales','catalog','orders','settings','customers','cash_days','withdrawals','refunds'])
      out[table]=(await sql('SELECT * FROM '+table).all()).results;
    return response(out);
  }
  if(path==='roster'&&post){
    must(user,['admin']);const {name,bio='',photo='',disable}=await req.json();if(!safeText(name,70)||typeof bio!=='string'||bio.length>160||typeof photo!=='string'||photo.length>380000||(photo&&!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(photo)))fail('Informe o nome.');
    let team=await roster(sql);if(disable){team=team.filter(n=>n!==name.trim());if(!team.length)fail('Mantenha um profissional ativo.')}else if(!team.includes(name.trim()))team.push(name.trim());
    const old=await sql('SELECT value FROM settings WHERE key=?','profile:'+name.trim()).first();
    const profile={bio,photo:photo||(old?JSON.parse(old.value).photo:'')};
    await env.DB.batch([sql("INSERT OR REPLACE INTO settings VALUES('roster',?)",JSON.stringify(team)),sql('INSERT OR REPLACE INTO settings VALUES(?,?)','profile:'+name.trim(),JSON.stringify(profile))]);return response({ok:true});
  }
  if(path==='site'&&post){
    must(user,['admin']);const data=await req.json(),info={};
    for(const k of ['name','address','instagram','review','author','reviewPhoto'])info[k]=String(data[k]||'').trim().slice(0,500);
    if(!info.name||info.instagram&&!/^https:\/\/([a-z]+\.)?instagram\.com\//i.test(info.instagram)||info.reviewPhoto&&!/^https:\/\//.test(info.reviewPhoto))fail('Confira o nome e os links.');
    info.rating=Math.min(5,Math.max(1,Number(data.rating)||5));
    await sql("INSERT OR REPLACE INTO settings VALUES('site',?)",JSON.stringify(info)).run();return response({ok:true});
  }
  if(path==='clients'){
    must(user,['admin','recepcao']);
    if(post){const {name,phone}=await req.json();if(!safeText(name,70)||!/^\d{10,13}$/.test(phone))fail('Confira o nome e telefone.');
      await sql('INSERT INTO customers VALUES(?,?) ON CONFLICT(phone) DO UPDATE SET name=excluded.name',phone,name.trim()).run();return response({ok:true})}
    return response((await sql("SELECT name,phone FROM customers UNION SELECT name,phone FROM orders ORDER BY name").all()).results);
  }
  if(path==='cash'){
    must(user,['admin','recepcao']);const day=today();
    if(post){
      const {action,amount,reason,id}=await req.json();
      if(!Number.isInteger(amount)||amount<0||amount>99999999)fail('Confira o valor.');
      if(action==='open')await sql('INSERT INTO cash_days(day,opening) VALUES(?,?) ON CONFLICT(day) DO NOTHING',day,amount).run();
      else if(action==='close'){const r=await sql('UPDATE cash_days SET counted=?,closed=? WHERE day=? AND closed IS NULL',amount,new Date().toISOString(),day).run();if(!r.meta.changes)fail('O caixa precisa estar aberto.',409)}
      else if(action==='withdraw'&&safeText(reason,100)&&validId(id)){const r=await sql('INSERT OR IGNORE INTO withdrawals SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM cash_days WHERE day=? AND closed IS NULL)',id,day,amount,reason,day).run();if(!r.meta.changes)fail('Abra o caixa e confira a retirada.')}
      else fail('Operação inválida.');
    }
    const balance=await sql("SELECT (SELECT COALESCE(SUM(total),0) FROM sales WHERE day=? AND method='Dinheiro' AND NOT EXISTS(SELECT 1 FROM refunds WHERE sale=sales.id)) AS cash,(SELECT COALESCE(SUM(amount),0) FROM withdrawals WHERE day=?) AS withdrawals",day,day).first();
    return response({day,session:await sql('SELECT * FROM cash_days WHERE day=?',day).first(),...balance});
  }
  if(path==='refund'&&post){
    must(user,['admin']);const {id,reason,restock}=await req.json();if(!validId(id)||!safeText(reason,150))fail('Informe o motivo.');
    const sale=await sql('SELECT * FROM sales WHERE id=?',id).first();if(!sale)fail('Venda não encontrada.');
    const steps=[sql('INSERT INTO refunds VALUES(?,?,?)',id,reason,new Date().toISOString())];
    if(restock)for(const l of JSON.parse(sale.items))if(l.kind==='product')steps.push(sql('UPDATE catalog SET stock=stock+? WHERE id=?',l.qty,l.id));
    try{await env.DB.batch(steps)}catch{fail('Não foi possível estornar. Confira se a venda já foi estornada.',409)}return response({ok:true});
  }
  if(path==='reschedule'&&post){
    must(user,['admin','recepcao']);const {id,day,hour,barber}=await req.json();
    if(!validSlot(day,hour)||!(await roster(sql)).includes(barber))fail('Horário inválido.');
    try{const r=await sql("UPDATE bookings SET day=?,hour=?,barber=? WHERE id=? AND status='Agendado' AND minutes<=? AND NOT EXISTS(SELECT 1 FROM sales WHERE booking=bookings.id)",day,hour,barber,id,1140-clock(hour)).run();if(!r.meta.changes)fail('Atendimento indisponível.')}catch{fail('Não foi possível remarcar este horário.',409)}return response({ok:true});
  }
  return null;
}
