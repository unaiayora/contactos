# Entregar la app a Diego (10 minutos)

La app no necesita configuración: no hay que editar archivos ni generar claves. La contraseña la crea Diego la primera vez que la abre. Las claves internas (sesión y notificaciones) se generan solas y se guardan en el servidor.

## 1. Publicarla (lo haces tú, una vez)
1. Entra en [render.com](https://render.com) con tu cuenta de GitHub. Si es la primera vez, dale acceso al repositorio `automatizador-contactos`.
2. Pulsa este botón:

   [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/unaiayora/automatizador-contactos)

   o en Render: **New → Blueprint →** elige el repositorio. Render lee `render.yaml` y crea todo: servidor, disco para los datos y HTTPS.
3. Elige método de pago. El plan *Starter* cuesta unos 7 $/mes; el gratuito no guarda los datos entre reinicios. Pulsa **Apply** y espera a que termine (unos 3-5 min).
4. Copia la dirección que te da Render (algo como `https://automatizador-contactos-xxxx.onrender.com`).

> **Importante:** abre la dirección tú mismo justo después de desplegar, o pásasela a Diego en ese momento. **La primera persona que la abre crea la contraseña.**

## 2. Pasarle la app a Diego
Mándale por WhatsApp:

> Te paso tu app de contactos: https://TU-DIRECCION.onrender.com
> 1. Ábrela en el móvil, pon tu nombre y crea una contraseña.
> 2. Instálala: en Android, menú ⋮ → «Instalar aplicación»; en iPhone, Compartir → «Añadir a pantalla de inicio».
> 3. Ábrela desde el icono → Ajustes → Notificaciones → **Activar aquí**.
> 4. Ajustes → Importar contactos → elige el archivo de tu agenda (.vcf).

La propia app le guía en cada paso: tarjeta de instalar, pantalla vacía con «Importar contactos», etc.

## 3. Sus contactos
- **Android**: app Contactos → ⋮ → *Exportar* → archivo `.vcf`. **iPhone**: desde iCloud.com → Contactos → seleccionar todo → *Exportar vCard*.
- Si tiene un Excel con la **fecha del último contacto** de cada cliente, mejor: la app lo usa para saber a quién le toca primero. Columnas: `nombre; teléfono; lista; último contacto`.
- Sin fechas, todos los importados entran como «+3 meses» y se reparten en la cola diaria, unos 40 al día.

## 4. Más adelante: modo automático
Cuando se dé de alta en la API de WhatsApp de Meta ([ALTA-META.md](ALTA-META.md)), se añaden las variables `WA_*` en Render (*Environment*) y la app pasa sola a modo automático.

## Actualizaciones
Cada vez que subes un cambio a GitHub (rama `main`), Render lo despliega solo. Los datos se conservan en el disco y el móvil de Diego coge la versión nueva al reabrir la app.
