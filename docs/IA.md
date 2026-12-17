# Proveedores de IA en Temalia 1.3.2

## Configurar un perfil

En **Configuración → Inteligencia artificial**, elige un proveedor. Puedes escribir el identificador de un modelo habilitado en tu cuenta aunque no aparezca entre las sugerencias. Introduce su clave si corresponde y pulsa **Probar conexión**. Se envía un mensaje breve al modelo de texto, sin entrevistas. Puede tener coste. La prueba comprueba que el servicio responde, sin verificar la transcripción, la capacidad para textos largos ni el formato de un análisis completo.

Pulsa **Guardar configuración**. Se guardan los perfiles editados y queda activo el seleccionado. Si quieres preparar varias claves, cambia de proveedor en el formulario y vuelve al que usarás habitualmente antes de guardar. Para quitar una clave de tu navegador, vacía el campo y guarda.

| Opción | Uso y documentación |
| --- | --- |
| [Google Gemini](https://ai.google.dev/gemini-api/docs/models) | Opción inicial. Admite el flujo combinado de audio si el modelo elegido acepta grabaciones. |
| [OpenAI](https://developers.openai.com/api/docs/models/gpt-5-mini) | Selecciona un modelo con Chat Completions y respuesta JSON. El modelo de audio se configura aparte. |
| [Anthropic Claude](https://platform.claude.com/docs/en/api/messages/create) | Emplea la API Messages con su propia clave. |
| [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing/) y [Mistral](https://docs.mistral.ai/fr/getting-started/quickstarts/studio/activate-and-generate-api-key) | Cada uno tiene un perfil con su clave y modelo. |
| [OpenRouter](https://openrouter.ai/docs/api/api-reference/chat/send-chat-completion-request) | Usa el identificador completo del modelo. Revisa también qué servicio final procesará el contenido. |
| [Ollama](https://docs.ollama.com/openai) | Usa un modelo instalado localmente, sin clave. |
| API compatible con OpenAI | Admite una URL base propia y una clave opcional. Consulta los requisitos más abajo. |

El modelo inicial de Gemini es `gemini-3.6-flash`, destino de la antigua referencia `gemini-3.5-flash` según el [calendario de Google](https://ai.google.dev/gemini-api/docs/deprecations). Para Claude, consulta los [identificadores de Anthropic](https://platform.claude.com/docs/en/models/overview).

La cuenta, la cuota, la disponibilidad de modelos, los límites y los costes dependen del servicio. Los identificadores sugeridos se pueden cambiar. Al elegir un perfil explícito, Temalia conserva esa elección incluso si falla la solicitud.

## Elegir quién recibe el audio

En **Servicio de transcripción** puedes elegir Gemini, OpenAI o Whisper local independientemente del analista. En modo automático, Gemini procesa la grabación directamente, OpenAI utiliza su servicio de transcripción y Ollama espera un servidor Whisper local. Para el resto de proveedores, elige el transcriptor antes de procesar un audio. Puedes analizar documentos sin configurarlo.

- **Gemini combinado** usa una sola solicitud de generación para transcribir y analizar. Solicita tiempos aproximados y trata de borrar el archivo temporal de Google al terminar.
- **Transcripción independiente** envía la grabación al transcriptor y el texto obtenido al analista. Gemini y OpenAI usan la clave de su respectivo perfil. La transcripción completa se conserva en el análisis principal. Puede contener nombres y otros datos personales, incluso si se generó localmente. Las marcas de tiempo se pueden añadir manualmente.
- **Comparación de un audio** usa la transcripción guardada sin subir de nuevo la grabación. Si falta el texto, se necesita un análisis principal con transcripción.

Antes de confirmar, comprueba los destinatarios. Si el servicio de análisis es remoto, recibirá el texto aunque el transcriptor esté en tu ordenador. Si un servicio falla después de transcribir, el otro puede haber facturado ya su operación. Para probar el flujo completo utiliza primero una grabación breve e inventada.

## Trabajar con servicios locales

1. Instala Ollama por separado, descarga un modelo que pueda producir JSON y comprueba su nombre con `ollama list`. Para desactivar la nube configura `OLLAMA_NO_CLOUD=1` en el entorno de **Ollama** y reinícialo según su [guía de configuración](https://docs.ollama.com/faq).
2. Selecciona **Ollama** y escribe el identificador instalado, por ejemplo `qwen3:8b`. Temalia conecta con `http://127.0.0.1:11434/v1` y rechaza identificadores que contengan `cloud`.
3. Para audio, instala por separado un servidor local compatible con [Audio Transcriptions](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create/). Debe aceptar `POST /audio/transcriptions` bajo la base configurada, con `file` y `model` en multipart, y devolver JSON con el campo `text`. Configura **Whisper local** con su URL base, por ejemplo `http://127.0.0.1:8000/v1`, el modelo que ofrezca y la clave si la requiere. Un ejecutable de consola por sí solo no proporciona este servicio.
4. Si necesitas mantener el estudio en el equipo, comprueba que ambos servidores procesan localmente, que los modelos están instalados y que las operaciones funcionan sin red. Evita la exportación a Google Docs.

Temalia no descarga modelos ni pone en marcha estos servidores. El rendimiento y la longitud máxima del texto dependen del modelo y de los recursos disponibles.

## Conectar una API personalizada

Elige **API compatible con OpenAI**. Introduce la base sin el sufijo `/chat/completions`, por ejemplo `http://127.0.0.1:1234/v1`. Se requiere una API que acepte `model` y `messages` con instrucciones de sistema y devuelva `choices[0].message.content` como texto. Para el análisis, el modelo debe generar el JSON solicitado. Se usa autenticación Bearer si introduces clave. Cambiar la URL borra la clave del formulario.

Para un servidor remoto de confianza, añade las bases HTTPS exactas en `.env.local` y reinicia Temalia. Sustituye los dominios de ejemplo por los tuyos.

```dotenv
TEMALIA_AI_BASES=https://ia.example.org/v1,https://otro.example.org/api/v1
```

Solo las direcciones de bucle local admiten HTTP. Las bases personalizadas no admiten credenciales incrustadas, parámetros ni fragmentos. Las solicitudes HTTP de estos adaptadores rechazan redirecciones. Whisper local solo admite bucle local, incluso si autorizas otras bases para análisis.

## Comparar sin modificar el estudio

Abre una entrevista analizada y pulsa **Comparar modelos → Generar versión adicional** después de elegir proveedor y modelo. Se usan las claves guardadas en Configuración. El modelo habitual permanece activo para el resto de la aplicación.

Elige dos versiones distintas en **Análisis A** y **Análisis B**. Cada una muestra resumen, tono y datos de procedencia disponibles. Al desplegar un tema verás las citas de ambos lados. Los nombres de tema se agrupan ignorando diferencias de espacios y mayúsculas. Cada cita idéntica cuenta una vez por tema tras normalizar los espacios. Se conservan las mayúsculas, los acentos y la puntuación de las citas. Dos nombres sinónimos pueden aparecer separados. La coincidencia entre modelos no verifica la fuente ni sustituye la revisión humana.

**Descargar comparación (JSON)** incluye alias, procedencia, resúmenes, tono, interpretaciones y citas agrupadas. Revisa el texto antes de compartirlo. **Eliminar versión B** borra una versión secundaria seleccionada. El análisis principal, sus revisiones, gráficos e informes permanecen intactos.

Si reemplazas el análisis principal, se conserva una versión comparativa del anterior sin otra copia de la transcripción. Si cambió la transcripción, los resultados históricos pueden corresponder a textos distintos. Las versiones comparativas no restauran revisiones eliminadas. Haz una copia de seguridad antes de reemplazar el análisis. Al borrar la entrevista también se eliminan sus versiones.

## Datos, migración y compatibilidad

- Los perfiles y claves se guardan en `localStorage` sin cifrado adicional, para el navegador y la dirección que utilizas. Abarcan todos los proyectos de ese navegador. En un equipo compartido usa perfiles de navegador separados. La base de entrevistas sigue siendo común a la instalación.
- Al guardar por primera vez, la antigua clave `gemini_api_key` pasa al perfil de Gemini. Si está vacío, Gemini puede usar `GEMINI_API_KEY` del servidor local. Los demás proveedores no usan esa clave. Evita incluir claves en URLs, capturas, informes o archivos de Git.
- El análisis recibe el documento extraído o la transcripción, el alias, la fuente y el país. El revisor recibe el alias, el resumen y el intercambio de mensajes. La traducción recibe la cita seleccionada. Las peticiones pasan por el servidor local de Temalia.
- El esquema SQLite 5 añade `analysis_runs`. La actualización desde el esquema 4 conserva las entrevistas, citas y revisiones y crea una copia previa de la base. Los datos de procedencia ausentes en análisis anteriores quedan sin completar.
- La API local recibe el perfil `ai` con `provider`, `model`, y opcionalmente `key` y `base`. Se usa en `POST /api/ai/test`, `POST /api/translate`, `POST /api/interviews/:id/chat` y `POST /api/interviews/:id/analyze`. Para audio independiente añade `speech` con su propio perfil. Las llamadas antiguas sin `ai` siguen admitiendo `X-Gemini-API-Key`.
- En el análisis, `comparison: true` crea una versión secundaria. Se consulta con `GET /api/interviews/:id/runs` y se elimina con `DELETE /api/interviews/:id/runs/:run`. Una respuesta incompleta o inválida deja el principal sin cambios.

## Comprobación

Ejecuta `npm run lint`, `npm test` y `npm run build` desde la carpeta del proyecto. Las pruebas usan bases temporales y respuestas simuladas, sin credenciales de servicios externos. La prueba HTTPS requiere OpenSSL. Para validar una instalación concreta, comprueba la conexión y utiliza un documento ficticio antes de trabajar con entrevistas reales.
