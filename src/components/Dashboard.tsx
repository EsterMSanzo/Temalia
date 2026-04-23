import React from 'react';
import { AppStats } from '../types';
import { Users, FileText, Globe2, Languages, ArrowUpRight, Clock } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';

interface DashboardProps {
  stats: AppStats;
}

export default function Dashboard({ stats }: DashboardProps) {
  const languageData = [
    { name: 'Español', value: stats.languages.es, color: '#6366f1' },
    { name: 'Italiano', value: stats.languages.it, color: '#ec4899' },
  ];

  const cards = [
    { label: 'Entrevistas Totales', value: stats.total, sub: 'Archivos en base', color: 'text-slate-800' },
    { label: 'Análisis IA', value: stats.analyzed, sub: 'Reportes generados', color: 'text-indigo-600' },
    { label: 'Países Cubiertos', value: stats.countries, sub: 'Diversidad regional', color: 'text-slate-800' },
    { label: 'Eficiencia', value: '94%', sub: 'Precisión estimada', color: 'text-slate-800' },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {cards.map((card, i) => (
          <div key={i} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">{card.label}</p>
            <p className={`text-2xl font-bold ${card.color}`}>{card.value}</p>
            <p className="text-[10px] text-slate-500 mt-2 font-medium">{card.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-7 bg-white p-8 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-center text-center">
          <div className="max-w-md mx-auto space-y-4">
            <div className="w-16 h-16 bg-indigo-50 rounded-full flex items-center justify-center mx-auto mb-2">
              <FileText className="w-8 h-8 text-indigo-500" />
            </div>
            <h3 className="text-xl font-bold text-slate-800">Flujo Periodístico Inteligente</h3>
            <p className="text-sm text-slate-500 leading-relaxed">
              Ester analiza tus entrevistas para extraer <strong>insights cualitativos</strong>, detectar temas clave y generar resúmenes ejecutivos automáticamente. 
            </p>
            <div className="pt-4 flex gap-3 justify-center">
              <div className="px-4 py-2 border border-slate-200 rounded text-[10px] font-black uppercase tracking-widest text-slate-400">PDF</div>
              <div className="px-4 py-2 border border-slate-200 rounded text-[10px] font-black uppercase tracking-widest text-slate-400">DOCX</div>
              <div className="px-4 py-2 border border-slate-200 rounded text-[10px] font-black uppercase tracking-widest text-slate-400">AUDIO</div>
            </div>
          </div>
        </div>

        <div className="col-span-12 lg:col-span-5 space-y-6">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6">Idioma de las Fuentes</h3>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={languageData.length > 0 && (stats.languages.es > 0 || stats.languages.it > 0) ? languageData : [{ name: 'Sin datos', value: 1, color: '#f1f5f9' }]}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={70}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {languageData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex justify-center gap-6 mt-4">
              {languageData.map(l => (
                <div key={l.name} className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: l.color }} />
                  <span className="text-[10px] font-bold text-slate-500 uppercase">{l.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
