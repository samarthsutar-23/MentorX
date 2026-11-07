// ---------------------------------------------------------------------------
// projectContextService.js
//
// The ONE place responsible for translating a ProjectIdea into research
// context (spec 17, 18). Nothing else in the module reads ProjectIdea, so if
// that schema changes, only this file changes.
//
// ===========================================================================
// FIELD MAPPING — verified against the live schema, not assumed
//
// server/models/ProjectIdea.js actually defines:
//   title, description, problem, solution, targetUsers[], domain,
//   technologyStack[], requiredSkills[], difficulty, estimatedDuration,
//   estimatedBudget, recommendedTeamSize, keyFeatures[], innovation,
//   industryRelevance, commercialPotential, scalability, expectedOutcome,
//   personalizedMatch, whyThisMatchesYou[], potentialChallenges[],
//   recommendedImprovements[]
//
// Therefore:
//   * the problem field is `problem`, NOT `problemStatement`
//   * there is NO `objectives` field  -> left empty, NOT aliased to
//     `expectedOutcome` (an outcome is not an objective)
//   * there is NO `keywords` field    -> left empty, NOT aliased to
//     `keyFeatures` (features are not search keywords)
//   * there is NO `researchArea` field -> left empty; the user can supply one
//     through the Domain filter
//
// Missing fields stay empty. Nothing is fabricated to fill a slot.
// ===========================================================================

import AppError from '../utils/AppError.js';
import ProjectIdea from '../models/ProjectIdea.js';

const asStringArray = (value, max = 25) => {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean).slice(0, max);
  if (typeof value === 'string') return value.split(',').map((item) => item.trim()).filter(Boolean).slice(0, max);
  return [];
};

/** The normalized research context shape every consumer expects. */
const EMPTY_CONTEXT = {
  title: '', description: '', problem: '', solution: '', domain: '', researchArea: '',
  objectives: '', expectedOutcome: '', innovation: '', additionalRequirements: '',
  targetUsers: [], technologyStack: [], requiredSkills: [], keyFeatures: [], keywords: []
};

/**
 * Loads a saved ProjectIdea and maps it onto the research context.
 *
 * The lookup is scoped by userId so one user can never read another user's
 * project (spec 25). userId must come from the verified JWT, never the body.
 */
export const contextFromSavedProject = async (projectId, userId) => {
  const idea = await ProjectIdea.findOne({ _id: projectId, userId }).lean();
  if (!idea) throw new AppError('That project was not found in your saved projects.', 404);

  return {
    ...EMPTY_CONTEXT,
    title: idea.title || '',
    description: idea.description || '',
    problem: idea.problem || '',
    solution: idea.solution || '',
    domain: idea.domain || '',
    researchArea: '',   // not in schema
    objectives: '',     // not in schema; deliberately NOT expectedOutcome
    expectedOutcome: idea.expectedOutcome || '',
    innovation: idea.innovation || '',
    targetUsers: asStringArray(idea.targetUsers),
    technologyStack: asStringArray(idea.technologyStack),
    requiredSkills: asStringArray(idea.requiredSkills),
    keyFeatures: asStringArray(idea.keyFeatures),
    keywords: [],       // not in schema; deliberately NOT keyFeatures
    sourceMode: 'saved-project',
    projectId: String(idea._id)
  };
};

/** Maps validated manual input onto the same research context. */
export const contextFromManualInput = (manual) => ({
  ...EMPTY_CONTEXT,
  title: manual.title,
  description: manual.description,
  problem: manual.problem,
  domain: manual.domain,
  researchArea: manual.researchArea,
  objectives: manual.objectives,
  additionalRequirements: manual.additionalRequirements,
  targetUsers: manual.targetUsers,
  technologyStack: manual.technologyStack,
  requiredSkills: manual.requiredSkills,
  keyFeatures: manual.keyFeatures,
  keywords: manual.keywords,
  sourceMode: 'manual',
  projectId: null
});

// ---------------------------------------------------------------------------
// Healthcare detection — decides whether PubMed is queried (spec 87)
// ---------------------------------------------------------------------------

/** Terms that only make sense for HUMAN health; any one routes to PubMed. */
const STRONG_MEDICAL_SIGNALS = [
  'healthcare', 'health care', 'medical', 'medicine', 'clinical', 'clinician', 'patient', 'patients',
  'hospital', 'diabetes', 'cancer', 'oncology', 'cardiac', 'cardiovascular', 'mental health',
  'depression', 'pharmacy', 'pharmaceutical', 'nursing', 'nurse', 'doctor', 'physician',
  'epidemiology', 'public health', 'biomedical', 'radiology', 'mri', 'ct scan', 'ecg', 'eeg',
  'covid', 'vaccine', 'comorbidity', 'electronic health record', 'ehr', 'icd-10', 'telemedicine'
];

/** Sounds medical but is equally common in agriculture, botany and veterinary work. */
const WEAK_MEDICAL_SIGNALS = [
  'disease', 'diseases', 'diagnosis', 'diagnostic', 'symptom', 'symptoms',
  'treatment', 'therapy', 'drug', 'infection', 'health', 'genomic', 'genomics'
];

/** Context indicating the subject is a plant, crop or animal rather than a person. */
const NON_HUMAN_CONTEXT = [
  'crop', 'crops', 'plant', 'plants', 'leaf', 'leaves', 'agriculture', 'agricultural', 'farm',
  'farmer', 'farmers', 'farming', 'soil', 'harvest', 'yield', 'irrigation', 'pest', 'pesticide',
  'horticulture', 'agronomy', 'livestock', 'cattle', 'poultry', 'veterinary', 'botany', 'seed',
  'fertilizer', 'wheat', 'rice', 'maize', 'tomato', 'potato', 'orchard', 'vineyard', 'greenhouse'
];

/**
 * True only when the project genuinely concerns HUMAN health or medicine.
 *
 * The two-tier test exists because a naive keyword match misroutes
 * agricultural work: "Smart Crop Disease Detection" contains "disease" but is
 * plant pathology, and PubMed would return human-medicine literature for it.
 */
export const isHealthcareProject = (project) => {
  const haystack = [
    project.title, project.description, project.problem, project.solution, project.domain,
    project.researchArea, project.objectives, project.expectedOutcome,
    ...(project.keywords || []), ...(project.keyFeatures || []), ...(project.targetUsers || [])
  ].filter(Boolean).join(' ').toLowerCase();

  // A strong human-medical signal wins even alongside non-human terms, which
  // covers legitimate overlaps such as zoonotic disease surveillance.
  if (STRONG_MEDICAL_SIGNALS.some((signal) => haystack.includes(signal))) return true;
  if (NON_HUMAN_CONTEXT.some((term) => haystack.includes(term))) return false;
  return WEAK_MEDICAL_SIGNALS.some((signal) => haystack.includes(signal));
};

/** Compact project summary safe to return to the client. */
export const publicProjectSummary = (project) => ({
  title: project.title,
  domain: project.domain,
  researchArea: project.researchArea,
  sourceMode: project.sourceMode,
  projectId: project.projectId
});
