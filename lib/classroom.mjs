import {randomBytes} from 'node:crypto';

const json=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store, private'}});
export function initClassrooms(db){
 db.exec(`CREATE TABLE IF NOT EXISTS teacher_codes(teacher_id TEXT PRIMARY KEY REFERENCES users(id),code TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS student_teachers(student_id TEXT PRIMARY KEY REFERENCES users(id),teacher_id TEXT NOT NULL REFERENCES users(id),assigned_by TEXT NOT NULL REFERENCES users(id),created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS students_by_teacher ON student_teachers(teacher_id);`);
}
export function teacherForCode(db,value){
 if(typeof value!=='string'||!/^[a-f0-9]{12}$/i.test(value.trim()))return null;
 return db.prepare("SELECT u.id,u.name,u.email FROM teacher_codes c JOIN users u ON u.id=c.teacher_id WHERE c.code=? AND u.role='teacher'").get(value.trim().toUpperCase())||null;
}
export function assignedTeacher(db,studentId){
 return db.prepare("SELECT u.id,u.name,u.email FROM student_teachers a JOIN users u ON u.id=a.teacher_id WHERE a.student_id=? AND u.role='teacher'").get(studentId)||null;
}
export function assignStudent(db,studentId,teacherId,actorId){
 db.prepare('INSERT INTO student_teachers(student_id,teacher_id,assigned_by,created) VALUES(?,?,?,?) ON CONFLICT(student_id) DO UPDATE SET teacher_id=excluded.teacher_id,assigned_by=excluded.assigned_by,created=excluded.created').run(studentId,teacherId,actorId,Date.now());
}
function teacherCode(db,teacherId){
 const current=db.prepare('SELECT code FROM teacher_codes WHERE teacher_id=?').get(teacherId);
 if(current)return current.code;
 for(let i=0;i<5;i++){
  const code=randomBytes(6).toString('hex').toUpperCase();
  const added=db.prepare('INSERT OR IGNORE INTO teacher_codes(teacher_id,code) VALUES(?,?)').run(teacherId,code);
  if(added.changes)return code;
 }
 throw new Error('Guruh kodi yaratilmagan.');
}
export function createClassroomHandler(accounts){
 const db=accounts.db;
 return async request=>{
  const user=accounts.user(request);if(!user)return json(401,{error:'Hisobga kiring.'});
  const url=new URL(request.url),path=url.pathname;
  if(request.method==='GET'&&path==='/api/classroom'){
   if(user.role==='teacher')return json(200,{role:user.role,code:teacherCode(db,user.id),total:db.prepare('SELECT count(*) n FROM student_teachers WHERE teacher_id=?').get(user.id).n});
   return json(200,{role:user.role,teacher:user.role==='student'?assignedTeacher(db,user.id):null});
  }
  if(request.method==='GET'&&path==='/api/classroom/teachers'){
   if(user.role!=='admin')return json(403,{error:'Faqat administrator uchun.'});
   const query=(url.searchParams.get('q')||'').slice(0,100),pattern='%'+query.replace(/[\\%_]/g,'\\$&')+'%';
   return json(200,{items:db.prepare("SELECT id,name,email FROM users WHERE role='teacher' AND (name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\') ORDER BY name,id LIMIT 50").all(pattern,pattern)});
  }
  if(!['/api/classroom/join','/api/admin/assignments'].includes(path))return json(404,{error:'Manzil topilmadi.'});
  if(path==='/api/classroom/join'&&user.role!=='student'||path==='/api/admin/assignments'&&user.role!=='admin')return json(403,{error:'Bu amal uchun huquqingiz yo‘q.'});
  if(request.method!==(path==='/api/classroom/join'?'POST':'PUT'))return json(405,{error:'So‘rov turi noto‘g‘ri.'});
  if(request.headers.get('origin')!==url.origin)return json(403,{error:'So‘rov manbasi tasdiqlanmadi.'});
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json(415,{error:'JSON formati kerak.'});
  if(accounts.limited('classroom:'+user.id,30,900000))return json(429,{error:'Juda ko‘p urinish. 15 daqiqadan keyin urinib ko‘ring.'});
  let body;try{body=await request.json()}catch{return json(400,{error:'So‘rov noto‘g‘ri.'})}
  if(path==='/api/classroom/join'){
   if(assignedTeacher(db,user.id))return json(409,{error:'Siz o‘qituvchiga biriktirilgansiz. O‘zgartirish uchun administratorga murojaat qiling.'});
   const teacher=teacherForCode(db,body?.code);if(!teacher)return json(400,{error:'Guruh kodi topilmadi. O‘qituvchingiz bergan kodni tekshiring.'});
   assignStudent(db,user.id,teacher.id,user.id);return json(200,{teacher});
  }
  if(typeof body?.studentId!=='string'||!(body.teacherId===null||typeof body.teacherId==='string'))return json(400,{error:'Talaba va o‘qituvchini tanlang.'});
  const student=db.prepare("SELECT id FROM users WHERE id=? AND role='student'").get(body.studentId);
  if(!student)return json(404,{error:'Talaba topilmadi.'});
  if(body.teacherId===null){db.prepare('DELETE FROM student_teachers WHERE student_id=?').run(student.id);return json(200,{teacher:null})}
  const teacher=db.prepare("SELECT id,name,email FROM users WHERE id=? AND role='teacher'").get(body.teacherId);
  if(!teacher)return json(400,{error:'O‘qituvchi topilmadi.'});
  assignStudent(db,student.id,teacher.id,user.id);return json(200,{teacher});
 };
}
