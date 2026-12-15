# Entregar la app a Diego (10 minutos)

La app no necesita configuración: no hay que editar archivos ni generar claves. La contraseña la crea Diego la primera vez que la abre. Las claves internas (sesión y notificaciones) se generan solas y se guardan en el servidor.

## 1. Publicarla (lo haces tú, una vez)
1. Entra en [render.com](https://render.com) con tu cuenta de GitHub. Si es la primera vez, dale acceso al repositorio `automatizador-contactos`.
2. Pulsa este botón:

   [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/unaiayora/automatizador-contactos)

   o en Render: **New → Blueprint →** elige el repositorio. Render lee `render.yaml` y crea todo: servidor, disco para los datos y HTTPS.
3. Elige método de pago. El plan *Starter* cuesta unos 7 $/mes; el gratuito no guarda los datos entre reinicios. Pulsa **Apply** y espera a que termine (unos 3-5 min).
4. Render te da la dirección de la app: **https://contactos-diego.onrender.com** (si ese nombre ya estuviera cogido, Render le añade unas letras; la verás arriba en el panel del servicio).

> **Importante:** abre la dirección tú mismo justo después de desplegar, o pásasela a Diego en ese momento. **La primera persona que la abre crea la contraseña.**

## 2. Pasarle la app a Diego: un solo enlace
Mándale por WhatsApp **solo esto**:

> Te paso tu app de contactos. Ábrelo y sigue los pasos, son 5 minutos:
> https://contactos-diego.onrender.com/guia

Esa página (no pide contraseña) le explica todo, con los pasos de **su** móvil (Android o iPhone):
1. Abrir la app, poner su nombre y crear la contraseña.
2. Instalarla en el móvil y activar los avisos.
3. Sacar la agenda del móvil a un archivo y subirla a la app (sus contactos de WhatsApp Business son los de la agenda).
4. Cómo es su día en la pestaña Hoy, cómo funciona el seguimiento automático y el panel.

Dentro de la app también tiene una lista de **Primeros pasos** que se va tachando sola, y un botón **?** que lleva a la guía.

## 3. Sus contactos
- **Android**: app Contactos → ⋮ → *Exportar* → archivo `.vcf`. **iPhone**: desde iCloud.com → Contactos → seleccionar todo → *Exportar vCard*.
- Si tiene un Excel con la **fecha del último contacto** de cada cliente, mejor: la app lo usa para saber a quién le toca primero. Columnas: `nombre; teléfono; lista; último contacto`.
- Sin fechas, todos los importados entran como «+3 meses» y se reparten en la cola diaria, unos 40 al día.

## 4. Más adelante: modo automático
Cuando se dé de alta en la API de WhatsApp de Meta ([ALTA-META.md](ALTA-META.md)), se añaden las variables `WA_*` en Render (*Environment*) y la app pasa sola a modo automático.

## Si olvida la contraseña
En Render → el servicio → **Environment** → añade `APP_PASSWORD` con una nueva → *Save*. Se reinicia y entra con esa. No se pierde ningún dato.

## Actualizaciones
Cada vez que subes un cambio a GitHub (rama `main`), Render lo despliega solo. Los datos se conservan en el disco y el móvil de Diego coge la versión nueva al reabrir la app.
