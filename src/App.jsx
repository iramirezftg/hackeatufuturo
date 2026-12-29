import React,{useState,lazy,Suspense} from 'react';
import RelaunchLanding from './components/RelaunchLanding';
import AICoachModal from './components/AICoachModal';
import CoachPilot from './components/CoachPilot';
const StudentPortalBeta=lazy(()=>import('./portal/StudentPortalBeta'));
// Keep legacy auth, payments and dashboard disconnected. No build-time flag
// can reenable their simulated account or payment flows in a deployed app.
function PublicRelaunchApp(){
 const [coachOpen,setCoachOpen]=useState(false);
 return <><RelaunchLanding onOpenCoachDemo={()=>setCoachOpen(true)}/><AICoachModal isOpen={coachOpen} onClose={()=>setCoachOpen(false)}/></>;
}
export default function App(){
 const params=new URLSearchParams(window.location.search);
 if(params.get('portal')==='beta')return <Suspense fallback={<main role="status">Cargando portal privado…</main>}><StudentPortalBeta/></Suspense>;
 if(params.get('coach')==='pilot')return <CoachPilot/>;
 return <PublicRelaunchApp/>;
}
