import React, { useState, useCallback } from 'react';
import { Upload, File, X, CheckCircle2, Loader2, Globe, Calendar, Newspaper, User, Music } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface InterviewUploadProps {
  onUploadSuccess: (interview: any) => void;
  currentProjectId?: string;
}

export default function InterviewUpload({ onUploadSuccess, currentProjectId = 'default' }: InterviewUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [metadata, setMetadata] = useState({
    name: '',
    source: '',
    country: '',
    date: new Date().toISOString().split('T')[0].replace(/-/g, '/'),
    cargo: '',
    medio: '',
    linea_editorial: '',
    idioma_original: 'Español',
    sexo: ''
  });

  const [error, setError] = useState<string | null>(null);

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
    setError(null);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
    }
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setError(null);
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('project_id', currentProjectId);
    formData.append('name', metadata.name || file.name);
    formData.append('source', metadata.source);
    formData.append('country', metadata.country);
    formData.append('date', metadata.date);
    formData.append('cargo', metadata.cargo);
    formData.append('medio', metadata.medio || metadata.source);
    formData.append('linea_editorial', metadata.linea_editorial);
    formData.append('idioma_original', metadata.idioma_original);
    formData.append('sexo', metadata.sexo);

    try {
      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'x-project-id': currentProjectId
        },
        body: formData,
      });

      const contentType = response.headers.get("content-type");
      let data;
      
      if (contentType && contentType.includes("application/json")) {
        data = await response.json();
      } else {
        const text = await response.text();
        console.error("Unexpected non-JSON response:", text.substring(0, 500));
        
        if (text.includes("Cookie check") || text.includes("aistudio_auth_flow")) {
          throw new Error("Su navegador está bloqueando las cookies de seguridad (común en Safari/iOS). Por favor, abra la aplicación en una nueva pestaña usando el botón de flecha arriba a la derecha para continuar.");
        }
        
        // Sometimes proxies or Vite fallback to HTML with a 2xx or 4/5xx status
        throw new Error(
          !response.ok 
            ? `Server error: ${response.status} ${response.statusText}`
            : "Error: El servidor devolvió una respuesta inesperada. Revisa la conexión o el tamaño del archivo."
        );
      }

      if (!response.ok) {
        throw new Error(data.error || `Server error: ${response.status} ${response.statusText}`);
      }

      onUploadSuccess(data);
      setFile(null);
      setMetadata({ name: '', source: '', country: '', date: new Date().toISOString().split('T')[0].replace(/-/g, '/'), cargo: '', medio: '', linea_editorial: '', idioma_original: 'Español', sexo: '' });
    } catch (err: any) {
      console.error('Upload failed:', err);
      let errorMessage = err.message || 'Error al cargar el archivo. Inténtalo de nuevo.';
      if (errorMessage.includes('NetworkError') || errorMessage.includes('Failed to fetch')) {
        errorMessage = 'Error de conexión. Si estás subiendo un audio/archivo grande, es posible que supere el límite de 32MB de la plataforma. Intenta comprimirlo o usar un archivo más pequeño.';
      }
      setError(errorMessage);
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

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Medio / Agencia</label>
                  <select
                    value={metadata.source}
                    onChange={e => setMetadata({ ...metadata, source: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
                  >
                    <option value="">Seleccionar</option>
                    <option value="Corriere della Sera">Corriere della Sera</option>
                    <option value="Repubblica">Repubblica</option>
                    <option value="El País">El País</option>
                    <option value="El Mundo">El Mundo</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Línea Editorial</label>
                  <select
                    value={metadata.linea_editorial}
                    onChange={e => setMetadata({ ...metadata, linea_editorial: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
                  >
                    <option value="">Seleccionar</option>
                    <option value="centro-izquierda">Centro-izquierda</option>
                    <option value="centro-derecha">Centro-derecha</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Cargo del Entrevistado</label>
                  <select
                    value={metadata.cargo}
                    onChange={e => setMetadata({ ...metadata, cargo: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
                  >
                    <option value="">Seleccionar</option>
                    <option value="Dirección">Dirección</option>
                    <option value="Redactor/a jefe">Redactor/a jefe</option>
                    <option value="Redacción">Redacción</option>
                    <option value="Experto">Experto</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Género</label>
                  <select
                    value={metadata.sexo}
                    onChange={e => setMetadata({ ...metadata, sexo: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
                  >
                    <option value="">Seleccionar</option>
                    <option value="Hombre">Hombre</option>
                    <option value="Mujer">Mujer</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Idioma</label>
                  <select
                    value={metadata.idioma_original}
                    onChange={e => setMetadata({ ...metadata, idioma_original: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
                  >
                    <option value="Español">Español</option>
                    <option value="Inglés">Inglés</option>
                    <option value="Italiano">Italiano</option>
                    <option value="Portugués">Portugués</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">País</label>
                  <select
                    value={metadata.country}
                    onChange={e => setMetadata({ ...metadata, country: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
                  >
                    <option value="">Seleccionar</option>
                    <option value="España">España</option>
                    <option value="Italia">Italia</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Fecha de Origen</label>
                  <input
                    type="text"
                    placeholder="aaaa/mm/dd"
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
                
                {error && (
                  <div className="bg-red-50 border border-red-100 p-3 rounded flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
                    <p className="text-[10px] text-red-600 font-bold uppercase tracking-tight">{error}</p>
                  </div>
                )}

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
