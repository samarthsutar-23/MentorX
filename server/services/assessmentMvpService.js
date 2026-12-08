import { ASSESSMENT_MODULES, ASSESSMENT_CATALOG_VERSION, validateAssessmentModules, proficiencyForScore } from './assessmentCatalog.js';
import { getCanonicalSkillById, listCanonicalSkills } from './canonicalSkillRegistry.js';
import AppError from '../utils/AppError.js';

const choice = (id, label) => ({ id, label });
const item = (id, prompt, options, correct) => ({ id, prompt, type: 'choice', options, correct });
const textItem = (id, prompt, rubricGuidance, criteria) => ({ id, prompt, type: 'text', rubricGuidance, criteria });

const packs = {
  javascript: {
    adaptive_quiz: [
      item('q1', 'What is the value of `typeof null` in JavaScript?', [choice('a', '"null"'), choice('b', '"object"'), choice('c', '"undefined"')], 'b'),
      item('q2', 'What does `[1, 2, 3].map(n => n * 2)` return?', [choice('a', '[2, 4, 6]'), choice('b', '[1, 2, 3]'), choice('c', '6')], 'a'),
      item('q3', 'What value does `0 || 5` produce?', [choice('a', '0'), choice('b', 'true'), choice('c', '5')], 'c'),
      item('q4', 'Which declaration cannot be reassigned?', [choice('a', 'let'), choice('b', 'const'), choice('c', 'var')], 'b'),
    ],
    coding: [
      item('c1', 'Choose the function body that returns the sum of `a` and `b`.', [choice('a', 'return a - b;'), choice('b', 'return a + b;'), choice('c', 'return a * b;')], 'b'),
      item('c2', 'Choose the implementation that returns a new array of even numbers.', [choice('a', 'return values.filter(n => n % 2 === 0);'), choice('b', 'return values.map(n => n % 2 === 0);'), choice('c', 'return values.find(n => n % 2 === 0);')], 'a'),
    ],
    code_prediction: [
      item('p1', 'What does ` [1, 2, 3].filter(n => n > 1).length ` evaluate to?', [choice('a', '1'), choice('b', '2'), choice('c', '3')], 'b'),
      item('p2', 'After `const values = [1, 2]; values.push(3);`, what is `values.length`?', [choice('a', '2'), choice('b', '3'), choice('c', 'An error')], 'b'),
    ],
    conceptual: [
      textItem('k1', 'Explain one key difference between `let` and `const`.', 'A basic rubric checks for scope and reassignment concepts.', [
        { label: 'Mentions block scope', patterns: ['block scope', 'block-scoped', 'block scoped'] },
        { label: 'Explains reassignment behavior', patterns: ['reassign', 'cannot assign', 'cannot be reassigned', 'assignment'] },
      ]),
      textItem('k2', 'Why is `===` usually safer than `==`?', 'A basic rubric checks for strict comparison and type coercion concepts.', [
        { label: 'Mentions strict equality/comparison', patterns: ['strict equality', 'strict comparison', 'same type'] },
        { label: 'Mentions avoiding type coercion', patterns: ['type coercion', 'coerce', 'conversion'] },
      ]),
    ],
  },
  python: {
    adaptive_quiz: [
      item('q1', 'What is the result of `len([1, 2, 3])`?', [choice('a', '2'), choice('b', '3'), choice('c', '4')], 'b'),
      item('q2', 'Which value represents “no value” in Python?', [choice('a', 'None'), choice('b', 'null'), choice('c', 'undefined')], 'a'),
      item('q3', 'What does `3 // 2` evaluate to?', [choice('a', '1'), choice('b', '1.5'), choice('c', '2')], 'a'),
      item('q4', 'Which collection is immutable?', [choice('a', 'list'), choice('b', 'dict'), choice('c', 'tuple')], 'c'),
    ],
    coding: [
      item('c1', 'Choose the expression that returns the sum of `a` and `b`.', [choice('a', 'a - b'), choice('b', 'a + b'), choice('c', 'a * b')], 'b'),
      item('c2', 'Choose the list comprehension that keeps even numbers.', [choice('a', '[n for n in values if n % 2 == 0]'), choice('b', '[n % 2 == 0 for n in values]'), choice('c', '[n for n in values if n % 2 == 1]')], 'a'),
    ],
    code_prediction: [
      item('p1', 'What does `sum([1, 2, 3])` return?', [choice('a', '5'), choice('b', '6'), choice('c', '[1, 2, 3]')], 'b'),
      item('p2', 'After `values = [1, 2]; values.append(3)`, what is `len(values)`?', [choice('a', '2'), choice('b', '3'), choice('c', 'An error')], 'b'),
    ],
    conceptual: [
      textItem('k1', 'Explain one key difference between a Python list and tuple.', 'A basic rubric checks for mutability and typical use concepts.', [
        { label: 'Describes lists as mutable', patterns: ['mutable list', 'list is mutable', 'lists are mutable', 'list can change'] },
        { label: 'Describes tuples as immutable', patterns: ['immutable tuple', 'tuple is immutable', 'tuples are immutable', 'tuple cannot change'] },
      ]),
      textItem('k2', 'What is the difference between `==` and `is` in Python?', 'A basic rubric checks for equality and object identity concepts.', [
        { label: 'Explains value equality', patterns: ['value equality', 'equal values', 'compares values', 'equality'] },
        { label: 'Explains object identity', patterns: ['object identity', 'same object', 'identity'] },
      ]),
    ],
  },
};

const publicItem = ({ id, prompt, options, rubricGuidance, criteria, type }) => ({
  id, prompt, type, ...(options && { options }), ...(rubricGuidance && { rubricGuidance, rubricCriteria: criteria.map(({ label }) => label) }),
});

const normalizeChoice = (value) => String(value ?? '').trim();
const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

const canonicalSupportedSkill = (skillId) => {
  const skill = getCanonicalSkillById(skillId);
  if (!skill || !packs[skill.id]) throw new AppError('Choose a supported canonical skill.', 400);
  return skill;
};

export const getSupportedAssessmentSkills = () => listCanonicalSkills()
  .filter(({ id }) => Object.hasOwn(packs, id))
  .map(({ id, name }) => ({ id, name }));

export const getAssessmentMvpCatalog = (skillId) => {
  validateAssessmentModules();
  const response = {
    version: ASSESSMENT_CATALOG_VERSION,
    skills: getSupportedAssessmentSkills(),
    modules: ASSESSMENT_MODULES.map(({ id, name, weight }) => ({ id, name, weight })),
    disclaimer: 'The quiz uses predefined questions and is not adaptive or AI-generated. Scores use objective answers and a simple text rubric. Coding questions are multiple choice; code is not executed, so this is not secure code execution or a credential.',
  };
  if (skillId) {
    const skill = canonicalSupportedSkill(skillId);
    response.skill = { id: skill.id, name: skill.name };
    response.sections = ASSESSMENT_MODULES.map(({ id, name, weight }) => ({
      id,
      name,
      weight,
      items: packs[skill.id][id].map(publicItem),
    }));
  }
  return response;
};

export const evaluateAssessmentMvp = ({ skillId, answers }) => {
  const skill = canonicalSupportedSkill(skillId);
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw new AppError('Assessment answers are required.', 400);

  const modules = Object.fromEntries(ASSESSMENT_MODULES.map(({ id }) => [id, packs[skill.id][id]]));
  const allowedModuleIds = new Set(Object.keys(modules));
  if (Object.keys(answers).some((id) => !allowedModuleIds.has(id))) throw new AppError('Answers contain an unknown assessment section.', 400);

  const normalizedAnswers = {};
  const sections = ASSESSMENT_MODULES.map(({ id, weight, name }) => {
    const supplied = answers[id];
    if (!supplied || typeof supplied !== 'object' || Array.isArray(supplied)) throw new AppError(`Complete the ${name} section.`, 400);
    const items = modules[id];
    const allowedIds = new Set(items.map(({ id: itemId }) => itemId));
    if (Object.keys(supplied).some((itemId) => !allowedIds.has(itemId))) throw new AppError(`Answers contain an unknown item in ${name}.`, 400);

    let earned = 0;
    let possible = 0;
    const itemResults = [];
    normalizedAnswers[id] = {};
    for (const question of items) {
      const answer = normalizeChoice(supplied[question.id]);
      if (!answer) throw new AppError(`Answer every item in ${name}.`, 400);
      if (question.type === 'choice') {
        if (!question.options.some(({ id: optionId }) => optionId === answer)) throw new AppError(`Choose a valid option in ${name}.`, 400);
        const points = answer === question.correct ? 1 : 0;
        earned += points;
        possible += 1;
        normalizedAnswers[id][question.id] = answer;
        itemResults.push({ itemId: question.id, earned: points, possible: 1 });
      } else {
        if (answer.length > 3000) throw new AppError('Conceptual answers must be 3,000 characters or fewer.', 400);
        const normalizedText = answer.toLowerCase();
        let itemEarned = 0;
        for (const criterion of question.criteria) {
          const matched = criterion.patterns.some((pattern) => normalizedText.includes(pattern));
          if (matched) itemEarned += 1;
        }
        earned += itemEarned;
        possible += question.criteria.length;
        normalizedAnswers[id][question.id] = answer;
        itemResults.push({ itemId: question.id, earned: itemEarned, possible: question.criteria.length });
      }
    }
    const score = possible ? round2((earned / possible) * 100) : 0;
    return { moduleId: id, name, weight, score, earned, possible, weightedContribution: round2(score * weight / 100), itemResults };
  });

  const overallScore = round2(sections.reduce((total, section) => total + section.score * section.weight / 100, 0));
  const proficiency = proficiencyForScore(overallScore);
  if (proficiency === null) throw new AppError('The assessment score could not be validated.', 500);
  return {
    skill: { id: skill.id, name: skill.name },
    sections,
    overallScore,
    proficiency,
    normalizedAnswers,
  };
};
