import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Briefcase, FileText, Code2, Mic, CheckCircle2 } from 'lucide-react';

const routes = [
  {
    id: 'cv',
    title: 'CV y LinkedIn',
    question: 'Mando CV y no me llaman',
    icon: FileText,
    description: 'Identifica una vacante concreta, mejora tu evidencia y mide tus postulaciones.',
    steps: [
      { title: 'Elige un puesto', body: 'Compara tres vacantes reales de un mismo rol. Anota requisitos repetidos y lo que ya puedes demostrar.' },
      { title: 'Reescribe tu perfil', body: 'Adapta el titular y el resumen. Añade dos proyectos o logros con problema, acción y evidencia; evita inventar experiencia.' },
      { title: 'Aplica con intención', body: 'Envía postulaciones adaptadas y registra fecha, puesto y respuesta para ajustar tu estrategia.' }
    ],
    evidence: 'Un CV de una página enfocado a un rol, titular de LinkedIn actualizado y cinco postulaciones registradas.'
  },
  {
    id: 'portfolio',
    title: 'Portafolio y proyectos',
    question: 'Sé programar, pero no sé qué mostrar',
    icon: Code2,
    description: 'Construye una prueba de tus habilidades, no otro proyecto a medias.',
    steps: [
      { title: 'Acota un problema', body: 'Elige una situación real y una solución pequeña. Escribe qué debe hacer, para quién y tres criterios de aceptación.' },
      { title: 'Construye y comprueba', body: 'Implementa el flujo principal; prueba un caso válido, un error y la vista móvil.' },
      { title: 'Documenta y publica', body: 'Incluye un README con instrucciones, decisiones, capturas y pruebas; prepara una explicación de un minuto.' }
    ],
    evidence: 'Un repositorio con README claro, tres pruebas anotadas y una demo que puedas defender.'
  },
  {
    id: 'interview',
    title: 'Entrevistas',
    question: 'Me llaman, pero me trabo en entrevistas',
    icon: Mic,
    description: 'Practica cómo explicar tus decisiones, resolver problemas y aprender de tus errores.',
    steps: [
      { title: 'Ensaya tu presentación', body: 'Grábate explicando quién eres, qué sabes y qué tipo de problema puedes resolver en 60 segundos.' },
      { title: 'Defiende un proyecto', body: 'Explica una decisión técnica, una alternativa y una prueba. Practica dos preguntas técnicas del puesto elegido.' },
      { title: 'Repite y corrige', body: 'Haz una simulación con alguien o contigo mismo. Identifica dos mejoras y repite las respuestas sin memorizar.' }
    ],
    evidence: 'Una presentación grabada, dos preguntas técnicas practicadas y una lista de mejoras para tu próxima entrevista.'
  }
];

const budgets = [
  { id: '2', label: '2 horas', segments: ['30 min', '60 min', '30 min'] },
  { id: '4', label: '4 horas', segments: ['60 min', '120 min', '60 min'] },
  { id: '6', label: '6 horas', segments: ['90 min', '180 min', '90 min'] }
];

export default function CareerDiagnostic() {
  const [routeId, setRouteId] = useState('');
  const [budgetId, setBudgetId] = useState('4');
  const [result, setResult] = useState(null);
  const resultHeading = useRef(null);
  const firstQuestion = useRef(null);

  useEffect(() => {
    if (result) resultHeading.current?.focus();
  }, [result]);

  const reset = () => {
    setRouteId('');
    setBudgetId('4');
    setResult(null);
    requestAnimationFrame(() => firstQuestion.current?.focus());
  };

  const submit = (event) => {
    event.preventDefault();
    const route = routes.find((item) => item.id === routeId);
    const budget = budgets.find((item) => item.id === budgetId);
    if (route && budget) setResult({ route, budget });
  };

  return (
    <section id="diagnostico" className="htf-section htf-diagnostic" aria-labelledby="diagnostico-titulo">
      <div className="htf-wrap">
        <p className="htf-eyebrow"><Briefcase size={16} aria-hidden="true" /> Tu siguiente paso</p>
        <h2 id="diagnostico-titulo">¿En qué parte te estás atorando?</h2>
        <p className="htf-lead">Dos decisiones y un plan de siete días. No necesitas crear una cuenta ni compartir tu CV, correo o teléfono.</p>
        <form className="htf-diagnostic-form htf-panel" onSubmit={submit}>
          <fieldset>
            <legend>01 / ¿Qué te cuesta más ahora?</legend>
            <div className="htf-route-grid">
              {routes.map((route, index) => {
                const Icon = route.icon;
                return (
                  <label key={route.id} className={'htf-route-option' + (routeId === route.id ? ' selected' : '')}>
                    <input ref={index === 0 ? firstQuestion : null} type="radio" name="route" value={route.id} checked={routeId === route.id} onChange={() => { setRouteId(route.id); setResult(null); }} required />
                    <Icon size={24} aria-hidden="true" />
                    <span className="htf-route-title">{route.title}</span>
                    <span className="htf-route-question">{route.question}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend>02 / ¿Cuánto tiempo tienes esta semana?</legend>
            <div className="htf-budget-grid">
              {budgets.map((budget) => (
                <label key={budget.id} className={'htf-budget-option' + (budgetId === budget.id ? ' selected' : '')}>
                  <input type="radio" name="budget" value={budget.id} checked={budgetId === budget.id} onChange={() => { setBudgetId(budget.id); setResult(null); }} required />
                  {budget.label}
                </label>
              ))}
            </div>
          </fieldset>
          <button className="htf-button primary" type="submit" disabled={!routeId}>Generar mi plan <ArrowRight size={18} aria-hidden="true" /></button>
          <p className="htf-note">Es una orientación educativa basada en tus elecciones, no una evaluación profesional ni una garantía de empleo. Tus respuestas se quedan en esta página.</p>
        </form>
        {result && (
          <section className="htf-result htf-panel" aria-labelledby="resultado-titulo">
            <p className="htf-eyebrow"><CheckCircle2 size={18} aria-hidden="true" /> Ruta de 7 días · {result.budget.label} esta semana</p>
            <h3 id="resultado-titulo" tabIndex={-1} ref={resultHeading}>Tu plan: {result.route.title}</h3>
            <p className="htf-lead">{result.route.description}</p>
            <ol className="htf-step-list">
              {result.route.steps.map((step, index) => (
                <li key={step.title}>
                  <div className="htf-step-number" aria-hidden="true">0{index + 1}</div>
                  <div><span className="htf-mini">DÍAS {['1–2','3–5','6–7'][index]} · {result.budget.segments[index]}</span><h4>{step.title}</h4><p>{step.body}</p></div>
                </li>
              ))}
            </ol>
            <p className="htf-evidence"><strong>Al terminar, deberías tener:</strong> {result.route.evidence}</p>
            <button type="button" onClick={reset} className="htf-button secondary">Elegir otra ruta</button>
          </section>
        )}
      </div>
    </section>
  );
}
