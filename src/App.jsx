import React,{useState,useEffect,lazy,Suspense} from 'react';
import RelaunchLanding from './components/RelaunchLanding';
import AICoachModal from './components/AICoachModal';
import CoachPilot from './components/CoachPilot';
const CommercialPortal=lazy(()=>import('./portal/CommercialPortal'));
const StudentPortalBeta=lazy(()=>import('./portal/StudentPortalBeta'));
// Keep legacy auth, payments and dashboard disconnected. No build-time flag
// can reenable their simulated account or payment flows in a deployed app.
function PublicRelaunchApp(){
 const [coachOpen,setCoachOpen]=useState(false),[commercial,setCommercial]=useState(false);
 useEffect(()=>{let active=true;fetch('/api/commercial/config',{cache:'no-store'}).then(r=>r.ok&&r.headers.get('content-type')?.includes('application/json')?r.json():null).then(c=>{if(active)setCommercial(c?.enabled===true&&c.mode==='live');}).catch(()=>{});return()=>{active=false;};},[]);
 return <><RelaunchLanding studentAccessEnabled={commercial} onOpenAuth={()=>location.assign("/?portal=alumnos")} onOpenCoachDemo={()=>setCoachOpen(true)}/><AICoachModal isOpen={coachOpen} onClose={()=>setCoachOpen(false)}/></>;
}
export default function App(){
 const params=new URLSearchParams(window.location.search);
 if(params.get('portal')==='alumnos')return <Suspense fallback={<main role="status">Cargando portal…</main>}><CommercialPortal/></Suspense>;
 if(params.get('portal')==='beta')return <Suspense fallback={<main role="status">Cargando portal privado…</main>}><StudentPortalBeta/></Suspense>;
 if(params.get('coach')==='pilot')return <CoachPilot/>;
 return <PublicRelaunchApp/>;
}
