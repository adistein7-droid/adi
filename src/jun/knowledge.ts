import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

export interface KnowledgeEntry {
  id: string;
  title: string;
  body: string;
  sourcePath: string;
}

function parseKnowledgeFile(id: string, content: string, sourcePath: string): KnowledgeEntry {
  const lines = content.trim().split(/\r?\n/);
  const title =
    lines[0]?.replace(/^#\s*/, '').trim() || id.replace(/-/g, ' ');
  return { id, title, body: content.trim(), sourcePath };
}

/** Load FAQ/policy markdown from inputs/jun/knowledge/*.md */
export async function loadKnowledgeBase(root = 'inputs/jun/knowledge'): Promise<KnowledgeEntry[]> {
  let files: string[];
  try {
    files = await readdir(root);
  } catch {
    return [];
  }

  const entries: KnowledgeEntry[] = [];
  for (const f of files) {
    if (!f.endsWith('.md')) continue;
    const path = join(root, f);
    try {
      const st = await stat(path);
      if (!st.isFile()) continue;
      const content = await readFile(path, 'utf8');
      entries.push(parseKnowledgeFile(f.replace(/\.md$/, ''), content, path));
    } catch {
      continue;
    }
  }
  return entries.sort((a, b) => a.id.localeCompare(b.id));
}

export interface FaqSuggestion {
  confidence: 'high' | 'medium' | 'low';
  answer: string;
  sourceTitle: string;
  sourcePath: string;
  /** When low, Jun should ask Adi before replying to a customer. */
  needsApproval: boolean;
}

const STOP = new Set(['a', 'an', 'the', 'is', 'are', 'do', 'you', 'i', 'my', 'how', 'what', 'when', 'where']);

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
}

/** Score question against entry — title/id weighted 3× over body. */
function scoreEntry(questionTokens: Set<string>, entry: KnowledgeEntry): number {
  const titleTokens = tokens(`${entry.title} ${entry.id.replace(/-/g, ' ')}`);
  const bodyTokens = tokens(entry.body);
  let points = 0;
  let maxPoints = 0;
  for (const t of questionTokens) {
    maxPoints += 3;
    if (titleTokens.has(t)) points += 3;
    else if (bodyTokens.has(t)) points += 1;
  }
  return maxPoints > 0 ? points / maxPoints : 0;
}

/** Simple overlap scorer — MVP; no LLM spend. [Epic 15.3] */
export function suggestFaqAnswer(
  question: string,
  entries: KnowledgeEntry[],
): FaqSuggestion | null {
  if (entries.length === 0) return null;

  const q = tokens(question);
  if (q.size === 0) return null;

  let best: { entry: KnowledgeEntry; score: number } | null = null;

  for (const entry of entries) {
    const score = scoreEntry(q, entry);
    if (!best || score > best.score) best = { entry, score };
  }

  if (!best || best.score < 0.2) {
    return {
      confidence: 'low',
      answer: 'No confident match in the knowledge base. Review manually or add a new FAQ entry.',
      sourceTitle: '—',
      sourcePath: 'inputs/jun/knowledge/',
      needsApproval: true,
    };
  }

  const confidence: FaqSuggestion['confidence'] =
    best.score >= 0.5 ? 'high' : best.score >= 0.35 ? 'medium' : 'low';

  const excerpt = best.entry.body
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith('#'))
    .slice(0, 6)
    .join('\n');

  return {
    confidence,
    answer: excerpt,
    sourceTitle: best.entry.title,
    sourcePath: best.entry.sourcePath,
    needsApproval: confidence !== 'high',
  };
}
