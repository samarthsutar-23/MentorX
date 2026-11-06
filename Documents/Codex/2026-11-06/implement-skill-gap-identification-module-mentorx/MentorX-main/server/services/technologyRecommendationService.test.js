import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateTechnologyCompatibility, validateTechnologyInput, validateTechnologyRecommendationResponse } from './technologyRecommendationService.js';

const technology = (name) => ({ name, category: name, version: 'stable', why: 'Fits the project constraints.', use: 'Core application', compatibility: 'Strong', teamFit: 'Matches the listed skills', complexity: 'Intermediate', alternatives: ['Alternative'] });
const validResult = () => {
  const empty = [];
  const recommendedStack = Object.fromEntries(['frontend','backend','database','aiMl','apis','authentication','cloud','devops','versionControl','testing','monitoring','integrations'].map((key) => [key, empty]));
  for (const key of ['frontend','backend','database','authentication','cloud','testing','versionControl']) recommendedStack[key] = [technology(key)];
  return { projectSummary: 'A project-specific web app.', recommendedStack, compatibility: Object.fromEntries(['overall','projectRequirement','teamSkills','technologyCompatibility','time','budget','scalability','performance','security','maintainability','deployment'].map((key) => [key, 75])), alternatives: [{ name: 'Alternative stack A', advantages: ['Lower setup'], disadvantages: ['Less flexible'], whenToChoose: 'Choose for a smaller MVP.', teamCompatibility: 'Good for the listed team.' }, { name: 'Alternative stack B', advantages: ['Strong ecosystem'], disadvantages: ['More setup'], whenToChoose: 'Choose for a larger deployment.', teamCompatibility: 'Requires additional experience.' }], costEstimate: { development: 'Estimate', deployment: 'Estimate', recurring: 'Estimate' }, securityRecommendations: ['Validate inputs', 'Use HTTPS', 'Protect secrets'], deploymentRecommendation: [{ area: 'Hosting', recommendation: 'Managed hosting', reason: 'Reduces setup.' }], learningRequirements: ['Learn the selected framework'], developmentComplexity: 'Intermediate', setupDifficulty: 'Moderate setup.', finalRecommendation: 'Build the stack incrementally.' };
};

test('requires project title and sufficient project context', () => {
  assert.throws(() => validateTechnologyInput({}), /project title/i);
  assert.throws(() => validateTechnologyInput({ projectTitle: 'Valid title', projectDescription: 'Too short' }), /description or problem statement/i);
  assert.equal(validateTechnologyInput({ projectTitle: 'Valid title', projectDescription: 'A sufficiently detailed project description.' }).projectTitle, 'Valid title');
});

test('validates structured recommendation output and rejects malformed or incomplete AI data', () => {
  assert.equal(validateTechnologyRecommendationResponse(JSON.stringify(validResult())).alternatives.length, 2);
  assert.equal(validateTechnologyRecommendationResponse(`Here is the result:\n\n\`\`\`json\n${JSON.stringify(validResult())}\n\`\`\``).projectSummary, 'A project-specific web app.');
  assert.throws(() => validateTechnologyRecommendationResponse('not json'), /not valid JSON/i);
  const incomplete = validResult(); incomplete.recommendedStack.frontend = [];
  assert.throws(() => validateTechnologyRecommendationResponse(JSON.stringify(incomplete)), /required stack categories/i);
  const invalid = validResult(); invalid.recommendedStack.frontend[0].name = '';
  assert.throws(() => validateTechnologyRecommendationResponse(JSON.stringify(invalid)), /invalid technology details/i);
});

test('calculates compatibility from provided project details and the selected stack', () => {
  const result = validResult();
  const input = { problemStatement: 'A specific user problem.', projectDescription: 'A detailed project description.', mainFeatures: 'Search and matching', domain: 'Education', projectType: 'Web Application', skills: 'React intermediate, Node beginner', preferredTechnologies: 'React, Node.js', availableTime: '3 months', budget: 'Free', expectedUsers: '500', realtimeRequirements: '', aiMlRequirements: '' };
  const scores = calculateTechnologyCompatibility(input, result);
  assert.equal(scores.overall, Math.round(scores.projectRequirement * .18 + scores.teamSkills * .14 + scores.technologyCompatibility * .12 + scores.time * .1 + scores.budget * .08 + scores.scalability * .1 + scores.performance * .08 + scores.security * .08 + scores.maintainability * .07 + scores.deployment * .05));
  assert.equal(scores.projectRequirement, 93);
  assert.ok(scores.teamSkills >= 0 && scores.teamSkills <= 100);
});
