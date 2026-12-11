import fs from 'node:fs';
import path from 'node:path';
const assets={};
function collect(dir){
  for(const f of fs.readdirSync(dir,{withFileTypes:true})){
    const name=path.join(dir,f.name);
    if(f.isDirectory())collect(name);
    else assets['/'+path.relative('public',name)]=fs.readFileSync(name).toString('base64');
  }
}
collect('public');
fs.mkdirSync('dist/server',{recursive:true});
fs.mkdirSync('dist/.openai',{recursive:true});
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
fs.writeFileSync('dist/server/index.js','const assets='+JSON.stringify(assets)+';\n'+fs.readFileSync('public/catalogo.js')+'\n'+fs.readFileSync('server/operations.js')+'\n'+fs.readFileSync('server/api.js'));
