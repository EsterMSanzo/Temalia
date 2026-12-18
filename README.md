<p align="center">
  <img src="docs/img/banner.svg" alt="Temalia: análisis cualitativo de entrevistas con IA" width="100%">
</p>

<p align="center">
  <img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-6366f1">
  <img alt="Windows" src="https://img.shields.io/badge/Windows-doble%20clic-0f172a">
  <img alt="Node.js 24 o superior" src="https://img.shields.io/badge/Node.js-24%2B-22c55e">
  <img alt="Temalia 1.3.2" src="https://img.shields.io/badge/Temalia-1.3.2-22d3ee">
</p>

<p align="center">
  <strong>Ester Martínez Sanzo</strong> · Autora intelectual y temática de Temalia
</p>

**Temalia** ayuda a analizar entrevistas cualitativas. Subes una entrevista (texto, PDF, Word o audio) y la IA te devuelve sus temas, las citas literales de cada tema, un resumen y el tono. Después puedes comparar entrevistas, filtrar por país, medio o cargo, y exportar todo a Word, Excel o PDF para tu tesis.

La app funciona **en tu propio ordenador**. Cada investigador elige un modelo en su navegador. Puedes seguir con Gemini o usar OpenAI, Claude, DeepSeek, Mistral, OpenRouter, Ollama o una API compatible con OpenAI. La [guía de IA](docs/IA.md) explica cómo configurar el audio y comparar dos análisis de la misma entrevista.

> **¿Por qué «Temalia»?** Viene de *tema* y *liar* (atar): la app ata cada cita con su tema y los temas entre sí. Además suena a *Italia*, porque nació para comparar la prensa de España y de Italia.

<p align="center">
  <img src="docs/img/dashboard.png" alt="Panel principal de Temalia con el resumen de la investigación" width="90%">
</p>

---

## Índice

- [Qué hace](#qué-hace)
- [Tus datos son tuyos](#tus-datos-son-tuyos)
- [Instalación en 3 pasos](#instalación-en-3-pasos)
- [Proveedores, transcripción y comparación](docs/IA.md)
- [Cómo se usa](#cómo-se-usa)
- [Acceso local](#acceso-local)
- [Exportar a Google Docs (opcional)](#exportar-a-google-docs-opcional)
- [Copias de seguridad](#copias-de-seguridad)
- [Preguntas frecuentes](#preguntas-frecuentes)
- [Para desarrolladores](#para-desarrolladores)
- [Cómo citar Temalia](#cómo-citar-temalia)
- [Licencia](#licencia)

---

## Qué hace

| | |
|---|---|
| 📄 **Entrevistas en texto y audio** | Acepta `.txt`, `.pdf`, `.docx`, `.mp3` y `.wav`. Para audio, configura también la transcripción. |
| 🧩 **Análisis temático** | El modelo elegido detecta los temas y extrae las citas literales que los sostienen. |
| 🔬 **Comparación de modelos** | Contrasta resúmenes, tono, temas y citas sin duplicar los datos del estudio. |
| 🕵️ **Seudonimización** | Cada participante recibe un alias dentro del proyecto. Revisa las citas, el resumen y las transcripciones por si contienen datos identificativos. |
| 🔎 **Comparación cruzada** | Filtra por país, medio, cargo, línea editorial o género, y compara España e Italia tema por tema. |
| 🕸️ **Mapa de relaciones** | Un grafo muestra qué entrevistados hablan de qué temas. |
| 💬 **Revisor** | Pregunta a la IA sobre una entrevista concreta («¿qué dice sobre la ética?»). |
| 🌍 **Traducción de citas** | Traduce una cita al español con un clic. |
| 📤 **Exportación** | Word para la tesis, Excel con toda la base de datos, PDF de cualquier vista y, si quieres, Google Docs. |

<table>
  <tr>
    <td width="50%"><img src="docs/img/analisis.png" alt="Análisis de una entrevista: síntesis, temas con citas y tono"><br><sub><b>Análisis de una entrevista</b>: síntesis, temas con sus citas, tono y palabras clave.</sub></td>
    <td width="50%"><img src="docs/img/temas.png" alt="Lectura de citas por tema"><br><sub><b>Lectura por tema</b>: todas las citas de un tema, de todas las entrevistas.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/img/mapa.png" alt="Mapa de relaciones entre temas y entrevistados"><br><sub><b>Mapa de relaciones</b>: qué entrevistados comparten temas.</sub></td>
    <td width="50%"><img src="docs/img/informes.png" alt="Dashboard de frecuencias con filtros cruzados"><br><sub><b>Informes</b>: frecuencias, filtros cruzados y exportación.</sub></td>
  </tr>
</table>

<sub>Las capturas usan entrevistas inventadas.</sub>

---

## Tus datos son tuyos

La aplicación, la base de datos y los originales están en tu equipo. Cuando usas IA, el servicio que elijas recibe el contenido necesario para cada operación. Antes de confirmar, comprueba los destinatarios. El análisis de audio puede involucrar dos servicios.

```mermaid
flowchart LR
    subgraph PC["🖥️ Tu ordenador"]
        direction TB
        N["🌐 Navegador<br/>(perfiles de IA)"]
        A["⚙️ Temalia"]
        DB[("🗄️ temalia.db<br/>proyectos, análisis, citas")]
        UP["📁 uploads/<br/>archivos de las entrevistas"]
        N <--> A
        A <--> DB
        A <--> UP
    end
    G["Modelo elegido (local o remoto)"]
    T["Transcriptor elegido (local o remoto)"]
    A -- "grabación" --> T
    T -- "transcripción" --> A
    A -- "texto y metadatos o audio con Gemini" --> G
    G -- "temas, citas, resumen" --> A
```

- **Acceso local.** No hay contraseña. Protege tu sesión de Windows y limita el acceso a la carpeta y a las copias.
- **Claves.** Se guardan en este navegador sin cifrado adicional. El servidor local recibe las que necesita para cada operación. Las claves de IA no forman parte de la base de entrevistas.
- **Identidad.** El nombre detectado se guarda en una columna separada. Los originales y el texto libre pueden identificar a las personas. Revisa el contenido antes de enviarlo a los servicios elegidos y de compartir informes.

> [!IMPORTANT]
> Una transcripción puede contener nombres. Si eliges un transcriptor local y un analista remoto, el segundo recibe el texto completo. Revisa las condiciones de cada proveedor y las autorizaciones de tu estudio. Google Docs también recibe contenido si exportas a ese servicio.

---

## Instalación en 3 pasos

### 1. Instala Node.js

Temalia funciona con [Node.js](https://nodejs.org/es/download), versión 24 o superior. Descarga la versión **LTS** e instálala con las opciones por defecto. Solo hace falta una vez.

### 2. Descarga Temalia

Pulsa el botón verde **`<> Code`** de esta página y después **Download ZIP**. Descomprime la carpeta donde quieras, por ejemplo en *Documentos*.

<details>
<summary>¿Sabes usar Git?</summary>

```bash
git clone https://github.com/LeoJVillaC/Temalia.git
```
</details>

### 3. Haz doble clic en `Iniciar Temalia.bat`

```mermaid
flowchart LR
    A["🖱️ Doble clic en<br/>Iniciar Temalia.bat"] --> B{"¿Primera vez?"}
    B -- "Sí" --> C["📦 Instala lo necesario<br/>(unos minutos)"]
    B -- "No" --> D
    C --> D["🚀 Arranca Temalia"]
    D --> E["🌐 Se abre el navegador en<br/>localhost:3000"]
```

Se abre una ventana negra: déjala abierta mientras usas la app. **Para cerrar Temalia, cierra esa ventana.**

- La primera vez tarda unos minutos, porque descarga lo que la app necesita. Las siguientes veces arranca en segundos.
- No hace falta permitir conexiones entrantes desde otras redes.
- Si Temalia ya estaba abierta, el doble clic solo vuelve a abrir el navegador.

<details>
<summary>En Mac o Linux</summary>

Abre una terminal en la carpeta de Temalia y escribe:

```bash
npm install
npm run dev
```

Después abre <http://localhost:3000> en el navegador.
</details>

### Elige tu modelo de IA

1. Abre **Configuración → Inteligencia artificial** y elige proveedor y modelo. Si ya usabas Gemini se conserva tu clave. Puedes obtener una en [Google AI Studio](https://aistudio.google.com/apikey).
2. Introduce la clave del proveedor si la necesita. **Probar conexión** envía un mensaje breve al modelo de análisis y puede tener coste.
3. Si vas a usar grabaciones, comprueba el servicio de transcripción. Pulsa **Guardar configuración**.

![Configuración de Ollama y Whisper local](docs/img/ajustes-ia.png)

Consulta la [guía de IA](docs/IA.md) para conectar otros servicios o trabajar con modelos locales.

---

## Cómo se usa

```mermaid
flowchart LR
    S["📤 Nueva Entrevista<br/>sube el archivo y<br/>rellena país, medio, cargo"] --> AN["✨ Analizar<br/>La IA extrae temas,<br/>citas y resumen"]
    AN --> R["🧐 Revisa<br/>corrige y pregunta<br/>al revisor"]
    R --> C["📊 Informes<br/>compara y filtra<br/>entre entrevistas"]
    C --> X["📤 Exporta<br/>Word · Excel · PDF<br/>· Google Docs"]
```

1. **Crea un proyecto** con el botón **+** de arriba, o usa el proyecto principal.
2. **Nueva Entrevista**: sube el archivo y rellena los datos del perfil (país, medio, cargo, línea editorial, género). Esos datos son los que luego te dejan filtrar.
3. **Entrevistas**: abre la entrevista y pulsa **Analizar**. Un audio tarda algo más, porque primero se transcribe.
4. **Revisa el análisis.** Abre cada tema para ver sus citas. Con **Consultar con Temalia** puedes hacer preguntas sobre esa entrevista.
5. **Informes**: compara todas las entrevistas, lee las citas por tema, mira el mapa de relaciones y exporta.

---

## Comparar modelos en la versión 1.3.2

Abre una entrevista analizada y pulsa **Comparar modelos**. Selecciona el proveedor y el modelo, pulsa **Generar versión adicional** y revisa los resultados A y B. Despliega un tema para cotejar las citas. **Descargar comparación (JSON)** guarda el contraste por separado. El análisis principal sigue alimentando los informes del estudio.

![Comparación con datos ficticios](docs/img/comparacion.png)

## Revisión de citas

1. En **Entrevistas**, abre un análisis y despliega un tema. También puedes ir a **Informes → Lectura por Tema** o **Ficha de Entrevistado**.
2. Pulsa **Revisar fuente** para ver el fragmento en contexto. Puede contener datos identificativos. Temalia lo consulta localmente y lo excluye de la captura de PDF. Las citas y los demás textos del informe siguen requiriendo revisión.
3. En una grabación, la comparación usa la transcripción. Si hay una marca de tiempo, pulsa **Escuchar fragmento**. Para añadirla o corregirla, abre **Añadir marca** o **Ajustar marca**. Escribe el inicio y el fin en segundos o mueve el reproductor y pulsa **Usar posición actual** en cada campo. Termina con **Guardar marca**.
4. Selecciona **Confirmar cita**, **Marcar en duda** o **Dejar pendiente**. Word y Excel incluyen el estado de cada cita temática. Excel añade la fuente y la fecha de revisión en UTC.

La coincidencia automática solo normaliza espacios y saltos de línea. Conserva acentos, puntuación e idioma. Si hay varias coincidencias, usa **Anterior** y **Siguiente**. Al guardar la revisión o una marca manual, la aplicación recuerda la aparición seleccionada. Cambiar de aparición solo mueve el contexto de la transcripción. Comprueba el intervalo de audio antes de guardar. Una traducción, un nombre sustituido o una frase recortada pueden producir un resultado sin coincidencia. El cotejo automático nunca confirma una cita por sí solo.

Si Gemini transcribe y analiza el audio en una sola operación, se le solicitan intervalos estimados. Con transcripción independiente puedes añadir las marcas manualmente. El reproductor distingue las estimaciones de IA de las marcas importadas o manuales. Las estimaciones pueden faltar o ser inexactas. Si superan la duración que detecta el navegador, el reproductor pide corregirlas. Puedes añadir marcas a grabaciones anteriores sin volver a analizarlas.

**Historial de la cita** muestra las decisiones y las correcciones manuales con su fecha. No identifica al revisor. Tras una actualización solo se puede recuperar la última decisión que la versión anterior guardó con fecha. Si se repite el análisis, las citas idénticas del mismo tema conservan el historial cuando la fuente sigue siendo la misma. Las citas que desaparecen del análisis pierden su historial. Conserva una copia de seguridad antes de reemplazar un análisis.

Word y Excel incluyen el intervalo, su origen y la aparición guardada cuando están disponibles. Excel expresa el inicio y el fin en segundos. Ambos informes incluyen la procedencia del análisis. El historial completo queda en la base local.

El análisis registra el modelo utilizado, la versión de instrucciones y la fecha de guardado. Las importaciones manuales se identifican por separado. Los análisis anteriores conservan sus citas sin inventar datos históricos. Una respuesta incompleta se rechaza antes de sustituir el análisis. Una lista temática vacía es válida si el resto del análisis está completo.

Los gráficos y la hoja **Frecuencia Temas** distinguen el número de citas del número de participantes por tema. Se cuenta cada entrevista una vez por tema, aunque contenga varias citas. Si una persona aparece en entrevistas distintas, cuenta una vez por entrevista. Los totales incluyen las citas pendientes y en duda.

## Acceso local

Abre <http://localhost:3000> en el ordenador que ejecuta Temalia. Esta versión solo escucha en 127.0.0.1. La base de datos, la administración y los originales quedan en el equipo anfitrión.

### Compartir informes revisados en modo de lectura

El comando opcional de abajo inicia un servidor HTTPS independiente para los archivos que indiques. No se inicia con el doble clic. Antes de usarlo, revisa las citas, los nombres y los metadatos de cada informe. Quienes reciban acceso podrán descargar y conservar una copia.

1. Prepara un certificado TLS válido para la IP privada del equipo y de confianza para los lectores. Guarda el certificado y su clave fuera del repositorio. Si el navegador muestra un aviso de certificado, corrige la configuración antes de continuar.
2. En la carpeta de Temalia ejecuta el comando con tu IP y tus rutas. Puedes indicar hasta un archivo por formato (PDF, DOCX y XLSX).

```powershell
npm run compartir -- 192.168.1.20 "C:\TLS\certificado.pem" "C:\TLS\clave.pem" "C:\Informes\revisado.pdf"
```

3. La terminal muestra la dirección en el puerto 3443, el usuario **lector** y una contraseña aleatoria. Comunica la contraseña por un canal privado. La misma contraseña da acceso a todos los informes seleccionados durante esa sesión.
4. Pulsa **Ctrl+C** para terminar. Si cambias un informe, detén la sesión y vuelve a iniciarla para compartir la versión revisada. Cada inicio cambia la contraseña. Las copias descargadas siguen en los dispositivos de los lectores.

## Exportar a Google Docs (opcional)

Word, Excel y PDF funcionan sin configurar nada. Google Docs necesita que cada investigador cree **su propio acceso** en Google Cloud. Solo hay que hacerlo una vez, y la propia app te guía en **Configuración → Exportar a Google Docs**:

1. Abre [Google Cloud Console → Credenciales](https://console.cloud.google.com/apis/credentials) y crea un proyecto.
2. En **Biblioteca**, activa **Google Docs API** y **Google Drive API**.
3. Configura la **Pantalla de consentimiento de OAuth** (tipo *Externo*) y añádete como usuario de prueba.
4. **Crear credenciales → ID de cliente de OAuth → Aplicación web.**
5. En **URI de redirección autorizados**, pega la dirección que te muestra Temalia (con el botón **Copiar**).
6. Copia el **Client ID** y el **Client Secret** en Temalia y guárdalos.

El documento se crea en **tu** Google Drive. Las credenciales se quedan en tu navegador.

> Abre Temalia desde localhost para iniciar sesión en Google.

---

## Copias de seguridad

La carpeta de Temalia contiene los datos del estudio. Los perfiles de IA se guardan aparte en el navegador.

| Qué | Dónde |
|---|---|
| Proyectos, análisis, comparaciones y citas | `temalia.db` |
| Archivos originales de las entrevistas | `uploads/` |

Para hacer una copia, **cierra Temalia** y copia esos dos elementos a otro disco. Para restaurarla, vuelve a ponerlos en la carpeta.

Al actualizar desde Ester, conserva también el archivo ester.db. Si falta temalia.db, el primer arranque crea una copia de ester.db y migra los registros sin cambiar la base antigua. Si ya hay una temalia.db anterior a esta migración, se guarda una copia temalia.db.before-… junto a ella. Las copias contienen datos personales y no incluyen los originales.

La migración cambia los identificadores internos y mantiene los alias y las citas. Si ves «Alias repetido», revisa los metadatos de ambas entrevistas antes de editar el alias. Si falta un original, en **Entrevistas → Vincular archivo** selecciona una copia del mismo formato y contenido. Temalia comprueba su huella SHA-256 cuando dispone de ella. Si el archivo ya faltaba durante la migración, verifica a quién pertenece antes de confirmar. La vinculación conserva el alias, las citas y el análisis. También puedes cerrar Temalia y restaurar la carpeta uploads completa de la misma copia. La aplicación solo busca archivos en su propia carpeta. Los PDF escaneados requieren OCR previo.

Para actualizar Temalia a una versión nueva, descarga la nueva carpeta y copia dentro tu `temalia.db` y tu carpeta `uploads/`.

---

## Preguntas frecuentes

<details>
<summary><b>Al hacer doble clic, la ventana se cierra o dice que falta Node.js</b></summary>

Instala Node.js (versión LTS) desde <https://nodejs.org/es/download> y vuelve a hacer doble clic. Si ya lo tenías, reinicia el ordenador para que Windows lo encuentre.
</details>

<details>
<summary><b>El análisis da un error de clave o de cuota</b></summary>

Comprueba el modelo, la clave y la cuota en la cuenta del proveedor elegido. Si solo falla el audio, revisa también el transcriptor y el tamaño y formato de la grabación.
</details>

<details>
<summary><b>¿Puedo usarla sin internet?</b></summary>

Puedes consultar, filtrar y exportar a Word, Excel y PDF. Con los modelos y servicios locales ya instalados, también puedes analizar texto con Ollama y transcribir con Whisper local. Los proveedores remotos y Google Docs requieren conexión.
</details>

<details>
<summary><b>¿El puerto 3000 está ocupado?</b></summary>

Otra aplicación usa ese puerto. Ciérrala, o cambia `PORT` en `server.ts` y la dirección en `Iniciar Temalia.bat`.
</details>

<details>
<summary><b>¿Dónde veo el nombre real de un entrevistado?</b></summary>

El listado usa alias. El original en `uploads/`, los metadatos y los textos analizados pueden contener nombres. Revisa el contenido antes de compartirlo.
</details>

---

## Para desarrolladores

Temalia usa React 19, Vite y Tailwind 4 en el navegador, y Express con SQLite (`better-sqlite3`) en el servidor. Los adaptadores están en `ai.ts` y el catálogo en `src/providers.ts`.

```mermaid
flowchart LR
    UI["React + Vite<br/>src/"] -- "/api (perfil por operación)" --> SV["Express<br/>server.ts"]
    SV --> DB[("SQLite<br/>db.ts → temalia.db")]
    SV --> EX["Exportaciones<br/>exportController.ts"]
    SV --> GM["ai.ts<br/>Gemini, Claude, Chat Completions y transcripción"]
    SV --> GD["Google Docs<br/>googleapis (OAuth)"]
```

```bash
npm install          # dependencias
npm run dev          # servidor + Vite en http://localhost:3000
npm test             # datos temporales. La prueba HTTPS necesita OpenSSL
npm run lint         # comprobación de tipos (tsc)
npm run build        # versión de producción en dist/
npm start            # ejecuta dist/server.cjs
```

Variables opcionales en `.env.local` (mira `.env.example`): `TEMALIA_AI_BASES` para autorizar bases HTTPS personalizadas, `GEMINI_API_KEY` como clave de reserva exclusiva de Gemini, `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` como credenciales de reserva de Google, y `APP_URL` si sirves la app en otra dirección. La clave del servidor nunca se envía al navegador.

---

## Cómo citar Temalia

> Martínez Sanzo, E. (2026). *Temalia* (versión 1.3.2) [Software]. GitHub. <https://github.com/LeoJVillaC/Temalia>

Los datos de la cita están disponibles en [CITATION.cff](CITATION.cff).

## Licencia

© 2026 Ester Martínez Sanzo.

Temalia se distribuye bajo la [licencia MIT](LICENSE). Conserva el aviso de copyright y el texto de la licencia al distribuir copias o partes sustanciales del software.
