# Hackea tu Futuro — piloto privado de AI Coach

## Alcance
Piloto de desarrollo **solo por invitación, adultos** y con escenarios ficticios. No habilita el portal de alumnos, Stripe, sandbox, reclutamiento ni revisión de CV reales. No se ofrece al público mientras no se confirmen el proveedor, su plan, sus términos y el alojamiento. La landing/diagnóstico continúan intactos.

El piloto genera orientación en español (ruta de 7 días, ejercicio de CV, proyecto, simulación de entrevista) usando únicamente opciones enumeradas. No acepta archivos, nombres, correo, CV ni texto libre. No almacena respuestas ni conversaciones. Solo se contabilizan consultas con fecha UTC e identificador hash de la invitación. El modelo puede equivocarse: revisar sus sugerencias, no promete empleo.

## Contrato
- GET /api/coach: 200 `{"enabled":true|false}`, indica configuración, **no** prueba de disponibilidad del proveedor. Sin secretos.
- POST /api/coach: autenticación Bearer con una invitación aleatoria de 32 bytes (base64url), TLS y JSON; cuerpo exacto: `{"role":"frontend","level":"junior","goal":"interview","consent":true}`. Rol: frontend/backend/fullstack/qa/data; nivel: student/graduate/junior; objetivo: cv/portfolio/interview/plan. El consentimiento confirma adulto, caso ficticio y envío a Gemini.
- 200 `{"response":"...", "source":"ai"}` únicamente respuesta textual real, nunca una simulación.
- 400 `{"error":"..."}` JSON inválido, campo extra, opción inválida, sin consentimiento; 401 invitación ausente/incorrecta; 413 límite cuerpo (2 KiB); 415 tipo contenido; 405 método; 422 bloqueo contenido; 429 límite local/proveedor; 503 deshabilitado, DB, credenciales, modelo, timeout o upstream no utilizable. Sin datos de error del proveedor, sin reintentos automáticos. Cache-Control no-store.
- Cuotas globales 20 solicitudes/día, 100/mes; 5/día/invitación. Las llamadas al proveedor fallidas cuentan; reserva atómica antes de invocar. Sin DB no se genera. Límites de salida 650 tokens; no herramientas externas, búsqueda ni archivos.
- `?coach=pilot` es la interfaz privada; conoce la URL cualquier persona, pero el acceso efectivo requiere invitación; no se enlaza públicamente.

## Activación — todavía pendiente
1. Revisar que Vercel es un plan permitido para el uso previsto y sin cargos adicionales; **no** habilitar monetización en Hobby. Ver [Vercel Hobby](https://vercel.com/docs/plans/hobby). No dar de alta tarjeta, suscripción o facturación.
2. PostgreSQL persistente dedicado (plan/cuotas/costo verificados). Ejecutar `db/coach/001_quota.sql` y `db/coach/002_quota_rpc.sql` como propietario en el nuevo proyecto Supabase dedicado. El backend llama a la función atómica mediante HTTPS; solo service_role tiene permiso de ejecución, sin acceso directo a las tablas. No migrar ni borrar datos del portal legado.
3. Confirmar en AI Studio que el proyecto y modelo seleccionado tienen cuota accesible sin facturación; el modelo debe admitir generateContent. Consultar [modelos](https://ai.google.dev/gemini-api/docs/models), [precio](https://ai.google.dev/gemini-api/docs/pricing) y [términos](https://ai.google.dev/gemini-api/terms). Google utiliza contenido gratuito para mejorar sus servicios; no enviar datos personales, confidenciales ni de menores. No usar cuenta de trabajo ajena. Mantener este piloto solo para el propietario adulto y ejemplos sintéticos; evaluar privacidad y edad antes de ampliar acceso.
4. Crear individualmente una invitación de 256 bits con `node scripts/create-coach-invite.mjs`; entregar el valor por canal privado al propietario, guardar solo el SHA-256 en `COACH_INVITE_HASHES` (separados por coma). Rotar para revocar invitaciones. Variables **server-only**, no VITE_.
5. Variables: `COACH_ENABLED=false` (predeterminado), `COACH_SUPABASE_URL`, `COACH_SUPABASE_PROJECT_REF`, `COACH_SUPABASE_SECRET_KEY`, `COACH_INVITE_HASHES`, `GEMINI_API_KEY`, `GEMINI_MODEL` (ID exacto verificado, no se fija un modelo retirado). No subir .env ni tokens. Activar solo en entorno preview/piloto cuando DB, cuota y términos estén confirmados. Una llamada ficticia de extremo a extremo debe devolver source=ai; comprobar 401, 429, 503, apagar y verificar. No confundir prueba simulada con real.

## Pruebas
`npm run test:coach`: motor PostgreSQL local embebido, endpoint HTTP y proveedor HTTP de prueba; no usan API real ni facturación. `npm run build` comprueba el frontend. Ejecutar sobre deploy de preview antes de activar. La ausencia de credenciales hace que el endpoint esté cerrado.

El contrato también está en `docs/coach-openapi.yaml`; se puede importar a Postman. Para comprobar UI: `npx playwright install chromium` y `npm run test:coach:ui` (o `CHROMIUM_PATH=/ruta/chromium` para un binario instalado).

Para la integración Supabase Free de Vercel, nombrar la conexión COACH, solo Preview. El servidor utiliza HTTPS con verificación TLS estándar y exige que el host sea el del proyecto Supabase aislado, con la clave sb_secret_ únicamente en el servidor. La activación se limita a la rama feat/coach-private-pilot. Las tablas mantienen RLS y revocación de permisos de roles API; la única función de reserva es SECURITY DEFINER con búsqueda segura y EXECUTE exclusivo de service_role (además del propietario).
