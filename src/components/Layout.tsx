import { activeProfile } from '../services/aiService';
import { providers } from '../providers';
import React, { useState } from 'react';
import { LayoutDashboard, FileUp, ListFilter, BarChart3, Settings, Search, Plus, Trash2, Folder, X, Check, User } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface LayoutProps {
  children: React.ReactNode;
  activeSection: string;
  onSectionChange: (section: string) => void;
  currentProjectId: string;
  projects: any[];
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string, description: string) => void;
  onDeleteProject: (id: string) => void;
}

export default function Layout({ 
  children, 
  activeSection, 
  onSectionChange,
  currentProjectId,
  projects,
  onSelectProject,
  onCreateProject,
  onDeleteProject
}: LayoutProps) {
  const [ai, setAI] = useState(activeProfile);
  React.useEffect(() => {
    const refresh = () => setAI(activeProfile());
    window.addEventListener('temalia-ai', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('temalia-ai', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'upload', label: 'Nueva Entrevista', icon: FileUp },
    { id: 'interviews', label: 'Entrevistas', icon: ListFilter },
    { id: 'analytics', label: 'Informes', icon: BarChart3 },
  ];

  const [isOpenNewProjectModal, setIsOpenNewProjectModal] = useState(false);
  const [isOpenDeleteProjectModal, setIsOpenDeleteProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    onCreateProject(newProjectName.trim(), newProjectDesc.trim());
    setNewProjectName('');
    setNewProjectDesc('');
    setIsOpenNewProjectModal(false);
  };

  const activeProject = projects.find(p => p.id === currentProjectId) || { name: 'Cargando...', description: '' };

  return (
    <div className="flex flex-col-reverse lg:flex-row h-dvh w-full bg-slate-50 font-sans text-slate-900 overflow-hidden">
      {/* Sidebar Navigation */}
      <aside className="shrink-0 lg:w-64 bg-slate-900 text-slate-300 flex lg:flex-col border-r border-slate-800">
        <div className="p-6 hidden lg:flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-500 rounded flex items-center justify-center text-white font-bold text-xl">
            T
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">Temalia</h1>
        </div>

        <nav className="flex-1 flex lg:block lg:px-4 lg:space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onSectionChange(item.id)}
              className={`w-full flex max-lg:flex-col max-lg:justify-center items-center gap-1 lg:gap-3 lg:px-3 py-2 rounded-md transition-all duration-200 group ${
                activeSection === item.id
                  ? 'bg-slate-800 text-white ring-1 ring-slate-700'
                  : 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
              }`}
            >
              <item.icon className={`w-5 h-5 ${activeSection === item.id ? 'text-indigo-400' : 'text-slate-500 group-hover:text-slate-300'}`} />
              <span className="text-[11px] lg:text-sm font-medium">{item.id === 'upload' ? <><span className="lg:hidden">Nueva</span><span className="hidden lg:inline">{item.label}</span></> : item.label}</span>
            </button>
          ))}
        </nav>

        <div className="max-lg:w-1/5 lg:p-4 lg:border-t border-slate-800">
          <div className="hidden lg:block bg-indigo-900/40 p-3 rounded-lg border border-indigo-700/50">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-2 h-2 rounded-full bg-indigo-400"></div>
              <span className="text-xs font-semibold text-indigo-100 uppercase tracking-wider">{providers[ai.provider].name}</span>
            </div>
            <p className="text-[10px] text-indigo-300 break-all">{ai.model}</p>
          </div>
          
          <button 
            onClick={() => onSectionChange('settings')}
            className={`w-full flex max-lg:flex-col max-lg:justify-center items-center gap-1 lg:gap-3 lg:px-3 py-2 lg:mt-4 rounded-md transition-all duration-200 group ${
              activeSection === 'settings'
                ? 'bg-slate-800 text-white ring-1 ring-slate-700'
                : 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
            }`}
          >
            <Settings className={`w-4 h-4 ${activeSection === 'settings' ? 'text-indigo-400' : 'text-slate-500 group-hover:text-slate-300'}`} />
            <span className="hidden lg:inline text-sm font-medium">Configuración</span><span className="lg:hidden text-[11px]">Ajustes</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-3 lg:px-8 shrink-0">
          <div className="flex items-center gap-4">
            <h2 className="hidden md:block text-lg font-semibold text-slate-800 tracking-tight">
              {navItems.find(item => item.id === activeSection)?.label ?? (activeSection === 'settings' ? 'Configuración' : 'Análisis')}
            </h2>
            <span className="hidden md:inline text-sm text-slate-300">/</span>
            
            {/* Multi-Project Selector UI */}
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg py-1 px-2.5 shadow-xs">
              <Folder className="w-4 h-4 text-slate-400 shrink-0" />
              <select 
                className="bg-transparent text-slate-700 text-xs font-semibold outline-none cursor-pointer truncate max-w-[50vw] md:max-w-[220px]"
                aria-label="Proyecto activo"
                value={currentProjectId}
                onChange={(e) => onSelectProject(e.target.value)}
              >
                {projects.map((p: any) => (
                   <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <button 
                onClick={() => setIsOpenNewProjectModal(true)} 
                className="p-1 bg-white border border-slate-200 text-indigo-600 rounded-md hover:bg-indigo-50 transition-colors shadow-2xs"
                title="Crear Nuevo Proyecto"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              {currentProjectId !== 'default' && (
                <button 
                  onClick={() => setIsOpenDeleteProjectModal(true)} 
                  className="p-1 bg-white border border-slate-200 text-red-500 rounded-md hover:bg-red-50 hover:border-red-100 transition-colors shadow-2xs"
                  title="Eliminar Proyecto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="relative w-64 hidden xl:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Buscar datos..."
                className="w-full pl-9 pr-4 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-indigo-500 transition-all outline-none"
              />
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-200 border border-slate-300 shadow-inner flex items-center justify-center text-slate-500" aria-label="Investigador"><User className="w-4 h-4" /></div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto bg-slate-50">
          <div className="p-3 md:p-8 max-w-[1600px] mx-auto">
            {/* Display active project subtitle banner to let user see context easily */}
            <div className="mb-4 bg-white/60 backdrop-blur-md border border-slate-200/80 p-3 rounded-xl flex items-center justify-between shadow-3xs">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-bold text-indigo-600 uppercase tracking-wider text-[10px] bg-indigo-50 px-2 py-0.5 rounded-full">Proyecto Activo</span>
                <span className="font-semibold text-slate-700">{activeProject.name}</span>
                {activeProject.description && (
                  <>
                    <span className="hidden md:inline text-slate-300">•</span>
                    <span className="hidden md:inline italic truncate max-w-[400px]">{activeProject.description}</span>
                  </>
                )}
              </div>
            </div>

            <motion.div
              key={activeSection}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2 }}
            >
              {children}
            </motion.div>
          </div>
        </div>
      </main>

      {/* New Project Dialog Modal */}
      <AnimatePresence>
        {isOpenNewProjectModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 border border-slate-100"
            >
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Folder className="w-5 h-5 text-indigo-500" />
                  Crear Nuevo Proyecto
                </h3>
                <button onClick={() => setIsOpenNewProjectModal(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Nombre del Proyecto</label>
                  <input 
                    type="text" 
                    required
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    placeholder="Ej. Análisis de Elecciones 2026" 
                    className="w-full text-sm placeholder:text-slate-300 px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent transition-all" 
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Descripción (Opcional)</label>
                  <textarea 
                    value={newProjectDesc}
                    onChange={(e) => setNewProjectDesc(e.target.value)}
                    placeholder="Ej. Comparativa cualitativa de editoriales sobre las elecciones en España e Italia." 
                    rows={3}
                    className="w-full text-sm placeholder:text-slate-300 px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent transition-all resize-none" 
                  />
                </div>

                <div className="pt-4 border-t border-slate-100 flex gap-3 justify-end">
                  <button 
                    type="button" 
                    onClick={() => setIsOpenNewProjectModal(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    Cancelar
                  </button>
                  <button 
                    type="submit"
                    className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                  >
                    <Check className="w-4 h-4" /> Crear Proyecto
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {isOpenDeleteProjectModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 border border-slate-100"
            >
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-red-50">
                <h3 className="text-base font-bold text-red-600 flex items-center gap-2">
                  <Trash2 className="w-5 h-5 text-red-500" />
                  Eliminar Proyecto
                </h3>
                <button onClick={() => setIsOpenDeleteProjectModal(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <p className="text-sm text-slate-600">
                  ¿Estás seguro de que deseas eliminar el proyecto <strong className="text-slate-800">"{activeProject.name}"</strong>?
                </p>
                <p className="text-xs bg-red-50 text-red-700 p-3 rounded-lg border border-red-100">
                  <strong>Atención:</strong> Esta acción es irreversible. Se eliminarán permanentemente todas las entrevistas y análisis de datos asociados a este proyecto.
                </p>

                <div className="pt-4 border-t border-slate-100 flex gap-3 justify-end">
                  <button 
                    type="button" 
                    onClick={() => setIsOpenDeleteProjectModal(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    Cancelar
                  </button>
                  <button 
                    type="button"
                    onClick={() => {
                      onDeleteProject(currentProjectId);
                      setIsOpenDeleteProjectModal(false);
                    }}
                    className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                  >
                    Sí, eliminar proyecto
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
