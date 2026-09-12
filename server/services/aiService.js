import AppError from '../utils/AppError.js';
import { generateProjectIdeasWithGemini } from './ideaGeneratorService.js';

const allowedDomains = ['Healthcare', 'Education', 'Finance', 'Agriculture', 'Cybersecurity', 'E-commerce', 'Environment', 'Transportation', 'Social Impact', 'Entertainment', 'Other'];
const allowedExperience = ['Beginner', 'Intermediate', 'Advanced'];
const allowedTypes = ['Web Application', 'Mobile Application', 'AI/ML', 'Data Science', 'SaaS', 'Enterprise Application', 'Automation', 'Other'];
const allowedTeams = ['Individual', '2 members', '3 members', '4 members', '5+ members'];

export const validateIdeaRequest = (body = {}) => {
  const errors = {};
  if (!allowedDomains.includes(body.domain)) errors.domain = 'Choose a valid domain.';
  if (!Array.isArray(body.technicalSkills) || !body.technicalSkills.length || body.technicalSkills.length > 20) errors.technicalSkills = 'Select 1–20 technical skills.';
  if (!Array.isArray(body.preferredTechnologies) || !body.preferredTechnologies.length || body.preferredTechnologies.length > 20) errors.preferredTechnologies = 'Select 1–20 preferred technologies.';
  if (!allowedExperience.includes(body.experienceLevel)) errors.experienceLevel = 'Choose a valid experience level.';
  if (!allowedTypes.includes(body.projectType)) errors.projectType = 'Choose a valid project type.';
  if (!allowedTeams.includes(body.teamSize)) errors.teamSize = 'Choose a valid team size.';
  if (!body.availableTime?.trim() || body.availableTime.length > 60) errors.availableTime = 'Provide development time (maximum 60 characters).';
  if (!body.budget?.trim() || body.budget.length > 60) errors.budget = 'Provide a budget range.';
  if ((body.projectTitle || '').length > 120) errors.projectTitle = 'Project title must be no more than 120 characters.';
  if (!body.objective?.trim() || body.objective.length > 600) errors.objective = 'Project objective is required (maximum 600 characters).';
  if ((body.previousExperience || '').length > 1000 || (body.additionalRequirements || '').length > 1000) errors.additionalRequirements = 'Optional text must be no more than 1,000 characters.';
  if (Object.keys(errors).length) throw new AppError('Validation failed.', 400, errors);
  const age = body.age === '' || body.age === undefined ? null : Number(body.age);
  if (age !== null && (!Number.isInteger(age) || age < 13 || age > 100)) throw new AppError('Validation failed.', 400, { age: 'Age must be between 13 and 100.' });
  return { domain: body.domain, technicalSkills: body.technicalSkills.map(String).slice(0, 20), preferredTechnologies: body.preferredTechnologies.map(String).slice(0, 20), experienceLevel: body.experienceLevel, age, previousExperience: body.previousExperience?.trim() || '', projectType: body.projectType, teamSize: body.teamSize, availableTime: body.availableTime.trim(), budget: body.budget.trim(), projectTitle: body.projectTitle?.trim() || '', objective: body.objective.trim(), additionalRequirements: body.additionalRequirements?.trim() || '' };
};

export const generatePersonalizedIdeas = ({ profile, requirements }) => generateProjectIdeasWithGemini({ profile, requirements });
