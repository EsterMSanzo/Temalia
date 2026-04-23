export interface Sentiment {
  score: number;
  label: string;
  subjectivity: number;
}

export interface Theme {
  name: string;
  relevance: number;
  explanation: string;
  examples: string[];
}

export interface Quote {
  text: string;
  context: string;
}

export interface Analysis {
  transcription?: string;
  language: 'es' | 'it';
  summary: string;
  themes: Theme[];
  sentiment: Sentiment;
  keywords: string[];
  topQuotes: Quote[];
  insights: string[];
  stats: {
    wordCount: number;
    complexity: string;
  };
  extractedMetadata?: {
    name?: string;
    source?: string;
    country?: string;
    date?: string;
  };
}

export interface Interview {
  id: string;
  name: string;
  source: string;
  country: string;
  date: string;
  originalName: string;
  textPreview: string;
  createdAt: string;
  status: 'pending' | 'analyzed';
  analysis?: Analysis;
  isAudio?: boolean;
  mimetype?: string;
}

export interface AppStats {
  total: number;
  analyzed: number;
  countries: number;
  languages: {
    es: number;
    it: number;
  };
}
