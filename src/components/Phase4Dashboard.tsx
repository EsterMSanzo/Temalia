import React, { useState, useEffect, useRef } from 'react';
import { Loader2, Filter, LayoutDashboard, AlignLeft, User, Network, Download, FileText, FileSpreadsheet } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Cell, Legend, PieChart, Pie, ScatterChart, Scatter, ReferenceLine, LabelList } from 'recharts';
import * as d3 from 'd3';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas-pro';

type ViewMode = 'dashboard' | 'theme' | 'interviewee' | 'network';

function TranslatableQuote({ text }: { text: string }) {
  const [translated, setTranslated] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);

  const handleTranslate = async () => {
    setTranslating(true);
    try {
      const apiKey = localStorage.getItem('gemini_api_key')?.trim();
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(apiKey ? { 'X-Gemini-API-Key': apiKey } : {}) },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo traducir.');
      if (data.translatedText) {
        setTranslated(data.translatedText);
      }
    } catch (e: any) {
      console.error(e);
      alert(e.message || 'No se pudo traducir.');
    } finally {
      setTranslating(false);
    }
  };

  return (
    <div className="group relative">
      <p className="text-slate-700 leading-relaxed italic">
        "{translated || text}"
      </p>
      {!translated && (
        <button
          onClick={handleTranslate}
          disabled={translating}
          className="mt-1 inline-flex items-center gap-1 text-[10px] text-indigo-500 hover:text-indigo-700 font-semibold opacity-100 md:opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
          title="Traducir al español"
        >
          {translating ? (
            <>
              <Loader2 className="w-2.5 h-2.5 animate-spin mr-1 inline" /> Traduciendo...
            </>
          ) : (
            <>
              🌐 Traducir al español
            </>
          )}
        </button>
      )}
      {translated && (
        <span className="text-[10px] text-emerald-600 font-semibold block mt-1">
          ✓ Traducido al español
        </span>
      )}
    </div>
  );
}

interface Phase4DashboardProps {
  currentProjectId?: string;
}

export default function Phase4Dashboard({ currentProjectId = 'default' }: Phase4DashboardProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('dashboard');
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({ pais: '', medio: '', cargo: '', sexo: '', linea_editorial: '' });
  
  // Data states
  const [comparativeData, setComparativeData] = useState<any[]>([]);
  const [themeQuotes, setThemeQuotes] = useState<any[]>([]);
  const [relationsData, setRelationsData] = useState<{ nodes: any[], links: any[] }>({ nodes: [], links: [] });
  const [selectedTheme, setSelectedTheme] = useState('Automatización');
  const [allThemes, setAllThemes] = useState<string[]>([]);
  const [interviewees, setInterviewees] = useState<any[]>([]);

  useEffect(() => {
    // Fetch all themes on mount & project change
    fetch(`/api/analysis/themes-all?project_id=${currentProjectId}`)
      .then(res => res.json())
      .then(data => {
        if (data && Array.isArray(data) && data.length > 0) {
          setAllThemes(data);
          if (selectedTheme === 'Automatización' && !data.includes('Automatización')) {
             setSelectedTheme(data[0]);
          }
        } else {
          setAllThemes([]);
        }
      })
      .catch(e => {
        console.error("Error fetching themes:", e);
        setAllThemes([]);
      });
  }, [currentProjectId]);
  
  // Custom fetchers for Phase 3 endpoints
  const fetchComparative = async () => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams();
      queryParams.append('project_id', currentProjectId);
      if (filters.pais) queryParams.append('pais', filters.pais);
      if (filters.medio) queryParams.append('medio', filters.medio);
      if (filters.cargo) queryParams.append('cargo', filters.cargo);
      if (filters.sexo) queryParams.append('sexo', filters.sexo);
      if (filters.linea_editorial) queryParams.append('linea_editorial', filters.linea_editorial);
      
      const response = await fetch(`/api/analysis/compare?${queryParams.toString()}`);
      if (response.ok) {
        const data = await response.json();
        setComparativeData(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchThemeQuotes = async (tema: string) => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams();
      queryParams.append('project_id', currentProjectId);
      if (filters.pais) queryParams.append('pais', filters.pais);
      if (filters.medio) queryParams.append('medio', filters.medio);
      if (filters.cargo) queryParams.append('cargo', filters.cargo);
      if (filters.sexo) queryParams.append('sexo', filters.sexo);
      if (filters.linea_editorial) queryParams.append('linea_editorial', filters.linea_editorial);

      const response = await fetch(`/api/analysis/theme/${encodeURIComponent(tema)}?${queryParams.toString()}`);
      if (response.ok) {
        const data = await response.json();
        setThemeQuotes(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchIntervieweesData = async () => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams();
      queryParams.append('project_id', currentProjectId);
      if (filters.pais) queryParams.append('pais', filters.pais);
      if (filters.medio) queryParams.append('medio', filters.medio);
      if (filters.cargo) queryParams.append('cargo', filters.cargo);
      if (filters.sexo) queryParams.append('sexo', filters.sexo);
      if (filters.linea_editorial) queryParams.append('linea_editorial', filters.linea_editorial);

      const response = await fetch(`/api/analysis/interviewees?${queryParams.toString()}`);
      if (response.ok) {
        const data = await response.json();
        setInterviewees(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchRelations = async () => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams();
      queryParams.append('project_id', currentProjectId);
      if (filters.pais) queryParams.append('pais', filters.pais);
      if (filters.medio) queryParams.append('medio', filters.medio);
      if (filters.cargo) queryParams.append('cargo', filters.cargo);
      if (filters.sexo) queryParams.append('sexo', filters.sexo);
      if (filters.linea_editorial) queryParams.append('linea_editorial', filters.linea_editorial);

      const response = await fetch(`/api/analysis/relations?${queryParams.toString()}`);
      if (response.ok) {
        const data = await response.json();
        setRelationsData(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const exportPdf = async () => {
    const dashboardElement = document.getElementById('dashboard-pdf-area');
    if (!dashboardElement) return;

    try {
      setLoading(true);
      const canvas = await html2canvas(dashboardElement, { scale: 2 } as any);
      const imgData = canvas.toDataURL('image/png');
      
      const pdf = new jsPDF({
        orientation: 'landscape',
        format: 'a4',
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      // The view is taller than one A4 page: place the same image shifted up on each new page.
      // The alias makes jsPDF store the image once instead of once per page (MBs smaller).
      for (let y = 0; y < pdfHeight; y += pageHeight) {
        if (y > 0) pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, -y, pdfWidth, pdfHeight, 'dashboard', 'FAST');
      }
      pdf.save('dashboard_analysis.pdf');
    } catch (e: any) {
      console.error(e);
      alert(`No se pudo generar el PDF: ${e?.message || 'error desconocido'}`);
    } finally {
      setLoading(false);
    }
  };

  const exportWord = async () => {
    try {
      setLoading(true);
      const url = buildExportUrl("/api/export/word");
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error("Fallo al descargar tesis Word");
      }
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', 'Tesis_Investigacion.docx');
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const exportExcel = async () => {
    try {
      setLoading(true);
      const url = buildExportUrl("/api/export/excel");
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error("Fallo al descargar base de datos Excel");
      }
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', 'Base_Datos_Entrevistas.xlsx');
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const buildExportUrl = (baseUrl: string) => {
    const queryParams = new URLSearchParams();
    queryParams.append('project_id', currentProjectId);
    if (filters.pais) queryParams.append('pais', filters.pais);
    if (filters.medio) queryParams.append('medio', filters.medio);
    if (filters.cargo) queryParams.append('cargo', filters.cargo);
    if (filters.sexo) queryParams.append('sexo', filters.sexo);
    if (filters.linea_editorial) queryParams.append('linea_editorial', filters.linea_editorial);
    
    const queryString = queryParams.toString();
    return queryString ? `${baseUrl}?${queryString}` : baseUrl;
  };

  // Initial loads
  useEffect(() => {
    if (viewMode === 'dashboard') {
      fetchComparative();
      fetchIntervieweesData();
    } else if (viewMode === 'theme') {
      fetchThemeQuotes(selectedTheme);
    } else if (viewMode === 'interviewee') {
      fetchIntervieweesData();
    } else if (viewMode === 'network') {
      fetchRelations();
    }
  }, [viewMode, filters, selectedTheme, currentProjectId]);

  return (
    <div className="bg-slate-50 flex flex-col h-full rounded-2xl overflow-hidden shadow-sm border border-slate-200">
      {/* Header Menu */}
      <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-white shadow-sm shrink-0">
        <div className="flex items-center gap-4">
           <button onClick={() => setViewMode('dashboard')} className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${viewMode === 'dashboard' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}>
             <LayoutDashboard className="w-4 h-4" /> Dashboard de Frecuencias
           </button>
           <button onClick={() => setViewMode('theme')} className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${viewMode === 'theme' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}>
             <AlignLeft className="w-4 h-4" /> Lectura por Tema
           </button>
           <button onClick={() => setViewMode('interviewee')} className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${viewMode === 'interviewee' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}>
             <User className="w-4 h-4" /> Ficha de Entrevistado
           </button>
           <button onClick={() => setViewMode('network')} className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${viewMode === 'network' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}>
             <Network className="w-4 h-4" /> Mapa de Relaciones
           </button>
        </div>
        <div className="flex items-center gap-2">
           <button onClick={exportWord} className="flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer">
             <FileText className="w-4 h-4" /> Tesis (.docx)
           </button>
           <button onClick={exportExcel} className="flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer">
             <FileSpreadsheet className="w-4 h-4" /> Base Datos (.xlsx)
           </button>
           <button onClick={exportPdf} className="flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer">
             <Download className="w-4 h-4" /> Exportar Vista (PDF)
           </button>
        </div>
      </div>

      <div id="dashboard-pdf-area" className="flex-1 overflow-auto bg-slate-50">
        {loading && (
          <div className="absolute inset-0 z-50 bg-white/70 backdrop-blur-sm flex items-center justify-center pointer-events-none">
             <div className="flex flex-col items-center gap-2 bg-white px-6 py-4 rounded-xl shadow-lg border border-slate-200">
               <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
               <span className="text-sm font-medium text-slate-700">Cargando datos cualitativos...</span>
             </div>
          </div>
        )}

        {viewMode === 'dashboard' && (
          <DashboardView 
            data={comparativeData} 
            filters={filters} 
            setFilters={setFilters} 
            interviewees={interviewees}
          />
        )}
        {viewMode === 'theme' && (
          <ThemeReadingView 
            quotes={themeQuotes} 
            selectedTheme={selectedTheme} 
            setSelectedTheme={setSelectedTheme} 
            allThemes={allThemes}
          />
        )}
        {viewMode === 'interviewee' && (
          <IntervieweeView interviewees={interviewees} />
        )}
        {viewMode === 'network' && (
           <NetworkView data={relationsData} />
        )}
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 1. DASHBOARD INTERACTIVO Y FILTROS
// -------------------------------------------------------------
function DashboardView({ data, filters, setFilters, interviewees }: any) {
  const scatterData = React.useMemo(() => {
    if (!interviewees || interviewees.length === 0) return [];
    return interviewees.map((i: any) => {
      const sentiment = i.analysis?.sentiment || i.analysis?.sentimiento || {};
      const score = typeof sentiment.score === 'number' ? sentiment.score : (typeof sentiment.polaridad === 'number' ? sentiment.polaridad : 0);
      const subjectivity = typeof sentiment.subjectivity === 'number' ? sentiment.subjectivity : (typeof sentiment.subjetividad === 'number' ? sentiment.subjetividad : 0.5);
      const isSpain = i.pais === 'España' || i.country === 'España';
      const color = isSpain ? '#ec4899' : '#10b981';
      return {
        id: i.id,
        name: i.name,
        score,
        subjectivity,
        medio: i.medio,
        pais: i.pais || i.country,
        color
      };
    });
  }, [interviewees]);

  const scatterDataMedia = React.useMemo(() => {
    if (!interviewees || interviewees.length === 0) return [];
    return interviewees.map((i: any) => {
      const sentiment = i.analysis?.sentiment || i.analysis?.sentimiento || {};
      const score = typeof sentiment.score === 'number' ? sentiment.score : (typeof sentiment.polaridad === 'number' ? sentiment.polaridad : 0);
      const subjectivity = typeof sentiment.subjectivity === 'number' ? sentiment.subjectivity : (typeof sentiment.subjetividad === 'number' ? sentiment.subjetividad : 0.5);
      
      const m = String(i.medio || '').toLowerCase();
      let color = "#16a34a"; // Otro: Green
      if (m.includes('corriere')) color = "#0284c7"; // Sky Blue
      else if (m.includes('repubblica')) color = "#dc2626"; // Crimson Red
      else if (m.includes('país') || m.includes('pais')) color = "#0d9488"; // Teal
      else if (m.includes('mundo')) color = "#ea580c"; // Orange

      return {
        id: i.id,
        name: i.name,
        score,
        subjectivity,
        medio: i.medio,
        pais: i.pais || i.country,
        color
      };
    });
  }, [interviewees]);

  return (
    <div className="p-6 space-y-6">
      {/* Filtros Cruzados */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex gap-4 items-center flex-wrap">
        <Filter className="w-5 h-5 text-slate-400" />
        <span className="text-sm font-bold text-slate-700 uppercase tracking-wider">Filtros Cruzados:</span>
        <select 
          className="bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-lg py-2 px-3"
          value={filters.pais} onChange={(e) => setFilters({...filters, pais: e.target.value})}
        >
          <option value="">Todos los Países</option>
          <option value="España">España</option>
          <option value="Italia">Italia</option>
        </select>
        <select 
          className="bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-lg py-2 px-3"
          value={filters.cargo} onChange={(e) => setFilters({...filters, cargo: e.target.value})}
        >
          <option value="">Todos los Cargos</option>
          <option value="Dirección">Dirección</option>
          <option value="Redactor/a jefe">Redactor/a jefe</option>
          <option value="Redacción">Redacción</option>
          <option value="Experto">Experto</option>
        </select>
        <select 
          className="bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-lg py-2 px-3"
          value={filters.medio} onChange={(e) => setFilters({...filters, medio: e.target.value})}
        >
          <option value="">Todos los Medios</option>
          <option value="Corriere della Sera">Corriere della Sera</option>
          <option value="Repubblica">Repubblica</option>
          <option value="El País">El País</option>
          <option value="El Mundo">El Mundo</option>
        </select>
        <select 
          className="bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-lg py-2 px-3"
          value={filters.linea_editorial} onChange={(e) => setFilters({...filters, linea_editorial: e.target.value})}
        >
          <option value="">Línea Editorial</option>
          <option value="centro-izquierda">centro-izquierda</option>
          <option value="centro-derecha">centro-derecha</option>
        </select>
        <select 
          className="bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-lg py-2 px-3"
          value={filters.sexo} onChange={(e) => setFilters({...filters, sexo: e.target.value})}
        >
          <option value="">Cualquier Género</option>
          <option value="Hombre">Hombre</option>
          <option value="Mujer">Mujer</option>
        </select>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
           <h3 className="font-semibold text-slate-800 mb-6">Frecuencia General de Temas</h3>
           <div className="h-80">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                 <BarChart data={data} layout="vertical" margin={{ left: 100 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#E5E7EB"/>
                    <XAxis type="number" hide />
                    <YAxis dataKey="tema" type="category" axisLine={false} tickLine={false} width={100} tick={{ fontSize: 11, fill: '#64748b' }}/>
                    <RechartsTooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: 8, border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                    <Bar dataKey="frecuencia" fill="#4f46e5" radius={[0, 4, 4, 0]} />
                 </BarChart>
              </ResponsiveContainer>
           </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
           <h3 className="font-semibold text-slate-800 mb-6">Comparativa Cruzada por Tema (España vs Italia)</h3>
           <div className="h-80">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                 <BarChart data={data} margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB"/>
                    <XAxis dataKey="tema" tick={{ fontSize: 11, fill: '#64748b' }} angle={-45} textAnchor="end" height={80}/>
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }}/>
                    <RechartsTooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: 8, border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                    <Legend verticalAlign="top" height={36} iconType="circle" />
                    <Bar dataKey="frecuencia_espana" name="España" fill="#ec4899" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="frecuencia_italia" name="Italia" fill="#10b981" radius={[4, 4, 0, 0]} />
                 </BarChart>
              </ResponsiveContainer>
           </div>
        </div>
      </div>

      {/* Espectro de Opinión y Posicionamiento (Por País) */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
         <h3 className="font-semibold text-slate-800 mb-2">Espectro de Opinión y Posicionamiento de Entrevistados (Por País)</h3>
         <p className="text-xs text-slate-500 mb-6">Visualización del posicionamiento individual en base a su polaridad de opinión (Eje X: Crítico vs Favorable) y subjetividad (Eje Y: Objetivo vs Personal), segmentado por país.</p>
         <div className="h-96">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
               <ScatterChart margin={{ top: 20, right: 30, bottom: 20, left: 30 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis 
                    type="number" 
                    dataKey="score" 
                    name="Polaridad" 
                    domain={[-1, 1]} 
                    tickCount={5}
                    stroke="#64748b"
                    fontSize={11}
                    label={{ value: "Crítico / Negativo ◄──────── Polaridad (Neutro) ────────► Favorable / Positivo", position: "bottom", offset: 5, fill: "#64748b", fontSize: 11 }}
                  />
                  <YAxis 
                    type="number" 
                    dataKey="subjectivity" 
                    name="Subjetividad" 
                    domain={[0, 1]} 
                    stroke="#64748b"
                    fontSize={11}
                    label={{ value: "Objetivo / Hechos ◄──────── Subjetividad ────────► Personal / Opinión", angle: -90, position: "insideLeft", offset: 15, fill: "#64748b", fontSize: 11 }}
                  />
                  <RechartsTooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: '11px' }} />
                  <ReferenceLine x={0} stroke="#94a3b8" strokeDasharray="5 5" label={{ value: "Neutro", position: "top", fill: "#94a3b8", fontSize: 10 }} />
                  <ReferenceLine y={0.5} stroke="#cbd5e1" strokeDasharray="3 3" />
                  <Scatter name="Entrevistados" data={scatterData} fill="#4f46e5">
                     {scatterData.map((entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                     ))}
                     <LabelList dataKey="name" position="top" offset={10} style={{ fontSize: '10px', fontWeight: 'bold', fill: '#475569' }} />
                  </Scatter>
               </ScatterChart>
            </ResponsiveContainer>
         </div>
         <div className="flex justify-center gap-6 mt-4 text-xs font-semibold">
            <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-pink-500 inline-block"></span> España</div>
            <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-emerald-500 inline-block"></span> Italia</div>
         </div>
      </div>

      {/* Espectro de Opinión y Posicionamiento (Por Medio de Comunicación) */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
         <h3 className="font-semibold text-slate-800 mb-2">Espectro de Opinión y Posicionamiento de Entrevistados (Por Medio de Comunicación)</h3>
         <p className="text-xs text-slate-500 mb-6">Visualización del posicionamiento individual en base a su polaridad de opinión (Eje X: Crítico vs Favorable) y subjetividad (Eje Y: Objetivo vs Personal), segmentado por medio de comunicación.</p>
         <div className="h-96">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
               <ScatterChart margin={{ top: 20, right: 30, bottom: 20, left: 30 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis 
                    type="number" 
                    dataKey="score" 
                    name="Polaridad" 
                    domain={[-1, 1]} 
                    tickCount={5}
                    stroke="#64748b"
                    fontSize={11}
                    label={{ value: "Crítico / Negativo ◄──────── Polaridad (Neutro) ────────► Favorable / Positivo", position: "bottom", offset: 5, fill: "#64748b", fontSize: 11 }}
                  />
                  <YAxis 
                    type="number" 
                    dataKey="subjectivity" 
                    name="Subjetividad" 
                    domain={[0, 1]} 
                    stroke="#64748b"
                    fontSize={11}
                    label={{ value: "Objetivo / Hechos ◄──────── Subjetividad ────────► Personal / Opinión", angle: -90, position: "insideLeft", offset: 15, fill: "#64748b", fontSize: 11 }}
                  />
                  <RechartsTooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: '11px' }} />
                  <ReferenceLine x={0} stroke="#94a3b8" strokeDasharray="5 5" label={{ value: "Neutro", position: "top", fill: "#94a3b8", fontSize: 10 }} />
                  <ReferenceLine y={0.5} stroke="#cbd5e1" strokeDasharray="3 3" />
                  <Scatter name="Entrevistados" data={scatterDataMedia} fill="#4f46e5">
                     {scatterDataMedia.map((entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                     ))}
                     <LabelList dataKey="name" position="top" offset={10} style={{ fontSize: '10px', fontWeight: 'bold', fill: '#475569' }} />
                  </Scatter>
               </ScatterChart>
            </ResponsiveContainer>
         </div>
         <div className="flex flex-wrap justify-center gap-6 mt-4 text-xs font-semibold">
            <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#0284c7' }}></span> Corriere della Sera</div>
            <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#dc2626' }}></span> Repubblica</div>
            <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#0d9488' }}></span> El País</div>
            <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#ea580c' }}></span> El Mundo</div>
            <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#16a34a' }}></span> Otro</div>
         </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 2A. VISTA DE LECTURA Y ANÁLISIS: POR TEMA
// -------------------------------------------------------------
function ThemeReadingView({ quotes, selectedTheme, setSelectedTheme, allThemes }: any) {
  const temas = allThemes && allThemes.length > 0 ? allThemes : [
    'Uso de IA en redacciones', 'Automatización', 'Ética', 
    'Sesgos algorítmicos', 'Relación con la audiencia', 'Credibilidad'
  ];

  return (
    <div className="flex h-full bg-slate-50">
       <div className="w-64 bg-white border-r border-slate-200 p-4 shrink-0 overflow-y-auto">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Temas Detectados</h3>
          <div className="space-y-1 mt-2">
             {temas.map((t: string) => (
               <button 
                 key={t}
                 onClick={() => setSelectedTheme(t)}
                 className={`w-full text-left px-3 py-2 text-sm rounded-md transition-colors ${selectedTheme === t ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-slate-600 hover:bg-slate-50'}`}
               >
                 {t}
               </button>
             ))}
          </div>
       </div>
       <div className="flex-1 p-6 overflow-y-auto">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-2xl font-serif font-bold text-slate-800 mb-2">Lectura de citas: {selectedTheme}</h2>
            <p className="text-slate-500 mb-8 text-sm">Declaraciones literales extraídas organizadas por perfil.</p>
            
            {quotes.length === 0 ? (
               <div className="text-center p-12 text-slate-400 border border-dashed border-slate-300 rounded-xl bg-white">
                 No hay citas extraídas para este tema según los datos actuales.
               </div>
            ) : (
              <div className="space-y-8">
                {quotes.map((group: any) => (
                  <div key={group.entrevistado} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                     <div className="bg-slate-50 border-b border-slate-100 px-5 py-3 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                           <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-sm">
                              {group.entrevistado.charAt(0)}
                           </div>
                           <div>
                              <p className="font-semibold text-slate-800 text-sm">{group.entrevistado}</p>
                              <p className="text-xs text-slate-500">{group.cargo || 'Cargo desconocido'} • {group.medio || 'Sin medio'}</p>
                           </div>
                        </div>
                        <div className="flex gap-2">
                           {group.sexo && <span className="text-xs font-medium text-slate-400 bg-white border border-slate-200 px-2 py-1 rounded inline-block">{group.sexo}</span>}
                           <span className="text-xs font-medium text-slate-400 bg-white border border-slate-200 px-2 py-1 rounded inline-block">{group.pais}</span>
                        </div>
                     </div>
                     <div className="p-5 space-y-4">
                        {group.citas.map((cita: string, idx: number) => (
                           <div key={idx} className="relative pl-4">
                             <div className="absolute left-0 top-0 bottom-0 w-1 bg-indigo-200 rounded-full"></div>
                             <TranslatableQuote text={cita} />
                           </div>
                        ))}
                     </div>
                  </div>
                ))}
              </div>
            )}
          </div>
       </div>
    </div>
  );
}

// -------------------------------------------------------------
// 2B. VISTA DE LECTURA: POR ENTREVISTADO
// -------------------------------------------------------------
function IntervieweeView({ interviewees }: any) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeThemeFilter, setActiveThemeFilter] = useState<string | null>(null);

  const selectedInterviewee = interviewees?.find((i: any) => i.id === selectedId) || interviewees?.[0];

  // Reset theme filter when changing interviewee
  useEffect(() => {
    setActiveThemeFilter(null);
  }, [selectedId]);

  const themeChartData = React.useMemo(() => {
    if (!selectedInterviewee?.analysis?.analisis_tematico) return [];
    return selectedInterviewee.analysis.analisis_tematico.map((group: any) => ({
      name: group.tema,
      value: group.citas_textuales?.length || 0,
    }));
  }, [selectedInterviewee]);

  const totalCitations = React.useMemo(() => {
    return themeChartData.reduce((acc: number, curr: any) => acc + curr.value, 0);
  }, [themeChartData]);

  const processedChartData = React.useMemo(() => {
    if (totalCitations === 0) return themeChartData;
    return themeChartData.map((d: any) => ({
      ...d,
      percentage: Math.round((d.value / totalCitations) * 100)
    }));
  }, [themeChartData, totalCitations]);

  const filteredTemas = React.useMemo(() => {
    if (!selectedInterviewee?.analysis?.analisis_tematico) return [];
    if (!activeThemeFilter) return selectedInterviewee.analysis.analisis_tematico;
    return selectedInterviewee.analysis.analisis_tematico.filter((t: any) => t.tema === activeThemeFilter);
  }, [selectedInterviewee, activeThemeFilter]);

  const colors = ['#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#3b82f6', '#14b8a6', '#f43f5e', '#a855f7'];

  return (
    <div className="flex h-full bg-slate-50">
       <div className="w-64 bg-white border-r border-slate-200 p-4 shrink-0 overflow-y-auto">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Entrevistados</h3>
          <div className="space-y-1 mt-2">
             {interviewees && interviewees.map((i: any) => (
               <button 
                 key={i.id}
                 onClick={() => setSelectedId(i.id)}
                 className={`w-full text-left px-3 py-2 text-sm rounded-md transition-colors ${(selectedId === i.id || (!selectedId && interviewees[0]?.id === i.id)) ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-slate-600 hover:bg-slate-50'}`}
               >
                 {i.name}
               </button>
             ))}
          </div>
       </div>
       <div className="flex-1 p-6 overflow-y-auto">
          {selectedInterviewee ? (
            <div className="max-w-4xl mx-auto space-y-6">
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                 <div className="flex items-center gap-4 mb-4">
                    <div className="w-12 h-12 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-xl">
                       {selectedInterviewee.name.charAt(0)}
                    </div>
                    <div>
                       <h2 className="text-2xl font-bold text-slate-800">{selectedInterviewee.name}</h2>
                       <p className="text-sm text-slate-500">{selectedInterviewee.cargo} • {selectedInterviewee.medio}</p>
                    </div>
                 </div>
                 
                 <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
                    <div>
                      <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">País</span>
                      <span className="text-sm font-medium text-slate-700">{selectedInterviewee.pais || 'No especificado'}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Género</span>
                      <span className="text-sm font-medium text-slate-700">{selectedInterviewee.sexo || 'No especificado'}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Sentimiento Dominante</span>
                      <span className="text-sm font-medium text-slate-700">{selectedInterviewee.analysis?.sentiment?.label || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Score Sentimiento</span>
                      <span className="text-sm font-medium text-slate-700">{selectedInterviewee.analysis?.sentiment?.score?.toFixed(2) || 'N/A'}</span>
                    </div>
                 </div>
              </div>

              {selectedInterviewee.analysis?.summary && (
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                  <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-3">Resumen de la Entrevista</h3>
                  <p className="text-slate-600 text-sm leading-relaxed">{selectedInterviewee.analysis.summary}</p>
                </div>
              )}

              {selectedInterviewee.analysis?.analisis_tematico && (
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                  <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-4">Temas y Citas (Extraídas por IA)</h3>
                  {processedChartData.length > 0 && (
                    <div className="mb-8 border-b border-slate-100 pb-8" id="interviewee-themes-diagram-card">
                      <div className="flex items-center justify-between mb-4">
                         <div>
                            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Diagrama de Distribución Temática</h4>
                            <p className="text-[11px] text-slate-400 mt-0.5">Filtra las citas haciendo clic en las barras o en la leyenda.</p>
                         </div>
                         {activeThemeFilter && (
                           <button 
                             id="clear-theme-filter-btn"
                             onClick={() => setActiveThemeFilter(null)}
                             className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-md transition-colors"
                           >
                             Ver todos los temas
                           </button>
                         )}
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                         {/* Gráfico de barras horizontal */}
                         <div className="h-56 relative" id="interviewee-themes-chart-wrapper">
                           <ResponsiveContainer width="100%" height="100%">
                             <BarChart
                               data={processedChartData}
                               layout="vertical"
                               margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                               onClick={(state) => {
                                 if (state && state.activeLabel) {
                                   const label = String(state.activeLabel);
                                   setActiveThemeFilter(activeThemeFilter === label ? null : label);
                                 }
                               }}
                             >
                               <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                               <XAxis type="number" stroke="#94a3b8" fontSize={10} tickLine={false} />
                               <YAxis 
                                 dataKey="name" 
                                 type="category" 
                                 stroke="#475569" 
                                 fontSize={10} 
                                 width={110} 
                                 tickLine={false}
                                 tickFormatter={(value) => value.length > 15 ? `${value.substring(0, 15)}...` : value}
                               />
                               <RechartsTooltip 
                                 formatter={(value: any, name: any, props: any) => [
                                   `${value} citas (${props.payload.percentage}%)`, 
                                   'Presencia'
                                 ]}
                                 contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '11px' }}
                               />
                               <Bar dataKey="value" fill="#4f46e5" radius={[0, 4, 4, 0]} cursor="pointer">
                                 {processedChartData.map((entry: any, index: number) => {
                                   const isSelected = activeThemeFilter === entry.name;
                                   const baseColor = colors[index % colors.length];
                                   return (
                                     <Cell 
                                       key={`cell-${index}`} 
                                       fill={baseColor}
                                       stroke={isSelected ? '#334155' : undefined}
                                       strokeWidth={isSelected ? 2 : 0}
                                       fillOpacity={activeThemeFilter && !isSelected ? 0.35 : 1}
                                     />
                                   );
                                 })}
                               </Bar>
                             </BarChart>
                           </ResponsiveContainer>
                         </div>

                         {/* Leyenda Interactiva */}
                         <div className="space-y-2.5" id="interviewee-themes-legend">
                           <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Filtro Interactivo</h4>
                           <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                             {processedChartData.map((item: any, index: number) => {
                               const color = colors[index % colors.length];
                               const isSelected = activeThemeFilter === item.name;
                               return (
                                 <button
                                   key={index}
                                   id={`legend-theme-btn-${index}`}
                                   onClick={() => setActiveThemeFilter(isSelected ? null : item.name)}
                                   className={`w-full flex items-center justify-between text-xs p-2 rounded-lg transition-all border text-left ${isSelected ? 'bg-indigo-50/70 border-indigo-200 shadow-sm' : 'bg-slate-50 border-transparent hover:bg-slate-100'}`}
                                 >
                                   <div className="flex items-center gap-2 truncate mr-2">
                                     <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                                     <span className={`truncate ${isSelected ? 'font-semibold text-indigo-900' : 'text-slate-600'}`}>{item.name}</span>
                                   </div>
                                   <div className="flex items-center gap-2 shrink-0">
                                     <span className="px-1.5 py-0.5 rounded bg-white text-slate-500 font-bold border border-slate-200/60">{item.value}</span>
                                     <span className="text-slate-400 w-8 text-right font-medium">{item.percentage}%</span>
                                   </div>
                                 </button>
                               );
                             })}
                           </div>
                         </div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
                     <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                       {activeThemeFilter ? `Citas sobre: ${activeThemeFilter}` : 'Todos los Temas y Citas'}
                     </h4>
                     <span className="text-xs text-slate-400 font-medium">
                       {filteredTemas.reduce((acc: number, t: any) => acc + (t.citas_textuales?.length || 0), 0)} citas mostradas
                     </span>
                  </div>

                  <div className="space-y-6">
                     {filteredTemas.map((temaGroup: any, idx: number) => {
                       const originalIdx = selectedInterviewee.analysis.analisis_tematico.findIndex((t: any) => t.tema === temaGroup.tema);
                       const themeColor = colors[originalIdx !== -1 ? originalIdx % colors.length : idx % colors.length];
                       return (
                         <div key={idx} className="transition-all duration-200">
                           <div className="flex items-center gap-2 mb-2">
                             <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: themeColor }} />
                             <h4 className="font-semibold text-slate-800 text-sm">{temaGroup.tema}</h4>
                           </div>
                           <div className="space-y-3 pl-4 border-l-2" style={{ borderColor: themeColor }}>
                             {temaGroup.citas_textuales.map((cita: string, cIdx: number) => (
                               <TranslatableQuote key={cIdx} text={cita} />
                             ))}
                           </div>
                         </div>
                       );
                     })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center text-slate-500">
              <User className="w-12 h-12 mb-4 text-slate-300" />
              <p>No hay entrevistados analizados disponibles.</p>
            </div>
          )}
       </div>
    </div>
  );
}

// -------------------------------------------------------------
// 4. VISUALIZACIONES AVANZADAS (GRAFO REACT-D3 SKELETON)
// -------------------------------------------------------------
function NetworkView({ data }: { data: { nodes: any[], links: any[] } }) {
  const d3Container = useRef(null);

  useEffect(() => {
    if (data.nodes.length > 0 && d3Container.current) {
      // Basic D3 Network Setup
      const width = 800;
      const height = 600;

      d3.select(d3Container.current).selectAll("*").remove();

      const svg = d3.select(d3Container.current)
        .append("svg")
        .attr("width", "100%")
        .attr("height", "100%")
        .attr("viewBox", [0, 0, width, height]);

      const simulation = d3.forceSimulation(data.nodes)
        .force("link", d3.forceLink(data.links).id((d: any) => d.id).distance(100))
        .force("charge", d3.forceManyBody().strength(-300))
        .force("center", d3.forceCenter(width / 2, height / 2));

      const link = svg.append("g")
        .selectAll("line")
        .data(data.links)
        .join("line")
        .attr("stroke", "#cbd5e1")
        .attr("stroke-opacity", 0.6)
        .attr("stroke-width", 1.5);

      const node = svg.append("g")
        .selectAll("g")
        .data(data.nodes)
        .join("g")
        .call(d3.drag()
          .on("start", dragstarted)
          .on("drag", dragged)
          .on("end", dragended) as any);

      node.append("circle")
        .attr("r", (d: any) => d.type === 'tema' ? 12 : 8)
        .attr("fill", (d: any) => {
          if (d.type === 'tema') return "#4f46e5";
          const m = String(d.medio || '').toLowerCase();
          if (m.includes('corriere')) return "#0284c7"; // Sky Blue
          if (m.includes('repubblica')) return "#dc2626"; // Crimson Red
          if (m.includes('país') || m.includes('pais')) return "#0d9488"; // Teal
          if (m.includes('mundo')) return "#ea580c"; // Orange
          return "#16a34a"; // Green
        })
        .attr("stroke", "#fff")
        .attr("stroke-width", 2);

      node.append("text")
        .attr("x", 15)
        .attr("y", "0.31em")
        .text((d: any) => d.label)
        .attr("font-size", (d: any) => d.type === 'tema' ? '12px' : '10px')
        .attr("font-weight", (d: any) => d.type === 'tema' ? 'bold' : 'normal')
        .attr("fill", "#334155")
        .attr("font-family", "Inter, sans-serif");

      simulation.on("tick", () => {
        link
          .attr("x1", (d: any) => d.source.x)
          .attr("y1", (d: any) => d.source.y)
          .attr("x2", (d: any) => d.target.x)
          .attr("y2", (d: any) => d.target.y);

        node
          .attr("transform", (d: any) => `translate(${d.x},${d.y})`);
      });

      function dragstarted(event: any) {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        event.subject.fx = event.subject.x;
        event.subject.fy = event.subject.y;
      }
      function dragged(event: any) {
        event.subject.fx = event.x;
        event.subject.fy = event.y;
      }
      function dragended(event: any) {
        if (!event.active) simulation.alphaTarget(0);
        event.subject.fx = null;
        event.subject.fy = null;
      }
    }
  }, [data]);

  return (
    <div className="h-full flex flex-col bg-slate-50 p-6">
       <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 mb-4 flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-semibold text-slate-800">Red de Coaparición de Temas</h3>
            <p className="text-sm text-slate-500">Nodos de colores indican entrevistados por medio de comunicación. Conexiones indican menciones explícitas.</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-500">
             <div className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-indigo-500 inline-block"></span> Tema (Cluster)</div>
             <div className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-sky-500 inline-block"></span> Corriere della Sera</div>
             <div className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span> Repubblica</div>
             <div className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-teal-600 inline-block"></span> El País</div>
             <div className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-orange-500 inline-block"></span> El Mundo</div>
             <div className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-green-600 inline-block"></span> Otro</div>
          </div>
       </div>
       
       <div className="flex-1 bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden relative">
          {data.nodes.length === 0 ? (
             <div className="absolute inset-0 flex items-center justify-center text-slate-400">
               No hay suficientes datos procesados para generar el grafo.
             </div>
          ) : (
            <div ref={d3Container} className="w-full h-full" />
          )}
       </div>
    </div>
  );
}
