import React, { useState, useEffect } from 'react';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import InterviewUpload from './components/InterviewUpload';
import InterviewList from './components/InterviewList';
import AnalysisView from './components/AnalysisView';
import Settings from './components/Settings';
import { Interview, AppStats } from './types';
import { analyzeInterview } from './services/geminiService';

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

  const fetchInterviews = async () => {
    try {
      const response = await fetch('/api/interviews');
      if (!response.ok) throw new Error('Interviews fetch failed');
      const data = await response.json();
      if (Array.isArray(data)) {
        setInterviews(data);
      }
    } catch (error) {
      console.error('Failed to fetch interviews:', error);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await fetch('/api/stats');
      if (!response.ok) throw new Error('Stats fetch failed');
      const data = await response.json();
      setStats(prev => ({ ...prev, ...data }));
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
  };

  useEffect(() => {
    fetchInterviews();
    fetchStats();
  }, []);

  const handleUploadSuccess = (newInterview: Interview) => {
    setInterviews(prev => [newInterview, ...prev]);
    fetchStats();
    setActiveSection('interviews');
  };

  const handleAnalyze = async (id: string) => {
    setAnalyzingIds(prev => new Set(prev).add(id));
    try {
      const interview = interviews.find(i => i.id === id);
      if (!interview) return;

      // 1. Fetch the file content from backend
      const fileResponse = await fetch(`/api/interviews/${id}/file`);
      if (!fileResponse.ok) throw new Error('Could not fetch file from server');
      const fileBlob = await fileResponse.blob();

      // 2. Run Gemini analysis client-side
      const analysis = await analyzeInterview(interview, fileBlob);

      // 3. Send results back to backend to save
      const saveResponse = await fetch(`/api/interviews/${id}/analysis`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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

  const handleSelectInterview = (interview: Interview) => {
    if (interview.status === 'analyzed') {
      setSelectedInterview(interview);
      setActiveSection('analysis');
    }
  };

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
        return <InterviewUpload onUploadSuccess={handleUploadSuccess} />;
      case 'interviews':
        return (
          <InterviewList 
            interviews={interviews} 
            onAnalyze={handleAnalyze}
            onSelect={handleSelectInterview}
            analyzingIds={analyzingIds}
          />
        );
      case 'settings':
        return <Settings />;
      case 'analytics':
        return (
          <div className="flex items-center justify-center py-24 text-center">
            <div className="max-w-md">
              <h3 className="text-2xl font-bold text-slate-800">Próximamente</h3>
              <p className="text-slate-500 mt-4 leading-relaxed">
                Estamos construyendo una sección de análisis comparativo profundo para identificar tendencias entre diferentes medios y países. 
              </p>
            </div>
          </div>
        );
      default:
        return <Dashboard stats={stats} />;
    }
  };

  return (
    <Layout activeSection={activeSection} onSectionChange={setActiveSection}>
      {renderSection()}
    </Layout>
  );
}
