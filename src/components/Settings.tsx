import React, { useState, useEffect } from 'react';
import { Key, ShieldCheck, Database, Trash2, Save, Check } from 'lucide-react';

export default function Settings() {
  const [apiKey, setApiKey] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem('gemini_api_key') || '';
    setApiKey(stored);
  }, []);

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
            Integración de IA (Frontend)
          </h3>
          
          <div className="space-y-4">
            <div className="p-4 bg-indigo-50 rounded-lg border border-indigo-100 italic text-slate-600 text-xs leading-relaxed">
              Puedes configurar tu propia <strong>API Key de Gemini</strong> aquí. Esto se guardará localmente en tu navegador y se utilizará para realizar las llamadas directamente desde el frontend.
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
                {apiKey ? 'Usando API Key guardada en navegador' : 'Usando secretos de AI Studio (Backend)'}
              </span>
            </div>

            <p className="text-[10px] text-slate-500 leading-relaxed uppercase tracking-tight">
              Si dejas este campo vacío, la aplicación intentará utilizar la clave configurada en el servidor (AI Studio Secrets).
            </p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-6">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <Database className="w-4 h-4 text-rose-500" />
            Datos y Almacenamiento
          </h3>
          
          <div className="space-y-4">
            <button className="w-full flex items-center justify-between p-3 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all group">
              <div className="flex items-center gap-3">
                <Trash2 className="w-4 h-4 text-slate-400 group-hover:text-rose-500" />
                <span className="text-xs font-bold text-slate-700 uppercase">Limpiar caché de entrevistas</span>
              </div>
            </button>
            
            <button className="w-full flex items-center justify-between p-3 border border-slate-200 rounded-lg hover:bg-slate-50 transition-all group">
              <div className="flex items-center gap-3">
                <Save className="w-4 h-4 text-slate-400 group-hover:text-indigo-500" />
                <span className="text-xs font-bold text-slate-700 uppercase">Exportar base de datos (.json)</span>
              </div>
            </button>
          </div>
        </div>
      </div>

      <div className="bg-slate-900 rounded-xl p-6 text-white shadow-xl flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-white/10 rounded-full flex items-center justify-center">
            <ShieldCheck className="w-6 h-6 text-indigo-400" />
          </div>
          <div>
            <h4 className="text-sm font-bold uppercase tracking-wide text-indigo-100">Privacidad del Investigador</h4>
            <p className="text-[10px] text-slate-400 mt-1">Los datos se procesan localmente y mediante la infraestructura segura de Google Cloud.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
