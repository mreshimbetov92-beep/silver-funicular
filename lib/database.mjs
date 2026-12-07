import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';

const require=createRequire(import.meta.url);

// Remote storage is authoritative. Never fall back to an empty local database
// after a configuration, network, authentication, or quota error.
export function databaseConfig(env){
 const url=(env.TURSO_DATABASE_URL||'').trim(),token=(env.TURSO_AUTH_TOKEN||'').trim();
 if(url||token){
  if(!url||!token)throw new Error('TURSO_DATABASE_URL va TURSO_AUTH_TOKEN ikkalasi ham kerak.');
  let parsed;try{parsed=new URL(url)}catch{throw new Error('Turso baza manzili noto‘g‘ri.')}
  if(!['libsql:','https:'].includes(parsed.protocol)||!parsed.hostname.endsWith('.turso.io')||parsed.username||parsed.password||parsed.search||parsed.hash||parsed.port||!['','/'].includes(parsed.pathname))throw new Error('Turso uchun xavfsiz libsql://…turso.io manzilini kiriting.');
  return {kind:'turso',url,token};
 }
 if(env.IDROK_REQUIRE_REMOTE_DB==='1')throw new Error('Doimiy baza sozlanmagan. Ishga tushirish to‘xtatildi; lokal baza yaratilmaydi.');
 return {kind:'sqlite',path:resolve(env.IDROK_DATA_DIR||'data','idrok.sqlite')};
}

export function openDatabase(env,{RemoteDatabase}={}){
 const config=databaseConfig(env);let db;
 if(config.kind==='turso'){
  const Driver=RemoteDatabase||require('libsql');
  db=new Driver(config.url,{authToken:config.token});
 }else{
  mkdirSync(resolve(env.IDROK_DATA_DIR||'data'),{recursive:true,mode:0o700});
  db=new DatabaseSync(config.path,{timeout:5000,allowExtension:false});
 }
 try{
  if(config.kind==='sqlite')db.exec('PRAGMA journal_mode=WAL');
  db.exec('PRAGMA foreign_keys=ON');
  db.prepare('SELECT 1 AS ready').get();
  Object.defineProperty(db,'storageKind',{value:config.kind});
  return db;
 }catch(error){db.close();throw error}
}
