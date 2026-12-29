import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Code2, FileText, Mic, CheckCircle2, GraduationCap, Menu, X, MessageSquare } from 'lucide-react';
import CareerDiagnostic from './CareerDiagnostic';
import './relaunch.css';

const navLinks = [
  { label: 'Diagnóstico gratis', href: '#diagnostico' },
  { label: 'Qué trabajamos', href: '#rutas' },
  { label: 'Conoce a Isra', href: '#quien-soy' },
  { label: 'Preguntas', href: '#faq' }
];

const pillars = [
  { number: '01', title: 'Haz visible lo que sabes', desc: 'CV, LinkedIn y estrategia de postulación. No mandes el mismo CV como si fueran volantes en el semáforo.', icon: FileText },
  { number: '02', title: 'Construye evidencia', desc: 'Un proyecto real, bien explicado y probado vale más que una lista de tecnologías sin contexto.', icon: Code2 },
  { number: '03', title: 'Aprende a defender tu trabajo', desc: 'Practica entrevistas técnicas y de comportamiento; explica cómo piensas, no solo qué herramientas usas.', icon: Mic }
];

const questions = [
  ['¿A quién le sirve Hackea tu Futuro?', 'A estudiantes de últimos semestres, recién egresados, autodidactas y desarrolladores junior que buscan avanzar en su carrera tecnológica.'],
  ['¿El diagnóstico tiene costo o pide mis datos?', 'No. Puedes obtener una ruta de siete días de acuerdo con tu prioridad y tiempo disponible. No requiere cuenta ni envía tus elecciones al servidor.'],
  ['¿Me garantiza un empleo?', 'No. El objetivo es ayudarte a mejorar tu evidencia, estrategia y preparación. La contratación depende también del mercado, las vacantes y el proceso de selección.'],
  ['¿Qué puedo trabajar con ayuda personalizada?', 'CV, LinkedIn, portafolio y preparación de entrevistas. Antes de contratar, conviene revisar alcance, formato, disponibilidad y costo.'],
  ['¿Ofrecen charlas para universidades?', 'Hackea tu Futuro también contempla charlas y talleres de carrera tech para instituciones educativas. Los temas y condiciones se acuerdan por separado.'],
];

export default function RelaunchLanding({ user, studentAccessEnabled = false, onOpenAuth, onOpenDashboard, onOpenCoachDemo }) {
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const oldTitle = document.title;
    const description = document.querySelector('meta[name="description"]');
    const oldDescription = description?.getAttribute('content');
    const favicon = document.querySelector('link[rel="icon"]');
    const oldFavicon = favicon?.getAttribute('href');
    document.title = 'Hackea tu Futuro | Tu siguiente paso en tecnología';
    description?.setAttribute('content', 'Orientación práctica de carrera tech para estudiantes, recién egresados y juniors: CV, portafolio y entrevistas. Empieza con un diagnóstico gratuito.');
    favicon?.setAttribute('href', '/brand/favicon.svg');
    return () => {
      document.title = oldTitle;
      if (oldDescription != null) description?.setAttribute('content', oldDescription);
      if (oldFavicon != null) favicon?.setAttribute('href', oldFavicon);
    };
  }, []);

  return (
    <div className="htf-relaunch" id="inicio">
      <a className="htf-skip" href="#contenido">Saltar al contenido</a>
      <header className="htf-header">
        <div className="htf-wrap htf-nav">
          <a className="htf-wordmark" href="#inicio" aria-label="Hackea tu Futuro, inicio"><img src="/brand/hackea-tu-futuro.svg" alt="Hackea tu Futuro" width="234" height="50" /></a>
          <button type="button" className="htf-menu-toggle" aria-controls="htf-nav-links" aria-expanded={menuOpen} aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}</button>
          <nav id="htf-nav-links" className={'htf-nav-links' + (menuOpen ? ' open' : '')} aria-label="Navegación principal">
            {navLinks.map((link) => <a href={link.href} key={link.href} onClick={() => setMenuOpen(false)}>{link.label}</a>)}
            {studentAccessEnabled
              ? <button className="htf-account" type="button" onClick={() => { setMenuOpen(false); user ? onOpenDashboard() : onOpenAuth('login'); }}>{user ? 'Mi plataforma' : 'Acceso a alumnos'}</button>
              : <span className="htf-account htf-account-status">Plataforma de alumnos en revisión</span>}
          </nav>
        </div>
      </header>
      <main id="contenido">
        <section className="htf-hero" aria-labelledby="htf-titulo">
          <div className="htf-wrap htf-hero-grid">
            <div>
              <p className="htf-eyebrow"><span className="htf-status" aria-hidden="true"></span> ISRA DEVELOPER / CARRERA TECH</p>
              <h1 id="htf-titulo">Tu título no es una estrategia.<br /><span>Tu futuro sí se construye.</span></h1>
              <p className="htf-lead">¿Estudiaste, te graduaste o estás buscando tu primera chamba tech? Aprende a mostrar lo que sabes, construir proyectos que tengan sentido y preparar entrevistas sin vender humo.</p>
              <div className="htf-actions">
                <a href="#diagnostico" className="htf-button primary">Haz tu diagnóstico gratis <ArrowRight aria-hidden="true" size={20} /></a>
                <a href="#rutas" className="htf-button secondary">Explora las rutas</a>
              </div>
              <p className="htf-note">Sin tarjeta, sin registro y sin promesas mágicas de contratación.</p>
            </div>
            <aside className="htf-hero-card htf-panel" aria-label="Tu ruta de carrera">
              <div className="htf-card-top"><span>PLAN DE ACCIÓN</span><span className="htf-badge">/ 7 DÍAS</span></div>
              <h2>Menos scroll.<br />Más evidencia.</h2>
              <div className="htf-card-steps">
                {pillars.map(({number, title, icon: Icon}) => <div className="htf-card-step" key={number}><Icon size={23} aria-hidden="true" /><span>{title}</span><span className="htf-mini">{number}</span></div>)}
              </div>
              <div className="htf-card-bottom"><CheckCircle2 size={20} aria-hidden="true" /><p>Un paso que puedas hacer hoy. Otro que puedas demostrar mañana.</p></div>
            </aside>
          </div>
        </section>
        <CareerDiagnostic />
        <section id="rutas" className="htf-section" aria-labelledby="rutas-titulo">
          <div className="htf-wrap">
            <p className="htf-eyebrow">No colecciones cursos. Construye.</p>
            <h2 id="rutas-titulo">Tres rutas para avanzar</h2>
            <p className="htf-lead">Cada una tiene ejercicios y acciones para que puedas medir tu progreso. Empieza por la que te está frenando.</p>
            <div className="htf-pillar-grid">
              {pillars.map(({number, title, desc, icon: Icon}) => <article key={number} className="htf-panel htf-pillar"><div><Icon size={29} aria-hidden="true" /><span className="htf-mini">{number}</span></div><h3>{title}</h3><p>{desc}</p></article>)}
            </div>
            <a href="#diagnostico" className="htf-text-link">Encuentra tu siguiente paso <ArrowRight size={18} aria-hidden="true" /></a>
          </div>
        </section>
        <section id="coach-demo" className="htf-section" aria-labelledby="coach-demo-titulo">
          <div className="htf-wrap htf-panel htf-coach-demo">
            <div>
              <p className="htf-eyebrow"><MessageSquare size={16} aria-hidden="true" /> Ejemplos de práctica</p>
              <h2 id="coach-demo-titulo">Conoce la demo guiada del Coach.</h2>
              <p className="htf-lead">Prueba ejemplos predefinidos de preguntas de CV y entrevistas. No está conectada a un modelo de IA y no evalúa tus documentos. No compartas datos personales.</p>
            </div>
            <button className="htf-button secondary" type="button" onClick={onOpenCoachDemo} aria-haspopup="dialog">Abrir demo guiada <ArrowRight size={18} aria-hidden="true" /></button>
          </div>
        </section>
        <section id="quien-soy" className="htf-section" aria-labelledby="mentor-titulo">
          <div className="htf-wrap htf-two-col htf-panel htf-mentor">
            <div className="htf-mentor-copy">
              <p className="htf-eyebrow">QUIÉN ESTÁ DETRÁS</p>
              <h2 id="mentor-titulo">Soy Isra Developer.</h2>
              <p className="htf-lead">Desarrollador full stack y profesional de QA Automation. Construyo software, lo pongo a prueba y comparto las cosas que me hubiera gustado entender cuando empecé.</p>
              <p>Hackea tu Futuro es mi espacio para hablar con honestidad sobre el primer empleo tech, la diferencia entre saber y demostrar, y la necesidad de construir proyectos útiles.</p>
              <p>También trabajo temas de mentoría 1:1, CV y LinkedIn, portafolio y simulación de entrevistas. Los detalles de contratación se confirman antes de cada servicio.</p>
            </div>
            <div className="htf-mentor-tag">
              <span className="htf-mini">HACKEA TU FUTURO / @isra_developer</span>
              <strong>Aprende.<br />Construye.<br /><span>Demuestra.</span></strong>
              <a className="htf-text-link" href="https://www.tiktok.com/@isra_developer" target="_blank" rel="noopener noreferrer">Ver contenido de Isra <ArrowUpRight size={17} aria-hidden="true" /></a>
            </div>
          </div>
        </section>
        <section id="universidades" className="htf-section htf-campus" aria-labelledby="campus-titulo">
          <div className="htf-wrap htf-campus-content">
            <GraduationCap size={36} aria-hidden="true" />
            <div><p className="htf-eyebrow">UNIVERSIDADES E INSTITUCIONES</p><h2 id="campus-titulo">Conecta lo que estudias con lo que construyes.</h2><p>Charlas y talleres sobre primer empleo tech, CV, entrevistas y habilidades prácticas. El contenido y las condiciones se acuerdan según cada institución.</p></div>
          </div>
        </section>
        <section id="faq" className="htf-section" aria-labelledby="faq-titulo">
          <div className="htf-wrap htf-faq">
            <p className="htf-eyebrow">SIN LETRAS CHIQUITAS</p>
            <h2 id="faq-titulo">Preguntas frecuentes</h2>
            {questions.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
          </div>
        </section>
        <section className="htf-final-cta">
          <div className="htf-wrap">
            <h2>Tu próximo proyecto empieza contigo.</h2>
            <a className="htf-button primary" href="#diagnostico">Empieza por tu diagnóstico <ArrowRight size={19} aria-hidden="true" /></a>
          </div>
        </section>
      </main>
      <footer className="htf-footer">
        <div className="htf-wrap htf-footer-inner">
          <img src="/brand/hackea-tu-futuro.svg" alt="Hackea tu Futuro" width="205" height="44" />
          <div><p>Una iniciativa de Isra Developer. Construimos soluciones. Impulsamos futuros.</p><p>© 2027. Educación y orientación de carrera tecnológica.</p></div>
          <a href="https://israweb.chivalroussage2.chatgpt.site/" target="_blank" rel="noopener noreferrer" className="htf-text-link">Estudio Web <ArrowUpRight size={16} aria-hidden="true" /></a>
        </div>
      </footer>
    </div>
  );
}
