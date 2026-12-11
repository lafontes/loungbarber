async function request(path, payload) {
  const res=await fetch('/api/'+path, payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'}:{cache:'no-store'});
  const data=await res.json();
  if(!res.ok)throw new Error(data.error||'Falha ao carregar.');
  return data;
}
const shopDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const html=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
