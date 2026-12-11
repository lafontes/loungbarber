import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
export function connect(filename){
  const db=new DatabaseSync(filename);
  db.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY)');
  for(const name of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()){
    if(db.prepare('SELECT name FROM local_migrations WHERE name=?').get(name))continue;
    db.exec('BEGIN');
    try{db.exec(fs.readFileSync('drizzle/'+name,'utf8'));db.prepare('INSERT INTO local_migrations VALUES(?)').run(name);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
  }
  function prepare(q,v=[]){
    const s=db.prepare(q);
    return {bind:(...args)=>prepare(q,args),run:()=>({meta:s.run(...v)}),first:()=>s.get(...v)||null,all:()=>({results:s.all(...v)})};
  }
  return {db,DB:{prepare,batch(steps){
    db.exec('BEGIN');try{
      const results=steps.map(s=>({results:s.all().results,meta:{changes:db.prepare('SELECT changes() AS n').get().n}}));db.exec('COMMIT');return results;
    }catch(e){db.exec('ROLLBACK');throw e}
  }}};
}
