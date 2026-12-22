import { Router, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import { db } from '../db';
import { requireIsolatedAuth, type IsolatedRequest } from '../middleware/supabaseAuth';
import { redactSensitiveData } from '../browser/securityRedactor';

const router = Router();
router.use(requireIsolatedAuth);

const SPECIALISTS = [
  { id: 'software_engineer', name: 'Software Engineer Agent', domain: 'Coding, debugging & refactoring', keywords: ['code', 'build', 'app', 'api', 'bug', 'refactor', 'python', 'typescript'] },
  { id: 'desktop_agent', name: 'Windows Desktop Agent', domain: 'Windows apps & desktop control', keywords: ['windows', 'open', 'launch', 'notepad', 'explorer', 'desktop'] },
  { id: 'cybersecurity_agent', name: 'Cybersecurity Agent', domain: 'Security auditing & threat investigation', keywords: ['security', 'audit', 'vulnerability', 'threat', 'firewall', 'cve'] },
  { id: 'research_agent', name: 'Research Agent', domain: 'Web/academic research & synthesis', keywords: ['research', 'compare', 'study', 'paper', 'report', 'cite'] },
  { id: 'data_scientist', name: 'Data Scientist Agent', domain: 'Data analysis & modeling', keywords: ['data', 'csv', 'dataset', 'analytics', 'statistics', 'chart'] },
  { id: 'business_agent', name: 'Business Automation Agent', domain: 'Workflow & operations automation', keywords: ['workflow', 'business', 'automate', 'invoice', 'kpi'] },
  { id: 'office_agent', name: 'Microsoft Office Agent', domain: 'Word, Excel & PowerPoint workflows', keywords: ['word', 'excel', 'powerpoint', 'ppt', 'spreadsheet', 'office'] },
  { id: 'design_agent', name: 'Graphic Design Agent', domain: 'Visual assets, posters & logos', keywords: ['design', 'logo', 'poster', 'ui', 'graphic', 'layout'] },
  { id: 'video_agent', name: 'Video Production Agent', domain: 'Video editing, subtitles & media', keywords: ['video', 'subtitle', 'edit', 'ffmpeg', 'timeline'] },
  { id: 'voice_agent', name: 'Voice Intelligence Agent', domain: 'Speech recognition & TTS', keywords: ['voice', 'speech', 'audio', 'tts', 'stt', 'mic'] },
  { id: 'vision_agent', name: 'Computer Vision Agent', domain: 'Screenshot, camera & visual analysis', keywords: ['image', 'camera', 'photo', 'screenshot', 'vision', 'ocr'] },
  { id: 'web_agent', name: 'Web Intelligence Agent', domain: 'Browser navigation & extraction', keywords: ['web', 'website', 'browse', 'url', 'scrape'] },
  { id: 'database_agent', name: 'Database Engineer Agent', domain: 'SQL, schema design & RLS policies', keywords: ['sql', 'database', 'schema', 'postgres', 'supabase', 'sqlite', 'rls'] },
  { id: 'devops_agent', name: 'DevOps Agent', domain: 'Builds, CI/CD & deployments', keywords: ['deploy', 'docker', 'ci', 'cd', 'render', 'vercel', 'build'] },
  { id: 'qa_agent', name: 'QA Testing Agent', domain: 'Automated testing & bug reports', keywords: ['test', 'qa', 'pytest', 'unittest', 'verify', 'regression'] },
  { id: 'education_agent', name: 'Education Agent', domain: 'Tutoring, study guides & quizzes', keywords: ['learn', 'teach', 'explain', 'quiz', 'study', 'tutorial'] },
  { id: 'project_manager', name: 'Project Manager Agent', domain: 'Planning, milestones & deadlines', keywords: ['plan', 'milestone', 'roadmap', 'deadline', 'project', 'college'] },
  { id: 'document_agent', name: 'Document Intelligence Agent', domain: 'PDF reading, OCR & documentation', keywords: ['document', 'documentation', 'pdf', 'readme', 'summary', 'docx'] },
  { id: 'communication_agent', name: 'Communication Agent', domain: 'Email drafting & replies', keywords: ['email', 'mail', 'message', 'draft', 'reply'] },
  { id: 'personal_agent', name: 'Personal Assistant Agent', domain: 'Reminders, scheduling & productivity', keywords: ['remind', 'schedule', 'calendar', 'todo', 'organize'] },
  { id: 'ml_agent', name: 'Machine Learning Engineer Agent', domain: 'Model training & evaluation', keywords: ['ml', 'model', 'train', 'neural', 'pytorch', 'sklearn'] },
  { id: 'cloud_agent', name: 'Cloud Infrastructure Agent', domain: 'Cloud architecture & monitoring', keywords: ['cloud', 'aws', 'gcp', 'azure', 'render', 'infrastructure'] },
  { id: 'website_agent', name: 'Website Builder Agent', domain: 'Frontend & backend web apps', keywords: ['html', 'css', 'react', 'frontend', 'landing', 'ecommerce', 'e-commerce'] },
  { id: 'iot_agent', name: 'Robotics and IoT Agent', domain: 'Sensors, microcontrollers & devices', keywords: ['iot', 'sensor', 'arduino', 'esp32', 'robot', 'hardware'] },
  { id: 'orchestration_agent', name: 'Multi-Agent Orchestration Agent', domain: 'Coordinate & aggregate specialists', keywords: ['orchestrate', 'coordinate', 'multi-agent', 'combine'] },
];

const BLOCKED_TERMS = [
  'disable firewall',
  'disable antivirus',
  'turn off defender',
  'steal password',
  'extract cookies',
  'bank transfer',
  'wire transfer',
  'bypass mfa',
  'bypass captcha',
];

let emergencyStopped = false;
let cachedWorkingModel: string | null = null;
let cachedDiscoveredModels: { models: string[]; fetchedAt: number } | null = null;

const PER_CALL_TIMEOUT_MS = 10_000;
const LIST_TIMEOUT_MS = 6_000;
const TOTAL_BUDGET_MS = 22_000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    }),
  ]);
}

function isModelNotFound(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  return msg.includes('404') || msg.includes('not_found') || msg.includes('not found') || msg.includes('no longer available');
}

function isAuthError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  return msg.includes('401') || msg.includes('403') || msg.includes('api_key_invalid') || msg.includes('permission_denied');
}

async function discoverGeminiModels(ai: GoogleGenAI, exclude: string[]): Promise<string[]> {
  if (cachedDiscoveredModels && Date.now() - cachedDiscoveredModels.fetchedAt < 10 * 60_000) {
    return cachedDiscoveredModels.models.filter((n) => !exclude.includes(n));
  }
  const listPromise = (async () => {
    const listResp = await ai.models.list();
    const found: string[] = [];
    let count = 0;
    for await (const m of listResp) {
      if (++count > 80) break;
      const name = (m?.name || '').replace(/^models\//, '');
      const methods: string[] = Array.isArray((m as any)?.supportedActions)
        ? (m as any).supportedActions
        : [];
      if (
        name.startsWith('gemini') &&
        !name.includes('embedding') &&
        !name.includes('imagen') &&
        !name.includes('veo') &&
        !name.includes('tts') &&
        !name.includes('audio') &&
        !name.includes('live') &&
        (methods.length === 0 || methods.includes('generateContent'))
      ) {
        found.push(name);
      }
    }
    found.sort((a, b) => {
      const score = (n: string) =>
        (n.includes('flash-lite') ? 0 : n.includes('flash') ? 1 : 2) +
        (n.includes('preview') || n.includes('exp') ? 3 : 0);
      return score(a) - score(b);
    });
    return found;
  })();

  const models = await withTimeout(listPromise, LIST_TIMEOUT_MS, 'Gemini models.list');
  cachedDiscoveredModels = { models, fetchedAt: Date.now() };
  return models.filter((n) => !exclude.includes(n));
}

function routeGoal(goal: string, maxAgents = 5) {
  const lower = goal.toLowerCase();
  const scored = SPECIALISTS.filter((s) => s.id !== 'orchestration_agent')
    .map((s) => ({ s, score: s.keywords.filter((k) => lower.includes(k)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const picked = scored.slice(0, maxAgents).map((x) => x.s);
  return picked.length > 0 ? picked : [SPECIALISTS.find((s) => s.id === 'research_agent')!];
}

router.get('/status', (_req: IsolatedRequest, res: Response) => {
  return res.json({
    app: 'AIVIS Universal Super-Agent',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    geminiModel: cachedWorkingModel || process.env.GEMINI_AGENT_MODEL?.trim() || 'gemini-3.5-flash-lite',
    specialistCount: SPECIALISTS.length,
    emergencyStopped,
  });
});

router.get('/specialists', (_req: IsolatedRequest, res: Response) => {
  return res.json({ specialists: SPECIALISTS });
});

router.post('/emergency-stop', (req: IsolatedRequest, res: Response) => {
  emergencyStopped = Boolean(req.body?.stopped ?? true);
  db.prepare(
    'INSERT INTO security_audit_logs (id, user_id, action, service, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    crypto.randomUUID(),
    req.userId,
    emergencyStopped ? 'superagent.emergency_stop' : 'superagent.emergency_reset',
    'security_manager',
    emergencyStopped ? 'blocked' : 'ok',
    emergencyStopped ? 'Emergency stop engaged by user.' : 'Emergency stop reset by user.',
    new Date().toISOString()
  );
  return res.json({ emergencyStopped });
});

router.post('/execute', async (req: IsolatedRequest, res: Response) => {
  try {
  const goal = typeof req.body?.goal === 'string' ? req.body.goal.trim() : '';
  const dryRun = Boolean(req.body?.dryRun);
  if (!goal) return res.status(400).json({ error: 'Goal is required.' });

  const lower = goal.toLowerCase();
  const isBlocked = emergencyStopped || BLOCKED_TERMS.some((t) => lower.includes(t));
  if (isBlocked) {
    db.prepare(
      'INSERT INTO security_audit_logs (id, user_id, action, service, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      crypto.randomUUID(),
      req.userId,
      'superagent.blocked',
      'security_manager',
      'blocked',
      redactSensitiveData(`Blocked goal: ${goal.slice(0, 120)}`).redacted,
      new Date().toISOString()
    );
    return res.status(403).json({
      status: 'blocked',
      error: emergencyStopped
        ? 'Emergency stop is active. Reset it in Security Center to resume.'
        : 'Goal blocked by independent security policy.',
    });
  }

  const chosen = routeGoal(goal);
  const taskId = crypto.randomUUID();
  const now = new Date().toISOString();

  if (dryRun) {
    return res.json({
      taskId,
      status: 'dry_run',
      goal,
      plannedAgents: chosen.map((c) => ({ id: c.id, name: c.name, domain: c.domain })),
      results: [],
    });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  let summary = `Assigned ${chosen.map((c) => c.name).join(', ')} to goal.`;
  let usedModel: string | null = null;
  const results: Array<{ agentId: string; agentName: string; status: string; output: string }> = [];

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `You are the AIVIS Master AI Agent orchestrating these specialists: ${chosen
        .map((c) => c.name)
        .join(', ')}.\n\nUser Goal: ${goal}\n\nProvide a concise, structured execution plan and deliverable breakdown grouped by specialist.`;

      const deadline = Date.now() + TOTAL_BUDGET_MS;
      const candidates = Array.from(
        new Set(
          [
            cachedWorkingModel,
            process.env.GEMINI_AGENT_MODEL?.trim(),
            'gemini-3.5-flash-lite',
            'gemini-3.8-flash',
            'gemini-2.5-flash-lite',
          ].filter(Boolean) as string[]
        )
      );

      let lastErr: any = null;
      let generated = '';
      let sawOnlyNotFound = true;

      for (const model of candidates) {
        const remaining = deadline - Date.now();
        if (remaining < 1500) break;
        try {
          const response = await withTimeout(
            ai.models.generateContent({ model, contents: prompt }),
            Math.min(PER_CALL_TIMEOUT_MS, remaining),
            `Gemini (${model})`
          );
          const text = typeof response?.text === 'string' ? response.text.trim() : '';
          if (text) {
            generated = text;
            usedModel = model;
            cachedWorkingModel = model;
            break;
          }
        } catch (modelErr: any) {
          lastErr = modelErr;
          if (isAuthError(modelErr)) {
            sawOnlyNotFound = false;
            break;
          }
          if (!isModelNotFound(modelErr)) {
            sawOnlyNotFound = false;
          }
        }
      }

      // Dynamic fallback: discover an available Gemini model from the API key (bounded by time budget)
      if (!generated && sawOnlyNotFound && deadline - Date.now() > 4000) {
        try {
          const discovered = await discoverGeminiModels(ai, candidates);
          for (const model of discovered.slice(0, 2)) {
            const remaining = deadline - Date.now();
            if (remaining < 1500) break;
            try {
              const response = await withTimeout(
                ai.models.generateContent({ model, contents: prompt }),
                Math.min(PER_CALL_TIMEOUT_MS, remaining),
                `Gemini (${model})`
              );
              const text = typeof response?.text === 'string' ? response.text.trim() : '';
              if (text) {
                generated = text;
                usedModel = model;
                cachedWorkingModel = model;
                break;
              }
            } catch (modelErr: any) {
              lastErr = modelErr;
              if (isAuthError(modelErr)) break;
            }
          }
        } catch {
          // ignore list error and fall back to lastErr
        }
      }

      if (generated) {
        summary = generated;
      } else if (lastErr) {
        throw lastErr;
      }
    } catch (err: any) {
      console.warn('[SuperAgent] Gemini call failed:', err?.message || err);
      summary = `Orchestration plan ready (${chosen.map((c) => c.name).join(', ')}). Gemini call returned: ${err?.message || 'error'}`;
    }
  } else {
    summary = `Dry plan generated for ${chosen.map((c) => c.name).join(', ')}. Set GEMINI_API_KEY for full Gemini reasoning.`;
  }

  for (const agent of chosen) {
    results.push({
      agentId: agent.id,
      agentName: agent.name,
      status: 'completed',
      output: `${agent.name} assigned (${agent.domain}).`,
    });
  }

  try {
    db.prepare(
      'INSERT INTO agent_tasks (id, user_id, title, service, dry_run, status, steps_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      taskId,
      req.userId,
      goal.slice(0, 120),
      chosen.map((c) => c.id).join(', '),
      0,
      'completed',
      JSON.stringify(results),
      now,
      now
    );
  } catch (dbErr: any) {
    console.warn('[SuperAgent] Failed to log agent task:', dbErr?.message || dbErr);
  }

  return res.json({
    taskId,
    status: 'completed',
    goal,
    model: usedModel,
    summary,
    plannedAgents: chosen.map((c) => ({ id: c.id, name: c.name, domain: c.domain })),
    results,
  });
  } catch (err: any) {
    console.error('[SuperAgent] Execute error:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Super-Agent execution failed.' });
  }
});

export default router;
