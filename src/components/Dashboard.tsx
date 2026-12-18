import React from 'react';
import { author } from '../../metadata.json';
import { AppStats } from '../types';
import { FileText, PieChart as PieChartIcon, Target, Users, BookOpen, Activity, CheckCircle2, Newspaper } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Cell, PieChart, Pie } from 'recharts';

interface DashboardProps {
  stats: AppStats;
}

function DonutChart({ title, data }: { title: string, data: any[] }) {
  return (
    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 flex flex-col items-center justify-between min-h-[160px]">
      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest text-center mb-1">{title}</span>
      <div className="h-20 w-20 relative flex items-center justify-center">
        {data.length > 0 ? (
          <ResponsiveContainer initialDimension={{ width: 320, height: 180 }} width="100%" height="100%" minWidth={0} minHeight={0}>
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={24}
                outerRadius={36}
                paddingAngle={2}
                dataKey="value"
                stroke="none"
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip cursor={{fill: 'transparent'}} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '10px' }} />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <span className="text-[10px] text-slate-400">Sin datos</span>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-x-1.5 gap-y-0.5 mt-1 text-[9px] font-semibold text-slate-500">
        {data.map(d => (
          <div key={d.name} className="flex items-center gap-0.5 whitespace-nowrap">
            <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: d.color }} />
            <span>{d.name.substring(0, 12)} ({d.value})</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard({ stats }: DashboardProps) {
  const languageData = [
    { name: 'Español', value: stats.languages.es, color: '#6366f1' },
    { name: 'Italiano', value: stats.languages.it, color: '#ec4899' },
  ].filter(l => l.value > 0);

  const genderData = [
    { name: 'Hombres', value: stats.gender?.men || 0, color: '#0ea5e9' },
    { name: 'Mujeres', value: stats.gender?.women || 0, color: '#db2777' },
  ].filter(g => g.value > 0);

  const countryData = stats.countryDistribution || [
    { name: 'España', value: stats.total > 0 ? Math.round(stats.total * 0.6) : 0, color: '#f59e0b' },
    { name: 'Italia', value: stats.total > 0 ? Math.round(stats.total * 0.4) : 0, color: '#10b981' }
  ];
  const formattedCountryData = countryData.map(c => ({
    name: c.name,
    value: c.value,
    color: c.name === 'España' ? '#f59e0b' : '#10b981'
  })).filter(c => c.value > 0);

  // Colors for media distribution
  const mediaColors: Record<string, string> = {
    'Corriere della Sera': '#0284c7',
    'Repubblica': '#dc2626',
    'El País': '#0d9488',
    'El Mundo': '#ea580c',
    'Desconocido': '#94a3b8'
  };

  const rawMediaData = stats.mediaDistribution || [];
  const formattedMediaData = rawMediaData.map((m, index) => {
    const predefinedColors = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6', '#a855f7'];
    return {
      name: m.name,
      value: m.value,
      color: mediaColors[m.name] || predefinedColors[index % predefinedColors.length]
    };
  }).filter(m => m.value > 0);

  const topThemesData = stats.topThemes || [];
  const analyzedPercentage = stats.total > 0 ? Math.round((stats.analyzed / stats.total) * 100) : 0;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      
      {/* HEADER OVERVIEW */}
      <header className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
           <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Resumen de Investigación</h2>
           <p className="text-slate-500 text-sm mt-1">Estado actual del trabajo de campo y análisis cualitativo.</p>
        </div>
        <p className="shrink-0 md:text-right">
          <span className="block text-xs font-medium text-slate-600">Autora de Temalia</span>
          <strong className="text-base font-semibold text-indigo-700">{author}</strong>
        </p>
      </header>

      {/* METRICS ROW */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-center items-center text-center">
           <CheckCircle2 className="w-5 h-5 text-indigo-500 mb-2" />
           <p className="text-3xl font-black text-slate-800">
             {stats.analyzed} <span className="text-base font-bold text-slate-400">/ {stats.total}</span>
           </p>
           <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Entrevistas analizadas</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-center items-center text-center">
           <Newspaper className="w-5 h-5 text-blue-500 mb-2" />
           <p className="text-3xl font-black text-slate-800">{stats.mediaDistribution?.length || 0}</p>
           <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Medios de comunicación</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-center items-center text-center">
           <Target className="w-5 h-5 text-amber-500 mb-2" />
           <p className="text-3xl font-black text-slate-800">{stats.countries}</p>
           <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Países</p>
        </div>
      </div>

      {/* MAIN BENTO LAYOUT */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* LEFT COL: PROGRESS & LANGUAGES */}
        <div className="md:col-span-1 space-y-6">
           <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-10">
                 <Activity className="w-24 h-24 text-indigo-500" />
              </div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Progreso de Análisis</h3>
              <div className="flex items-end gap-2 mb-2">
                 <span className="text-4xl font-black text-indigo-600">{analyzedPercentage}%</span>
                 <span className="text-sm font-medium text-slate-500 mb-1">completado</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2.5 mt-4">
                <div className="bg-indigo-600 h-2.5 rounded-full transition-all duration-1000" style={{ width: `${analyzedPercentage}%` }}></div>
              </div>
              <p className="text-xs text-slate-500 mt-4 leading-relaxed">
                 {stats.total - stats.analyzed} entrevistas pendientes por ser procesadas por el motor de inteligencia artificial.
              </p>
           </div>

           <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
             <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Distribución y Demografía</h3>
             <div className="grid grid-cols-2 gap-4">
               <DonutChart title="Idiomas" data={languageData} />
               <DonutChart title="Género" data={genderData} />
               <DonutChart title="Países" data={formattedCountryData} />
               <DonutChart title="Medios" data={formattedMediaData} />
             </div>
           </div>
        </div>

        {/* RIGHT COL: TOP THEMES */}
        <div className="md:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Citas y participantes por tema</h3>
            <div className="bg-indigo-50 text-indigo-600 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest">
               Top {topThemesData.length}
            </div>
          </div>
          
          <div className="flex-1 min-h-[300px]">
             {topThemesData.length > 0 ? (
               <ResponsiveContainer initialDimension={{ width: 320, height: 180 }} width="100%" height="100%" minWidth={0} minHeight={0}>
                 <BarChart data={topThemesData} layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 30 }}>
                   <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                   <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                   <YAxis type="category" dataKey="tema" width={140} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#475569', fontWeight: 500 }} />
                   <Tooltip 
                     cursor={{fill: '#f8fafc'}}
                     contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '12px' }} 
                   />
                   <Legend />
                   <Bar name="Participantes" dataKey="participants" fill="#0d9488" radius={[0, 4, 4, 0]} barSize={12} />
                   <Bar name="Citas" dataKey="count" fill="#6366f1" radius={[0, 4, 4, 0]} barSize={12} />
                 </BarChart>
               </ResponsiveContainer>
             ) : (
               <div className="h-full flex flex-col items-center justify-center text-slate-400">
                  <BookOpen className="w-8 h-8 mb-3 opacity-20" />
                  <p className="text-sm">Aún no hay temas suficientes extraídos.</p>
               </div>
             )}
          </div>
        </div>

      </div>

      {/* SECCIÓN DE GRÁFICOS DETALLADOS DE DISTRIBUCIÓN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
         {/* Gráfico de Países (España vs Italia) */}
         <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Porcentaje de Entrevistados por País</h3>
            <div className="h-64 relative flex flex-col justify-center items-center">
               {formattedCountryData.length > 0 ? (
                 <>
                   <ResponsiveContainer initialDimension={{ width: 320, height: 180 }} width="100%" height="80%">
                      <PieChart>
                         <Pie
                           data={formattedCountryData}
                           cx="50%"
                           cy="50%"
                           innerRadius={55}
                           outerRadius={75}
                           paddingAngle={4}
                           dataKey="value"
                         >
                           {formattedCountryData.map((entry, index) => (
                             <Cell key={`cell-${index}`} fill={entry.color} />
                           ))}
                         </Pie>
                         <Tooltip formatter={(value, name) => [`${value} entrevistados`, name]} contentStyle={{ borderRadius: 8, fontSize: '11px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                      </PieChart>
                   </ResponsiveContainer>
                   <div className="flex justify-center gap-4 text-xs font-semibold mt-4">
                      {formattedCountryData.map(c => {
                         const totalVal = formattedCountryData.reduce((acc, curr) => acc + curr.value, 0);
                         const percentage = totalVal > 0 ? Math.round((c.value / totalVal) * 100) : 0;
                         return (
                            <div key={c.name} className="flex items-center gap-1.5">
                               <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.color }} />
                               <span>{c.name}: {percentage}% ({c.value})</span>
                            </div>
                         );
                      })}
                   </div>
                 </>
               ) : (
                 <span className="text-xs text-slate-400">Sin datos</span>
               )}
            </div>
         </div>

         {/* Gráfico de Medios */}
         <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Porcentaje por Medios de Comunicación</h3>
            <div className="h-64 relative flex flex-col justify-center items-center">
               {formattedMediaData.length > 0 ? (
                 <>
                   <ResponsiveContainer initialDimension={{ width: 320, height: 180 }} width="100%" height="80%">
                      <PieChart>
                         <Pie
                           data={formattedMediaData}
                           cx="50%"
                           cy="50%"
                           innerRadius={0}
                           outerRadius={75}
                           paddingAngle={0}
                           dataKey="value"
                         >
                           {formattedMediaData.map((entry, index) => (
                             <Cell key={`cell-${index}`} fill={entry.color} />
                           ))}
                         </Pie>
                         <Tooltip formatter={(value, name) => [`${value} entrevistas`, name]} contentStyle={{ borderRadius: 8, fontSize: '11px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                      </PieChart>
                   </ResponsiveContainer>
                   <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-[10px] font-semibold mt-4">
                      {formattedMediaData.map(m => {
                         const totalVal = formattedMediaData.reduce((acc, curr) => acc + curr.value, 0);
                         const percentage = totalVal > 0 ? Math.round((m.value / totalVal) * 100) : 0;
                         return (
                            <div key={m.name} className="flex items-center gap-1.5">
                               <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                               <span>{m.name.length > 15 ? `${m.name.substring(0, 15)}...` : m.name}: {percentage}%</span>
                            </div>
                         );
                      })}
                   </div>
                 </>
               ) : (
                 <span className="text-xs text-slate-400">Sin datos</span>
               )}
            </div>
         </div>
      </div>
    </div>
  );
}
