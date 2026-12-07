import {createHash} from 'node:crypto';
import {DatabaseSync,backup} from 'node:sqlite';
import {open,chmod,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';

const quote=name=>'"'+name.replaceAll('"','""')+'"';
const canonical=value=>value instanceof Uint8Array||value instanceof ArrayBuffer?{blob:Buffer.from(value).toString('base64')}:typeof value==='bigint'?{integer:String(value)}:value;

// Compare all table contents, including password/recovery hashes and PDF bytes,
// without ever printing those contents. Works with SQLite and libSQL drivers.
export function databaseManifest(db){
 const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
 return tables.map(({name})=>{
  const info=db.prepare('PRAGMA table_info('+quote(name)+')').all(),columns=info.map(c=>c.name);
  const primary=info.filter(c=>c.pk).sort((a,b)=>a.pk-b.pk).map(c=>quote(c.name));
  const order=primary.length?primary.join(','):'rowid',digest=createHash('sha256');let rows=0;
  digest.update(JSON.stringify(columns));
  for(const row of db.prepare('SELECT * FROM '+quote(name)+' ORDER BY '+order).iterate()){
   digest.update('\n'+JSON.stringify(columns.map(c=>canonical(row[c]))));rows++;
  }
  return {name,rows,sha256:digest.digest('hex')};
 });
}

export async function sqliteSnapshot(source,destination){
 const from=resolve(source),to=resolve(destination);
 if(from===to)throw new Error('Manba va zaxira fayli boshqa bo‘lishi kerak.');
 // Exclusive creation prevents overwriting an existing backup (or a symlink).
 const file=await open(to,'wx',0o600);await file.close();let db,done=false;
 try{
  db=new DatabaseSync(from,{readOnly:true,allowExtension:false,timeout:5000});
  await backup(db,to);await chmod(to,0o600);
  const copy=new DatabaseSync(to,{readOnly:true,allowExtension:false});
  try{
   if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw new Error('Zaxira yaxlitligi tasdiqlanmadi.');
   if(copy.prepare('PRAGMA foreign_key_check').all().length)throw new Error('Zaxirada buzilgan bog‘lanishlar bor.');
   const manifest=databaseManifest(copy);done=true;return manifest;
  }finally{copy.close()}
 }finally{db?.close();if(!done)await unlink(to)}
}

export function compareDatabases(source,target){
 const left=databaseManifest(source),right=databaseManifest(target);
 const names=[...new Set([...left,...right].map(t=>t.name))].sort();
 return names.map(name=>{
  const a=left.find(t=>t.name===name),b=right.find(t=>t.name===name);
  return {table:name,sourceRows:a?.rows??null,targetRows:b?.rows??null,match:!!a&&!!b&&a.rows===b.rows&&a.sha256===b.sha256};
 });
}
