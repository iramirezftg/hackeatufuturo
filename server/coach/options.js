export const ROLES = {
  frontend:'Frontend', backend:'Backend', fullstack:'Full Stack',
  qa:'QA Automation', data:'Datos'
};
export const LEVELS = { student:'Estudiante adulto', graduate:'Recién egresado', junior:'Junior' };
export const GOALS = {
  cv:'CV y LinkedIn', portfolio:'Proyecto de portafolio',
  interview:'Simulación de entrevista', plan:'Plan de acción de 7 días'
};
export function validScenario(data) {
  return data !== null && typeof data === 'object' && !Array.isArray(data)
    && Object.keys(data).length === 4 && data.consent === true
    && typeof data.role === 'string' && Object.hasOwn(ROLES,data.role)
    && typeof data.level === 'string' && Object.hasOwn(LEVELS,data.level)
    && typeof data.goal === 'string' && Object.hasOwn(GOALS,data.goal);
}
