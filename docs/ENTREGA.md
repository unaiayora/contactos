# Entregar la app a Diego y a su equipo (gratis)

La app está publicada gratis en **Cloudflare** (plan gratuito, sin tarjeta). Un solo enlace para todos: cada comercial crea su cuenta y tiene **sus propios contactos**.

## El enlace
Mándale a Diego por WhatsApp **solo esto**:

> Te paso tu app de contactos. Ábrela, crea tu cuenta y sigue la guía, son 5 minutos:
> https://contactos.guitarunai.workers.dev/guia

La guía le explica, con los pasos de **su** móvil (Android o iPhone):
1. Crear su cuenta (nombre, email y contraseña) e instalar la app en la pantalla de inicio.
2. Activar los avisos.
3. Sacar la agenda del móvil a un archivo y subirla a la app.
4. Cómo es su día en Hoy, el seguimiento automático y el panel.

Para invitar a un compañero: **Ajustes → Tu cuenta → Invitar a un compañero** (manda el enlace por WhatsApp). El compañero crea su cuenta y no ve nada de Diego.

## Lo que hace
- **Avisos con la app cerrada**: resumen por la mañana, recordatorio por la tarde y «tienes que decidir». Cada cuenta se revisa sola cada 5 minutos.
- **Varios móviles**: con su email entra desde cualquier móvil o el ordenador.
- **Copias de seguridad**: todo se guarda al momento en la nube; además, una copia automática cada día (se guardan 14). En *Ajustes → Copias de seguridad* se puede descargar o recuperar cualquiera; antes de recuperar se guarda cómo estaba.
- **En iPhone**: hay que añadirla a la pantalla de inicio para que lleguen los avisos.

## Si alguien olvida la contraseña
Desde este ordenador (usa la clave de administración guardada en `.nube-admin`, que no se sube a GitHub):

```
npm run nube:password -- email@delcomercial.es ClaveNueva123
```

Sus datos no se tocan. Para borrar la cuenta de alguien que se va (y todos sus datos, sin vuelta atrás): `node scripts/borrar-cuenta.js email@delcomercial.es`.

## Actualizar la app
```
npm test
npm run nube:publicar
```
`nube:publicar` construye y publica en Cloudflare; las claves (sesiones, avisos, administración) se crearon la primera vez y se mantienen. Si cambias de ordenador, antes: `npx wrangler login`.

El enlace antiguo de GitHub Pages (`unaiayora.github.io/contactos`) redirige solo al nuevo.

## Límites del plan gratuito
100.000 peticiones al día y 5 GB de datos en total: sobra para un equipo comercial (cada cuenta hace unas 300 revisiones al día).

---

## Otras versiones del mismo código (opcionales)
- **Con servidor propio** (`npm start`, `Dockerfile`, `render.yaml`): necesaria solo para conectar la **API oficial de WhatsApp** (envío automático). Ver [DESPLIEGUE.md](DESPLIEGUE.md).
- **Solo en el móvil** (`npm run web`): sin cuentas ni avisos, los datos se quedan en un móvil.
