import { ConfigService } from '@nestjs/config';

/**
 * Configuration IA centralisée — contrat simple à 3 variables.
 *
 * Pour changer de fournisseur (OpenAI, DeepSeek, Groq, Entropy, proxy interne,
 * toute API compatible OpenAI), il suffit de renseigner :
 *
 *   AI_BASE_URL=https://api.exemple.com/v1
 *   AI_API_KEY=sk-...
 *   AI_MODEL=nom-du-modele
 *
 * Aucun `AI_PROVIDER` n'est requis : le backend déduit le libellé du fournisseur
 * depuis l'URL (uniquement pour les logs) et parle le protocole OpenAI
 * (`POST {AI_BASE_URL}/chat/completions`) qui est le standard de fait.
 *
 * Les anciennes variables restent lues en repli pour ne pas casser l'existant :
 *   OPENAI_BASE_URL / OPENAI_API_KEY / OPENAI_MODEL
 *   DEEPSEEK_BASE_URL / DEEPSEEK_API_KEY / DEEPSEEK_MODEL
 *   GROQ_BASE_URL (ou GROQ_URL) / GROQ_API_KEY / GROQ_MODEL
 *
 * Priorité : `AI_*` > `OPENAI_*` > `DEEPSEEK_*` > `GROQ_*`.
 */
export type AiProvider = 'openai' | 'deepseek' | 'groq' | 'custom';

export interface AiProviderConfig {
  provider: AiProvider;
  apiKey: string | null;
  baseURL: string;
  model: string;
  /** Modèle de raisonnement : ne pas envoyer `temperature`. */
  isReasoningModel: boolean;
  /** Origine de la configuration, utile au diagnostic au démarrage. */
  source: string;
}

const DEFAULT_BASE_URL = 'https://api.openai.com/v1';

const BASE_URL_KEYS = [
  'AI_BASE_URL',
  'OPENAI_BASE_URL',
  'DEEPSEEK_BASE_URL',
  'GROQ_BASE_URL',
  'GROQ_URL',
];

const API_KEY_KEYS = [
  'AI_API_KEY',
  'OPENAI_API_KEY',
  'DEEPSEEK_API_KEY',
  'GROQ_API_KEY',
];

const MODEL_KEYS = [
  'AI_MODEL',
  'OPENAI_MODEL',
  'DEEPSEEK_MODEL',
  'GROQ_MODEL',
];

/**
 * Corrections des identifiants de modèles les plus fréquemment mal orthographiés
 * (ex. `Deepseek-R1-distiller-lama-70B` saisi côté Groq).
 */
const MODEL_ALIASES: Record<string, string> = {
  'deepseek-r1-distiller-lama-70b': 'deepseek-r1-distill-llama-70b',
  'deepseek-r1-distiller-llama-70b': 'deepseek-r1-distill-llama-70b',
  'deepseek-r1-distill-lama-70b': 'deepseek-r1-distill-llama-70b',
  'deepseek-r1-distill-llama-70b': 'deepseek-r1-distill-llama-70b',
};

/**
 * Normalise une URL de base compatible OpenAI :
 * - retire les espaces et les slashs finaux
 * - retire un éventuel suffixe `/chat/completions`
 *   (fréquent avec GROQ_URL=https://api.groq.com/openai/v1/chat/completions)
 */
export function normalizeAiBaseUrl(url: string): string {
  return String(url)
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/+$/, '');
}

/**
 * Vérifie qu'une URL de base est exploitable :
 * - protocole http/https uniquement
 * - pas d'identifiants embarqués dans l'URL
 *
 * Les hôtes internes (http://ia.hopital.local/v1) restent autorisés : l'URL
 * provient de la configuration serveur, pas d'une entrée utilisateur. Une
 * restriction supplémentaire peut être imposée via `ALLOWED_AI_PROVIDERS`.
 */
export function isValidAiBaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function readConfig(configService: ConfigService, keys: string[]): string | null {
  for (const key of keys) {
    try {
      const value = configService.get<string>(key);
      if (value && String(value).trim() !== '') {
        return String(value).trim();
      }
    } catch {
      /* clé absente : on continue */
    }
  }
  return null;
}

function inferProviderLabel(baseURL: string, explicit?: string | null): AiProvider {
  const normalized = (explicit || '').toLowerCase();
  if (
    normalized === 'openai' ||
    normalized === 'deepseek' ||
    normalized === 'groq' ||
    normalized === 'custom'
  ) {
    return normalized;
  }

  const host = baseURL.toLowerCase();
  if (host.includes('openai.com')) return 'openai';
  if (host.includes('deepseek.com')) return 'deepseek';
  if (host.includes('groq.com')) return 'groq';
  return 'custom';
}

function defaultModelFor(provider: AiProvider): string {
  switch (provider) {
    case 'deepseek':
      return 'deepseek-chat';
    case 'groq':
      return 'deepseek-r1-distill-llama-70b';
    default:
      return 'gpt-5-mini';
  }
}

function normalizeModel(model: string): string {
  const key = model.trim().toLowerCase();
  return MODEL_ALIASES[key] || model.trim();
}

/**
 * Résout la configuration IA effective à partir du ConfigService.
 * Ne lance jamais d'exception : l'appelant décide comment réagir à l'absence
 * de clé (mode secours, AI Gateway, etc.).
 */
export function resolveAiProviderConfig(
  configService: ConfigService,
): AiProviderConfig {
  const configuredBaseURL = readConfig(configService, BASE_URL_KEYS);
  const baseURL = normalizeAiBaseUrl(configuredBaseURL || DEFAULT_BASE_URL);

  const explicitProvider = readConfig(configService, ['AI_PROVIDER']);
  const provider = inferProviderLabel(baseURL, explicitProvider);

  const apiKey = readConfig(configService, API_KEY_KEYS);
  const model = normalizeModel(
    readConfig(configService, MODEL_KEYS) || defaultModelFor(provider),
  );

  const source = [
    `provider=${provider}`,
    configuredBaseURL ? `baseURL=${baseURL}` : 'baseURL=défaut',
    `model=${model}`,
    apiKey ? 'clé=présente' : 'clé=absente',
  ].join(', ');

  return {
    provider,
    apiKey,
    baseURL,
    model,
    isReasoningModel: /reasoner|(^|[-_/])r1($|[-_/])|^o[134]/i.test(model),
    source,
  };
}

/**
 * L'API `responses` n'est exposée que par OpenAI. DeepSeek, Groq, Entropy et
 * les proxys compatibles n'implémentent que `chat/completions`.
 */
export function supportsOpenAiResponsesApi(
  model: string,
  baseURL: string,
): boolean {
  return /^gpt-5/i.test(model) && /api\.openai\.com/i.test(baseURL);
}

/** Retourne une description exploitable d'une erreur d'API IA. */
export function describeAiError(error: unknown): string {
  const err = error as any;
  const status =
    err?.status ?? err?.response?.status ?? err?.response?.statusCode;
  const code = err?.code ?? err?.error?.code;
  const message =
    err?.error?.message ??
    err?.response?.data?.error?.message ??
    err?.response?.data?.message ??
    (error instanceof Error ? error.message : String(error));

  return [
    status ? `HTTP ${status}` : null,
    code ? `code=${code}` : null,
    message ? String(message).slice(0, 500) : 'erreur inconnue',
  ]
    .filter(Boolean)
    .join(' | ');
}
