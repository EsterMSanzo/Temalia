import React from 'react';
import { Interview } from '../types';
import { FileText, MoreVertical, BrainCircuit, CheckCircle, Clock, Globe } from 'lucide-react';
import { motion } from 'motion/react';

interface InterviewListProps {
  interviews: Interview[];
  onAnalyze: (id: string) => void;
  onSelect: (interview: Interview) => void;
  analyzingIds: Set<string>;
}

export default function InterviewList({ interviews, onAnalyze, onSelect, analyzingIds }: InterviewListProps) {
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
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-800">Actividad Reciente</h3>
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{interviews.length} Archivos Totales</span>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-50 bg-slate-50/30">
                <th className="px-6 py-4">Nombre / Medio</th>
                <th className="px-6 py-4">Temas Clave</th>
                <th className="px-6 py-4">País</th>
                <th className="px-6 py-4">Estado</th>
                <th className="px-6 py-4 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="text-sm text-slate-600">
              {interviews.map((interview) => (
                <tr
                  key={interview.id}
                  className="border-b border-slate-50 hover:bg-slate-50/80 transition-colors cursor-pointer group"
                  onClick={() => onSelect(interview)}
                >
                  <td className="px-6 py-4">
                    <p className="font-semibold text-slate-800 group-hover:text-indigo-600 transition-colors uppercase text-[12px]">{interview.name}</p>
                    <p className="text-[10px] text-slate-400 uppercase font-bold tracking-tight">{interview.source}</p>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-1">
                      {interview.analysis?.themes?.slice(0, 2).map((t, i) => (
                        <span key={i} className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase ring-1 ring-indigo-100">
                          {t.name}
                        </span>
                      )) || <span className="text-slate-300 italic text-[10px]">Sin Datos</span>}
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
                    {!interview.analysis && !analyzingIds.has(interview.id) && (
                      <button
                        onClick={(e) => { e.stopPropagation(); onAnalyze(interview.id); }}
                        className="p-1.5 bg-indigo-600 text-white rounded shadow-sm shadow-indigo-100 hover:bg-indigo-700 transition-all"
                      >
                        <BrainCircuit className="w-3 h-3" />
                      </button>
                    )}
                    <button className="p-1.5 text-slate-300 hover:text-slate-500 transition-colors ml-1">
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
