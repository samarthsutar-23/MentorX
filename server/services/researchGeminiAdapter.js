// ---------------------------------------------------------------------------
// researchGeminiAdapter.js
//
// This adapter uses MentorX's centralized Gemini helper. It creates no SDK client
// and falls back locally whenever Gemini is unavailable or returns unusable output.
import { generateGeminiText, geminiModel } from './geminiClient.js';
import { fallbackProjectAnalysis, fallbackRelevanceExplanation } from './researchConceptFallback.js';

export const configuredModelLabel = () => geminiModel();
export const isGeminiAvailable = async () => Boolean(process.env.GEMINI_API_KEY);

/** Pulls a JSON object out of a response of unknown shape. */
const parseJson = (raw) => {
  if (!raw) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    if (raw.researchQueries || raw.researchTopics || raw.relevance) return raw;
    const nested = raw.text ?? raw.output_text ?? raw.content ?? raw.response ?? raw.data;
    return typeof nested === 'string' || (nested && typeof nested === 'object') ? parseJson(nested) : null;
  }
  if (typeof raw !== 'string') return null;
  const stripped = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try { return JSON.parse(stripped.slice(start, end + 1)); } catch { return null; }
};

/**
 * Invokes the resolved service, tolerating argument-shape differences between
 * plausible service signatures, and enforcing a timeout so a hung AI call
 * cannot stall the whole search.
 */
const callGemini = async (prompt, { timeoutMs = 20000 } = {}) => {
  if (!process.env.GEMINI_API_KEY) return null;
  try {
    return await Promise.race([
      generateGeminiText(prompt, { responseMimeType: 'application/json', temperature: 0.2 }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini call timed out.')), timeoutMs))
    ]);
  } catch (error) {
    console.warn(`[research:gemini] call failed (${error.message}); using deterministic output.`);
    return null;
  }
};

// --- Output validation -------------------------------------------------------
// Model output is untrusted input. Only strings of sane length are accepted,
// and everything is trimmed, de-duplicated and capped.

const sanitizeList = (value, { max, maxLength = 120 }) => {
  if (!Array.isArray(value)) return [];
  const cleaned = value
    .filter((item) => typeof item === 'string')
    .map((item) => item.replace(/\s+/g, ' ').trim())
    .filter((item) => item.length > 1 && item.length <= maxLength);
  return [...new Set(cleaned)].slice(0, max);
};

const validateAnalysis = (parsed) => {
  if (!parsed || typeof parsed !== 'object') return null;
  const analysis = {
    researchTopics: sanitizeList(parsed.researchTopics, { max: 8 }),
    researchKeywords: sanitizeList(parsed.researchKeywords, { max: 12 }),
    technicalConcepts: sanitizeList(parsed.technicalConcepts, { max: 10 }),
    methodologies: sanitizeList(parsed.methodologies, { max: 8 }),
    datasets: sanitizeList(parsed.datasets, { max: 6 }),
    researchQueries: sanitizeList(parsed.researchQueries, { max: 6, maxLength: 140 })
  };
  // Queries and topics drive the search; without either, the output is unusable.
  return analysis.researchQueries.length || analysis.researchTopics.length ? analysis : null;
};

const buildAnalysisPrompt = (project) => `You are helping a student find academic research papers for their specific project.

Analyze ONLY the project information below and return research concepts and academic search queries.

PROJECT INFORMATION
Title: ${project.title || 'Not provided'}
Description: ${project.description || 'Not provided'}
Problem being solved: ${project.problem || 'Not provided'}
Proposed solution: ${project.solution || 'Not provided'}
Domain: ${project.domain || 'Not provided'}
Research area: ${project.researchArea || 'Not provided'}
Objectives: ${project.objectives || 'Not provided'}
Target users: ${(project.targetUsers || []).join(', ') || 'Not provided'}
Technology stack: ${(project.technologyStack || []).join(', ') || 'Not provided'}
Required skills: ${(project.requiredSkills || []).join(', ') || 'Not provided'}
Key features: ${(project.keyFeatures || []).join(', ') || 'Not provided'}
User-supplied keywords: ${(project.keywords || []).join(', ') || 'Not provided'}
Expected outcome: ${project.expectedOutcome || 'Not provided'}
Additional research requirements: ${project.additionalRequirements || 'Not provided'}

RULES
- Queries must be SPECIFIC to this project, not generic to its field. For a project matching labourers to jobs, "skill based job recommendation for informal workers" is good; "artificial intelligence" is bad.
- Emphasise research methods and problem concepts over user-interface technologies. Do not build queries around React, CSS, HTML, or similar presentation tooling.
- Write each query as a short academic noun phrase: no boolean operators, no quotation marks, no site filters.
- Do NOT name any real paper, author, journal, DOI, or year. You are producing search terms only.
- Do NOT invent datasets or methodologies that the project information does not imply.

Return ONLY a JSON object, with no markdown fences and no commentary:
{
  "researchTopics": ["specific research topic"],
  "researchKeywords": ["keyword"],
  "technicalConcepts": ["concept"],
  "methodologies": ["methodology implied by the project"],
  "datasets": ["dataset type implied by the project"],
  "researchQueries": ["academic search query"]
}`;

/**
 * Turns project information into research concepts and academic queries.
 *
 * Gemini output is always merged with the deterministic extraction so the
 * search stays anchored to the literal text the user supplied, never to model
 * invention alone.
 *
 * @returns {{...concepts, generatedBy: 'gemini'|'local'}}
 */
export const analyzeProjectForResearch = async (project) => {
  const local = fallbackProjectAnalysis(project);
  const validated = validateAnalysis(parseJson(await callGemini(buildAnalysisPrompt(project))));

  if (!validated) return { ...local, generatedBy: 'local' };

  return {
    researchTopics: [...new Set([...validated.researchTopics, ...local.researchTopics])].slice(0, 10),
    researchKeywords: [...new Set([...validated.researchKeywords, ...local.researchKeywords])].slice(0, 15),
    technicalConcepts: [...new Set([...validated.technicalConcepts, ...local.technicalConcepts])].slice(0, 12),
    methodologies: validated.methodologies,
    datasets: validated.datasets,
    researchQueries: [...new Set([...validated.researchQueries, ...local.researchQueries])].slice(0, 6),
    generatedBy: 'gemini'
  };
};

/**
 * Explains why one paper is relevant, grounded strictly in metadata the
 * provider actually returned.
 *
 * With no usable abstract the model is not consulted at all: a title alone is
 * exactly the situation in which a model invents content, so the deterministic
 * hedged text is used instead (spec 51).
 *
 * @returns {{relevanceExplanation, projectBenefits, generatedBy}}
 */
export const explainPaperRelevance = async (paper, project, overlapTerms) => {
  const local = fallbackRelevanceExplanation(paper, project, overlapTerms);
  if (!paper.abstract || paper.abstract.trim().length < 40) {
    return { ...local, generatedBy: 'local' };
  }

  const prompt = `A student is looking for papers relevant to their project. Explain the connection.

THE PAPER — this is the ONLY information you have about it:
Title: ${paper.title}
Abstract: ${paper.abstract.slice(0, 1500)}
Venue: ${paper.journal || paper.conference || 'Not stated'}
Year: ${paper.publicationYear || 'Not stated'}
Subject terms: ${(paper.keywords || []).join(', ') || 'Not stated'}

THE STUDENT'S PROJECT:
Title: ${project.title || 'Not provided'}
Description: ${project.description || 'Not provided'}
Problem: ${project.problem || 'Not provided'}
Domain: ${project.domain || 'Not provided'}
Methods and technologies: ${(project.technologyStack || []).join(', ') || 'Not provided'}

STRICT RULES
- Base every statement ONLY on the paper information above. If the abstract does not mention something, do not claim the paper contains it.
- Do NOT mention findings, datasets, accuracy figures, or methods absent from the abstract.
- Do NOT describe the paper's citation count as evidence of quality.
- If the paper is only loosely related, say so plainly rather than overstating the link.
- "relevance" must be 1-2 sentences. Each "benefits" item is one short sentence; at most 3.
- Benefits should name a concrete use: methodology, architecture, algorithm selection, research background, dataset ideas, evaluation approach, related work, or system design.

Return ONLY a JSON object, no markdown fences:
{
  "relevance": "why this paper relates to the project",
  "benefits": ["how the student can use this paper"]
}`;

  const parsed = parseJson(await callGemini(prompt, { timeoutMs: 15000 }));
  const relevance = typeof parsed?.relevance === 'string' ? parsed.relevance.replace(/\s+/g, ' ').trim() : '';
  const benefits = sanitizeList(parsed?.benefits, { max: 3, maxLength: 200 });

  if (relevance.length < 20 || relevance.length > 600) {
    return { ...local, generatedBy: 'local' };
  }

  return {
    relevanceExplanation: relevance,
    projectBenefits: benefits.length ? benefits : local.projectBenefits,
    generatedBy: 'gemini'
  };
};
