import fs from 'node:fs';
import {connect} from './local-db.mjs';
const [source,destination]=process.argv.slice(2);
if(!source||!destination||fs.existsSync(destination))throw Error('Informe um JSON exportado e o nome de um banco novo.');
const data=JSON.parse(fs.readFileSync(source,'utf8'));
const tables=['catalog','settings','customers','cash_days','withdrawals','orders','bookings','sales','refunds'];
if(!tables.every(t=>Array.isArray(data[t])))throw Error('Arquivo incompleto.');
const {db}=connect(destination);
db.exec('BEGIN');
try{
  // Restore historical receipts, including closed days and completed carts.
  const triggers=db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger'").all();
  for(const t of triggers)db.exec('DROP TRIGGER "'+t.name+'"');
  for(const t of tables){
    const allowed=new Set(db.prepare('PRAGMA table_info('+t+')').all().map(r=>r.name));
    for(const row of data[t]){
      const keys=Object.keys(row);if(!keys.every(k=>allowed.has(k)))throw Error('Coluna desconhecida em '+t);
      db.prepare('INSERT INTO '+t+' ('+keys.join(',')+') VALUES('+keys.map(()=>'?').join(',')+')').run(...keys.map(k=>row[k]));
    }
  }
  for(const t of triggers)db.exec(t.sql);
  if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Vínculos inconsistentes.');
  db.exec('COMMIT');console.log('Cópia restaurada em '+destination);
}catch(e){db.exec('ROLLBACK');db.close();fs.unlinkSync(destination);throw e}
