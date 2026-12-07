import {useEffect,useState} from 'react';
import {api,type AccountUser} from './account-client';

export type Teacher={id:string;name:string;email:string};
type Classroom={role:string;code?:string;total?:number;teacher?:Teacher|null};

export default function ClassroomPanel({user}:{user:AccountUser}){
 const [data,setData]=useState<Classroom|null>(null),[code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;void api<Classroom>('/api/classroom').then(d=>{if(active)setData(d)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[]);
 async function join(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError('');
  try{const result=await api<{teacher:Teacher}>('/api/classroom/join','POST',{code});setData({role:'student',teacher:result.teacher});setCode('')}
  catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 if(user.role==='admin')return null;
 return <section className="model-card classroom-panel" aria-label={user.role==='teacher'?'Mening guruhim':'Mening o‘qituvchim'}>
  <h3>{user.role==='teacher'?'Talabalarni guruhingizga qo‘shing':'Mening o‘qituvchim'}</h3>
  {error&&<p className="study-alert" role="alert">{error}</p>}
  {!data&&!error&&<p role="status">Guruh ma’lumotlari yuklanmoqda…</p>}
  {data?.role==='teacher'&&<><p>Talabalar ro‘yxatdan o‘tayotganda yoki «Mening o‘qituvchim» bo‘limida ushbu kodni kiritsin.</p><label className="auth-field">Guruh kodi<input readOnly aria-label="Guruh kodi" value={data.code||''} onFocus={e=>e.target.select()}/></label><p>Faqat sizga biriktirilgan talabalar ko‘rinadi. Talabani boshqa o‘qituvchiga administrator o‘tkazishi mumkin.</p></>}
  {data?.role==='student'&&(data.teacher?<><p><strong>{data.teacher.name}</strong> · {data.teacher.email}</p><p>O‘quv natijalaringiz va saqlangan ishlaringiz shu o‘qituvchi hamda administratorga ko‘rinadi. O‘qituvchini almashtirish uchun administratorga murojaat qiling.</p></>:<form onSubmit={join}><p>O‘qituvchingiz bergan guruh kodini kiriting. Kod kiritilguncha natijalaringizni faqat administrator ko‘radi.</p><label className="auth-field">Guruh kodi<input required maxLength={12} autoComplete="off" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="12 belgili kod"/></label><button className="primary-button" disabled={busy}>{busy?'Biriktirilmoqda…':'O‘qituvchiga biriktirish'}</button></form>)}
 </section>;
}

export function AssignmentEditor({studentId,teacher,onSaved}:{studentId:string;teacher:Teacher|null;onSaved:()=>void}){
 const [query,setQuery]=useState(''),[teachers,setTeachers]=useState<Teacher[]>([]),[selected,setSelected]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function search(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');setSelected('');try{setTeachers((await api<{items:Teacher[]}>('/api/classroom/teachers?q='+encodeURIComponent(query))).items)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function save(teacherId:string|null){setBusy(true);setError('');try{await api('/api/admin/assignments','PUT',{studentId,teacherId});onSaved()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <div className="model-card classroom-panel"><h3>O‘qituvchiga biriktirish</h3><p>Hozirgi o‘qituvchi: {teacher?`${teacher.name} · ${teacher.email}`:'Biriktirilmagan'}</p><p>Yangi o‘qituvchi talabaning avvalgi va yangi natijalarini ko‘radi. Avvalgi o‘qituvchining kirish huquqi bekor bo‘ladi.</p>
  <form className="shared-toolbar" onSubmit={search}><input className="shared-search" aria-label="O‘qituvchini qidirish" value={query} onChange={e=>setQuery(e.target.value)} placeholder="O‘qituvchining ismi yoki Gmail manzili"/><button className="secondary-button" disabled={busy}>O‘qituvchini qidirish</button></form>
  <label className="auth-field">O‘qituvchi<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Qidiruv natijasidan tanlang</option>{teachers.map(t=><option key={t.id} value={t.id}>{t.name} — {t.email}</option>)}</select></label><p className="study-footnote">Qidiruvda dastlabki 50 ta o‘qituvchi ko‘rinadi. Kerak bo‘lsa to‘liq Gmail manzilini kiriting.</p>
  <div className="editor-buttons"><button className="primary-button" disabled={busy||!selected} onClick={()=>void save(selected)}>Biriktirishni saqlash</button>{teacher&&<button className="secondary-button" disabled={busy} onClick={()=>void save(null)}>Biriktirishni bekor qilish</button>}</div>{error&&<p className="study-alert" role="alert">{error}</p>}
 </div>;
}
