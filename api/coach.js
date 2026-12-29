import { makeCoachHandler } from '../server/coach/handler.js';
import { reserveCoachQuota } from '../server/coach/database.js';
export default { fetch: makeCoachHandler({ reserve:reserveCoachQuota }) };
