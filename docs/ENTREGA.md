# Entregar la app a Diego (gratis, sin hacer nada)

La app está publicada gratis en **GitHub Pages** y funciona **entera dentro del móvil**: no hay servidor, ni cuentas, ni contraseñas, ni pagos.

## El enlace
Mándale a Diego por WhatsApp **solo esto**:

> Te paso tu app de contactos. Ábrela y sigue los pasos de la guía, son 5 minutos:
> https://unaiayora.github.io/contactos/guia.html

La guía le explica, con los pasos de **su** móvil (Android o iPhone):
1. Abrir la app, instalarla en la pantalla de inicio y poner su nombre.
2. Sacar la agenda del móvil a un archivo y subirla a la app (sus contactos de WhatsApp Business son los de la agenda).
3. Cómo es su día en la pestaña Hoy, el seguimiento automático y el panel.

La app sola está en https://unaiayora.github.io/contactos/ (la guía tiene el botón **Abrir mi app**).

## Lo que conviene que sepa
- **Sus datos están solo en su móvil.** Nadie más los ve, ni tú. La app le recuerda cada semana **descargar una copia** (un toque) para guardarla en Drive, iCloud o en un chat consigo mismo. Si cambia de móvil, la recupera en *Ajustes → Copias de seguridad*.
- **En iPhone**: primero añadirla a la pantalla de inicio y usarla siempre desde el icono (Safari y el icono guardan los datos por separado). La app se lo avisa.
- **Sin avisos con la app cerrada**: sin servidor no se pueden mandar notificaciones. Tiene que abrirla cada mañana; ahí está todo lo del día.
- **Un solo móvil**: los datos no se comparten entre dispositivos.

## Actualizaciones
Cada cambio que se sube a GitHub (rama `main`) se publica solo en un par de minutos (*Actions → Publicar app*), después de pasar las pruebas. Sus datos no se tocan: la app nueva sigue leyendo los que tiene en el móvil.

---

## Alternativa con servidor (opcional)
Si algún día quiere **avisos con la app cerrada**, usarla en varios dispositivos o conectar la **API oficial de WhatsApp** (envío automático), está la versión con servidor del mismo código (`npm start`, `Dockerfile`, `render.yaml`). Ver [DESPLIEGUE.md](DESPLIEGUE.md): en Render Free necesita un token de GitHub para guardar los datos (`COPIA_GITHUB_TOKEN`, `COPIA_GITHUB_REPO`); con un plan con disco no necesita nada más.
