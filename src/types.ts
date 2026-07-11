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

export interface AnalisisTematico {
  tema: string;
  citas_textuales: string[];
}

export interface Analysis {
  transcription?: string;
  language: 'es' | 'it' | 'en' | string;
  originalLanguage?: string;
  summary: string;
  analisis_tematico: AnalisisTematico[];
  emergentThemesDetected?: string[];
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
  cargo?: string;
  medio?: string;
  linea_editorial?: string;
  idioma_original?: string;
  pais?: string;
  tipo_medio?: string;
  sexo?: string;
}

export interface AppStats {
  total: number;
  analyzed: number;
  countries: number;
  languages: {
    es: number;
    it: number;
  };
  gender?: {
    men: number;
    women: number;
  };
  topThemes?: {
    tema: string;
    count: number;
  }[];
  countryDistribution?: {
    name: string;
    value: number;
  }[];
  mediaDistribution?: {
    name: string;
    value: number;
  }[];
}
