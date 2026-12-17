# Plan de mejoras de Temalia · 1.0 a 1.3.2

Revisión del 17 de diciembre de 2026 sobre `release/temalia-1.0`, commit `16ee86c`. Se mantiene el uso local en Windows, el arranque con doble clic y la compatibilidad con los estudios existentes.

## Entrega 1.3.2

La [guía de IA](IA.md) detalla cómo configurar los servicios, qué reciben y cómo se comparan los resultados. El diagnóstico de la versión 1.0 se conserva debajo como referencia histórica.

| Versión | Cambios incluidos |
| --- | --- |
| 1.3.0 | Perfiles por navegador para Gemini, OpenAI, Claude, DeepSeek, Mistral, OpenRouter y API compatible. Modelo editable, prueba de conexión, migración de la clave de Gemini y selección para análisis, revisor y traducción. |
| 1.3.1 | Ollama y transcripción independiente con Gemini, OpenAI o Whisper local. Confirmación de destinos y autorización explícita de bases HTTPS personalizadas. |
| 1.3.2 | Historial de versiones para comparar dos análisis, temas comunes y exclusivos, citas idénticas y descarga JSON. Procedencia en informes. SQLite 5 separa las comparaciones de las citas del estudio. |

Las comprobaciones cubren la migración desde el esquema 4, los protocolos de los proveedores, el uso separado de claves y el mantenimiento del principal si falla una respuesta. Se emplean datos ficticios, adaptadores simulados y un servidor de prueba local. En Edge se verificaron la migración de preferencias, el uso de dos modelos, la descarga y el borrado de la alternativa. La disponibilidad, la calidad de las respuestas y los límites reales de cada cuenta requieren una comprobación con el servicio elegido.

## Avance de la versión 1.1

El diagnóstico de abajo corresponde al código de partida. La primera implementación incluye los siguientes cambios.

- SQLite detiene el arranque si no puede abrir la base. La migración conserva ester.db o crea una copia de la base temalia.db anterior. Los originales se resuelven dentro de uploads y el listado señala los ausentes.
- El servidor solo acepta conexiones locales. Los identificadores son opacos y el listado omite las rutas, los nombres de archivo y el contenido. Hay avisos antes de analizar y exportar. Los textos libres siguen requiriendo revisión humana.
- La lectura de PDF distingue archivos protegidos, dañados y sin texto. La importación valida el contenido y descarta las subidas fallidas. El contador de alias es independiente por proyecto y los duplicados anteriores quedan señalados.
- Se ha corregido el orden del analizador JSON para Google Docs y se descartan respuestas de otros proyectos al actualizar el listado y el panel.

**Comprobación de esta entrega.** Pasaron npm test, la comprobación de tipos y la compilación. Las pruebas utilizan instalaciones temporales y datos ficticios. Cubren la migración desde ambas bases, la conservación de citas, el borrado en copias restauradas, la importación de PDF y la asignación de alias, entre otros casos.

### Segunda entrega de la versión 1.1

- Se pueden vincular originales ausentes desde Entrevistas. La migración 2 registra huellas SHA-256 para los archivos disponibles. Para los que faltaban, se exige confirmación manual. Se mantiene la identidad del registro y se impide reemplazar un original presente.
- Word y Excel usan el mismo filtro en fichas, resúmenes, citas y frecuencias. Se ha comprobado el contenido de los archivos generados, incluyendo la exclusión de participantes de otro país. El PDF individual utiliza compresión sin pérdida.
- En Edge para Windows se han probado el listado, la recuperación, el detalle y las descargas de Word, Excel y PDF con datos de prueba. En pantallas estrechas la navegación pasa a la parte inferior.
- La autorización de Google Docs usa un estado temporal de un solo uso, independiente de la cookie. Las pruebas simulan Google y verifican la creación del informe, el rechazo de sesiones ajenas y la reutilización del estado.
- La consulta compartida se limita a exportaciones revisadas. Un servidor HTTPS independiente sirve copias de los archivos seleccionados y exige la contraseña de sesión. El anfitrión conserva la edición y el borrado en localhost. Se ha comprobado por HTTPS en la interfaz local con un certificado temporal.

**Validación externa pendiente.** Comprobar la autorización con una cuenta real de Google y la descarga en un segundo equipo con un certificado de confianza. La colaboración en vivo sobre proyectos y los permisos individuales quedan fuera de esta entrega.

## Avance de la versión 1.2

- **Análisis.** Las dos rutas de guardado validan la estructura antes de escribir en SQLite. El modelo final, la versión de las instrucciones y la fecha quedan registrados para los análisis nuevos. Las instrucciones conservan el idioma y el texto literal de las citas temáticas.
- **Revisión.** El esquema 4 conserva el identificador de cada cita temática y añade su historial. Se puede consultar el texto de origen y guardar una decisión desde la entrevista y los informes. Se conserva la decisión al repetir el mismo tema y cita con la misma fuente. Una cita cambiada inicia una revisión nueva. El sistema registra las decisiones y los ajustes manuales con fecha, sin identificar a los revisores.
- **Informes.** El panel, las consultas y las exportaciones usan la misma normalización de países. Los gráficos y Excel separan citas y entrevistas únicas por tema. Se usa el identificador de entrevista porque el proyecto carece de un identificador de persona compartido entre entrevistas.
- **Navegación.** Las peticiones de entrevistas, estadísticas e informes se cancelan al cambiar de proyecto. Si falla la carga, se puede reintentar sin recargar la aplicación.

### Segunda entrega de la versión 1.2

- Las instrucciones 1.2.1 solicitan a Gemini un intervalo en segundos por cita de audio. Si hay más o menos intervalos que citas en un tema, se descartan sus marcas. Una marca inválida o una cita sin coincidencia literal tampoco recibe un intervalo automático.
- El reproductor permite escuchar el tramo y corregir los tiempos con el cursor o mediante campos numéricos. La comprobación de duración se realiza en el navegador. Las marcas estimadas requieren verificación humana.
- Se pueden recorrer frases repetidas. La aparición elegida se registra junto con la decisión o el ajuste manual. Word y Excel incluyen la aparición, el intervalo, su procedencia y la del análisis.
- La migración desde el esquema 3 copia el último estado con fecha al historial. No reconstruye estados desconocidos. No se conserva una versión independiente de cada análisis sustituido.

**Alcance de las pruebas.** Se han utilizado datos ficticios y respuestas simuladas de Gemini. El cotejo de audio compara texto con la transcripción y deja la comprobación de la grabación a la persona que investiga. El contexto se obtiene al abrir la fuente y requiere que el documento o la transcripción estén disponibles.

## Decisión recomendada

Dedicar la siguiente versión a conservar los originales, proteger la identidad de los participantes y recuperar la lectura de PDF. Antes de trabajar con datos reales, comprobar una restauración en otra carpeta. Posponer la ampliación del catálogo de temas hasta que las citas y los recuentos se puedan verificar.

## 1. Antes de distribuir otra versión

| Orden | Hallazgo y efecto | Cambio propuesto | Prueba de aceptación |
|---|---|---|---|
| 1 | Si SQLite falla al abrirse, la aplicación puede aceptar trabajo en memoria y perderlo al cerrar (`db.ts`, líneas 6–21). | Detener el arranque con instrucciones de recuperación. Crear una copia antes de migrar la base antigua y versionar las migraciones. | Con una ruta sin permisos, el lanzador explica el fallo y no acepta escrituras. Tras reiniciar con permisos, se conserva el estudio. |
| 2 | La base guarda rutas absolutas. Al trasladar la carpeta como indica el README, la copia puede seguir leyendo y borrando los originales de la instalación anterior (`server.ts`, líneas 25, 198–206, 480–481, 860–926). | Guardar una referencia relativa a uploads. Migrar solo cuando haya correspondencia inequívoca en la carpeta actual. Marcar los ausentes y ofrecer revinculación. Aplicar la misma resolución a lectura, análisis y borrado. | Restaurar A en B, abrir y borrar en B y comprobar que A queda intacta. Repetir con A desconectada y con un archivo ausente. |
| 3 | El servidor escucha en todas las interfaces, incluso al iniciar para uso individual (`server.ts`, líneas 1050 y 1076). El README advierte que no hay contraseña. | Iniciar en localhost. Ofrecer un modo de red explícito con acceso autenticado, transporte cifrado y permisos diferenciados para lectura y borrado. | El doble clic permite trabajar localmente. En modo compartido, solo personas autorizadas acceden al estudio y un lector no puede borrar. |
| 4 | El identificador incluye el nombre del archivo. El listado devuelve además ruta, nombre original, vista previa y análisis completo. Retirar el nombre de los metadatos no garantiza el anonimato del texto libre (`server.ts`, líneas 202–205, 330–343, 398–410 y 627–631). | Usar identificadores opacos, conservar la relación con citas antiguas y devolver solo los campos necesarios. Hablar de seudonimización en el README. Mostrar qué se envía a Gemini y permitir revisar datos identificativos antes de exportar. | Una entrevista ficticia con nombre en el archivo y en el texto no lo revela en el listado ni en las URL. Revisar la salida de cada formato con el mismo ejemplo. |
| 5 | La llamada a pdf-parse falla tanto en la vista previa como al analizar (`server.ts`, líneas 13, 316–317 y 445–447). | Unificar la extracción con PDFParse, getText y liberación de recursos en finally. Distinguir PDF dañado, protegido y sin texto. | Un PDF con texto muestra la vista previa y llega al análisis simulado. Un escaneo sin texto avisa de que requiere OCR y evita la llamada a Gemini. |
| 6 | Contar entrevistas para asignar el alias permite duplicados tras un borrado (`server.ts`, líneas 467–471). | Contador persistente por proyecto, asignación transaccional y restricción de unicidad. Detectar duplicados históricos y presentar una tabla de equivalencias para su revisión antes de renombrar. | Crear 1, 2 y 3, borrar 2 y añadir otra entrevista. Debe recibir el 4 y las citas del 3 deben seguir vinculadas a la misma persona. |

Implementar primero las pruebas de restauración con datos ficticios. Coordinar los cambios de rutas, identificadores y alias en una migración ensayada dos veces sobre la misma copia. Conservar un respaldo previo y comprobar recuentos de proyectos, entrevistas, citas y originales antes de darla por válida.

## 2. Fiabilidad de los análisis y los informes

| Prioridad | Trabajo | Resultado verificable |
|---|---|---|
| Alta | Validar la respuesta de Gemini antes de guardar. Actualmente se puede marcar un análisis como terminado y borrar las citas anteriores aunque falte la estructura temática (`server.ts`, líneas 345–365 y 754–761). Conservar la transacción existente y registrar modelo efectivo, versión de instrucciones y fecha. | Una respuesta incompleta conserva intacto el análisis anterior. Una respuesta válida sin temas se distingue de un fallo. |
| Alta | Añadir a cada cita el fragmento de origen y su estado de revisión. Para audio, identificar la transcripción como fuente y permitir cotejar la grabación. | Desde el informe se puede abrir el contexto de la cita. Las citas que no coinciden con la fuente quedan señaladas para revisión. |
| Alta | Unificar las reglas de país. El panel admite variantes y usa pais o country, mientras la frecuencia temática solo compara pais literalmente (`server.ts`, líneas 986–993 y `analysisController.ts`, líneas 101–104). Diferenciar citas y participantes únicos. | Con dos citas de una persona de España y una de Italia, panel e informes coinciden en tres citas y dos participantes, incluso con variantes de país. |
| Alta | Corregir el orden de registro de express.json para Google Docs. La ruta lee req.body antes de registrar el analizador (`server.ts`, líneas 120–128 y 241). | Con sesión simulada y un cliente de Google de prueba, el endpoint recibe el ID y crea el informe. Sin ID devuelve 400 y sin sesión devuelve 401. |
| Media | Cancelar peticiones antiguas al cambiar de proyecto y mostrar errores recuperables (`src/App.tsx`, líneas 61–101). | Si A responde después de B, siguen visibles solo entrevistas y cifras de B. Si B falla, se presenta una opción de reintento. |

## 3. Rendimiento y evolución

1. **Reducir la carga inicial.** Medir con 100 y 1.000 entrevistas ficticias. Cargar el detalle bajo demanda y separar informes, gráficos y exportaciones mediante importaciones dinámicas. Comparar peso transferido y tiempo hasta poder seleccionar una entrevista en el mismo equipo. El paquete principal ocupa actualmente 1.518 kB minificado y 465 kB comprimido con gzip.
2. **Simplificar el mantenimiento.** Al intervenir en cada flujo, extraer de server.ts la gestión de originales, el análisis y las exportaciones. Compartir validadores y filtros entre panel, Word y Excel. Mantener pruebas de los contratos HTTP durante cada cambio.
3. **Facilitar nuevos estudios.** Si se prevén investigaciones fuera del periodismo, permitir un catálogo de temas y países por proyecto. Conservar el catálogo actual como plantilla y guardar su versión junto a cada análisis para poder reproducir informes anteriores.

## Verificación y límites de la revisión inicial

- Pasaron la comprobación de tipos con npm run lint y la compilación de cliente y servidor con Vite y esbuild en una carpeta aislada. El proyecto carece de un script de pruebas. Añadir npm test y ejecutar pruebas, tipos y compilación en cada cambio.
- Con un PDF generado localmente se reprodujo el error `pdf is not a function` y se recuperó el texto mediante PDFParse. En SQLite en memoria se reprodujo el alias duplicado con la fórmula actual.
- El resto de los hallazgos procede de la lectura del código. No se inició la aplicación sobre los datos existentes porque el arranque puede renombrar ester.db y migrar registros. No se consultaron entrevistas ni se realizaron llamadas reales a Gemini o Google Docs.
