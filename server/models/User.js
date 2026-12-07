import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  password: { type: String, required: true, minlength: 8, select: false },
  college: { type: String, required: true, trim: true, maxlength: 150 }, branch: { type: String, required: true, trim: true, maxlength: 100 },
  graduationYear: { type: Number, required: true, min: 1950, max: 2100 }, skills: { type: [String], default: [] },
  // Legacy `skills` remains the profile source. Details are optional, so existing
  // accounts can participate without being treated as unqualified.
  skillDetails: [{ name: { type: String, trim: true, maxlength: 80 }, level: { type: String, enum: ['Beginner', 'Intermediate', 'Advanced', 'Expert'], default: 'Beginner' }, verified: { type: Boolean, default: false }, evidenceConfidence: { type: Number, min: 0, max: 1, default: 0.35 } }],
  matchingPreferences: { discoverable: { type: Boolean, default: false }, availability: { type: String, enum: ['Unavailable', 'Limited', 'Part-time', 'Available'], default: 'Unavailable' }, preferredRoles: { type: [String], default: [] }, preferredTechnologies: { type: [String], default: [] }, portfolioUrl: { type: String, trim: true, default: '' } },
  interests: { type: [String], default: [] },
  experience: { type: String, required: true, enum: ['Beginner', 'Intermediate', 'Advanced'] }, githubUsername: { type: String, required: true, trim: true, maxlength: 39 },
  linkedinUrl: { type: String, trim: true, default: '' }, googleScholarUrl: { type: String, trim: true, default: '' }, profilePicture: { type: String, trim: true, default: '' },
  trustScore: { type: Number, default: 0, min: 0 }, role: { type: String, enum: ['user', 'admin'], default: 'user' }, isVerified: { type: Boolean, default: false }
}, { timestamps: true, versionKey: false });
userSchema.pre('save', async function hashPassword(next) { if (!this.isModified('password')) return next(); this.password = await bcrypt.hash(this.password, 12); next(); });
userSchema.methods.comparePassword = function (candidate) { return bcrypt.compare(candidate, this.password); };
userSchema.methods.toSafeObject = function () { const user = this.toObject(); delete user.password; return user; };
export default mongoose.model('User', userSchema);
