// Existing HTTP contract: POST /api/ai/chat, { prompt, history } plus Bearer token.
// Only successful exchanges belong in provider history. Demo greeting/errors stay in the UI.
export function buildCoachHistory(pairs = []) {
  return pairs
    .filter(pair => typeof pair?.prompt === 'string' && pair.prompt.trim() && typeof pair?.response === 'string' && pair.response.trim())
    .slice(-6)
    .flatMap(({prompt, response}) => [
      {role:'user', parts:[{text:prompt}]},
      {role:'model', parts:[{text:response}]}
    ]);
}

export async function requestCoachChat({prompt, token, pairs = [], fetchImpl = globalThis.fetch}) {
  const text = typeof prompt === 'string' ? prompt.trim() : '';
  if (!text) return {kind:'invalid', message:'Escribe una pregunta para continuar.'};
  if (text.length > 2000) return {kind:'invalid', message:'Reduce tu pregunta a un máximo de 2,000 caracteres.'};
  if (!token) return {kind:'unavailable', message:'Necesitas una sesión válida para conectar con el Coach.'};

  try {
    const response = await fetchImpl('/api/ai/chat', {
      method:'POST',
      headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`},
      body:JSON.stringify({prompt:text, history:buildCoachHistory(pairs)})
    });
    if (response.status === 404) return {kind:'unavailable', message:'El backend del Coach no está disponible en esta versión.'};
    if (response.status === 401 || response.status === 403) return {kind:'unavailable', message:'La sesión no es válida para el Coach. Vuelve a iniciar sesión.'};
    if (response.status === 429) return {kind:'unavailable', message:'Se alcanzó el límite de consultas. Vuelve a intentarlo más tarde.'};
    if (!response.ok) return {kind:'unavailable', message:'El Coach no está disponible en este momento. No se generó una respuesta.'};
    let data;
    try { data = await response.json(); }
    catch { return {kind:'unavailable', message:'El servidor no devolvió una respuesta válida del Coach.'}; }
    if (typeof data?.response !== 'string' || !data.response.trim()) {
      return {kind:'unavailable', message:'El servidor no devolvió una respuesta válida del Coach.'};
    }
    if (/^\s*\(Modo Offline\)/i.test(data.response)) {
      return {kind:'offline', message:'El modelo de IA todavía no está configurado. Esta consulta no fue respondida por IA.'};
    }
    return {kind:'answer', message:data.response.trim()};
  } catch {
    return {kind:'unavailable', message:'No pudimos conectar con el Coach. Revisa tu conexión y vuelve a intentarlo.'};
  }
}
