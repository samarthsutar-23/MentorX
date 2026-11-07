import User from '../models/User.js';
import AppError from '../utils/AppError.js';
export const createUser = async (payload) => { if (await User.exists({ email: payload.email })) throw new AppError('An account with this email already exists.', 409); const { confirmPassword, ...data } = payload; return User.create(data); };
export const findUserForLogin = async (email, password) => { const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password'); if (!user || !(await user.comparePassword(password))) throw new AppError('Invalid email or password.', 401); return user; };
