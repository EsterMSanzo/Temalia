import React from 'react';

interface FilterState {
  country: string;
  source: string;
  cargo: string;
  editorial: string;
}

interface FilterSidebarProps {
  filters: FilterState;
  setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  availableCountries: string[];
  availableSources: string[];
  availableCargos: string[];
  availableEditorials: string[];
}

export default function FilterSidebar({
  filters,
  setFilters,
  availableCountries,
  availableSources,
  availableCargos,
  availableEditorials,
}: FilterSidebarProps) {
  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFilters(prev => ({ ...prev, [name]: value }));
  };

  const handleReset = () => {
    setFilters({ country: '', source: '', cargo: '', editorial: '' });
  };

  return (
    <div className="w-full md:w-64 shrink-0 bg-white border border-slate-200 rounded-xl p-5 space-y-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <h3 className="font-bold text-slate-800">Filtros</h3>
        <button
          onClick={handleReset}
          className="text-[10px] font-bold text-slate-400 hover:text-indigo-600 uppercase tracking-widest transition-colors"
        >
          Limpiar
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">País</label>
          <select
            name="country"
            value={filters.country}
            onChange={handleChange}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all text-slate-700"
          >
            <option value="">Todos los países</option>
            {availableCountries.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Medio</label>
          <select
            name="source"
            value={filters.source}
            onChange={handleChange}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all text-slate-700"
          >
            <option value="">Todos los medios</option>
            {availableSources.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Perfil profesional (Cargo)</label>
          <select
            name="cargo"
            value={filters.cargo}
            onChange={handleChange}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all text-slate-700"
          >
            <option value="">Todos los cargos</option>
            {availableCargos.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Línea editorial</label>
          <select
            name="editorial"
            value={filters.editorial}
            onChange={handleChange}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-indigo-500 outline-none transition-all text-slate-700"
          >
            <option value="">Todas las líneas</option>
            {availableEditorials.map(e => (
              <option key={e} value={e}>{e}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
