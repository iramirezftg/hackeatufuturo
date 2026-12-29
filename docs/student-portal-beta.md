# Hackea tu Futuro — portal de aprendizaje (beta privada)
## Alcance y criterio de lanzamiento
La landing y el diagnóstico público siguen funcionando sin cuenta. El portal en `?portal=beta` necesita una cuenta de Supabase Auth previamente autorizada y una matrícula activa. No hay registro abierto ni contraseñas de prueba; nunca se inventa sesión, progreso, pago ni certificado. Tres rutas de práctica originales, cada una con tres ejercicios, entregable y autoevaluación, y progreso independiente por alumno. El Coach real únicamente procesa escenarios ficticios predefinidos con consentimiento de adulto y límites persistentes. No almacenar los textos de IA.
- El estado de la matrícula es controlado por el propietario; el alumno solo lee la suya.
- El progreso pertenece a `auth.uid()`; solo está permitido modificar ejercicios reconocidos, de la cuenta activa.
- No se incluyen contraseñas, claves de servicio ni tokens en el bundle público. En beta la sesión vive en memoria y se requiere volver a iniciar sesión si se recarga.
- Portal legado permanece retirado: el código anterior no cumple los criterios de lanzamiento (sesiones ficticias, estado de lección global, pago sin comprobación de webhook, etc.). No se instalan datos de seed ni migran usuarios históricos sin autorización.
- Comunidad, mentorías con agenda real, certificados acreditables, sandbox de código y cobros requieren un siguiente incremento con pruebas y política de privacidad específica; no se presentan como activos.
- Vercel Hobby es personal/no comercial. No activar cobros o uso comercial; antes de un lanzamiento comercial, elegir hosting permitido y confirmar precio, términos, privacidad, facturación y Stripe verificado. No usar facturación de prueba para simular una venta.
## Contrato
GET /api/portal: devuelve {enabled:false} o {enabled:true,url,publishableKey}; jamás expone clave privada. Solo en Preview exacto feat/coach-private-pilot y PORTAL_ENABLED=true.
POST /api/student-coach: Authorization Bearer (JWT de Auth; validación de usuario por proveedor, matrícula activa y adulto confirmado); JSON exacto {role,level,goal,consent:true}, 2 KiB; en success {response,source:"ai"}. 401 sesión inválida, 403 no matriculado/no adulto, 400 caso inválido, 429 cuota, 503 integración no disponible. Nunca se usa la llave de invitación como sesión de alumno. Comparte presupuesto global con piloto; hash del UUID opaco con prefijo.
## Activación privada
1. Aplicar db/portal/001_student_portal.sql al proyecto de prueba autorizado, verificar políticas, no abrir registro público.
2. Usuario propietario administra su cuenta de Auth por método seguro y crea matrícula de prueba para adultos; no guardar contraseña en código o chat. No activar emails masivos.
3. PORTAL_ENABLED=true solo branch Preview. Verificar con dos cuentas de prueba: aislamiento, cierre y expiración de sesión, progreso después de volver a entrar, errores de API sin falso éxito y prácticas ficticias.
4. Revisar datos, privacidad, términos, costo y alcance comercial antes de activar producción.
