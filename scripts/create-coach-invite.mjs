import { randomBytes, createHash } from 'node:crypto';
const code = randomBytes(32).toString('base64url');
console.log('Invitación (guardar fuera del repositorio):', code);
console.log('SHA-256 para COACH_INVITE_HASHES:', createHash('sha256').update(code).digest('hex'));
