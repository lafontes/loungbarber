function renderStock(){
  const term=get('stockSearch').value.toLocaleLowerCase('pt-BR').trim(),kind=get('stockFilter').value;
  const rows=records.filter(r=>(!kind||r.kind===kind)&&r.name.toLocaleLowerCase('pt-BR').includes(term));
  get('stockList').innerHTML=rows.map(r=>'<tr><th scope="row">'+html(r.name)+'</th><td>'+cash(r.price)+'</td><td>'+(r.kind==='product'?r.stock:'—')+'</td><td>'+(r.published?'Publicado':'Oculto')+'</td><td><button data-edit="'+html(r.id)+'">Editar</button></td></tr>').join('')||'<tr><td colspan="5">Nenhum item encontrado.</td></tr>';
}
function openItem(id){
  const select=get('itemSelect');select.value=id;select.onchange();
  get('editCatalog').elements.name.focus();
}
document.addEventListener('DOMContentLoaded',()=>{
  get('stockFilter').onchange=renderStock;get('stockSearch').oninput=renderStock;
  get('stockList').onclick=e=>{if(e.target.dataset.edit)openItem(e.target.dataset.edit)};
  get('newItem').onclick=()=>{openItem('');get('editCatalog').elements.kind.value=get('stockFilter').value||'cut'};
  get('itemPhoto').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{get('catalogPreview').src=await photograph(file);get('catalogPreview').hidden=false}catch{report('Não foi possível abrir a foto.')}};
  const manager=get('photoManager');
  for(const [slot,label] of [['hero','Capa da página inicial'],['space1','Espaço · foto principal'],['space2','Espaço · foto de detalhe']]){
    const form=document.createElement('form');form.className='panel photoEditor';
    form.innerHTML='<h2>'+label+'</h2><img alt="'+label+'" src="/api/photo?slot='+slot+'"><label>Selecionar nova fotografia<input type="file" required accept="image/jpeg,image/png,image/webp"></label><button>Publicar foto</button> <button type="button">Restaurar original</button><p role="status"></p>';
    manager.append(form);
    const input=form.querySelector('input'),img=form.querySelector('img'),status=form.querySelector('p'),[publish,reset]=form.querySelectorAll('button');
    const reload=()=>{img.src='/api/photo?slot='+slot+'&v='+Date.now()};
    input.onchange=async()=>{try{if(input.files[0]){img.src=await photograph(input.files[0],1600);status.textContent='Prévia selecionada. Clique em Publicar foto para aplicar.'}else reload()}catch{status.textContent='Não foi possível abrir a imagem.'}};
    async function save(original){
      publish.disabled=reset.disabled=input.disabled=true;
      try{
        const image=original?null:await photograph(input.files[0],1600);
        await request('photo',{slot,image});form.reset();reload();status.textContent=original?'Foto original restaurada.':'Foto publicada na página inicial.';
      }catch(err){status.textContent=err.message}finally{publish.disabled=reset.disabled=input.disabled=false}
    }
    form.onsubmit=e=>{e.preventDefault();save(false)};
    reset.onclick=()=>{if(confirm('Restaurar a fotografia original desta posição?'))save(true)};
  }
});
