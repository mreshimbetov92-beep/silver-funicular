import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {scryptSync,randomBytes} from 'node:crypto';
import {createAccounts} from '../lib/accounts.mjs';
import {createAppServer} from '../server.mjs';
import Libsql from 'libsql';

const dir=await mkdtemp(join(tmpdir(),'idrok-roles-'));
const origin='https://idrok-roles.example',env={IDROK_DATA_DIR:dir,APP_ORIGIN:origin};
const password='Only-disposable-roles-test';let server,url;
// Native libSQL contract test; this is not a remote/cloud connectivity test.
const options=process.argv.includes('--libsql')?{databaseFactory:()=>{
 const db=new Libsql(join(dir,'idrok.sqlite'));db.exec('PRAGMA foreign_keys=ON');
 // Turso Cloud normalizes the unquoted SQL keyword key to KEY in its schema.
 // Reproduce that schema locally so API column names cannot silently change.
 db.exec('CREATE TABLE IF NOT EXISTS states(user_id TEXT NOT NULL REFERENCES users(id),"KEY" TEXT NOT NULL,value TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(user_id,"KEY"))');
 return db;
}}:undefined;
async function start(){server=createAppServer(env,options);await new Promise(r=>server.listen(0,'127.0.0.1',r));url='http://127.0.0.1:'+server.address().port}
async function stop(){server.closeAllConnections();await new Promise(r=>server.close(r))}
async function call(path,method='GET',body,cookie,status=200,requestOrigin=origin){
 const r=await fetch(url+path,{method,headers:{Origin:requestOrigin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 assert.equal(r.status,status,await r.clone().text());return r;
}
const data=async(...args)=>(await call(...args)).json();
async function register(email,role,teacherCode){const r=await call('/api/auth/register','POST',{email,role,teacherCode,name:email.split('@')[0],password});return {...await r.json(),cookie:r.headers.get('set-cookie').split(';')[0]}}
try{
 const seed=createAccounts(env,options),salt=randomBytes(16).toString('hex');
 seed.db.prepare("UPDATE users SET password=? WHERE role='admin'").run(salt+':'+scryptSync(password,salt,64).toString('hex'));seed.close();
 await start();
 const login=await call('/api/auth/login','POST',{email:'mr.eshimbetov@gmail.com',password}),admin=login.headers.get('set-cookie').split(';')[0];
 const first=await register('firstteacher@gmail.com','teacher'),second=await register('secondteacher@gmail.com','teacher');
 assert.equal(first.user.role,'teacher');assert.equal((await data('/api/auth/session','GET',undefined,first.cookie)).user.role,'teacher');
 const classroom=await data('/api/classroom','GET',undefined,first.cookie);
 assert.match(classroom.code,/^[A-F0-9]{12}$/);assert.equal(classroom.total,0);
 assert.equal((await data('/api/classroom','GET',undefined,first.cookie)).code,classroom.code);
 const otherClass=await data('/api/classroom','GET',undefined,second.cookie);assert.notEqual(classroom.code,otherClass.code);
 await call('/api/auth/register','POST',{email:'invalidcode@gmail.com',name:'Invalid',password,role:'student',teacherCode:'BAD'},undefined,400);
 const assigned=await register('assignedstudent@gmail.com','student',classroom.code.toLowerCase());
 const unassigned=await register('unassignedstudent@gmail.com','student');
 const legacy=await register('legacyclient@gmail.com');
 const forged=await register('forgedadmin@gmail.com','admin');assert.equal(forged.user.role,'student');
 assert.equal(legacy.user.role,'student');assert.equal((await data('/api/classroom','GET',undefined,assigned.cookie)).teacher.id,first.user.id);
 assert.equal((await data('/api/classroom','GET',undefined,unassigned.cookie)).teacher,null);
 const id=assigned.user.id,detailPath='/api/students/'+id;
 await call('/api/state','PUT',{key:'idrok-demo-v1',revision:0,value:{xp:45,sessions:[{date:'2026-12-07',title:'Integral',total:3,correct:2,answers:[{selected:1,correct:true,question:{text:'Integral?',options:['A','B'],correct:1}}]}]}},assigned.cookie);
 await call('/api/state','PUT',{key:'idrok-model-v3',revision:0,value:{projects:[{title:'My project',submission:'My solution'}]}},assigned.cookie);
 await call('/api/state','PUT',{key:'idrok-fulltex-v1',revision:0,value:{source:'My TeX drawing',engine:'xelatex'}},assigned.cookie);
 const loaded=(await data('/api/state','GET',undefined,assigned.cookie)).items;
 assert.deepEqual(loaded.map(s=>s.key).sort(),['idrok-demo-v1','idrok-fulltex-v1','idrok-model-v3']);
 assert(loaded.every(s=>Number.isInteger(s.revision)&&!Object.hasOwn(s,'KEY')));
 const file=await data('/api/files','POST',{name:'solution.txt',kind:'work',base64:Buffer.from('My student work').toString('base64')},assigned.cookie,201);
 await call('/api/works','POST',{title:'Saved solution',service:'other',url:'',notes:'My result',fileId:file.id,resultId:''},assigned.cookie);
 for(const c of [first.cookie,admin]){
  const d=await data(detailPath,'GET',undefined,c);
  assert.equal(d.student.teacher.id,first.user.id);assert.equal(d.works[0].title,'Saved solution');assert.equal(d.states.find(s=>s.key==='idrok-model-v3').value.projects[0].submission,'My solution');assert(d.activity.length>0);
  assert.equal(await(await call(detailPath+'/files/'+file.id,'GET',undefined,c)).text(),'My student work');
  for(const secret of ['password','recovery','token','email_key'])assert(!Object.hasOwn(d.student,secret));
 }
 for(const path of ['/api/students',detailPath,detailPath+'/files/'+file.id]){
  await call(path,'GET',undefined,undefined,401);await call(path,'GET',undefined,assigned.cookie,403);
 }
 assert.equal((await data('/api/students','GET',undefined,first.cookie)).total,1);
 assert.equal((await data('/api/students','GET',undefined,second.cookie)).total,0);
 assert.equal((await data('/api/students?q=unassigned','GET',undefined,first.cookie)).total,0);
 assert.equal((await data('/api/students','GET',undefined,admin)).total,4);
 await call(detailPath,'GET',undefined,second.cookie,404);await call(detailPath+'/files/'+file.id,'GET',undefined,second.cookie,404);
 await call('/api/admin/students','GET',undefined,first.cookie,403);
 await call('/api/admin/assignments','PUT',{studentId:id,teacherId:second.user.id},first.cookie,403);
 await call('/api/classroom/teachers','GET',undefined,assigned.cookie,403);
 await call('/api/classroom/teachers','GET',undefined,first.cookie,403);
 assert.equal((await data('/api/classroom/teachers?q=secondteacher','GET',undefined,admin)).items[0].id,second.user.id);
 assert.equal((await data('/api/classroom/teachers?q=%25','GET',undefined,admin)).items.length,0);
 await call('/api/classroom/join','POST',{code:otherClass.code},first.cookie,403);
 await call('/api/classroom/join','POST',{code:otherClass.code},assigned.cookie,409);
 await call('/api/classroom/join','POST',{code:classroom.code,studentId:id},unassigned.cookie,403,'https://elsewhere.example');
 await call('/api/classroom/join','POST',{code:classroom.code,studentId:id},unassigned.cookie);
 assert.equal((await data('/api/students','GET',undefined,first.cookie)).total,2);
 assert.equal((await data('/api/classroom','GET',undefined,unassigned.cookie)).teacher.id,first.user.id);
 // Teacher changes and removals take effect for existing sessions and every file URL.
 await call('/api/admin/assignments','PUT',{studentId:id,teacherId:forged.user.id},admin,400);
 await call('/api/admin/assignments','PUT',{studentId:first.user.id,teacherId:second.user.id},admin,404);
 await call('/api/admin/assignments','PUT',{studentId:id,teacherId:second.user.id},admin);
 await call(detailPath,'GET',undefined,first.cookie,404);await call(detailPath+'/files/'+file.id,'GET',undefined,first.cookie,404);
 assert.equal((await data(detailPath,'GET',undefined,second.cookie)).student.id,id);
 assert.equal((await data('/api/students','GET',undefined,first.cookie)).total,1);
 await call('/api/state','PUT',{key:'idrok-demo-v1',revision:1,value:{xp:99,sessions:[]}},assigned.cookie);
 assert.equal((await data('/api/students','GET',undefined,second.cookie)).items[0].xp,99);
 await stop();await start();
 assert.equal((await data('/api/auth/session','GET',undefined,first.cookie)).user.role,'teacher');
 assert.equal((await data('/api/classroom','GET',undefined,first.cookie)).code,classroom.code);
 assert.equal((await data(detailPath,'GET',undefined,second.cookie)).student.teacher.id,second.user.id);
 await call('/api/admin/assignments','PUT',{studentId:id,teacherId:null},admin);
 await call(detailPath,'GET',undefined,second.cookie,404);await call(detailPath+'/files/'+file.id,'GET',undefined,second.cookie,404);
 assert.equal((await data(detailPath,'GET',undefined,admin)).student.teacher,null);
 console.log('PASS 3.6: student/teacher registration, legacy roles, no admin escalation, group codes, enrollment, scoped search/count/detail/files, admin reassignment/removal, CSRF, fresh results and persisted roles/assignments across restart.');
}finally{if(server?.listening)await stop();await rm(dir,{recursive:true,force:true})}
