import React, { useState, useMemo } from 'react';
import { Interview } from '../types';
import { FileText, MoreVertical, BrainCircuit, CheckCircle, Clock, Globe, Trash2, Edit2, X } from 'lucide-react';
import { motion } from 'motion/react';
import FilterSidebar from './FilterSidebar';

interface InterviewListProps {
  projectId: string;
  onRestored: () => Promise<void>;
  interviews: Interview[];
  onAnalyze: (id: string) => void;
  onSelect: (interview: Interview) => void;
  analyzingIds: Set<string>;
  onDelete?: (id: string) => void;
  onEditMetadata?: (id: string, metadata: any) => void;
}

/**
 * InterviewList Component
 * Renders a searchable and filterable list of all uploaded interviews.
 * Allows users to trigger AI analysis, view results, edit metadata, and delete entries.
 */
export default function InterviewList({ projectId, onRestored, interviews, onAnalyze, onSelect, analyzingIds, onDelete, onEditMetadata }: InterviewListProps) {
  const [restoring, setRestoring] = useState<string | null>(null);
  const restore = async (row: Interview, file: File) => {
    const body = new FormData();
    if (!row.canVerifyOriginal) {
      if (!window.confirm(`No hay una huella guardada para comparar. ¿Confirmas que «${file.name}» es el archivo original de ${row.name}? Las citas y el análisis se conservarán.`)) return;
      body.append('confirm', 'true');
    }
    body.append('project_id', projectId);
    body.append('file', file);
    setRestoring(row.id);
    try {
      const response = await fetch(`/api/interviews/${row.id}/original`, { method: 'POST', body });
      if (!response.ok) throw new Error((await response.json()).error);
      await onRestored();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'No se pudo recuperar el original.');
    } finally { setRestoring(null); }
  };

  const [filters, setFilters] = useState({
    country: '',
    source: '',
    cargo: '',
    editorial: ''
  });
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [editingInterview, setEditingInterview] = useState<Interview | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleEditSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingInterview || !onEditMetadata) return;
    
    const formData = new FormData(e.currentTarget);
    const metadata = {
      name: formData.get('name') as string,
      source: formData.get('source') as string,
      country: formData.get('country') as string,
      date: formData.get('date') as string,
      cargo: formData.get('cargo') as string,
      medio: formData.get('medio') as string,
      linea_editorial: formData.get('linea_editorial') as string,
    };
    
    onEditMetadata(editingInterview.id, metadata);
    setEditingInterview(null);
  };

  const availableCountries = useMemo(() => Array.from(new Set(interviews.map(i => i.country).filter(Boolean))), [interviews]);
  const availableSources = useMemo(() => Array.from(new Set(interviews.map(i => i.medio || i.source).filter(Boolean))), [interviews]);
  const availableCargos = useMemo(() => Array.from(new Set(interviews.map(i => i.cargo).filter(Boolean))), [interviews]) as string[];
  const availableEditorials = useMemo(() => Array.from(new Set(interviews.map(i => i.linea_editorial).filter(Boolean))), [interviews]) as string[];

  const filteredInterviews = useMemo(() => {
    return interviews.filter(interview => {
      const matchCountry = filters.country ? interview.country === filters.country : true;
      const actSource = interview.medio || interview.source;
      const matchSource = filters.source ? actSource === filters.source : true;
      const matchCargo = filters.cargo ? interview.cargo === filters.cargo : true;
      const matchEditorial = filters.editorial ? interview.linea_editorial === filters.editorial : true;
      return matchCountry && matchSource && matchCargo && matchEditorial;
    });
  }, [interviews, filters]);

  if (interviews.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center bg-white rounded-xl border border-slate-200 shadow-sm">
        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-6">
          <FileText className="w-8 h-8 text-slate-300" />
        </div>
        <h3 className="text-lg font-bold text-slate-800 tracking-tight">Actividad Vacía</h3>
        <p className="text-xs text-slate-400 mt-2 max-w-[200px]">Comienza subiendo archivos para iniciar el análisis.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col md:flex-row gap-6">
      <FilterSidebar 
        filters={filters}
        setFilters={setFilters}
        availableCountries={availableCountries}
        availableSources={availableSources}
        availableCargos={availableCargos}
        availableEditorials={availableEditorials}
      />

      <div className="flex-1 space-y-6 min-w-0">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold text-slate-800">Actividad Reciente</h3>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{filteredInterviews.length} Archivos Totales</span>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-50 bg-slate-50/30">
                  <th className="px-6 py-4">Alias / Medio</th>
                  <th className="px-6 py-4">Fecha</th>
                  <th className="px-6 py-4">Metadatos</th>
                  <th className="px-6 py-4">País</th>
                  <th className="px-6 py-4">Estado</th>
                  <th className="px-6 py-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="text-sm text-slate-600">
                {filteredInterviews.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                      No se encontraron entrevistas con estos filtros.
                    </td>
                  </tr>
                )}
                {filteredInterviews.map((interview) => (
                  <tr
                    key={interview.id}
                    className="border-b border-slate-50 hover:bg-slate-50/80 transition-colors cursor-pointer group"
                    onClick={() => onSelect(interview)}
                  >
                    <td className="px-6 py-4">
                      <p className="font-semibold text-slate-800 group-hover:text-indigo-600 transition-colors uppercase text-[12px]">{interview.name}</p>
                      {interview.duplicateAlias && <p className="text-xs text-amber-800">Alias repetido. Edita los metadatos.</p>}
                      {interview.missingOriginal && (
                        <div className="mt-1 text-xs text-amber-800" onClick={e => e.stopPropagation()}>
                          Falta el original.{' '}
                          <label className="cursor-pointer rounded text-indigo-700 underline focus-within:ring-2">
                            {restoring === interview.id ? 'Comprobando…' : 'Vincular archivo'}
                            <input type="file" className="sr-only" disabled={!!restoring}
                              onChange={e => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (file) void restore(interview, file);
                              }} />
                          </label>
                        </div>
                      )}
                      <p className="text-[10px] text-slate-400 uppercase font-bold tracking-tight">{interview.medio || interview.source}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-[10px] font-mono font-bold text-slate-400 lowercase tracking-wider">
                        {interview.date && interview.date.split('T')[0].replace(/-/g, '/')}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1 items-start">
                        {interview.cargo && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-orange-50 text-orange-600">
                            {interview.cargo}
                          </span>
                        )}
                        {interview.linea_editorial && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-600">
                            {interview.linea_editorial}
                          </span>
                        )}
                        {!interview.cargo && !interview.linea_editorial && (
                          <span className="text-slate-300 italic text-[10px]">Sin metadatos</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs font-semibold text-slate-500">{interview.country}</span>
                    </td>
                    <td className="px-6 py-4">
                      {interview.status === 'analyzed' ? (
                        <span className="text-green-600 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest">
                          <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div> Listo
                        </span>
                      ) : analyzingIds.has(interview.id) ? (
                        <span className="text-indigo-600 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest animate-pulse">
                          <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-ping"></div> Procesando
                        </span>
                      ) : (
                        <span className="text-slate-400 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest">
                          <div className="w-1.5 h-1.5 rounded-full bg-slate-300"></div> Pendiente
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {interview.status === 'pending' && !interview.missingOriginal && !analyzingIds.has(interview.id) && (
                        <button
                          title="Analizar con Gemini"
                          onClick={(e) => { e.stopPropagation(); onAnalyze(interview.id); }}
                          className="p-1.5 bg-indigo-600 text-white rounded shadow-sm shadow-indigo-100 hover:bg-indigo-700 transition-all"
                        >
                          <BrainCircuit className="w-3 h-3" />
                        </button>
                      )}
                      
                      <div className="relative inline-block ml-1">
                        <button 
                          onClick={(e) => { 
                            e.stopPropagation(); 
                            setActiveMenuId(activeMenuId === interview.id ? null : interview.id); 
                          }}
                          className="p-1.5 text-slate-300 hover:text-slate-500 transition-colors"
                        >
                          <MoreVertical className="w-3.5 h-3.5" />
                        </button>
                        
                        {activeMenuId === interview.id && (
                          <div className="absolute right-0 mt-1 w-36 bg-white border border-slate-200 shadow-lg rounded-md z-10 py-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                              onClick={() => { setEditingInterview(interview); setActiveMenuId(null); }}
                            >
                              <Edit2 className="w-3 h-3" /> Editar
                            </button>
                            <button
                              className="w-full text-left px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 flex items-center gap-2"
                              onClick={() => { setDeletingId(interview.id); setActiveMenuId(null); }}
                            >
                              <Trash2 className="w-3 h-3" /> Eliminar
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deletingId && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6">
            <h3 className="text-lg font-bold text-slate-800 mb-2">Eliminar entrevista</h3>
            <p className="text-sm text-slate-500 mb-6">¿Estás seguro de que quieres eliminar esta entrevista y todo su análisis asociado? Esta acción no se puede deshacer.</p>
            <div className="flex gap-3 justify-end">
              <button 
                onClick={() => setDeletingId(null)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button 
                onClick={() => {
                  if (onDelete && deletingId) onDelete(deletingId);
                  setDeletingId(null);
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" /> Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editingInterview && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-slate-800">Editar Metadatos</h3>
              <button onClick={() => setEditingInterview(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Alias (evita nombres reales)</label>
                  <input type="text" name="name" defaultValue={editingInterview.name} className="w-full text-sm placeholder:text-slate-400 px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent transition-all" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Fuente / Medio</label>
                  <input type="text" name="source" defaultValue={editingInterview.source} className="w-full text-sm placeholder:text-slate-400 px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent transition-all" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">País</label>
                  <input type="text" name="country" defaultValue={editingInterview.country} className="w-full text-sm placeholder:text-slate-400 px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent transition-all" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Fecha</label>
                  <input type="date" name="date" defaultValue={editingInterview.date?.split('T')[0] || ''} className="w-full text-sm placeholder:text-slate-400 px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent transition-all" />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Cargo</label>
                  <input type="text" name="cargo" defaultValue={editingInterview.cargo} className="w-full text-sm placeholder:text-slate-400 px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent transition-all" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Medio Original</label>
                  <input type="text" name="medio" defaultValue={editingInterview.medio} className="w-full text-sm placeholder:text-slate-400 px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent transition-all" />
                </div>
                <div className="space-y-1.5 col-span-2">
                  <label className="text-xs font-semibold text-slate-600">Línea Editorial</label>
                  <input type="text" name="linea_editorial" defaultValue={editingInterview.linea_editorial} className="w-full text-sm placeholder:text-slate-400 px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent transition-all" />
                </div>
              </div>

              <div className="mt-6 flex gap-3 justify-end pt-4 border-t border-slate-100">
                <button 
                  type="button" 
                  onClick={() => setEditingInterview(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
