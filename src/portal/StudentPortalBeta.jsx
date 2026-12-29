import React,{useEffect,useState,useRef} from 'react';
import {createClient} from '@supabase/supabase-js';
import {curriculum,lessonIds} from './curriculum';
import {ArrowLeft,BookOpen,CheckCircle2,LockKeyhole,Sparkles,LogOut,ChevronRight} from 'lucide-react';
import '../components/relaunch.css';
import './student-portal.css';
const routes=curriculum;
async function getConfig(){
 const response=await fetch('/api/portal',{cache:'no-store'});
 if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error('Portal no disponible.');
 const body=await response.json();
 if(!body.enabled)return null;
 if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(body.url)||!body.publishableKey?.startsWith('sb_publishable_'))throw Error('Portal no disponible.');
 return body;
}
export default function StudentPortalBeta(){
 const [client,setClient]=useState(null),[phase,setPhase]=useState('loading'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[user,setUser]=useState(null),[progress,setProgress]=useState({}),[error,setError]=useState(''),[busy,setBusy]=useState(false),[tab,setTab]=useState('learn'),[route,setRoute]=useState(routes[0].id),[lesson,setLesson]=useState(routes[0].lessons[0].id);
 const operation=useRef(0),activeRef=useRef(false);
 useEffect(()=>{let live=true;getConfig().then(cfg=>{if(!live)return;if(!cfg){setPhase('closed');return;}setClient(createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false}}));setPhase('login');}).catch(()=>{if(live)setPhase('closed');});return()=>{live=false;operation.current++;};},[]);
 async function login(e){
  e.preventDefault();if(busy||!client)return;setBusy(true);setError('');let seq=++operation.current;
  try{
   const result=await client.auth.signInWithPassword({email:email.trim(),password});
   setPassword('');
   if(result.error||!result.data?.session)throw Error('No se pudo iniciar sesión. Revisa tus credenciales.');
   const verified=await client.auth.getUser();
   const person=verified.data?.user;
   if(verified.error||!person||person.is_anonymous||!person.email_confirmed_at)throw Error('No se pudo verificar la cuenta.');
   const member=await client.from('portal_members').select('user_id,active,adult_confirmed').eq('user_id',person.id).maybeSingle();
   if(member.error)throw Error('No se pudo verificar tu matrícula. Intenta más tarde.');
   if(!member.data?.active||!member.data?.adult_confirmed)throw Error('Esta cuenta no tiene acceso al piloto privado de adultos.');
   const data=await client.from('portal_progress').select('lesson_id,completed').eq('user_id',person.id);
   if(data.error)throw Error('No se pudo cargar tu progreso.');
   if(seq!==operation.current)return;
   activeRef.current=true;setUser(person);setProgress(Object.fromEntries((data.data||[]).filter(x=>lessonIds.includes(x.lesson_id)).map(x=>[x.lesson_id,x.completed===true])));setPhase('ready');setEmail('');
  }catch(err){await client.auth.signOut({scope:'local'}).catch(()=>{});if(seq===operation.current){setError(err.message||'No se pudo iniciar sesión.');setUser(null);setProgress({});setPhase('login');}}
  finally{if(seq===operation.current)setBusy(false);}
 }
 async function logout(){
  activeRef.current=false;++operation.current;setUser(null);setProgress({});setEmail('');setPassword('');setTab('learn');setError('');setPhase('login');setBusy(false);
  await client?.auth.signOut({scope:'local'}).catch(()=>{});
 }
 useEffect(()=>{if(!client)return;const result=client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'&&activeRef.current){activeRef.current=false;++operation.current;setUser(null);setProgress({});setPhase('login');setBusy(false);}});return()=>result.data.subscription.unsubscribe();},[client]);
 async function save(id,value){
  if(!user||busy)return;let seq=operation.current;setBusy(true);setError('');
  try{
   const response=await client.from('portal_progress').upsert({user_id:user.id,lesson_id:id,completed:value},{onConflict:'user_id,lesson_id'}).select('lesson_id,completed').single();
   if(response.error||response.data?.lesson_id!==id||response.data?.completed!==value)throw Error('No se guardó el avance. Intenta de nuevo.');
   if(seq===operation.current)setProgress(p=>({...p,[id]:value}));
  }catch(err){if(seq===operation.current)setError(err.message||'No se guardó el avance.');}
  finally{if(seq===operation.current)setBusy(false);}
 }
 const selected=routes.find(x=>x.id===route),item=selected.lessons.find(x=>x.id===lesson),total=lessonIds.filter(x=>progress[x]).length;
 return <div className="htf-relaunch student-beta"><header className="student-head htf-wrap"><a href="/" className="htf-text-link"><ArrowLeft size={18}/> Hackea tu Futuro</a><span className="htf-badge">BETA PRIVADA</span>{phase==='ready'&&<button onClick={logout} className="htf-button secondary"><LogOut size={17}/> Cerrar sesión</button>}</header>
 {phase!=='ready'?<main className="htf-wrap student-login"><div className="htf-panel student-box"><LockKeyhole size={30}/><p className="htf-eyebrow">HACKEA TU FUTURO / ALUMNOS</p><h1>Tu espacio de aprendizaje.</h1>
 {phase==='loading'?<p role="status">Verificando acceso...</p>:phase==='closed'?<p>El portal privado aún no está habilitado. El diagnóstico gratuito sigue disponible.</p>:<><p>Acceso para cuentas autorizadas, mayores de 18 años. No hay registro abierto durante el piloto.</p><form onSubmit={login}><label>Correo<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Contraseña<input type="password" autoComplete="current-password" required maxLength={256} value={password} onChange={e=>setPassword(e.target.value)}/></label><button type="submit" className="htf-button primary" disabled={busy}>{busy?'Verificando…':'Iniciar sesión'}</button></form>{error&&<p role="alert" className="student-error">{error}</p>}<p className="htf-note">¿No tienes acceso? Solicita una cuenta de prueba a Isra. Tu sesión termina al cerrar o recargar esta página.</p></>}
 <a href="/#diagnostico" className="htf-text-link">Volver al diagnóstico gratuito</a></div></main>:<main className="htf-wrap student-main"><div className="student-welcome"><div><p className="htf-eyebrow">TU PLAN DE ACCIÓN</p><h1>Construye tu siguiente paso.</h1><p>Tres rutas, nueve ejercicios prácticos y evidencia que puedes demostrar.</p></div><div className="htf-panel student-progress"><span>Tu avance</span><strong>{total} / {lessonIds.length}</strong><progress value={total} max={lessonIds.length} aria-label="Avance total"/><p>{Math.round(total/lessonIds.length*100)}% completado</p></div></div>
 <div className="student-tabs" aria-label="Secciones"><button className={tab==='learn'?'active':''} onClick={()=>{setTab('learn');setError('')}}><BookOpen size={18}/> Rutas y ejercicios</button><button className={tab==='coach'?'active':''} onClick={()=>{setTab('coach');setError('')}}><Sparkles size={18}/> AI Coach</button></div>
 {error&&<p role="alert" className="student-error">{error}</p>}
 {tab==='learn'?<div className="student-grid"><nav aria-label="Rutas" className="htf-panel student-route-list">{routes.map(r=><div key={r.id}><button className={'student-route '+(route===r.id?'active':'')} onClick={()=>{setRoute(r.id);setLesson(r.lessons[0].id)}}><span>{r.title}<small>{r.lessons.filter(l=>progress[l.id]).length}/3 ejercicios</small></span><ChevronRight size={18}/></button>{route===r.id&&r.lessons.map(l=><button key={l.id} className={'student-lesson '+(l.id===lesson?'active':'')} onClick={()=>setLesson(l.id)}>{progress[l.id]?<CheckCircle2 size={17}/>:<span className="student-dot"/>}{l.title}</button>)}</div>)}</nav><article className="htf-panel student-article"><span className="htf-eyebrow">{selected.title} · {item.duration} min</span><h2>{item.title}</h2><p>{item.lesson}</p><h3>Ahora practica</h3><p>{item.exercise}</p><h3>Entregable</h3><p>{item.evidence}</p><h3>Comprueba</h3><p>{item.check}</p><button disabled={busy} className="htf-button primary" onClick={()=>save(item.id,!progress[item.id])}>{busy?'Guardando…':progress[item.id]?'Marcar pendiente':'Marcar ejercicio terminado'}</button><p className="htf-note" role="status">{progress[item.id]?'Ejercicio completado y guardado.':'Marca la actividad cuando tengas evidencia.'}</p></article></div>:<StudentCoach client={client}/>}
 <p className="htf-note">Beta educativa privada. Sin cobros, certificados ni promesas de empleo. El avance registrado refleja tu propia práctica.</p>
 </main>}</div>;
}
function StudentCoach({client}){
 const [role,setRole]=useState('qa'),[level,setLevel]=useState('junior'),[goal,setGoal]=useState('interview'),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[answer,setAnswer]=useState(''),[error,setError]=useState('');
 async function ask(e){e.preventDefault();if(!consent||busy)return;setBusy(true);setAnswer('');setError('');
  try{const {data}=await client.auth.getSession();if(!data?.session)throw Error('Inicia sesión nuevamente.');
   const response=await fetch('/api/student-coach',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({role,level,goal,consent})});
   if(!response.headers.get('content-type')?.includes('application/json'))throw Error('El Coach no está disponible.');
   const result=await response.json();if(!response.ok||result.source!=='ai'||typeof result.response!=='string'||!result.response.trim())throw Error(result.error||'El Coach no está disponible.');
   setAnswer(result.response);
  }catch(e){setError(e.message||'No se obtuvo una respuesta.');}finally{setBusy(false);}
 }
 return <section className="htf-panel student-article"><p className="htf-eyebrow"><Sparkles size={17}/> SIMULADOR CON IA</p><h2>Practica con un caso ficticio.</h2><p>Elige un escenario predefinido. No compartas CV, nombres ni información privada. En el plan gratuito Google puede usar los datos para mejorar sus productos; la IA puede equivocarse.</p><form className="student-coach-form" onSubmit={ask}><label>Área<select value={role} onChange={e=>setRole(e.target.value)}><option value="frontend">Frontend</option><option value="backend">Backend</option><option value="fullstack">Full Stack</option><option value="qa">QA Automation</option><option value="data">Datos</option></select></label><label>Nivel<select value={level} onChange={e=>setLevel(e.target.value)}><option value="student">Estudiante adulto</option><option value="graduate">Recién egresado</option><option value="junior">Junior</option></select></label><label>Objetivo<select value={goal} onChange={e=>setGoal(e.target.value)}><option value="interview">Entrevista</option><option value="cv">CV y LinkedIn</option><option value="portfolio">Portafolio</option><option value="plan">Ruta de siete días</option></select></label><label className="student-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Soy mayor de 18 años y acepto enviar este caso ficticio a Gemini.</label><button disabled={busy||!consent} className="htf-button primary">{busy?'Generando…':'Generar orientación'}</button></form>{error&&<p role="alert" className="student-error">{error}</p>}{answer&&<div role="status" className="student-answer"><h3>Orientación generada con IA</h3><p>{answer}</p></div>}</section>;
}
