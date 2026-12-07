import AppError from './AppError.js';

const url = /^https:\/\/.+/i;
const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const password = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,72}$/;
const normaliseList = (value, field) => {
  if (!Array.isArray(value)) throw new AppError(`${field} must be an array.`, 400);
  return [...new Set(value.map((x) => String(x).trim()).filter(Boolean))];
};

export const validateRegistration = (body) => {
  const required = ['name', 'email', 'password', 'confirmPassword', 'college', 'branch', 'graduationYear', 'experience', 'githubUsername'];
  const errors = {};
  required.forEach((key) => { if (!body[key]?.toString().trim()) errors[key] = `${key} is required.`; });
  if (body.email && !email.test(body.email.trim())) errors.email = 'Provide a valid email address.';
  if (body.password && !password.test(body.password)) errors.password = 'Password needs 8+ characters, uppercase, lowercase, number, and special character.';
  if (body.password !== body.confirmPassword) errors.confirmPassword = 'Passwords do not match.';
  if (body.experience && !['Beginner', 'Intermediate', 'Advanced'].includes(body.experience)) errors.experience = 'Invalid experience level.';
  const year = Number(body.graduationYear);
  if (body.graduationYear && (!Number.isInteger(year) || year < 1950 || year > 2100)) errors.graduationYear = 'Provide a valid graduation year.';
  ['linkedinUrl', 'googleScholarUrl'].forEach((key) => { if (body[key] && !url.test(body[key])) errors[key] = 'URL must begin with https://.'; });
  if (Object.keys(errors).length) throw new AppError('Validation failed.', 400, errors);
  return { ...body, email: body.email.trim().toLowerCase(), graduationYear: year, skills: normaliseList(body.skills || [], 'skills'), interests: normaliseList(body.interests || [], 'interests') };
};

export const validateProfileUpdate = (body) => {
  const allowed = ['name', 'college', 'branch', 'graduationYear', 'skills', 'skillDetails', 'matchingPreferences', 'interests', 'experience', 'githubUsername', 'linkedinUrl', 'googleScholarUrl', 'profilePicture'];
  const update = Object.fromEntries(Object.entries(body).filter(([key]) => allowed.includes(key)));
  if (!Object.keys(update).length) throw new AppError('No permitted fields supplied.', 400);
  if (update.skills) update.skills = normaliseList(update.skills, 'skills');
  if (update.interests) update.interests = normaliseList(update.interests, 'interests');
  if (update.skillDetails !== undefined) {
    if (!Array.isArray(update.skillDetails)) throw new AppError('skillDetails must be an array.', 400);
    update.skillDetails = update.skillDetails.slice(0, 50).map(item => ({ name: String(item?.name || '').trim(), level: item?.level || 'Beginner', verified: Boolean(item?.verified), evidenceConfidence: Number(item?.evidenceConfidence ?? 0.35) })).filter(item => item.name && ['Beginner', 'Intermediate', 'Advanced', 'Expert'].includes(item.level) && item.evidenceConfidence >= 0 && item.evidenceConfidence <= 1);
  }
  if (update.matchingPreferences !== undefined) {
    const preference = update.matchingPreferences || {};
    if (!['Unavailable', 'Limited', 'Part-time', 'Available'].includes(preference.availability || 'Unavailable')) throw new AppError('Invalid availability.', 400);
    update.matchingPreferences = { discoverable: Boolean(preference.discoverable), availability: preference.availability || 'Unavailable', preferredRoles: normaliseList(preference.preferredRoles || [], 'preferredRoles'), preferredTechnologies: normaliseList(preference.preferredTechnologies || [], 'preferredTechnologies'), portfolioUrl: String(preference.portfolioUrl || '').trim() };
  }
  if (update.graduationYear) update.graduationYear = Number(update.graduationYear);
  if (update.experience && !['Beginner', 'Intermediate', 'Advanced'].includes(update.experience)) throw new AppError('Invalid experience level.', 400);
  ['linkedinUrl', 'googleScholarUrl', 'profilePicture'].forEach((key) => { if (update[key] && !url.test(update[key])) throw new AppError(`${key} must begin with https://.`, 400); });
  return update;
};

const problemStatementFields = {
  projectTitle: { label: 'Project title', max: 150, required: true },
  projectDescription: { label: 'Project description', max: 2000, required: true },
  domain: { label: 'Domain / industry', max: 100, required: true },
  targetUsers: { label: 'Target users', max: 500, required: true },
  existingProblem: { label: 'Existing problem', max: 2500, required: true },
  currentSolution: { label: 'Current solution', max: 2000, required: false },
  proposedSolution: { label: 'Proposed solution', max: 2500, required: true },
  projectObjective: { label: 'Project objective', max: 1500, required: true },
  additionalRequirements: { label: 'Additional requirements', max: 1500, required: false },
};

export const validateProblemStatementRequest = (body = {}) => {
  const errors = {};
  const values = {};
  for (const [key, rules] of Object.entries(problemStatementFields)) {
    const value = typeof body[key] === 'string' ? body[key].trim() : '';
    if (rules.required && !value) errors[key] = `${rules.label} is required.`;
    else if (value.length > rules.max) errors[key] = `${rules.label} must be no more than ${rules.max.toLocaleString()} characters.`;
    values[key] = value;
  }
  if (body.projectIdeaId !== undefined && body.projectIdeaId !== null && typeof body.projectIdeaId !== 'string') errors.projectIdeaId = 'Project idea ID is invalid.';
  if (Object.keys(errors).length) throw new AppError('Validation failed.', 400, errors);
  return { ...values, projectIdeaId: body.projectIdeaId?.trim() || null };
};
