import {DatabaseSync} from 'node:sqlite';
import {openDatabase,databaseConfig} from '../lib/database.mjs';
import {sqliteSnapshot,compareDatabases} from '../lib/storage-verification.mjs';

const [action,source,destination]=process.argv.slice(2);
try{
 if(action==='snapshot'&&source&&destination){
  const manifest=await sqliteSnapshot(source,destination);
  console.log(JSON.stringify({ok:true,tables:manifest.map(({name,rows})=>({name,rows}))},null,2));
 }else if(action==='check'||action==='verify'&&source){
  if(databaseConfig(process.env).kind!=='turso')throw new Error('Bu tekshiruv uchun Turso manzili va tokeni sozlangan bo‘lishi kerak.');
  const remote=openDatabase(process.env);
  try{
   if(action==='check')console.log(JSON.stringify({ok:true,storage:'turso'}));
   else{
    const local=new DatabaseSync(source,{readOnly:true,allowExtension:false});
    try{
     const tables=compareDatabases(local,remote),ok=tables.every(t=>t.match);
     console.log(JSON.stringify({ok,tables},null,2));if(!ok)process.exitCode=1;
    }finally{local.close()}
   }
  }finally{remote.close()}
 }else throw new Error('Foydalanish: npm run storage -- snapshot MANBA.sqlite ZAXIRA.sqlite | check | verify ZAXIRA.sqlite');
}catch{
 // Driver errors can contain connection details; do not log URLs/tokens/data.
 console.error('Saqlash tekshiruvi bajarilmadi. Buyruq, baza sozlamalari va fayl ruxsatlarini tekshiring. Mavjud fayllar ustiga yozilmaydi.');
 process.exitCode=1;
}
