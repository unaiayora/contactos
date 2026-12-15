# Plantillas para enviar a aprobación en Meta

Solo hacen falta para el **modo automático (API)**. Se crean en WhatsApp Manager → *Plantillas de mensajes*.

Reglas:
- **Categoría: Marketing** (son mensajes de captación y reactivación).
- **Idioma: Español (es)**. Si se elige otro, por ejemplo `es_ES`, poner el mismo código en Ajustes.
- La variable `{{1}}` es **el nombre del contacto**: la app la rellena sola.
- El texto local de la app (Ajustes → Mensajes) y el de Meta **deben decir lo mismo**: la app guarda en el historial el texto local, pero el que llega al cliente es el de Meta.
- Meta no acepta plantillas que **empiecen o terminen con una variable**. Por eso todas empiezan por «Hola».
- Sustituye «Diego» si hace falta. En Meta el nombre va escrito tal cual (no se usa {mi_nombre}).

## Seguimiento (5 mensajes, uno por día)

| Nombre en Meta | Texto |
|---|---|
| `seguimiento_1` | Hola {{1}}, soy Diego 👋 Encantado de conocerte. Te dejo mi contacto para cualquier duda con tu factura de luz o gas. ¿Te parece si le echamos un vistazo a tu última factura para ver cuánto podrías ahorrar? |
| `seguimiento_2` | ¡Hola {{1}}! ¿Pudiste encontrar tu última factura de la luz? Con una foto me basta para decirte si estás pagando de más. |
| `seguimiento_3` | Hola {{1}}, revisando facturas esta semana he visto ahorros importantes solo ajustando la potencia contratada. ¿Quieres que mire la tuya? Sin compromiso. |
| `seguimiento_4` | Hola {{1}}, ¿qué tal? Solo quería saber si sigues interesado en revisar tu factura. Si ahora no es buen momento, dímelo y te escribo más adelante 🙂 |
| `seguimiento_5` | Hola {{1}}, no quiero molestarte más 🙂 Guarda mi número para cuando lo necesites: luz, gas o placas, aquí estoy. ¡Un saludo! |

## Reactivación (+3 meses): 3 variantes

| Nombre en Meta | Texto |
|---|---|
| `reactivacion_1` | Hola {{1}}, ¿qué tal todo? Soy Diego. Hace tiempo que no hablamos y quería saber cómo vas con la factura de la luz. Si quieres, te la reviso sin compromiso y te digo si puedes pagar menos. |
| `reactivacion_2` | ¡Buenas, {{1}}! Soy Diego, tu asesor de energía. Han cambiado varias tarifas estos meses, ¿te reviso la factura para ver si te compensa algún cambio? |
| `reactivacion_3` | Hola {{1}} 👋 Soy Diego. ¿Cómo va todo? Esta semana estoy revisando facturas; si me mandas una foto de la tuya te digo en el día si puedes ahorrar. |


## Recomendado: botón de baja
Al crear las plantillas de marketing, Meta permite añadir un botón de **respuesta rápida** de baja (p. ej. «No quiero más mensajes»). Si el cliente lo pulsa o escribe «BAJA», la app lo pasa a la lista *Baja* y no le vuelve a escribir.

## Después de la aprobación
En la app → Ajustes → cada mensaje → *Plantilla de Meta (para envío automático)* → escribir el nombre (`seguimiento_1`…) e idioma (`es`) → **Guardar mensajes**.
