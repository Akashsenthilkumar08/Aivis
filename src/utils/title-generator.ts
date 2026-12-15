/**
 * Smart Chat Title Generator
 * Cleans up typos, strips leading fillers, properly capitalizes acronyms
 * (e.g. SRH, IPL, React, Python) and generates a clean title for the chat.
 */

const ACRONYMS: Record<string, string> = {
  srh: 'SRH',
  ipl: 'IPL',
  csk: 'CSK',
  rcb: 'RCB',
  mi: 'MI',
  kkr: 'KKR',
  dc: 'DC',
  gt: 'GT',
  lsg: 'LSG',
  pbks: 'PBKS',
  bcci: 'BCCI',
  icc: 'ICC',
  ai: 'AI',
  ml: 'ML',
  api: 'API',
  apis: 'APIs',
  sql: 'SQL',
  nosql: 'NoSQL',
  css: 'CSS',
  html: 'HTML',
  http: 'HTTP',
  https: 'HTTPS',
  rest: 'REST',
  aws: 'AWS',
  gcp: 'GCP',
  ui: 'UI',
  ux: 'UX',
  ide: 'IDE',
  cli: 'CLI',
  sdk: 'SDK',
  sdks: 'SDKs',
  url: 'URL',
  urls: 'URLs',
  json: 'JSON',
  jwt: 'JWT',
  llm: 'LLM',
  llms: 'LLMs',
  gpt: 'GPT',
  id: 'ID',
  ids: 'IDs',
  os: 'OS',
};

const COMMON_TYPOS: Record<string, string> = {
  wht: 'what',
  wat: 'what',
  hw: 'how',
  pls: 'please',
  plz: 'please',
  pythn: 'python',
  pyton: 'python',
  javascrip: 'javascript',
  javscript: 'javascript',
  js: 'JavaScript',
  typscript: 'typescript',
  ts: 'TypeScript',
  reac: 'react',
  reakt: 'react',
  fllask: 'flask',
  flsk: 'flask',
  djnago: 'django',
  djago: 'django',
  dockr: 'docker',
  kubernets: 'kubernetes',
  k8s: 'Kubernetes',
  algoritm: 'algorithm',
  funtion: 'function',
  functon: 'function',
  variabl: 'variable',
  databse: 'database',
  datbase: 'database',
  componnt: 'component',
  compnent: 'component',
  asignment: 'assignment',
  assigment: 'assignment',
  mesage: 'message',
  mesg: 'message',
  calulate: 'calculate',
  calcualte: 'calculate',
};

export function formatSmartChatTitle(rawPrompt: string): string {
  if (!rawPrompt || !rawPrompt.trim()) return 'New Chat';

  let cleaned = rawPrompt.trim();

  // Strip markdown code backticks, quotes, or trailing punctuation
  cleaned = cleaned.replace(/^[`'"]+|[`'"]+$/g, '').replace(/[?!.,;:]+$/, '');

  // Split into words
  const rawWords = cleaned.split(/\s+/);
  if (rawWords.length === 0) return 'New Chat';

  // Correct words and map acronyms
  const processedWords = rawWords.map((w) => {
    const lower = w.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (ACRONYMS[lower]) {
      return ACRONYMS[lower];
    }
    if (COMMON_TYPOS[lower]) {
      return COMMON_TYPOS[lower];
    }
    return w;
  });

  // Re-join
  let joined = processedWords.join(' ');

  // If starts with "what is / what are / how to / tell me about / write a / can you", strip it for cleaner title
  const fillerRegex = /^(what is|what are|what was|what were|how to|how do|how can|can you|could you|please|tell me about|explain to me|explain|write a|create a|give me a|give me)\s+/i;
  const stripped = joined.replace(fillerRegex, '');

  if (stripped.trim().length > 3) {
    joined = stripped;
  }

  // Capitalize first letter of words (excluding small prepositions)
  const minorWords = new Set(['in', 'on', 'at', 'to', 'for', 'of', 'and', 'or', 'a', 'an', 'the', 'with', 'by']);
  const words = joined.split(/\s+/);

  const formattedWords = words.map((w, idx) => {
    const lower = w.toLowerCase();
    // Keep exact acronyms as uppercase
    if (ACRONYMS[lower]) return ACRONYMS[lower];
    // Keep minor words lowercase unless it's the first word
    if (idx > 0 && minorWords.has(lower)) return lower;
    // Capitalize first letter
    return w.charAt(0).toUpperCase() + w.slice(1);
  });

  let finalTitle = formattedWords.join(' ').trim();

  // Clamp length
  if (finalTitle.length > 36) {
    finalTitle = finalTitle.slice(0, 34).trim() + '...';
  }

  return finalTitle || 'New Chat';
}
