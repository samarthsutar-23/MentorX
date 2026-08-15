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
  const allowed = ['name', 'college', 'branch', 'graduationYear', 'skills', 'interests', 'experience', 'githubUsername', 'linkedinUrl', 'googleScholarUrl', 'profilePicture'];
  const update = Object.fromEntries(Object.entries(body).filter(([key]) => allowed.includes(key)));
  if (!Object.keys(update).length) throw new AppError('No permitted fields supplied.', 400);
  if (update.skills) update.skills = normaliseList(update.skills, 'skills');
  if (update.interests) update.interests = normaliseList(update.interests, 'interests');
  if (update.graduationYear) update.graduationYear = Number(update.graduationYear);
  if (update.experience && !['Beginner', 'Intermediate', 'Advanced'].includes(update.experience)) throw new AppError('Invalid experience level.', 400);
  ['linkedinUrl', 'googleScholarUrl', 'profilePicture'].forEach((key) => { if (update[key] && !url.test(update[key])) throw new AppError(`${key} must begin with https://.`, 400); });
  return update;
};
