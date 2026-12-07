import {randomUUID} from 'node:crypto';
export function archiveTex(db,user,env,project,pdf,title='LaTeX chizma'){
 const input=Buffer.from(JSON.stringify({format:'idrok-tex-project-1',title,engine:project.engine,source:project.source,assets:project.assets})),output=Buffer.from(pdf,'base64'),size=input.length+output.length;
 const files=db.prepare('SELECT count(*) n,COALESCE(sum(size),0) bytes FROM files WHERE user_id=?').get(user.id),works=db.prepare('SELECT count(*) n FROM works WHERE user_id=?').get(user.id).n,total=db.prepare('SELECT COALESCE(sum(size),0) bytes FROM files').get().bytes;
 if(files.n+2>250||works>=200||files.bytes+size>100*1024*1024||total+size>(Number(env.IDROK_MAX_STORAGE_MB)||2048)*1024*1024)throw Error('PDF yaratildi, lekin hisobdagi saqlash limiti to‘lgan. PDF va manbani yuklab oling.');
 const created=Date.now(),fileId=randomUUID(),resultId=randomUUID(),id=randomUUID(),work={title:String(title).slice(0,160)||'LaTeX chizma',service:'latex',url:'',notes:'TeX kompilyatsiyasidan avtomatik saqlandi.',fileId,resultId};
 db.exec('BEGIN IMMEDIATE');try{const insert=db.prepare('INSERT INTO files VALUES(?,?,?,?,?,?,?,?,?)');insert.run(fileId,user.id,'LaTeX_loyiha.json','application/octet-stream','work',input.length,'{}',input,created);insert.run(resultId,user.id,'LaTeX_natija.pdf','application/pdf','work',output.length,'{}',output,created);db.prepare('INSERT INTO works VALUES(?,?,?,?,?)').run(id,user.id,JSON.stringify(work),1,created);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}return {...work,id,revision:1,created};
}
