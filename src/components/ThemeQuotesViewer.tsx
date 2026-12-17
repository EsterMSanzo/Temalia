import QuoteReview from './QuoteReview';
import React, { useState } from 'react';
import { AnalisisTematico } from '../types';
import { ChevronDown, MessageSquareQuote } from 'lucide-react';

interface ThemeQuotesViewerProps {
  analisisTematico: AnalisisTematico[];
}

export default function ThemeQuotesViewer({ analisisTematico }: ThemeQuotesViewerProps) {
  const [openThemes, setOpenThemes] = useState<Record<string, boolean>>({});

  const toggleTheme = (tema: string) => {
    setOpenThemes(prev => ({
      ...prev,
      [tema]: !prev[tema]
    }));
  };

  // Filtrar los temas que no tienen citas
  const validThemes = analisisTematico?.filter(
    item => item.citas_textuales && item.citas_textuales.length > 0
  ) || [];

  if (validThemes.length === 0) {
    return <p className="text-sm text-slate-600">El análisis finalizó sin citas temáticas.</p>;
  }

  return (
    <div className="space-y-3">
      {validThemes.map((item, index) => {
        const isOpen = openThemes[item.tema];

        return (
          <div 
            key={index} 
            className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden transition-all duration-200 hover:border-indigo-200"
          >
            <button
              onClick={() => toggleTheme(item.tema)}
              className="w-full text-left px-5 py-4 flex items-center justify-between bg-white hover:bg-slate-50 transition-colors focus:outline-none focus:bg-slate-50"
            >
              <div className="flex items-center gap-3">
                <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-md">
                  <MessageSquareQuote className="w-4 h-4" />
                </div>
                <h4 className="font-semibold text-sm text-slate-800 tracking-tight">{item.tema}</h4>
                <span className="flex items-center justify-center bg-slate-100 text-slate-500 text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {item.citas_textuales.length}
                </span>
              </div>
              <ChevronDown 
                className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} 
              />
            </button>
            
              <div hidden={!isOpen} className="px-5 pb-5 pt-1 bg-slate-50 border-t border-slate-100">
                <div className="space-y-4 mt-3">
                  {item.citas_textuales.map((cita, citaIndex) => (
                    <div key={item.reviews?.[citaIndex]?.key || citaIndex}>
                      <blockquote
                        className="pl-4 py-1 border-l-4 border-indigo-300 text-sm text-slate-600 italic leading-relaxed"
                      >
                        "{cita}"
                      </blockquote>
                      {item.reviews?.[citaIndex] && <QuoteReview visible={!!isOpen} review={item.reviews[citaIndex]} />}
                    </div>
                  ))}
                </div>
              </div>
          </div>
        );
      })}
    </div>
  );
}
