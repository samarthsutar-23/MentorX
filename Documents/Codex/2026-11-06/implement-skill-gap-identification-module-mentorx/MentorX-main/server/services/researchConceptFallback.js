// ---------------------------------------------------------------------------
// researchConceptFallback.js
//
// Deterministic, dependency-free concept extraction and explanation text.
//
// Used when the centralized Gemini service is unavailable, times out, or
// returns output that fails validation, and also merged with Gemini output on
// the happy path so queries stay anchored to the literal project text.
//
// Nothing here invents paper metadata; it only reorganizes project text.
// ---------------------------------------------------------------------------

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'for', 'to', 'of', 'in', 'on', 'at', 'by',
  'with', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'this', 'that', 'these', 'those', 'it', 'its',
  'as', 'from', 'into', 'about', 'using', 'use', 'used', 'can', 'will', 'would', 'should', 'could', 'their',
  'our', 'your', 'we', 'you', 'they', 'not', 'no', 'do', 'does', 'did', 'has', 'have', 'had', 'also',
  'which', 'who', 'whom', 'what', 'when', 'where', 'why', 'how', 'all', 'any', 'each', 'more', 'most',
  'other', 'some', 'such', 'only', 'own', 'same', 'so', 'than', 'too', 'very', 'just', 'system', 'systems',
  'project', 'app', 'application', 'applications', 'based', 'new', 'via', 'through', 'towards', 'toward',
  'user', 'users', 'develop', 'developing', 'development', 'build', 'building', 'create', 'creating',
  'provide', 'providing', 'help', 'helps', 'helping', 'make', 'making', 'suitable', 'struggle', 'struggles',
  'want', 'need', 'needs', 'able', 'find', 'finding', 'get', 'getting', 'website', 'platform', 'module',
  'feature', 'features', 'support', 'manage', 'management', 'enable', 'allow', 'allows', 'better', 'good'
]);

/**
 * Presentation-layer and plumbing technologies (spec 43, 47).
 *
 * These are real parts of the project but carry almost no academic signal: a
 * search or score driven by "React" returns web-development tooling papers
 * rather than work on the actual research problem. They are excluded from
 * query construction and down-weighted in method scoring.
 */
export const UI_AND_PLUMBING_TECH = new Set([
  'react', 'reactjs', 'react.js', 'angular', 'vue', 'vuejs', 'svelte', 'jquery', 'bootstrap', 'tailwind',
  'css', 'scss', 'sass', 'html', 'html5', 'javascript', 'typescript', 'jsx', 'dom',
  'node', 'nodejs', 'node.js', 'express', 'expressjs', 'nestjs', 'nginx', 'apache',
  'mongodb', 'mongoose', 'mysql', 'postgresql', 'postgres', 'sqlite', 'redis', 'firebase', 'supabase',
  'rest', 'restful', 'api', 'apis', 'graphql', 'json', 'xml', 'axios', 'fetch',
  'git', 'github', 'docker', 'kubernetes', 'aws', 'azure', 'gcp', 'heroku', 'vercel', 'netlify',
  'jwt', 'oauth', 'bcrypt', 'npm', 'yarn', 'webpack', 'vite', 'babel', 'figma', 'canva',
  'android', 'ios', 'flutter', 'react native', 'kotlin', 'swift', 'php', 'laravel', 'wordpress'
]);

/**
 * Methodological and research-bearing concepts (spec 47). Matching on these
 * should move the score; matching on the set above should barely register.
 */
export const ACADEMIC_METHOD_TERMS = new Set([
  'machine learning', 'deep learning', 'neural network', 'neural networks', 'reinforcement learning',
  'supervised learning', 'unsupervised learning', 'semi-supervised', 'transfer learning',
  'natural language processing', 'nlp', 'computer vision', 'image processing', 'image classification',
  'object detection', 'segmentation', 'speech recognition', 'recommendation', 'recommender',
  'recommendation systems', 'collaborative filtering', 'content-based filtering', 'matrix factorization',
  'information retrieval', 'ranking', 'learning to rank', 'classification', 'regression', 'clustering',
  'time series', 'forecasting', 'anomaly detection', 'optimization', 'genetic algorithm',
  'decision tree', 'random forest', 'gradient boosting', 'xgboost', 'support vector machine', 'svm',
  'convolutional', 'cnn', 'recurrent', 'rnn', 'lstm', 'transformer', 'attention', 'bert', 'embedding',
  'feature engineering', 'feature selection', 'dimensionality reduction', 'bayesian', 'probabilistic',
  'graph neural network', 'knowledge graph', 'ontology', 'semantic similarity', 'sentiment analysis',
  'topic modeling', 'data mining', 'text mining', 'predictive modeling', 'predictive analytics',
  'statistical analysis', 'simulation', 'federated learning', 'explainable ai', 'fairness',
  'transfer', 'ensemble', 'augmentation', 'validation', 'cross-validation', 'benchmark'
]);

/** Single words that alone are too broad to be a useful academic query. */
const TOO_GENERIC = new Set([
  'ai', 'artificial', 'intelligence', 'artificial intelligence', 'machine', 'learning', 'data',
  'software', 'technology', 'computer', 'computing', 'web', 'mobile', 'cloud', 'database',
  'algorithm', 'algorithms', 'model', 'models', 'analytics', 'automation', 'digital', 'smart',
  'online', 'internet', 'information', 'research', 'study', 'analysis', 'approach', 'method',
  ...UI_AND_PLUMBING_TECH
]);

export const tokenize = (text = '') => String(text)
  .toLowerCase()
  .replace(/[^a-z0-9\s+#.-]/g, ' ')
  .split(/\s+/)
  .map((word) => word.replace(/^[.-]+|[.-]+$/g, '').trim())
  .filter((word) => word.length > 2 && !STOPWORDS.has(word));

/** Tokens with UI/plumbing technology names removed (spec 43). */
export const tokenizeAcademic = (text = '') => tokenize(text).filter((word) => !UI_AND_PLUMBING_TECH.has(word));

const frequencyRanked = (tokens, count) => {
  const counts = new Map();
  for (const token of tokens) counts.set(token, (counts.get(token) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, count).map(([term]) => term);
};

/** Bigrams carry much more search signal than single words ("skill matching" vs "skill"). */
const rankedBigrams = (text, count) => {
  const tokens = tokenize(text);
  const counts = new Map();
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const bigram = `${tokens[i]} ${tokens[i + 1]}`;
    if (UI_AND_PLUMBING_TECH.has(tokens[i]) || UI_AND_PLUMBING_TECH.has(tokens[i + 1])) continue;
    counts.set(bigram, (counts.get(bigram) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([term]) => term)
    .filter((term) => !TOO_GENERIC.has(term))
    .slice(0, count);
};

const isUsableQuery = (phrase) => {
  const trimmed = String(phrase).trim().toLowerCase();
  if (trimmed.length < 6) return false;
  if (TOO_GENERIC.has(trimmed)) return false;
  // Reject a query made only of UI/plumbing words.
  const words = trimmed.split(/\s+/);
  return !words.every((word) => UI_AND_PLUMBING_TECH.has(word));
};

/**
 * Deterministic project analysis, same output shape as the Gemini analysis so
 * callers can use either interchangeably.
 */
export const fallbackProjectAnalysis = (project) => {
  const narrative = [project.title, project.description, project.solution, project.objectives, project.expectedOutcome, project.additionalRequirements]
    .filter(Boolean).join('. ');
  const problemText = [project.problem, project.description].filter(Boolean).join('. ');

  const explicitTerms = [...(project.keywords || []), ...(project.keyFeatures || [])]
    .map((term) => String(term).trim().toLowerCase())
    .filter((term) => term && isUsableQuery(term));

  const narrativeBigrams = rankedBigrams(narrative, 8);
  const problemBigrams = rankedBigrams(problemText, 4);
  const narrativeWords = frequencyRanked(tokenizeAcademic(narrative), 12).filter((w) => !TOO_GENERIC.has(w));

  const researchTopics = [...new Set([...explicitTerms, ...narrativeBigrams])].slice(0, 8);
  const researchKeywords = [...new Set([...explicitTerms, ...narrativeWords])].slice(0, 12);

  // Technical concepts keep the full stack for display, but methodological
  // terms are separated out because only those carry academic weight.
  const declaredTech = [...(project.technologyStack || []), ...(project.requiredSkills || [])]
    .map((t) => String(t).trim()).filter(Boolean);
  const technicalConcepts = [...new Set(declaredTech)].slice(0, 10);
  const methodologies = [...new Set(
    declaredTech.filter((t) => ACADEMIC_METHOD_TERMS.has(t.toLowerCase()))
  )].slice(0, 8);

  // Pair project-specific phrases with the research area or domain so queries
  // stay anchored to this project rather than a broad field.
  const anchor = (project.researchArea || project.domain || '').trim();
  const queries = [];
  const push = (value) => {
    const cleaned = String(value).replace(/\s+/g, ' ').trim();
    if (isUsableQuery(cleaned) && !queries.includes(cleaned)) queries.push(cleaned);
  };

  for (const phrase of [...explicitTerms.slice(0, 3), ...narrativeBigrams.slice(0, 3)]) {
    push(phrase);
    if (anchor && !phrase.toLowerCase().includes(anchor.toLowerCase())) push(`${phrase} ${anchor}`);
  }
  for (const phrase of problemBigrams.slice(0, 2)) push(phrase);
  if (!queries.length && project.title) push(tokenizeAcademic(project.title).slice(0, 5).join(' '));

  return {
    researchTopics,
    researchKeywords,
    technicalConcepts,
    methodologies,
    datasets: [],
    researchQueries: queries.slice(0, 6)
  };
};

/** Terms shared between a paper's retrieved text and the project's own text. */
export const sharedTerms = (paper, project) => {
  const paperTokens = new Set([
    ...tokenize(`${paper.title || ''} ${paper.abstract || ''}`),
    ...tokenize((paper.keywords || []).join(' '))
  ]);
  const projectTokens = tokenizeAcademic([
    project.title, project.description, project.problem, project.solution,
    project.objectives, project.expectedOutcome,
    ...(project.technologyStack || []), ...(project.keywords || []), ...(project.keyFeatures || [])
  ].filter(Boolean).join(' '));

  const seen = new Set();
  const overlap = [];
  for (const term of projectTokens) {
    if (paperTokens.has(term) && !seen.has(term)) { seen.add(term); overlap.push(term); }
    if (overlap.length >= 6) break;
  }
  return overlap;
};

/**
 * Deterministic relevance explanation.
 *
 * Deliberately hedged: it describes the observable overlap between the project
 * and the paper's retrieved metadata and never asserts anything about paper
 * content beyond what the provider returned.
 */
export const fallbackRelevanceExplanation = (paper, project, overlapTerms = []) => {
  const overlap = overlapTerms.length ? overlapTerms : sharedTerms(paper, project);
  const focus = project.researchArea || project.domain || "your project's focus";
  const evidence = paper.abstract ? 'abstract' : 'title';

  let relevanceExplanation;
  if (!paper.abstract && overlap.length === 0) {
    relevanceExplanation = `This paper was returned by ${paper.source} for a search derived from your project, but no abstract was available to confirm a closer topical match. Review the full text before relying on it.`;
  } else if (overlap.length === 0) {
    relevanceExplanation = `This paper came from a search related to ${focus}, but its retrieved metadata shows no strong term overlap with your project. Treat it as background reading rather than a close match.`;
  } else {
    relevanceExplanation = `This paper's ${evidence} shares terms with your project — ${overlap.slice(0, 4).join(', ')} — which connects it to your work on ${focus}.`;
  }

  // Benefits map to the categories in spec 50 and are only claimed when the
  // retrieved metadata actually supports them.
  const projectBenefits = [];
  if (paper.researchType === 'review' || paper.researchType === 'survey') {
    projectBenefits.push('Surveys existing approaches, useful for your related-work and literature review sections.');
  }
  if (paper.researchType === 'dataset') {
    projectBenefits.push('Describes a dataset that may suit your evaluation setup.');
  }
  if (paper.abstract) {
    projectBenefits.push('Its abstract can help you compare existing methodology against your intended approach.');
  }
  if (paper.openAccess === true) {
    projectBenefits.push('Open access, so the full method and evaluation details are readable.');
  }
  if (!projectBenefits.length) {
    projectBenefits.push('Can serve as a reference point once you review its full text.');
  }

  return { relevanceExplanation, projectBenefits: projectBenefits.slice(0, 3) };
};
