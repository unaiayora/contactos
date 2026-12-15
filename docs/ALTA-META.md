# Conectar la API oficial de WhatsApp (modo coexistencia)

Esta guía sirve para pasar del modo **semiautomático** (por defecto, ya funciona) al modo **automático**. Con la coexistencia, el mismo número sigue funcionando en la app WhatsApp Business del móvil y además lo usa la API.

> ⚠️ Antes de empezar, una advertencia. El alta en Meta tiene varios pasos administrativos, como verificar la empresa y aprobar plantillas, que pueden tardar días. Meta cambia sus pantallas a menudo. Esta guía describe el proceso según la documentación de Meta consultada en diciembre de 2026: si algo no coincide, manda la documentación oficial de Meta.

## Requisitos
- App **WhatsApp Business** actualizada (versión 2.24.17 o superior), con el número que ya usa Diego.
- Una cuenta de Facebook personal de Diego para crear la **cuenta de empresa en Meta** (Meta Business Suite / Business Manager).
- Datos fiscales de la empresa o autónomo, y una web si es posible: ayudan con la verificación.
- **Tarjeta** en Meta para pagar los mensajes de plantilla (los mete él directamente en Meta).
- La app desplegada con HTTPS ([DESPLIEGUE.md](DESPLIEGUE.md)).

## Qué hay que obtener (variables del `.env`)

| Variable | Dónde se consigue |
|---|---|
| `WA_TOKEN` | Token de acceso **permanente** de un *usuario del sistema* de su Business Manager, con permisos `whatsapp_business_messaging` y `whatsapp_business_management` |
| `WA_PHONE_NUMBER_ID` | Id. del número de teléfono (no es el número en sí) |
| `WA_WABA_ID` | Id. de la cuenta de WhatsApp Business |
| `WA_APP_SECRET` | Secreto de la app de Meta (Configuración → Básica) |
| `WA_VERIFY_TOKEN` | Lo inventas tú (`npm run claves` genera uno) y lo pegas igual en Meta al configurar el webhook |

## Pasos
1. **Cuenta de empresa**: crear el portfolio empresarial en business.facebook.com y, si se puede, iniciar la **verificación de la empresa**. Sin verificar se puede empezar con límites más bajos.
2. **App de Meta**: en developers.facebook.com → *Crear app* → tipo *Empresa* → añadir el producto **WhatsApp**.
3. **Conectar el número existente en modo coexistencia.** Meta lo ofrece mediante su *Embedded Signup* con la opción de incorporar usuarios de la app WhatsApp Business: durante el flujo se escanea un código QR desde la app del móvil.
   - **Ruta A (directa):** configurar el Embedded Signup en vuestra propia app de Meta (actuáis como vuestro propio proveedor tecnológico). Es la opción sin intermediarios. Necesita la empresa verificada y seguir la guía *Onboarding WhatsApp Business app users* de Meta.
   - **Ruta B (con proveedor):** usar un proveedor oficial de WhatsApp (BSP) que ofrezca coexistencia. La app funciona sin cambios si el proveedor da acceso a la **Cloud API de Meta** (token y Phone Number ID de Meta). Si el proveedor usa su propia API, hay que adaptar `src/whatsapp/cloud.js`, un cambio pequeño.
4. **Mantener la app del móvil abierta** durante la conexión y la sincronización.
5. **Webhook**: en la app de Meta → WhatsApp → Configuración:
   - URL de devolución de llamada: `https://TU-DOMINIO/webhook` (aparece en Ajustes de la app).
   - Token de verificación: el mismo valor que `WA_VERIFY_TOKEN`.
   - Suscribir los campos: **messages**, **smb_message_echoes**, **history**, **smb_app_state_sync** (y opcionalmente *account_update*).
6. **Plantillas**: crear y enviar a aprobación las plantillas de [PLANTILLAS-META.md](PLANTILLAS-META.md).
7. **Rellenar el `.env`** con las variables `WA_*` y reiniciar la app. En Ajustes debe aparecer «Modo actual: API oficial».
8. **En las 24 h siguientes a la conexión (y una sola vez)**: en Ajustes pulsar **Importar agenda** y luego **Importar historial (6 meses)**. Así la app sabe la fecha del último contacto con cada cliente. Los que no tengan mensajes en esos 6 meses se tratan como «+3 meses» y entran primero en la cola.
9. En Ajustes → *Mensajes de seguimiento / reactivación*, en cada mensaje → *Plantilla de Meta*, escribir el **nombre exacto** de la plantilla aprobada (p. ej. `seguimiento_1`).

## Cómo se comporta en modo API
- **Seguimiento**: si «Seguimiento en automático» está activado, los mensajes salen solos (en horario laboral, con pausas). Las respuestas llegan solas: se para el piloto automático y le avisa al móvil.
- **Reactivación**: por defecto la sigue enviando él con un toque (es lo que elegisteis). Si queréis que salga sola, activad «Reactivación en automático» en Ajustes.
- Lo que escribe **desde el móvil** también queda registrado. Si escribe a alguien de la cola, cuenta para el objetivo del día.
- Un contacto **sin nombre** no puede recibir plantillas con `{{1}}`: queda para enviar con un toque.

## Límites y riesgos a tener en cuenta
- **Límite de mensajes**: una cuenta nueva empieza con 250 contactos distintos cada 24 h (iniciando conversación con plantilla) y sube con el uso y la calidad. La app limita a 200 por defecto.
- **Calidad**: si muchos bloquean o marcan como spam, Meta baja el límite o pausa plantillas. Mensajes personales, pocos y con opción de baja.
- **Coste**: cada plantilla de marketing entregada se cobra, unos 0,06 € en España (tarifas de 2026, consultar las oficiales). Los mensajes desde la app del móvil siguen siendo gratis.
- **Inactividad**: si el móvil principal está ~14 días sin usar WhatsApp Business, Meta desconecta la API.
- Con la coexistencia activa, los **mensajes temporales**, «ver una vez» y las **listas de difusión** se desactivan en los chats individuales.
- **Desconectar**: desde la app del móvil → Ajustes → Cuenta → Plataforma empresarial → Desconectar.

## Consentimiento (RGPD / LSSI)
Los mensajes comerciales necesitan que el contacto haya dado su **consentimiento** (Meta también lo exige). Recomendaciones:
- Escribir solo a quien le dio su número para hablar de su factura.
- Ofrecer la baja: si alguien responde «BAJA», la app lo marca solo y no vuelve a escribirle.
- No importar listas compradas.
