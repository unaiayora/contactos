# Entregar la app a Diego (gratis, 15 minutos)

Coste: **0 €**. Se usa el plan gratuito de Render y los datos se guardan en un repositorio privado de GitHub. La contraseña la crea Diego la primera vez que abre la app. Las claves internas (sesión y notificaciones) se generan solas.

## 1. Publicarla (lo haces tú, una vez)

### 1.1 Crea la llave para guardar los datos (2 min)
El plan gratis de Render no guarda archivos: cada vez que se reinicia, empieza de cero. Por eso la app guarda una copia de sus datos cada 2 minutos en tu repositorio privado **unaiayora/contactos-diego-datos** (ya está creado) y la recupera sola al arrancar. Para eso necesita un token de GitHub que **solo** pueda tocar ese repositorio:

1. Abre https://github.com/settings/personal-access-tokens/new
2. **Token name**: `copias contactos diego`.
3. **Expiration**: la más larga que te deje (o *No expiration*). Apúntate la fecha: si caduca, la app deja de arrancar hasta que pongas uno nuevo.
4. **Repository access** → *Only select repositories* → **contactos-diego-datos**.
5. **Permissions** → *Repository permissions* → **Contents** → *Read and write*. Nada más.
6. **Generate token** y copia el token (empieza por `github_pat_`). Solo se ve una vez.

### 1.2 Despliega en Render (5 min)
1. Entra en [render.com](https://render.com) con tu cuenta de GitHub (plan gratuito, *Hobby*). Si te pregunta, dale acceso al repositorio `automatizador-contactos`.
2. Pulsa este botón:

   [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/unaiayora/automatizador-contactos)

   o en Render: **New → Blueprint →** elige el repositorio.
3. Te pide dos valores:
   - **COPIA_GITHUB_REPO**: `unaiayora/contactos-diego-datos`
   - **COPIA_GITHUB_TOKEN**: el token del paso 1.1
4. Pulsa **Apply** y espera a que termine (3-5 min). El plan es *Free*: no pide tarjeta para esto.
5. Render te da la dirección de la app: **https://contactos-diego.onrender.com** (si ese nombre ya estuviera cogido, Render le añade unas letras; la verás arriba en el panel del servicio).

> **Importante:** abre la dirección tú mismo justo después de desplegar, o pásasela a Diego en ese momento. **La primera persona que la abre crea la contraseña.**

### Cómo saber que todo va bien
- En la app: **Ajustes → Cuenta y copias** dice «☁️ Copia automática en la nube activa · última hace X min».
- En GitHub: `contactos-diego-datos` → **Releases** → «Copias de seguridad automáticas» tiene archivos `copia-….db.gz` (se guardan los 5 últimos).

### Lo que tiene el plan gratis (y cómo está resuelto)
| Límite del plan Free | Qué pasa |
|---|---|
| No guarda archivos al reiniciar | Copia en GitHub cada 2 min con cambios, y al apagarse. Al arrancar la recupera. En el peor caso (un corte brusco) se perderían los 2 últimos minutos. |
| Se duerme tras 15 min sin visitas | La app se visita a sí misma cada 10 min, así siguen saliendo los avisos y la cola de cada mañana. |
| 750 horas gratis al mes | Un mes tiene como mucho 744 h: alcanza para tenerla siempre encendida si es tu **único** servicio gratuito en Render. |
| Va algo más lento al arrancar | Solo tras un reinicio (unos segundos). |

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
Todo está explicado en la guía (`/guia#contactos`): sacar la agenda del móvil a un archivo .vcf y subirlo en Ajustes → Importar contactos. Si tiene un Excel con la **fecha del último contacto**, mejor (columnas `nombre; teléfono; lista; último contacto`).

## 4. Más adelante: modo automático
Cuando se dé de alta en la API de WhatsApp de Meta ([ALTA-META.md](ALTA-META.md)), se añaden las variables `WA_*` en Render (*Environment*) y la app pasa sola a modo automático.

## Si olvida la contraseña
En Render → el servicio → **Environment** → añade `APP_PASSWORD` con una nueva → *Save*. Se reinicia, recupera los datos de la copia y entra con esa contraseña. No se pierde nada.

## Si caduca el token de GitHub
La app avisa en Ajustes («La última copia falló») y, si se reinicia, no arranca (para no empezar vacía y pisar las copias buenas). Crea otro token igual (paso 1.1) y cámbialo en Render → **Environment** → `COPIA_GITHUB_TOKEN`.

## Actualizaciones
Cada vez que subes un cambio a GitHub (rama `main`), Render lo despliega solo. Los datos se conservan en el disco y el móvil de Diego coge la versión nueva al reabrir la app.
