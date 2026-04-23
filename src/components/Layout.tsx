import React from 'react';
import { LayoutDashboard, FileUp, ListFilter, BarChart3, Settings, Search } from 'lucide-react';
import { motion } from 'motion/react';

interface LayoutProps {
  children: React.ReactNode;
  activeSection: string;
  onSectionChange: (section: string) => void;
}

export default function Layout({ children, activeSection, onSectionChange }: LayoutProps) {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'upload', label: 'Nueva Entrevista', icon: FileUp },
    { id: 'interviews', label: 'Entrevistas', icon: ListFilter },
    { id: 'analytics', label: 'Reportes', icon: BarChart3 },
  ];

  return (
    <div className="flex h-screen w-full bg-slate-50 font-sans text-slate-900 overflow-hidden">
      {/* Sidebar Navigation */}
      <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col border-r border-slate-800">
        <div className="p-6 flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-500 rounded flex items-center justify-center text-white font-bold text-xl">
            E
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">Ester App</h1>
        </div>

        <nav className="flex-1 px-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onSectionChange(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-all duration-200 group ${
                activeSection === item.id
                  ? 'bg-slate-800 text-white ring-1 ring-slate-700'
                  : 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
              }`}
            >
              <item.icon className={`w-5 h-5 ${activeSection === item.id ? 'text-indigo-400' : 'text-slate-500 group-hover:text-slate-300'}`} />
              <span className="text-sm font-medium">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="bg-indigo-900/40 p-3 rounded-lg border border-indigo-700/50">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></div>
              <span className="text-xs font-semibold text-indigo-100 uppercase tracking-wider">Gemini 2.0 Activo</span>
            </div>
            <p className="text-[10px] text-indigo-300">Motor de análisis cualitativo listo</p>
          </div>
          
          <button 
            onClick={() => onSectionChange('settings')}
            className={`w-full flex items-center gap-3 px-3 py-2 mt-4 rounded-md transition-all duration-200 group ${
              activeSection === 'settings'
                ? 'bg-slate-800 text-white ring-1 ring-slate-700'
                : 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
            }`}
          >
            <Settings className={`w-4 h-4 ${activeSection === 'settings' ? 'text-indigo-400' : 'text-slate-500 group-hover:text-slate-300'}`} />
            <span className="text-sm font-medium">Configuración</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-8 shrink-0">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-semibold text-slate-800 tracking-tight capitalize">
              {activeSection.replace('-', ' ')}
            </h2>
            <span className="text-sm text-slate-300">/</span>
            <span className="text-sm text-slate-500">Gestión de Investigación</span>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="relative w-64 hidden md:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Buscar datos..."
                className="w-full pl-9 pr-4 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-indigo-500 transition-all outline-none"
              />
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-200 border border-slate-300 shadow-inner flex items-center justify-center text-[10px] font-bold text-slate-500">LV</div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto bg-slate-50">
          <div className="p-8 max-w-[1600px] mx-auto">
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
    </div>
  );
}
