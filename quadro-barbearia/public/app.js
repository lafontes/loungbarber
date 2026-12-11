const by=id=>document.getElementById(id);
const currency=n=>'R$ '+n.toFixed(2).replace('.',',');
for(const btn of document.querySelectorAll('[data-row]'))btn.onclick=()=>{const row=by(btn.dataset.row);const width=row.children[0]?.getBoundingClientRect().width||200;row.scrollBy({left:Number(btn.dataset.dir)*width,behavior:'smooth'})};
const allServices=[...cuts,...extras];const service=by('service'),barber=by('barber'),date=by('date'),time=by('time'),dialog=by('agenda');
for(const nome of profissionais)barber.add(new Option(nome));
for(const [name,price] of allServices)service.add(new Option(name+' · '+currency(price),name));
let occupied=[],revision=0;
const nowTime=()=>new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}).format(new Date());
function slots(day){
  const duration=stock.find(r=>r.name===service.value)?.minutes||60;
  const start=h=>Number(h.slice(0,2))*60+Number(h.slice(3));
  return Array.from({length:40},(_,i)=>String(9+Math.floor(i/4)).padStart(2,'0')+':'+['00','15','30','45'][i%4]).filter(h=>start(h)+duration<=1140&&(day!==shopDay()||h>nowTime())&&!occupied.some(r=>r.day===day&&start(r.hour)<start(h)+duration&&start(h)<start(r.hour)+r.minutes));
}
function showTimes(){time.replaceChildren();for(const h of slots(date.value))time.add(new Option(h));by('confirm').disabled=!date.value||!time.length}
async function loadDates(){
  const version=++revision, keep=date.value;
  date.replaceChildren();time.replaceChildren();by('confirm').disabled=true;by('result').textContent='Consultando a agenda…';
  try {
    const data=await request('slots?barber='+encodeURIComponent(barber.value));if(version!==revision)return;
    occupied=data;const d=new Date(shopDay()+'T12:00:00Z');
    for(let i=0;i<30;i++,d.setUTCDate(d.getUTCDate()+1)){const day=d.toISOString().slice(0,10);if(d.getUTCDay()>=2&&slots(day).length)date.add(new Option(d.toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'short',timeZone:'UTC'}),day))}
    if([...date.options].some(o=>o.value===keep))date.value=keep;
    showTimes();by('result').textContent=date.length?'':'Sem horários disponíveis para este profissional.';
  } catch(e){if(version===revision)by('result').textContent=e.message}
}
service.onchange=loadDates;barber.onchange=loadDates;date.onchange=showTimes;
function openBooking(name){if(name)service.value=name;by('book').hidden=false;dialog.showModal();loadDates()}
for(const b of document.querySelectorAll('.booking,[data-service]'))b.onclick=()=>openBooking(b.dataset.service);
by('close').onclick=()=>dialog.close();
by('book').onsubmit=async e=>{e.preventDefault();const r={phone:by('clientPhone').value.replace(/\D/g,''),name:by('clientName').value.trim(),service:service.value,barber:barber.value,day:date.value,hour:time.value};by('confirm').disabled=true;
try{await request('book',r);by('book').hidden=true;by('result').textContent='Reserva confirmada! '+r.service+' com '+r.barber+', dia '+r.day.split('-').reverse().join('/')+' às '+r.hour+'.'}catch(err){await loadDates();by('result').textContent=err.message}};
const scenes=[
  ['hero','COTIA, SP  /  BARBER CLUB','NA RÉGUA.','DO SEU JEITO.','Degradê rente, tesoura afiada e tempo pra acertar cada detalhe.','Escolher meu horário',''],
  ['space1','POR DENTRO DA QUADRO','PUXE UMA','CADEIRA.','Quadrinhos na parede, coleção na estante e lugar pra família toda.','Conhecer o espaço','#espaco'],
  ['space2','NA PRATELEIRA','FINALIZA','EM CASA.','O óleo de barba e a pomada que usamos na cadeira também estão no balcão.','Explorar produtos','#produtos']
];
let current=0,paused=true,timer;
function displayScene(n){
  current=(n+scenes.length)%scenes.length;const [pic,label,line,accent,copy,action,target]=scenes[current];
  by('scene').src='/api/photo?slot='+pic;by('scene').alt=['Interior da barbearia','Interior da Quadro','Prateleira de produtos e colecionáveis'][current];by('genre').textContent=label;
  by('headline').innerHTML=line+'<br><em>'+accent+'</em>';by('blurb').textContent=copy;by('counter').textContent='0'+(current+1)+' / 03';by('featureAction').textContent=action;by('featureAction').onclick=()=>target?document.querySelector(target).scrollIntoView():openBooking();
}
function cycle(){clearInterval(timer);if(!paused)timer=setInterval(()=>{if(!document.hidden&&!dialog.open&&!by('featureAction').matches(':focus-visible'))displayScene(current+1)},5500);
  by('pauseScene').textContent=paused?'▷':'Ⅱ';by('pauseScene').setAttribute('aria-label',paused?'Reproduzir carrossel':'Pausar carrossel')}
by('pauseScene').onclick=()=>{paused=!paused;cycle()};by('prevScene').onclick=()=>{displayScene(current-1);cycle()};by('nextScene').onclick=()=>{displayScene(current+1);cycle()};cycle();
