import React, { useState, useEffect } from 'react';
import { Key, ShieldCheck, Database, Check, Share2, Copy } from 'lucide-react';

export default function Settings() {
  const [apiKey, setApiKey] = useState('');
  const [saved, setSaved] = useState(false);
  const [googleClientId, setGoogleClientId] = useState('');
  const [googleClientSecret, setGoogleClientSecret] = useState('');
  const [googleSaved, setGoogleSaved] = useState(false);
  const [redirectUri, setRedirectUri] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem('gemini_api_key') || '';
    setApiKey(stored);
    setGoogleClientId(localStorage.getItem('google_client_id') || '');
    setGoogleClientSecret(localStorage.getItem('google_client_secret') || '');
    fetch('/api/auth/google/redirect-uri')
      .then(res => res.json())
      .then(data => setRedirectUri(data.redirectUri || ''))
      .catch(e => console.error('Could not load redirect URI:', e));
  }, []);

  const handleSaveGoogle = () => {
    localStorage.setItem('google_client_id', googleClientId.trim());
    localStorage.setItem('google_client_secret', googleClientSecret.trim());
    setGoogleSaved(true);
    setTimeout(() => setGoogleSaved(false), 3000);
  };

  const handleCopyRedirect = async () => {
    try {
      await navigator.clipboard.writeText(redirectUri);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert(`Copia esta dirección a mano:\n${redirectUri}`);
    }
  };

  const handleSaveKey = () => {
    localStorage.setItem('gemini_api_key', apiKey.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
      <div className="border-b border-slate-200 pb-6">
        <h2 className="text-xl font-bold text-slate-800 tracking-tight">Configuración del Sistema</h2>
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Gestión de API y Persistencia</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-6">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <Key className="w-4 h-4 text-indigo-500" />
            Clave de Gemini
          </h3>
          
          <div className="space-y-4">
            <div className="p-4 bg-indigo-50 rounded-lg border border-indigo-100 italic text-slate-600 text-xs leading-relaxed">
              Escribe aquí tu propia <strong>API Key de Gemini</strong>. Se guarda solo en este navegador y se envía al servidor de la app en cada análisis, sin guardarse allí.
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Clave API de Gemini</label>
              <div className="flex gap-2">
                <input
                  type="password"
                  placeholder="AIzaSy..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="flex-1 text-xs border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all font-mono"
                />
                <button
                  onClick={handleSaveKey}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition-all flex items-center gap-1 shrink-0"
                >
                  {saved ? (
                    <>
                      <Check className="w-3 h-3" />
                      Guardado
                    </>
                  ) : (
                    'Guardar'
                  )}
                </button>
              </div>
            </div>
            
            <div className="flex items-center gap-3 pt-2">
              <div className={`w-2 h-2 rounded-full ${apiKey ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]'}`} />
              <span className="text-xs font-bold text-slate-700">
                {apiKey ? 'Usando tu API Key de este navegador' : 'Usando la clave del servidor (.env), si existe'}
              </span>
            </div>

            <p className="text-[10px] text-slate-500 leading-relaxed uppercase tracking-tight">
              Si dejas este campo vacío, la aplicación usará la clave del archivo .env del ordenador donde se ejecuta la app.
            </p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-6">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <Database className="w-4 h-4 text-rose-500" />
            Datos y Almacenamiento
          </h3>
          
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>Todo se guarda en la carpeta de la app, en este ordenador:</p>
            <ul className="space-y-1">
              <li><code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">temalia.db</code>: proyectos, análisis y citas.</li>
              <li><code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">uploads/</code>: los archivos de las entrevistas.</li>
            </ul>
            <p className="text-xs text-slate-500">Para hacer una copia de seguridad, cierra Temalia y copia esos dos elementos a otro sitio. Para exportar el análisis, usa Informes (Word, Excel o PDF).</p>
          </div>
        </div>
      </div>

      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-6">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
          <Share2 className="w-4 h-4 text-indigo-500" />
          Exportar a Google Docs (opcional)
        </h3>

        <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-600 leading-relaxed">
          <li>Abre <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer" className="text-indigo-600 underline">Google Cloud Console → Credenciales</a> con tu cuenta de Google y crea un proyecto si no tienes uno.</li>
          <li>En «Biblioteca», activa <strong>Google Docs API</strong> y <strong>Google Drive API</strong>.</li>
          <li>Configura la «Pantalla de consentimiento de OAuth» (tipo Externo) y añádete como usuario de prueba.</li>
          <li>Pulsa «Crear credenciales» → «ID de cliente de OAuth» → tipo <strong>Aplicación web</strong>.</li>
          <li>En «URIs de redirección autorizados» pega esta dirección:</li>
        </ol>

        <div className="flex gap-2">
          <code className="flex-1 text-xs border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 font-mono break-all">{redirectUri || 'Cargando…'}</code>
          <button
            type="button"
            onClick={handleCopyRedirect}
            disabled={!redirectUri}
            className="px-3 py-2 border border-slate-200 hover:border-indigo-200 text-slate-700 text-xs font-bold rounded-lg flex items-center gap-1 shrink-0"
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </div>

        <p className="text-xs text-slate-600">6. Copia el <strong>Client ID</strong> y el <strong>Client Secret</strong> que te da Google y pégalos aquí:</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label htmlFor="google-client-id" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Client ID</label>
            <input
              id="google-client-id"
              type="text"
              placeholder="1234…apps.googleusercontent.com"
              value={googleClientId}
              onChange={(e) => setGoogleClientId(e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="google-client-secret" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Client Secret</label>
            <input
              id="google-client-secret"
              type="password"
              placeholder="GOCSPX-…"
              value={googleClientSecret}
              onChange={(e) => setGoogleClientSecret(e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <p className="text-[10px] text-slate-500 leading-relaxed">
            Se guardan solo en este navegador. Google solo permite volver a «localhost», así que la exportación a Google Docs funciona únicamente en el ordenador donde se ejecuta la app.
          </p>
          <button
            onClick={handleSaveGoogle}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg flex items-center gap-1 shrink-0"
          >
            {googleSaved ? (<><Check className="w-3 h-3" />Guardado</>) : 'Guardar'}
          </button>
        </div>
      </div>

      <div className="bg-slate-900 rounded-xl p-6 text-white shadow-xl flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-white/10 rounded-full flex items-center justify-center">
            <ShieldCheck className="w-6 h-6 text-indigo-400" />
          </div>
          <div>
            <h4 className="text-sm font-bold uppercase tracking-wide text-indigo-100">Privacidad del Investigador</h4>
            <p className="text-[10px] text-slate-400 mt-1">Las entrevistas y la base de datos se guardan solo en este ordenador. Para analizarlas, su texto o audio se envía a Gemini (Google) con tu propia clave.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
