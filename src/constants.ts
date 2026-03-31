export const RESUME_TEMPLATES = [
  {
    id: 'modern',
    name: 'Modern Professional',
    description: 'Clean, minimalist, and highly readable.',
    preview: 'https://picsum.photos/seed/modern/300/400',
  },
  {
    id: 'creative',
    name: 'Creative Flair',
    description: 'Bold accents and a unique layout.',
    preview: 'https://picsum.photos/seed/creative/300/400',
  },
  {
    id: 'minimal',
    name: 'Minimalist',
    description: 'Simple and elegant for a focused look.',
    preview: 'https://picsum.photos/seed/minimal/300/400',
  }
];

export const INITIAL_RESUME_DATA = {
  title: 'My New Resume',
  templateId: 'modern',
  personalInfo: {
    fullName: '',
    email: '',
    phone: '',
    location: '',
    website: '',
  },
  summary: '',
  education: [],
  experience: [],
  skills: [],
  projects: [],
  updatedAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
};
