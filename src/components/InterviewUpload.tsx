import React, { useState, useCallback } from 'react';
import { Upload, File, X, CheckCircle2, Loader2, Globe, Calendar, Newspaper, User, Music } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface InterviewUploadProps {
  onUploadSuccess: (interview: any) => void;
}

export default function InterviewUpload({ onUploadSuccess }: InterviewUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [metadata, setMetadata] = useState({
    name: '',
    source: '',
    country: '',
    date: new Date().toISOString().split('T')[0]
  });

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setIsDragging(true);
    else setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
    }
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('name', metadata.name || file.name);
    formData.append('source', metadata.source);
    formData.append('country', metadata.country);
    formData.append('date', metadata.date);

    try {
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      onUploadSuccess(data);
      setFile(null);
      setMetadata({ name: '', source: '', country: '', date: new Date().toISOString().split('T')[0] });
    } catch (error) {
      console.error('Upload failed:', error);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-4">
      <div className="mb-10 border-b border-slate-200 pb-6 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800 tracking-tight">Carga de Datos</h2>
          <p className="text-sm text-slate-500 mt-1 uppercase text-[10px] font-bold tracking-widest">Nueva Investigación Periodística</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
          <span className="text-[10px] font-black text-indigo-600 uppercase tracking-widest">Canal de Datos Activo</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-5">
            <h3 className="font-bold text-sm text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-indigo-500" />
              Metadatos de la Fuente
            </h3>
            
            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Nombre del Entrevistado</label>
                <input
                  type="text"
                  value={metadata.name}
                  onChange={e => setMetadata({ ...metadata, name: e.target.value })}
                  placeholder="Ej. Mario Rossi"
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all placeholder:text-slate-300"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Medio / Agencia</label>
                <input
                  type="text"
                  value={metadata.source}
                  onChange={e => setMetadata({ ...metadata, source: e.target.value })}
                  placeholder="Ej. Corriere della Sera"
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all placeholder:text-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">País</label>
                  <input
                    type="text"
                    value={metadata.country}
                    onChange={e => setMetadata({ ...metadata, country: e.target.value })}
                    placeholder="Ej. Italia"
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all placeholder:text-slate-300"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Fecha de Origen</label>
                  <input
                    type="date"
                    value={metadata.date}
                    onChange={e => setMetadata({ ...metadata, date: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            className={`relative group bg-white border-2 border-dashed rounded-xl p-8 transition-all duration-300 flex flex-col items-center justify-center text-center h-[320px] shadow-sm ${
              isDragging ? 'border-indigo-400 bg-indigo-50/20' : 'border-slate-200 hover:border-indigo-300'
            }`}
          >
            <input
              type="file"
              onChange={handleFileChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              accept=".pdf,.docx,.txt,.mp3,.wav"
            />
            
            {!file ? (
              <div className="space-y-4">
                <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto transition-colors group-hover:bg-indigo-50">
                  <Upload className="w-6 h-6 text-slate-400 group-hover:text-indigo-500 transition-colors" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Arrastra documentos o audio</h4>
                  <p className="text-[10px] text-slate-400 mt-2 font-bold uppercase tracking-widest">Max 20MB • PDF / DOCX / MP3 / WAV</p>
                </div>
              </div>
            ) : (
              <div className="space-y-6 w-full px-4">
                <div className="bg-slate-50 p-4 rounded border border-slate-100 flex items-center gap-3">
                  {file.type.startsWith('audio/') ? <Music className="w-6 h-6 text-indigo-500" /> : <File className="w-6 h-6 text-indigo-500" />}
                  <div className="text-left overflow-hidden">
                    <p className="text-xs font-bold text-slate-900 truncate">{file.name}</p>
                    <p className="text-[10px] text-slate-400 uppercase font-black">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                  </div>
                </div>
                
                <button
                  onClick={handleUpload}
                  disabled={uploading}
                  className="w-full bg-slate-900 text-white font-bold py-3 rounded text-xs uppercase tracking-widest shadow-lg shadow-slate-200 hover:bg-black disabled:bg-slate-400 transition-all flex items-center justify-center gap-2 relative z-20"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Procesando...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Iniciar Ingesta
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
