import React, { useState, useRef, useEffect } from 'react';
import { Interview, Theme, Quote } from '../types';
import { 
  ArrowLeft, 
  MessageSquareQuote, 
  Brain, 
  TrendingUp, 
  BarChart2, 
  Award, 
  Lightbulb, 
  FileText,
  Music,
  Languages,
  MinusCircle,
  PlusCircle,
  HelpCircle,
  Send,
  Loader2,
  Download,
  Share2
} from 'lucide-react';
import { 
  Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, Tooltip, Cell
} from 'recharts';
import { activeProfile, chatAboutInterview } from '../services/aiService';
import { describe } from '../providers';
import ModelComparison from './ModelComparison';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import ThemeQuotesViewer from './ThemeQuotesViewer';

interface AnalysisViewProps {
  interview: Interview;
  onBack: () => void;
}

/**
 * AnalysisView Component
 * Displays the detailed AI-generated analysis of an interview.
 * Provides views for transcription, extracted themes, quotes, and a chat interface
 * to query the document using the selected provider.
 */
export default function AnalysisView({ interview, onBack }: AnalysisViewProps) {
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'model', content: string }[]>([]);
  const [userInput, setUserInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isExportingDoc, setIsExportingDoc] = useState(false);
  const [docUrl, setDocUrl] = useState<string | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOAuthMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data?.type === 'OAUTH_AUTH_SUCCESS' && event.data?.service === 'google') {
        handleExportGoogleDoc();
      }
    };
    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, []);

  const handleExportGoogleDoc = async () => {
    // Google only redirects back to localhost, so the sign-in cannot finish from another PC on the network.
    if (!['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) {
      alert('La exportación a Google Docs solo funciona en el ordenador donde se ejecuta la app (Google no permite volver a una dirección de red). Desde aquí puedes exportar a Word o PDF.');
      return;
    }
    setIsExportingDoc(true);
    setDocUrl(null);
    try {
      const response = await fetch('/api/export/google-docs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ interviewId: interview.id }),
      });

      if (response.status === 401) {
        // Need to authenticate
        const clientId = localStorage.getItem('google_client_id')?.trim();
        const clientSecret = localStorage.getItem('google_client_secret')?.trim();
        const authUrlRes = await fetch('/api/auth/google/url', {
          headers: {
            ...(clientId ? { 'X-Google-Client-Id': clientId } : {}),
            ...(clientSecret ? { 'X-Google-Client-Secret': clientSecret } : {})
          }
        });
        const authData = await authUrlRes.json();
        if (!authUrlRes.ok) throw new Error(authData.error || 'No se pudo iniciar sesión con Google.');
        window.open(authData.url, 'google_auth', 'width=600,height=700');
        return;
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'No se pudo exportar a Google Docs.');

      setDocUrl(data.url);
      window.open(data.url, '_blank');
    } catch (error: any) {
      console.error('Export failed:', error);
      alert(error.message || 'No se pudo exportar a Google Docs.');
    } finally {
      setIsExportingDoc(false);
    }
  };

  const handleExportPDF = async () => {
    if (!window.confirm('El PDF incluirá el contenido del análisis. ¿Has revisado los datos identificativos?')) return;
    if (!reportRef.current) return;
    setIsExporting(true);
    
    try {
      const element = reportRef.current;
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#f8fafc', // slate-50
        ignoreElements: (el) => el.classList.contains('no-export')
      } as any);
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [canvas.width / 2, canvas.height / 2]
      });
      
      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width / 2, canvas.height / 2, 'analysis', 'FAST');
      pdf.save(`Temalia_Analisis_${interview.name.replace(/\s+/g, '_')}.pdf`);
    } catch (error: any) {
      console.error('Error generating PDF:', error);
      alert(`No se pudo generar el PDF: ${error?.message || 'error desconocido'}`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleSendMessage = async () => {
    if (!userInput.trim()) return;
    
    const ai = activeProfile();
    if (!window.confirm('Se enviarán el alias, el resumen y la conversación a ' + describe(ai) + '. ¿Continuar?')) return;
    const newMessages = [...chatMessages, { role: 'user' as const, content: userInput }];
    setChatMessages(newMessages);
    setUserInput('');
    setIsTyping(true);

    try {
      const response = await chatAboutInterview(interview, ai, newMessages);
      setChatMessages([...newMessages, { role: 'model' as const, content: response }]);
    } catch (error: any) {
      console.error('Chat failed:', error);
      setChatMessages([...newMessages, { role: 'model' as const, content: `⚠️ ${error.message || 'Error al procesar el chat.'}` }]);
    } finally {
      setIsTyping(false);
    }
  };

  const analysis = interview.analysis;
  if (!analysis) return null;

  // `language` is always "es" (the analysis is written in Spanish); the interview's own language is originalLanguage.
  const originalLanguage = String(analysis.originalLanguage || interview.idioma_original || 'Desconocido');
  const isItalian = /^it/i.test(originalLanguage);

  const sentimentColor = analysis.sentiment?.score > 0 ? '#10b981' : analysis.sentiment?.score < 0 ? '#ef4444' : '#64748b';

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-left-4 duration-300" ref={reportRef}>
      <div className="flex flex-wrap gap-4 items-center justify-between border-b border-slate-200 pb-6">
        <div className="flex items-center gap-4">
          <button 
            onClick={onBack}
            className="p-2 bg-white border border-slate-200 rounded-md text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all shadow-sm no-export"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold text-slate-800 tracking-tight">{interview.name}</h2>
              <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest ${isItalian ? 'bg-green-50 text-green-700 border border-green-100' : 'bg-red-50 text-red-700 border border-red-100'}`}>
                {originalLanguage}
              </span>
            </div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
              {interview.source} • Documento Identificado
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
           <button 
             onClick={() => { if (window.confirm('Se enviarán el resumen y las citas a Google Docs. ¿Has revisado los nombres y demás datos identificativos?')) handleExportGoogleDoc(); }}
             disabled={isExportingDoc}
             className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-indigo-700 transition-all shadow-sm no-export disabled:opacity-50"
           >
             {isExportingDoc ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
             {docUrl ? 'Abrir Doc' : 'Google Doc'}
           </button>
           <button 
             onClick={handleExportPDF}
             disabled={isExporting}
             className="flex items-center gap-2 px-4 py-2 bg-white text-slate-700 border border-slate-200 rounded-lg text-xs font-bold uppercase tracking-wider hover:border-indigo-200 hover:text-indigo-600 transition-all shadow-sm no-export"
           >
             {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
             PDF
           </button>
           <button 
             onClick={() => setShowChat(!showChat)}
             className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all shadow-sm border no-export ${
               showChat 
                 ? 'bg-slate-900 text-white border-slate-900' 
                 : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-200 hover:text-indigo-600'
             }`}
           >
             <MessageSquareQuote className="w-4 h-4" />
             {showChat ? 'Cerrar Revisor' : 'Consultar con Temalia'}
           </button>
           <span className="text-[10px] font-bold text-slate-400 uppercase ml-4">
             {interview.date && interview.date.split('T')[0].split('-').reverse().join('/')}
           </span>
        </div>
      </div>

      <ModelComparison interview={interview} />

      {showChat && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden animate-in slide-in-from-top-4 duration-300">
          <div className="bg-slate-900 p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-indigo-500 rounded flex items-center justify-center text-white font-bold text-sm">E</div>
              <div>
                <h4 className="text-white text-xs font-bold uppercase tracking-widest">Revisor Inteligente Temalia</h4>
                <p className="text-[10px] text-indigo-300">Respondiendo sobre: {interview.name}</p>
              </div>
            </div>
          </div>
          
          <div className="h-[400px] overflow-y-auto p-6 space-y-4 bg-slate-50/50">
            {chatMessages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center space-y-3">
                <Brain className="w-10 h-10 text-slate-200" />
                <p className="text-xs text-slate-400 max-w-[200px] font-medium leading-relaxed">
                  ¿Tienes dudas sobre los temas o las citas? Pregúntame cualquier detalle de la entrevista.
                </p>
              </div>
            )}
            {chatMessages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] p-4 rounded-2xl text-xs leading-relaxed shadow-sm ${
                  msg.role === 'user' 
                    ? 'bg-indigo-600 text-white rounded-tr-none' 
                    : 'bg-white border border-slate-200 text-slate-700 rounded-tl-none'
                }`}>
                  {msg.content}
                </div>
              </div>
            ))}
            {isTyping && (
              <div className="flex justify-start">
                <div className="bg-white border border-slate-200 p-4 rounded-2xl rounded-tl-none shadow-sm">
                  <Loader2 className="w-4 h-4 text-indigo-500 animate-spin" />
                </div>
              </div>
            )}
          </div>

          <div className="p-4 border-t border-slate-100 bg-white">
            <div className="flex gap-2">
              <input 
                type="text" 
                value={userInput}
                onChange={(e) => setUserInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                placeholder="Pregunta algo sobre la entrevista..."
                className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-indigo-500 transition-all"
              />
              <button 
                onClick={handleSendMessage}
                disabled={isTyping}
                className="p-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-all disabled:bg-slate-400 group"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-12 gap-8">
        {/* Left Column */}
        <div className="col-span-12 lg:col-span-8 space-y-8">
          <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <FileText className="w-3.5 h-3.5 text-indigo-500" />
              SÍNTESIS EJECUTIVA
            </h3>
            <div className="bg-slate-50 p-6 rounded-lg border border-slate-100 italic text-slate-700 leading-relaxed font-medium text-sm">
              "{analysis.summary}"
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              {analysis.provenance
                ? [analysis.provenance.provider, analysis.provenance.model || 'Importación manual',
                  analysis.provenance.transcriber && 'Transcripción · ' + analysis.provenance.transcriber,
                  analysis.provenance.promptVersion && 'Instrucciones ' + analysis.provenance.promptVersion,
                  new Date(analysis.provenance.savedAt).toLocaleString('es-ES')].filter(Boolean).join(' · ')
                : 'Análisis anterior sin registro de modelo y fecha.'}
            </p>
          </section>

          {analysis.transcription && (
            <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Music className="w-3.5 h-3.5 text-indigo-500" />
                TRANSCRIPCIÓN DEL AUDIO
              </h3>
              <div className="bg-slate-50 p-6 rounded-lg border border-slate-100 text-slate-700 leading-relaxed text-sm max-h-[400px] overflow-y-auto whitespace-pre-wrap">
                {analysis.transcription}
              </div>
            </section>
          )}

          <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2">
              <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
              ANÁLISIS TEMÁTICO
            </h3>
            <div className="grid grid-cols-1 gap-4">
              {Array.isArray(analysis.analisis_tematico) && <ThemeQuotesViewer analisisTematico={analysis.analisis_tematico} />}
              
              {/* Fallback para visualización de antiguos temas */}
              {!(analysis.analisis_tematico && analysis.analisis_tematico.length > 0) && (analysis as any).themes?.map((theme: any, i: number) => (
                <div key={i} className="p-4 bg-slate-50 rounded border border-slate-100">
                  <div className="mb-2">
                    <span className="text-sm font-bold text-slate-800">{theme.name}</span>
                  </div>
                  <p className="text-xs text-slate-500 mb-2">{theme.explanation}</p>
                  <div className="space-y-2 mt-2 pl-3 border-l-2 border-indigo-200">
                    {(theme.examples || []).map((cita: string, j: number) => (
                      <p key={j} className="text-xs font-medium text-slate-600 italic">"{cita}"</p>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {!!analysis.topQuotes?.length && <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2">
              <MessageSquareQuote className="w-3.5 h-3.5 text-indigo-500" />
              CITAS CLAVE EXTRAÍDAS
            </h3>
            <div className="space-y-4">
              {analysis.topQuotes?.map((quote, i) => (
                <div key={i} className="p-5 bg-indigo-50/30 rounded-lg border border-indigo-100/50 relative overflow-hidden group">
                  <div className="absolute left-0 top-0 w-1 h-full bg-indigo-500 opacity-20" />
                  <p className="text-sm font-semibold text-slate-800 leading-relaxed italic pr-4">
                    "{quote.text}"
                  </p>
                  <p className="text-[9px] font-bold text-indigo-400 uppercase mt-3 tracking-widest">
                    CONTEXTO: <span className="text-slate-500">{quote.context}</span>
                  </p>
                </div>
              ))}
            </div>
          </section>}
        </div>

        {/* Right Column */}
        <div className="col-span-12 lg:col-span-4 space-y-8">
          {Number.isFinite(analysis.sentiment?.score) && <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6 text-center">TONALIDAD IA</h3>
            <div className="flex flex-col items-center">
              <div 
                className="w-24 h-24 rounded-full border-4 flex flex-col items-center justify-center mb-4 shadow-inner bg-slate-50" 
                style={{ borderColor: sentimentColor }}
              >
                <span className="text-xs font-black uppercase" style={{ color: sentimentColor }}>
                  {analysis.sentiment.label}
                </span>
                <span className="text-[8px] font-bold text-slate-400">{analysis.sentiment.score.toFixed(2)}</span>
              </div>
              <div className="w-full space-y-2">
                <div className="flex justify-between text-[9px] font-bold text-slate-400 uppercase">
                  <span>Subjetividad</span>
                  <span>{Math.round(analysis.sentiment.subjectivity * 100)}%</span>
                </div>
                <div className="w-full bg-slate-100 h-1 rounded-full">
                  <div className="bg-indigo-500 h-full rounded-full" style={{ width: `${analysis.sentiment.subjectivity * 100}%` }} />
                </div>
              </div>
            </div>
          </section>}

          {!!analysis.insights?.length && <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
              INSIGHTS AUTOMÁTICOS
            </h3>
            <div className="space-y-4">
              {analysis.insights?.map((insight, i) => (
                <div key={i} className="flex gap-3">
                  <div className="mt-1 w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                  <p className="text-xs text-slate-600 leading-relaxed">{insight}</p>
                </div>
              ))}
            </div>
          </section>}

          <div className="bg-slate-900 rounded-xl p-6 text-white shadow-xl relative overflow-hidden">
             <div className="absolute right-0 top-0 p-4 opacity-10">
              <Brain className="w-16 h-16" />
            </div>
            <h3 className="text-xs font-bold text-indigo-400 uppercase tracking-widest mb-4">LÉXICO DETECTADO</h3>
            <div className="flex flex-wrap gap-1.5 mb-6">
              {analysis.keywords?.map((word, i) => (
                <span key={i} className="bg-slate-800 text-slate-300 text-[9px] px-2 py-1 rounded font-bold uppercase border border-slate-700">
                  {word}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-4 border-t border-slate-800 pt-4">
              <div>
                <p className="text-xl font-bold">{analysis.stats?.wordCount ?? '—'}</p>
                <p className="text-[8px] text-slate-500 font-bold uppercase">Métrica Palabras</p>
              </div>
              <div>
                <p className="text-xl font-bold uppercase">{analysis.stats?.complexity ?? '—'}</p>
                <p className="text-[8px] text-slate-500 font-bold uppercase">Complejidad</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Helper icons
function Newspaper(props: any) {
  return (
    <svg {...props} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
      <path d="M18 14h-8" />
      <path d="M15 18h-5" />
      <path d="M10 6h8v4h-8V6Z" />
    </svg>
  );
}
