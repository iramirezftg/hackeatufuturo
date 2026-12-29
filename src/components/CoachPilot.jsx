import React, { useEffect, useState } from 'react';
import { ROLES, LEVELS, GOALS } from '../../server/coach/options';
import './relaunch.css';
import './coach-pilot.css';

export default function CoachPilot(){
  const [enabled,setEnabled]=useState(null);
  const [code,setCode]=useState('');
  const [role,setRole]=useState('frontend');
  const [level,setLevel]=useState('junior');
  const [goal,setGoal]=useState('interview');
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [answer,setAnswer]=useState('');
  const [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/coach',{signal:controller.signal,cache:'no-store'})
      .then(r=>r.ok?r.json():{enabled:false})
      .then(data=>setEnabled(data.enabled===true))
      .catch(()=>{if(!controller.signal.aborted)setEnabled(false);});
    return ()=>controller.abort();
  },[]);
  async function submit(event){
    event.preventDefault();
    if(busy||!consent||!enabled)return;
    setBusy(true);setAnswer('');setError('');
    try{
      const result=await fetch('/api/coach',{
        method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer '+code.trim()},
        body:JSON.stringify({role,level,goal,consent}), signal:AbortSignal.timeout(35000)
      });
      const data=await result.json();
      if(!result.ok)throw new Error(
        result.status===401?'Revisa tu invitación.':
        result.status===429?'Llegaste al límite de consultas. Vuelve más tarde.':
        result.status===422?'No se generó contenido para este escenario. Elige otro objetivo.':
        result.status===400?'Selecciona un escenario y acepta las condiciones.':
        'El Coach no está disponible. No se generó una respuesta.');
      if(data.source!=='ai'||typeof data.response!=='string'||!data.response.trim())throw new Error('El servidor no devolvió una respuesta válida.');
      setAnswer(data.response);
    }catch(err){
      setError(err.name==='TimeoutError'?'La consulta tardó demasiado. No se generó una respuesta.':
        err.message==='Failed to fetch'?'No pudimos conectar. No se generó una respuesta.':
        err instanceof SyntaxError?'El servidor no devolvió una respuesta válida.':err.message);
    } finally {setBusy(false);}
  }
  function reset(){setCode('');setConsent(false);setAnswer('');setError('');}
  return <main className="htf-relaunch coach-pilot">
    <div className="htf-wrap coach-pilot-wrap">
      <a href="/" className="htf-wordmark"><img src="/brand/hackea-tu-futuro.svg" alt="Hackea tu Futuro" width="234" height="50"/></a>
      <p className="htf-eyebrow">HACKEA TU FUTURO / LABORATORIO PRIVADO</p>
      <h1>AI Coach <span>· Piloto</span></h1>
      <p className="htf-lead">Practica con un perfil ficticio: recibe una orientación generada por IA y un siguiente paso concreto.</p>
      {enabled!==true?<section className="htf-panel pilot-card" role="status">
        <h2>{enabled===null?'Comprobando configuración…':'Piloto no habilitado'}</h2>
        <p>{enabled===null?'Un momento.':'La configuración del modelo y las cuotas aún no está disponible. No se generó ninguna respuesta.'}</p>
        <a href="/#diagnostico" className="htf-button secondary">Volver al diagnóstico gratuito</a>
      </section>:<section className="htf-panel pilot-card">
        <form onSubmit={submit}>
          <label htmlFor="pilot-code">Invitación privada</label>
          <input id="pilot-code" type="password" value={code} onChange={e=>setCode(e.target.value)} required autoComplete="off" maxLength={43} pattern="[A-Za-z0-9_\-]{43}" disabled={busy}/>
          <div className="pilot-fields">
            {[['Área','role',ROLES,role,setRole],['Nivel','level',LEVELS,level,setLevel],['Objetivo','goal',GOALS,goal,setGoal]].map(([label,key,options,value,setter])=>
              <div key={key}><label htmlFor={'pilot-'+key}>{label}</label><select id={'pilot-'+key} value={value} onChange={e=>setter(e.target.value)} disabled={busy}>{Object.entries(options).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>)}
          </div>
          <div className="pilot-disclosure"><strong>Prueba privada para mayores de 18 años.</strong><p>Solo casos ficticios y opciones predefinidas. El escenario se envía a Google Gemini; en su servicio gratuito Google puede usar entradas y respuestas para mejorar sus productos. No introduzcas nombres, CV, correo ni datos confidenciales. El sitio no guarda conversaciones; solo contadores de uso. La IA puede equivocarse.</p><a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">Términos de Gemini</a></div>
          <label className="pilot-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={busy} required/> Soy mayor de 18 años y acepto enviar este caso ficticio al proveedor.</label>
          <div className="htf-actions"><button className="htf-button primary" disabled={busy||!consent||code.length!==43}>{busy?'Generando orientación…':'Generar orientación'}</button><button type="button" className="htf-button secondary" onClick={reset} disabled={busy}>Borrar sesión</button></div>
        </form>
        {error&&<p className="pilot-error" role="alert">{error}</p>}
        {answer&&<article className="pilot-answer" aria-live="polite"><p className="htf-eyebrow">RESPUESTA GENERADA POR IA</p><div>{answer}</div><p className="htf-note">Verifica las recomendaciones. No es una evaluación ni una garantía de empleo.</p></article>}
      </section>}
    </div>
  </main>;
}
