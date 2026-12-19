# Automatizador de contactos (WhatsApp) para comercial de energía

**👉 App para Diego y su equipo (gratis, en Cloudflare):** https://contactos.guitarunai.workers.dev/guia · cómo entregarla y mantenerla: [docs/ENTREGA.md](docs/ENTREGA.md)

El mismo código funciona de tres formas:
- **En la nube (la publicada):** Cloudflare Workers + un Durable Object con SQLite por comercial (`cf/`). Cuentas con email, avisos con la app cerrada y copias diarias. Probar en local: `npm run nube:probar`. Publicar: `npm run nube:publicar`.
- **Con servidor propio:** `npm start` (añade la API oficial de WhatsApp). Ver [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).
- **Solo en el móvil:** `npm run web` (sql.js + IndexedDB, sin cuentas ni avisos).

**Novedades:** análisis de facturas de luz (sube PDF o foto → revisa → elige tarifa → informe para el cliente), «Mi ley de ventas» integrada en el Panel (contadores diarios, ley 1 cada N, mes comercial 27-26, histórico) y estética de su app.

App web instalable en el móvil (PWA) que automatiza el método de trabajo de Diego con sus ~2.000 contactos de WhatsApp Business:

| Antes | Ahora |
|---|---|
| Mensajes de "Seguimiento" uno a uno, recordando a quién tocaba | El 1er mensaje sale al añadir el contacto y los siguientes van en **piloto automático** hasta que responde |
| Bajar hasta el final de la lista de chats para encontrar a quien lleva +3 meses sin hablar | Cada día la app prepara **la cola de los 30 contactos que tocan**, del más antiguo al más reciente |
| Volver a bajar para comprobar quién faltaba | **Contador del objetivo del día** ("17 de 30, faltan 13") y cada enviado sale de la cola |
| Panel hecho a mano | **Panel** con embudo, conversión con márgenes, previsión del mes y probabilidad de llegar al objetivo |

## Cómo funciona

### Lista "Seguimiento"
1. Añade un contacto en **Seguimiento** → el primer mensaje queda listo al momento.
2. Si no responde, cada día (configurable) sale el siguiente mensaje de la secuencia (5 por defecto).
3. Si termina la secuencia sin respuesta → pasa solo a **Posible cliente** (la base).
4. Si responde → **se para el piloto automático** y le llega un aviso al móvil. La app espera a que la conversación termine (12 h sin mensajes, configurable) y entonces le pregunta qué hacer: *lo llevo yo · seguir en automático · posible cliente · cliente · baja*.

### Base "Posible cliente": reactivación a los 3 meses
- Cada día laborable se prepara la cola con los contactos que llevan **más de 3 meses** sin contacto (o sin fecha conocida), los más antiguos primero, hasta el **objetivo diario** (30 por defecto).
- Al enviar, sale de la cola y su reloj vuelve a cero. Lo no enviado caduca y vuelve a entrar otro día.
- Si habla con alguien por otra vía ("Ya hablé con él"), también cuenta para el objetivo.
- Cada contacto recibe una variante distinta del mensaje, elegida al azar, para que no reciban todos el mismo texto.

### Dos modos de conexión con WhatsApp
| | Semiautomático (por defecto) | API oficial (coexistencia) |
|---|---|---|
| Cómo se envía | Botón **Enviar por WhatsApp** → se abre el chat con el texto escrito → él pulsa enviar | Sale solo, en horario laboral, con pausas aleatorias |
| Respuestas | Las marca él ("Ya respondió") | Se detectan solas (webhooks) + aviso al móvil |
| Coste | 0 € | ~0,06 € por mensaje de plantilla (marketing, España) |
| Riesgo de bloqueo | Ninguno (es él quien envía) | Bajo si los mensajes son buenos (límites y pausas incluidos) |
| Requisitos | Ninguno | Alta en Meta (ver [docs/ALTA-META.md](docs/ALTA-META.md)) |

La app funciona desde el primer día en modo semiautomático. Al rellenar las variables `WA_*` del `.env` pasa a modo API sin cambiar nada más. Con la API conectada, la app de WhatsApp Business del móvil sigue funcionando como siempre.

### Protecciones anti-bloqueo (modo API)
Solo días y horas laborables · pausa aleatoria de 45-150 s entre envíos · tope de contactos distintos en 24 h (200, por debajo del límite inicial de Meta de 250) · pausa automática de 1 h si fallan 3 envíos seguidos · si la API falla, el mensaje pasa a envío manual · quien responde "BAJA" no vuelve a recibir mensajes.

## Puesta en marcha

Requisitos: **Node.js 22.16 o superior** (usa la base de datos SQLite integrada en Node, sin instalar nada más).

```powershell
npm install
npm start                   # http://localhost:3000
```

No hace falta archivo `.env`. La primera vez que se abre la app pide el nombre y crea la contraseña. Las claves de sesión y de notificaciones se generan solas y se guardan en la base de datos. El `.env` (ver `.env.example`) solo hace falta para fijar valores a mano o para conectar la API de WhatsApp.

- Entrega en un clic (Render): [docs/ENTREGA.md](docs/ENTREGA.md)
- Otras formas de desplegar (VPS, Railway…): [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md)
- Conectar la API oficial de WhatsApp: [docs/ALTA-META.md](docs/ALTA-META.md) y [docs/PLANTILLAS-META.md](docs/PLANTILLAS-META.md)
- Guía de uso para Diego: [docs/GUIA-USO.md](docs/GUIA-USO.md)
- Lo que hay que pedirle / decidir con él: [docs/CHECKLIST-DIEGO.md](docs/CHECKLIST-DIEGO.md)

## Pruebas

```powershell
npm test
```

32 pruebas automáticas cubren la secuencia de seguimiento, la cola diaria, las decisiones, los webhooks de WhatsApp (mensajes, ecos del móvil, historial, agenda, estados), el envío por API (con pausas y fallos), el panel, la importación, el primer arranque y la API HTTP.

## Estructura

```
src/
  server.js            servidor web, login, webhook de Meta
  db.js                base de datos (SQLite) y mensajes iniciales
  ajustes.js           ajustes configurables con sus valores por defecto
  contactos.js         contactos y mensajes
  plantillas.js        textos con {nombre} / {mi_nombre}
  engine/seguimiento.js  secuencia de Seguimiento, respuestas y decisiones
  engine/cola.js         cola diaria de reactivación (+3 meses) y objetivo
  engine/planificador.js bucle cada 30 s + avisos del día
  whatsapp/cloud.js      cliente de la API oficial (Cloud API v27)
  whatsapp/webhook.js    webhooks: messages, smb_message_echoes, history, smb_app_state_sync
  whatsapp/envios.js     envíos automáticos con protecciones
  stats.js             indicadores del panel
  importar.js          importación CSV / vCard y exportación
  push.js              notificaciones al móvil (Web Push)
public/                app (PWA): Hoy, Contactos, Panel, Ajustes
test/                  pruebas (node --test)
```
