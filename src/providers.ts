export const providers = {
  gemini: { name: 'Google Gemini', models: ['gemini-3.6-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'] },
  openai: { name: 'OpenAI', models: ['gpt-5-mini', 'gpt-5'] },
  anthropic: { name: 'Anthropic Claude', models: ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-sonnet-4-6'] },
  deepseek: { name: 'DeepSeek', models: ['deepseek-flash', 'deepseek-v4-pro'] },
  mistral: { name: 'Mistral', models: ['mistral-small-latest', 'mistral-large-latest'] },
  openrouter: { name: 'OpenRouter', models: ['openai/gpt-5-mini', 'anthropic/claude-sonnet-4.6'] },
  ollama: { name: 'Ollama', models: ['qwen3:8b', 'llama3.2'] },
  custom: { name: 'API compatible con OpenAI', models: [''] }
};
export type Provider = keyof typeof providers;
export const providerIds = Object.keys(providers) as Provider[];
export interface Profile { provider: Provider; model: string; key?: string; base?: string }
export const transcribers = { gemini: 'Google Gemini', openai: 'OpenAI', local: 'Whisper local' };
export type Transcriber = keyof typeof transcribers;
export interface SpeechProfile { provider: Transcriber; model: string; key?: string; base?: string }

export function describe(profile: Profile) {
  return [providers[profile.provider].name, profile.model, profile.provider === 'custom' && profile.base].filter(Boolean).join(' · ');
}
