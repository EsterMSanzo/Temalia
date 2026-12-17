<p align="center">
  <img src="docs/img/banner.svg" alt="Temalia: análisis cualitativo de entrevistas con IA" width="100%">
</p>

<p align="center">
  <img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-6366f1">
  <img alt="Windows" src="https://img.shields.io/badge/Windows-doble%20clic-0f172a">
  <img alt="Node.js 24 o superior" src="https://img.shields.io/badge/Node.js-24%2B-22c55e">
  <img alt="IA: Gemini" src="https://img.shields.io/badge/IA-Gemini-22d3ee">
</p>

**Temalia** ayuda a analizar entrevistas cualitativas. Subes una entrevista (texto, PDF, Word o audio) y la IA te devuelve sus temas, las citas literales de cada tema, un resumen y el tono. Después puedes comparar entrevistas, filtrar por país, medio o cargo, y exportar todo a Word, Excel o PDF para tu tesis.

La app funciona **en tu propio ordenador**. No hay ningún servidor central ni cuentas: cada persona la descarga, pone su propia clave de Gemini y guarda sus entrevistas en su disco.

> **¿Por qué «Temalia»?** Viene de *tema* y *liar* (atar): la app ata cada cita con su tema y los temas entre sí. Además suena a *Italia*, porque nació para comparar la prensa de España y de Italia.

<p align="center">
  <img src="docs/img/dashboard.png" alt="Panel principal de Temalia con el resumen de la investigación" width="90%">
</p>

---

## Índice

- [Qué hace](#qué-hace)
- [Tus datos son tuyos](#tus-datos-son-tuyos)
- [Instalación en 3 pasos](#instalación-en-3-pasos)
- [Cómo se usa](#cómo-se-usa)
- [Trabajar en grupo en la misma red](#trabajar-en-grupo-en-la-misma-red)
- [Exportar a Google Docs (opcional)](#exportar-a-google-docs-opcional)
- [Copias de seguridad](#copias-de-seguridad)
- [Preguntas frecuentes](#preguntas-frecuentes)
- [Para desarrolladores](#para-desarrolladores)

---

## Qué hace

| | |
|---|---|
| 📄 **Entrevistas en texto y audio** | Acepta `.txt`, `.pdf`, `.docx`, `.mp3` y `.wav`. Los audios se transcriben solos. |
| 🧩 **Análisis temático** | Gemini detecta los temas y extrae las citas literales que los sostienen. |
| 🕵️ **Anonimato** | El nombre real del entrevistado se guarda aparte y no aparece en ninguna pantalla ni exportación: cada persona es «Entrevistado 1», «Entrevistado 2»… |
| 🔎 **Comparación cruzada** | Filtra por país, medio, cargo, línea editorial o género, y compara España e Italia tema por tema. |
| 🕸️ **Mapa de relaciones** | Un grafo muestra qué entrevistados hablan de qué temas. |
| 💬 **Revisor** | Pregunta a la IA sobre una entrevista concreta («¿qué dice sobre la ética?»). |
| 🌍 **Traducción de citas** | Traduce una cita del italiano al español (o al revés) con un clic. |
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

Temalia no tiene servidor en internet. La app, la base de datos y los archivos de las entrevistas están en tu ordenador. Lo único que sale de él es lo que hace falta para analizar: el texto o el audio de la entrevista viaja a Gemini, la IA de Google, **con tu propia clave**.

```mermaid
flowchart LR
    subgraph PC["🖥️ Tu ordenador"]
        direction TB
        N["🌐 Navegador<br/>(tu clave de Gemini)"]
        A["⚙️ Temalia"]
        DB[("🗄️ temalia.db<br/>proyectos, análisis, citas")]
        UP["📁 uploads/<br/>archivos de las entrevistas"]
        N <--> A
        A <--> DB
        A <--> UP
    end
    G["✨ Gemini (Google)"]
    A -- "texto o audio para analizar" --> G
    G -- "temas, citas, resumen" --> A
```

- **No hay cuentas ni contraseñas.** Nadie más puede entrar en tu base de datos.
- **Tu clave de Gemini se queda en tu navegador.** Se envía a Temalia solo para lanzar cada análisis; Temalia no la guarda ni la escribe en ningún archivo.
- **Los nombres reales no se muestran.** La IA los detecta, la app los aparta en una columna que ninguna pantalla ni exportación enseña, y en su lugar usa «Entrevistado N».

> [!IMPORTANT]
> Gemini es un servicio de Google: el contenido que analizas pasa por sus servidores. Revisa las [condiciones de la API de Gemini](https://ai.google.dev/gemini-api/terms) y lo que te exija tu comité de ética antes de subir entrevistas reales. Si usas la clave gratuita, Google puede usar ese contenido para mejorar sus productos; con una clave de pago, no.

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
- Si Windows pregunta si permites el acceso a la red, acepta solo **redes privadas**.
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

### Pon tu clave de Gemini

1. Consigue una clave gratis en [Google AI Studio](https://aistudio.google.com/apikey) (botón **Create API key**).
2. En Temalia, abre **Configuración** (abajo a la izquierda).
3. Pega la clave en **Clave API de Gemini** y pulsa **Guardar**.

<p align="center">
  <img src="docs/img/ajustes.png" alt="Pantalla de Configuración con el campo de la clave de Gemini" width="80%">
</p>

---

## Cómo se usa

```mermaid
flowchart LR
    S["📤 Nueva Entrevista<br/>sube el archivo y<br/>rellena país, medio, cargo"] --> AN["✨ Analizar<br/>Gemini saca temas,<br/>citas y resumen"]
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

## Trabajar en grupo en la misma red

Un grupo de investigación puede compartir una misma instancia dentro de una red privada (la de la universidad o la del despacho):

```mermaid
flowchart TB
    subgraph RED["🏠 Red privada"]
        H["🖥️ Ordenador anfitrión<br/>ejecuta Temalia y guarda<br/>la base de datos"]
        P1["💻 Investigador/a 2<br/>navegador"]
        P2["💻 Investigador/a 3<br/>navegador"]
        P1 -- "http://IP-del-anfitrión:3000" --> H
        P2 -- "http://IP-del-anfitrión:3000" --> H
    end
```

1. Una persona arranca Temalia en su ordenador, el **anfitrión**.
2. Busca la dirección IP del anfitrión: en Windows, escribe `ipconfig` en una terminal y copia la **Dirección IPv4** (algo como `192.168.1.20`).
3. El resto abre en su navegador `http://192.168.1.20:3000`, con esa IP.

> [!WARNING]
> Temalia no tiene contraseña: **cualquiera conectado a esa red puede ver los proyectos**. Úsala así solo en redes de confianza, nunca en una wifi pública. Si trabajas sola o solo, no hace falta hacer nada: al cerrar la ventana nadie puede entrar.

- Todos ven y editan **los mismos proyectos**, que se guardan en el ordenador anfitrión.
- Cada persona escribe **su propia clave de Gemini** en su navegador: los análisis que lance se cobran a su clave.
- La exportación a Google Docs solo funciona en el ordenador anfitrión (lo explica el apartado siguiente).

---

## Exportar a Google Docs (opcional)

Word, Excel y PDF funcionan sin configurar nada. Google Docs necesita que cada investigador cree **su propio acceso** en Google Cloud. Solo hay que hacerlo una vez, y la propia app te guía en **Configuración → Exportar a Google Docs**:

1. Abre [Google Cloud Console → Credenciales](https://console.cloud.google.com/apis/credentials) y crea un proyecto.
2. En **Biblioteca**, activa **Google Docs API** y **Google Drive API**.
3. Configura la **Pantalla de consentimiento de OAuth** (tipo *Externo*) y añádete como usuario de prueba.
4. **Crear credenciales → ID de cliente de OAuth → Aplicación web.**
5. En **URI de redirección autorizados**, pega la dirección que te muestra Temalia (con el botón **Copiar**).
6. Copia el **Client ID** y el **Client Secret** en Temalia y guárdalos.

El documento se crea en **tu** Google Drive. Las credenciales se quedan en tu navegador.

> [!NOTE]
> Google solo acepta volver a `localhost`, nunca a una IP de red como `192.168.1.20`. Por eso, en grupo, la exportación a Google Docs solo funciona en el ordenador anfitrión. Los demás pueden exportar a Word, Excel o PDF.

---

## Copias de seguridad

Todo está dentro de la carpeta de Temalia:

| Qué | Dónde |
|---|---|
| Proyectos, análisis y citas | `temalia.db` |
| Archivos originales de las entrevistas | `uploads/` |

Para hacer una copia, **cierra Temalia** y copia esos dos elementos a otro disco. Para restaurarla, vuelve a ponerlos en la carpeta.

Para actualizar Temalia a una versión nueva, descarga la nueva carpeta y copia dentro tu `temalia.db` y tu carpeta `uploads/`.

---

## Preguntas frecuentes

<details>
<summary><b>Al hacer doble clic, la ventana se cierra o dice que falta Node.js</b></summary>

Instala Node.js (versión LTS) desde <https://nodejs.org/es/download> y vuelve a hacer doble clic. Si ya lo tenías, reinicia el ordenador para que Windows lo encuentre.
</details>

<details>
<summary><b>El análisis da un error de clave o de cuota</b></summary>

Revisa en **Configuración** que la clave esté bien pegada. Si el error habla de cuota o de pago (*quota*, *429*, *402*), tu clave ha llegado a su límite: espera un rato o revisa tu plan en <https://aistudio.google.com>.
</details>

<details>
<summary><b>¿Puedo usarla sin internet?</b></summary>

Puedes consultar, filtrar y exportar lo que ya está analizado. Para analizar entrevistas nuevas, traducir o usar el revisor hace falta internet, porque esas tareas las hace Gemini.
</details>

<details>
<summary><b>¿El puerto 3000 está ocupado?</b></summary>

Otra aplicación usa ese puerto. Ciérrala, o cambia `PORT` en `server.ts` y la dirección en `Iniciar Temalia.bat`.
</details>

<details>
<summary><b>¿Dónde veo el nombre real de un entrevistado?</b></summary>

En ningún sitio de la app, a propósito. Está en el documento original que subiste, en tu carpeta `uploads/`.
</details>

---

## Para desarrolladores

Temalia usa React 19, Vite y Tailwind 4 en el navegador, y Express con SQLite (`better-sqlite3`) en el servidor. Gemini se llama con `@google/genai`.

```mermaid
flowchart LR
    UI["React + Vite<br/>src/"] -- "/api (cabecera X-Gemini-API-Key)" --> SV["Express<br/>server.ts"]
    SV --> DB[("SQLite<br/>db.ts → temalia.db")]
    SV --> EX["Exportaciones<br/>exportController.ts"]
    SV --> GM["Gemini<br/>@google/genai"]
    SV --> GD["Google Docs<br/>googleapis (OAuth)"]
```

```bash
npm install          # dependencias
npm run dev          # servidor + Vite en http://localhost:3000
npm run lint         # comprobación de tipos (tsc)
npm run build        # versión de producción en dist/
npm start            # ejecuta dist/server.cjs
```

Variables opcionales en `.env.local` (mira `.env.example`): `GEMINI_API_KEY` como clave de reserva del servidor, `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` como credenciales de reserva de Google, y `APP_URL` si sirves la app en otra dirección. La clave del servidor nunca se envía al navegador.

---

## Licencia

[MIT](LICENSE): puedes usarla, modificarla y compartirla libremente, siempre que mantengas el aviso de autoría.
