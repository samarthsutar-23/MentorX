const normalizeAlias = (value) => String(value ?? '')
  .normalize('NFKC')
  .trim()
  .toLowerCase()
  // Preserve language-significant suffixes so C, C++, and C# remain distinct.
  .replace(/\bc\s*\+\s*\+/g, 'c plus plus')
  .replace(/\bc\s*#/g, 'c sharp')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim()
  .replace(/\s+/g, ' ');

const entries = [
  { id: 'angular', name: 'Angular', aliases: ['Angular.js', 'AngularJS'] },
  { id: 'c', name: 'C', aliases: [] },
  { id: 'cpp', name: 'C++', aliases: ['C plus plus', 'CPP'] },
  { id: 'csharp', name: 'C#', aliases: ['C sharp', 'C-sharp'] },
  { id: 'express', name: 'Express', aliases: ['Express.js', 'ExpressJS'] },
  { id: 'go', name: 'Go', aliases: ['Golang'] },
  { id: 'java', name: 'Java', aliases: [] },
  { id: 'javascript', name: 'JavaScript', aliases: ['JS', 'ECMAScript'] },
  { id: 'machine-learning', name: 'Machine Learning', aliases: ['ML'] },
  { id: 'mongodb', name: 'MongoDB', aliases: ['Mongo DB', 'Mongo'] },
  { id: 'mysql', name: 'MySQL', aliases: ['My SQL'] },
  { id: 'nestjs', name: 'NestJS', aliases: ['Nest.js', 'Nest JS'] },
  { id: 'nodejs', name: 'Node.js', aliases: ['NodeJS', 'Node JS'] },
  { id: 'postgresql', name: 'PostgreSQL', aliases: ['Postgres', 'Postgre SQL'] },
  { id: 'python', name: 'Python', aliases: [] },
  { id: 'pytorch', name: 'PyTorch', aliases: ['Py Torch'] },
  { id: 'react', name: 'React', aliases: ['React.js', 'ReactJS'] },
  { id: 'rust', name: 'Rust', aliases: [] },
  { id: 'scikit-learn', name: 'scikit-learn', aliases: ['Scikit Learn', 'sklearn'] },
  { id: 'sql', name: 'SQL', aliases: ['Structured Query Language'] },
  { id: 'tensorflow', name: 'TensorFlow', aliases: ['Tensor Flow'] },
  { id: 'typescript', name: 'TypeScript', aliases: ['TS'] },
  { id: 'vue', name: 'Vue', aliases: ['Vue.js', 'VueJS'] },
].map((entry) => Object.freeze({ ...entry, aliases: Object.freeze([...entry.aliases]) }));

const registry = Object.freeze(entries);
const byId = new Map(registry.map((skill) => [skill.id, skill]));
const byAlias = new Map();

for (const skill of registry) {
  for (const value of [skill.id, skill.name, ...skill.aliases]) {
    const key = normalizeAlias(value);
    const existing = byAlias.get(key);
    if (existing && existing.id !== skill.id) {
      throw new Error(`Canonical skill alias collision for "${value}".`);
    }
    byAlias.set(key, skill);
  }
}

/** Return the canonical skill record, or null when the input is not registered. */
export const resolveCanonicalSkill = (value) => {
  const key = normalizeAlias(value);
  return key ? byAlias.get(key) ?? null : null;
};

/** Resolve only stable registry IDs; display names and aliases are not IDs. */
export const getCanonicalSkillById = (id) => byId.get(String(id ?? '').trim()) ?? null;

export const listCanonicalSkills = () => registry;

export { normalizeAlias as normalizeSkillAlias };
