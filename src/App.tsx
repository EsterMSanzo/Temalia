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

  /**
   * Fetches the list of interviews from the backend.
   */
  const fetchInterviews = async () => {
    try {
      const response = await fetch(`/api/interviews?project_id=${currentProjectId}`, {
        headers: { 'x-project-id': currentProjectId }
      });
      if (!response.ok) throw new Error('Interviews fetch failed');
      const data = await response.json();
      if (Array.isArray(data)) {
        setInterviews(data);
      }
    } catch (error) {
      console.error('Failed to fetch interviews:', error);
    }
  };

  /**
   * Fetches general statistics about the uploaded and analyzed interviews.
   */
  const fetchStats = async () => {
    try {
      const response = await fetch(`/api/stats?project_id=${currentProjectId}`, {
        headers: { 'x-project-id': currentProjectId }
      });
      if (!response.ok) throw new Error('Stats fetch failed');
      const data = await response.json();
      setStats(prev => ({ ...prev, ...data }));
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  useEffect(() => {
    fetchInterviews();
    fetchStats();
    localStorage.setItem('current_project_id', currentProjectId);
    setSelectedInterview(null);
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
    setInterviews(prev => [newInterview, ...prev]);
    fetchStats();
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

      // 1. Fetch file/text content from backend or let the service do it
      // The current geminiService internally calls `/api/interviews/${id}/text` 
      // so we don't strictly need the file blob for analysis anymore, but we'll 
      // pass undefined or the blob if required by `analyzeInterview`.
      
      // 2. Run Gemini analysis client-side (this sends data directly to Gemini)
      const analysis = await analyzeInterview(interview);

      // 3. Send results back to backend to update the database
      const saveResponse = await fetch(`/api/interviews/${id}/analysis`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-project-id': currentProjectId
        },
        body: JSON.stringify({ analysis }),
      });

      if (!saveResponse.ok) throw new Error('Analysis failed to save');
      
      await fetchInterviews();
      await fetchStats();
    } catch (error) {
      console.error('Analysis failed:', error);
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
      await fetchInterviews();
      await fetchStats();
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
      if (!response.ok) throw new Error('Failed to update metadata');
      await fetchInterviews();
    } catch (error) {
      console.error('Update metadata failed:', error);
    }
  };

  /**
   * Opens an analyzed interview for detailed viewing.
   */
  const handleSelectInterview = (interview: Interview) => {
    if (interview.status === 'analyzed') {
      setSelectedInterview(interview);
      setActiveSection('analysis');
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
        return <InterviewUpload onUploadSuccess={handleUploadSuccess} currentProjectId={currentProjectId} />;
      case 'interviews':
        return (
          <InterviewList 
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
            <Phase4Dashboard currentProjectId={currentProjectId} />
          </div>
        );
      default:
        return <Dashboard stats={stats} />;
    }
  };

  return (
    <Layout 
      activeSection={activeSection} 
      onSectionChange={setActiveSection}
      currentProjectId={currentProjectId}
      projects={projects}
      onSelectProject={handleSelectProject}
      onCreateProject={handleCreateProject}
      onDeleteProject={handleDeleteProject}
    >
      {renderSection()}
    </Layout>
  );
}
