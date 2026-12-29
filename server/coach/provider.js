import { ROLES, LEVELS, GOALS } from './options.js';

export class CoachError extends Error {
  constructor(status, message) { super(message); this.status=status; }
}
const unavailable = () => new CoachError(503,'El Coach no está disponible ahora. No se generó una respuesta.');
export function createGemini({ apiKey, model, fetchImpl=fetch, baseUrl='https://generativelanguage.googleapis.com', timeoutMs=24000, report=console.warn }) {
  return async ({ role, level, goal }) => {
    const instructions = 'Eres el coach de carrera de Hackea tu Futuro, para adultos en tecnología. Responde en español mexicano, directo, útil y motivador, con máximo 5 puntos y una acción verificable. Trabajas con perfiles ficticios, nunca inventes una experiencia de quien consulta, datos de mercado, puntuaciones de CV, probabilidades de contratación ni promesas de empleo. No pidas información personal. No sugieras pagar ni compartir datos privados. Si es entrevista, da una pregunta y criterios de evaluación sin afirmar que se evaluó una respuesta. Si es proyecto, problema, entregable, prueba y README. Si es CV, un ejemplo ficticio y cómo verificarlo. Si es ruta, pasos concretos de 7 días. No uses enlaces inventados ni formato HTML.';
    let result;
    try {
      result = await fetchImpl(`${baseUrl}/v1beta/models/${model}:generateContent`, {
        method:'POST', headers:{ 'Content-Type':'application/json', 'x-goog-api-key':apiKey },
        redirect:'error', signal:AbortSignal.timeout(timeoutMs),
        body:JSON.stringify({
          systemInstruction:{parts:[{text:instructions}]},
          contents:[{role:'user',parts:[{text:`Escenario ficticio: área ${ROLES[role]}, nivel ${LEVELS[level]}, objetivo ${GOALS[goal]}. Propón una práctica concreta y un siguiente paso.`}]}],
          generationConfig:{maxOutputTokens:650, temperature:0.6, candidateCount:1}
        })
      });
      if (result.status === 429) throw new CoachError(429,'El proveedor alcanzó su cuota. Intenta más tarde.');
      if (!result.ok) { report('coach_gemini_http_status',Number(result.status)); throw unavailable(); }
      const payload = await result.json();
      const candidate=payload?.candidates?.[0];
      if (payload?.promptFeedback?.blockReason || ['SAFETY','PROHIBITED_CONTENT','BLOCKLIST','RECITATION','SPII'].includes(candidate?.finishReason))
        throw new CoachError(422,'La IA no pudo responder a este escenario. Elige otro objetivo.');
      if (!candidate || !['STOP','MAX_TOKENS'].includes(candidate.finishReason)) throw unavailable();
      const text=candidate.content?.parts?.filter(part=>!part.thought && typeof part.text==='string').map(part=>part.text).join('\n').trim();
      if (!text || text.length>12000) throw unavailable();
      return text;
    } catch (error) {
      if (error instanceof CoachError) throw error;
      report('coach_gemini_unavailable');
      throw unavailable();
    }
  };
}
