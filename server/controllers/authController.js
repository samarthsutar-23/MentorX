import { createUser, findUserForLogin } from '../services/authService.js';
import { generateToken, setAuthCookie } from '../utils/generateToken.js';
import { validateProfileUpdate, validateRegistration } from '../utils/validation.js';
const sendAuthResponse = (res, code, user, message) => { setAuthCookie(res, generateToken(user._id)); res.status(code).json({ success: true, message, user: user.toSafeObject() }); };
export const register = async (req, res, next) => { try { sendAuthResponse(res, 201, await createUser(validateRegistration(req.body)), 'Registration successful.'); } catch (error) { next(error); } };
export const login = async (req, res, next) => { try { const { email, password } = req.body; if (!email || !password) return res.status(400).json({ success: false, message: 'Email and password are required.' }); sendAuthResponse(res, 200, await findUserForLogin(email, password), 'Login successful.'); } catch (error) { next(error); } };
export const getProfile = (req, res) => res.status(200).json({ success: true, user: req.user.toSafeObject() });
export const updateProfile = async (req, res, next) => { try { Object.assign(req.user, validateProfileUpdate(req.body)); await req.user.save(); res.status(200).json({ success: true, message: 'Profile updated successfully.', user: req.user.toSafeObject() }); } catch (error) { next(error); } };
export const logout = (req, res) => { res.clearCookie('token', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax' }); res.status(200).json({ success: true, message: 'Logged out successfully.' }); };
