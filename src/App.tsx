import React, { useState, useEffect } from 'react';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import InterviewUpload from './components/InterviewUpload';
import InterviewList from './components/InterviewList';
import AnalysisView from './components/AnalysisView';
import Settings from './components/Settings';
import Phase4Dashboard from './components/Phase4Dashboard';

import { Interview, AppStats } from './types';
import { analyzeInterview } from './services/geminiService';

/**
 * Main application component.
 * Manages the top-level state including routing (activeSection),
 * the list of interviews, selected interviews, and app statistics.
 */
export default function App() {
  const selection = React.useRef(0);
  const [activeSection, setActiveSection] = useState('dashboard');
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [selectedInterview, setSelectedInterview] = useState<Interview | null>(null);
  const [analyzingIds, setAnalyzingIds] = useState<Set<string>>(new Set());
  const [stats, setStats] = useState<AppStats>({
    total: 0,
    analyzed: 0,
    countries: 0,
    languages: { es: 0, it: 0 }
  });

  // Estados de Multi-Proyecto
  const [projects, setProjects] = useState<any[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string>(() => {
    return localStorage.getItem('current_project_id') || 'default';
  });

  const refresh = React.useRef<AbortController | null>(null);
  const detail = React.useRef<AbortController | null>(null);
  const [loadError, setLoadError] = useState(false);
  const project = React.useRef(currentProjectId);
  React.useLayoutEffect(() => {
    project.current = currentProjectId;
    selection.current++;
    setSelectedInterview(null);
    setInterviews([]);
    setLoadError(false);
    setStats({ total: 0, analyzed: 0, countries: 0, languages: { es: 0, it: 0 } });
    return () => {
      refresh.current?.abort();
      detail.current?.abort();
    };
  }, [currentProjectId]);

  /**
   * Fetches all projects from backend.
   */
  const fetchProjects = async () => {
    try {
      const response = await fetch('/api/projects');
      if (!response.ok) throw new Error('Projects fetch failed');
      const data = await response.json();
      if (Array.isArray(data)) {
        // Asegurarse de que exista el proyecto predeterminado
        const hasDefault = data.some(p => p.id === 'default');
        const list = hasDefault ? data : [
          { id: 'default', name: 'Proyecto de Investigación Principal', description: 'Espacio de trabajo principal para las entrevistas cualitativas.' },
          ...data
        ];
        setProjects(list);
      }
    } catch (e) {
      console.error('Failed to fetch projects:', e);
    }
  };

  const refreshProject = async () => {
    if (project.current !== currentProjectId) return;
    refresh.current?.abort();
    const controller = new AbortController();
    refresh.current = controller;
    const get = async (resource: string) => {
      const response = await fetch(`/api/${resource}?project_id=${encodeURIComponent(currentProjectId)}`, {
        signal: controller.signal
      });
      if (!response.ok) throw new Error();
      return response.json();
    };
    try {
      const [list, stats] = await Promise.all([get('interviews'), get('stats')]);
      if (controller.signal.aborted) return;
      setInterviews(list);
      setStats(stats);
      setLoadError(false);
    } catch {
      if (!controller.signal.aborted) setLoadError(true);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  useEffect(() => {
    void refreshProject();
    localStorage.setItem('current_project_id', currentProjectId);
  }, [currentProjectId]);

  const handleSelectProject = (projectId: string) => {
    setCurrentProjectId(projectId);
  };

  const handleCreateProject = async (name: string, description: string) => {
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description })
      });
      if (res.ok) {
        await fetchProjects();
        const newProj = await res.json();
        setCurrentProjectId(newProj.id);
      }
    } catch (err) {
      console.error("Error creating project:", err);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (projectId === 'default') return;
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setCurrentProjectId('default');
        await fetchProjects();
      }
    } catch (err) {
      console.error("Error deleting project:", err);
    }
  };

  /**
   * Callback fired when a new interview is successfully uploaded.
   * Updates lists and navigates to the interviews section.
   */
  const handleUploadSuccess = (newInterview: Interview) => {
    if (project.current !== currentProjectId) return;
    setInterviews(prev => [newInterview, ...prev]);
    void refreshProject();
    setActiveSection('interviews');
  };

  /**
   * Orchestrates the Gemini-based analysis of an uploaded interview.
   * @param id The interview database ID
   */
  const handleAnalyze = async (id: string) => {
    setAnalyzingIds(prev => new Set(prev).add(id));
    try {
      const interview = interviews.find(i => i.id === id);
      if (!interview) return;

      if (!window.confirm('Se enviarán a Gemini el ' + (interview.isAudio ? 'audio completo' : 'texto completo') +
        ' y los metadatos de la entrevista. El alias no oculta los nombres que aparezcan en el contenido. ¿Continuar?')) return;

      // The server runs Gemini and saves the result itself.
      await analyzeInterview(interview);

      await refreshProject();
    } catch (error: any) {
      console.error('Analysis failed:', error);
      alert(`No se pudo analizar la entrevista: ${error.message || 'error desconocido'}`);
    } finally {
      setAnalyzingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  /**
   * Deletes an interview and refreshes the application state.
   */
  const handleDelete = async (id: string) => {
    try {
      const response = await fetch(`/api/interviews/${id}`, { 
        method: 'DELETE',
        headers: { 'x-project-id': currentProjectId }
      });
      if (!response.ok) throw new Error('Failed to delete');
      if (selectedInterview?.id === id) {
        setSelectedInterview(null);
        setActiveSection('interviews');
      }
      await refreshProject();
    } catch (error) {
      console.error('Delete failed:', error);
    }
  };

  /**
   * Updates an interview's metadata manually.
   */
  const handleEditMetadata = async (id: string, metadata: any) => {
    try {
      const response = await fetch(`/api/interviews/${id}/metadata`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          'x-project-id': currentProjectId
        },
        body: JSON.stringify(metadata),
      });
      if (!response.ok) {
        alert(response.status === 409 ? 'Ese alias ya existe en el proyecto.' : 'No se pudieron guardar los cambios.');
        return;
      }
      await refreshProject();
    } catch (error) {
      console.error('Update metadata failed:', error);
    }
  };

  /**
   * Opens an analyzed interview for detailed viewing.
   */
  const handleSelectInterview = async (interview: Interview) => {
    if (interview.status !== 'analyzed') return;
    detail.current?.abort();
    detail.current = new AbortController();
    const request = ++selection.current;
    try {
      const response = await fetch(`/api/interviews/${interview.id}/analysis?project_id=${encodeURIComponent(currentProjectId)}`, { signal: detail.current.signal });
      if (!response.ok) throw new Error();
      const analysis = await response.json();
      if (request !== selection.current) return;
      setSelectedInterview({ ...interview, analysis });
      setActiveSection('analysis');
    } catch {
      if (request === selection.current) alert('No se pudo abrir el análisis. Vuelve a intentarlo.');
    }
  };

  /**
   * Renders the currently selected section of the application.
   */
  const renderSection = () => {
    if (selectedInterview && activeSection === 'analysis') {
      return (
        <AnalysisView 
          interview={selectedInterview} 
          onBack={() => {
            setSelectedInterview(null);
            setActiveSection('interviews');
          }} 
        />
      );
    }

    switch (activeSection) {
      case 'dashboard':
        return <Dashboard stats={stats} />;
      case 'upload':
        return <InterviewUpload key={currentProjectId} onUploadSuccess={handleUploadSuccess} currentProjectId={currentProjectId} />;
      case 'interviews':
        return (
          <InterviewList
            key={currentProjectId}
            projectId={currentProjectId}
            onRestored={refreshProject}
            interviews={interviews} 
            onAnalyze={handleAnalyze}
            onSelect={handleSelectInterview}
            analyzingIds={analyzingIds}
            onDelete={handleDelete}
            onEditMetadata={handleEditMetadata}
          />
        );
      case 'settings':
        return <Settings />;
      case 'analytics':
        return (
          <div className="h-full">
            <Phase4Dashboard key={currentProjectId} currentProjectId={currentProjectId} />
          </div>
        );
      default:
        return <Dashboard stats={stats} />;
    }
  };

  return (
    <Layout 
      activeSection={activeSection} 
      onSectionChange={section => { selection.current++; setActiveSection(section); }}
      currentProjectId={currentProjectId}
      projects={projects}
      onSelectProject={handleSelectProject}
      onCreateProject={handleCreateProject}
      onDeleteProject={handleDeleteProject}
    >
      {loadError && (
        <div role="alert" className="mb-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          No se han podido actualizar las entrevistas y las estadísticas.
          <button onClick={refreshProject} className="ml-3 font-semibold underline">Reintentar</button>
        </div>
      )}
      {renderSection()}
    </Layout>
  );
}
