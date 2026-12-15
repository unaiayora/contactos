# Despliegue en internet

Para usar la app en el móvil, recibir notificaciones y conectar los webhooks de WhatsApp, el servidor tiene que estar **en internet con HTTPS** y encendido siempre. La app es muy ligera: basta con el plan más pequeño de cualquier proveedor.

## Qué necesita el servidor
- Node.js 22.16+ o Docker (hay un `Dockerfile` listo).
- **Un disco persistente** montado en `DATA_DIR` (ahí va la base de datos `automatizador.db`). Sin él, cada reinicio borraría los datos.
- HTTPS (lo ponen automáticamente Railway, Render o Fly; en un VPS, con Caddy).
- **Una sola instancia**: no escalar a varias réplicas, porque el planificador interno se ejecutaría dos veces.

> La forma más rápida es Render con el botón de despliegue: ver [ENTREGA.md](ENTREGA.md).

## Variables de entorno (todas opcionales)

Sin variables, la contraseña se crea en el primer arranque desde la app, y la sesión y las claves de notificaciones se generan solas y se guardan en la base de datos. Sin disco persistente (p. ej. Render Free), configura la copia en GitHub (`COPIA_GITHUB_TOKEN` y `COPIA_GITHUB_REPO`, ver [ENTREGA.md](ENTREGA.md)) para no perder los datos al reiniciar.

| Variable | Obligatoria | Qué es |
|---|---|---|
| `APP_PASSWORD` | No | Contraseña fija. Si se define, no se puede cambiar desde la app. |
| `PUBLIC_URL` | No | Dirección pública; se detecta sola |
| `SESSION_SECRET` | No | Se genera sola si falta |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | No | Se generan solas si faltan. **No cambiarlas después**: los móviles suscritos dejarían de recibir avisos. |
| `VAPID_SUBJECT` | Para los avisos | `mailto:` con un correo de contacto |
| `COPIA_GITHUB_TOKEN` / `COPIA_GITHUB_REPO` | Sin disco, sí | Copia automática de la base de datos en un repositorio privado de GitHub |
| `COPIA_MINUTOS` | No | Cada cuánto se sube la copia si hay cambios (por defecto 2) |
| `MANTENER_DESPIERTO` | No | `1` para que se visite a sí mismo cada 10 min (Render Free) |
| `DATA_DIR` | Recomendada | Ruta del disco persistente (en Docker: `/data`) |
| `ZONA_HORARIA` | No | Por defecto `Europe/Madrid` (ojo con Canarias: `Atlantic/Canary`) |
| `WA_*` | Solo modo API | Ver [ALTA-META.md](ALTA-META.md) |

## Opción A: Railway o Render (la más sencilla)
1. Sube la carpeta del proyecto a un repositorio privado de GitHub.
2. Crea un servicio nuevo desde ese repositorio. Detectará el `Dockerfile`.
3. Añade un **volumen persistente** montado en `/data`.
4. Copia las variables de entorno de la tabla anterior.
5. Usa el dominio que te dan (o enlaza uno propio) y ponlo en `PUBLIC_URL`.
6. Comprueba que `https://TU-DOMINIO/health` responde `{"ok":true}`.

## Opción B: VPS propio (Hetzner, OVH, etc., ~4-5 €/mes)
```bash
# En el servidor (Ubuntu), con Docker instalado
git clone <tu-repo> automatizador && cd automatizador
cp .env.example .env && nano .env          # rellenar
docker build -t automatizador .
docker run -d --name automatizador --restart unless-stopped \
  --env-file .env -e DATA_DIR=/data -v automatizador-datos:/data -p 127.0.0.1:3000:3000 automatizador
```
HTTPS con Caddy (`/etc/caddy/Caddyfile`):
```
contactos.midominio.es {
  reverse_proxy 127.0.0.1:3000
}
```

## Instalar la app en el móvil
1. Abre la dirección de la app en el móvil. La primera vez te pide tu nombre y crear la contraseña.
2. **Android (Chrome):** menú ⋮ → «Instalar aplicación».
   **iPhone (Safari):** Compartir → «Añadir a pantalla de inicio». En iPhone las notificaciones **solo** funcionan con la app abierta desde el icono.
3. Dentro de la app: Ajustes → **Activar en este móvil** → **Enviar prueba**.

## Copias de seguridad
- Desde la app: Ajustes → *Copia completa (JSON)* y *Contactos (CSV)*.
- En el servidor: copia el archivo `DATA_DIR/automatizador.db` (con la app parada, o usando `sqlite3 automatizador.db ".backup copia.db"`).
- Recomendado: una copia automática semanal fuera del servidor.

## Actualizar
Sube los cambios y vuelve a desplegar. La base de datos se conserva en el volumen. Los móviles cogen la versión nueva al reabrir la app.
