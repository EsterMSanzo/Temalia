import React from 'react';
import { Key, ShieldCheck, Database, Trash2, Save } from 'lucide-react';

export default function Settings() {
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
            Integración de IA
          </h3>
          
          <div className="space-y-4">
            <div className="p-4 bg-indigo-50 rounded-lg border border-indigo-100 italic text-slate-600 text-xs">
              La conexión con <strong>Gemini API</strong> se gestiona a través de los secretos del entorno de AI Studio para máxima seguridad.
            </div>
            
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]" />
              <span className="text-xs font-bold text-slate-700">Estado: Conectado a Gemini 2.0</span>
            </div>

            <p className="text-[10px] text-slate-500 leading-relaxed uppercase tracking-tight">
              Para cambiar la cuenta o la clave API, utiliza el panel de "Secrets" en la configuración de AI Studio.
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
