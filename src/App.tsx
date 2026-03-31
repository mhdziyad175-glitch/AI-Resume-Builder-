import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Trash2, 
  Download, 
  Sparkles, 
  Layout, 
  Settings as SettingsIcon, 
  LogOut, 
  FileText, 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  Globe, 
  Briefcase, 
  GraduationCap, 
  Code, 
  ChevronRight, 
  Moon, 
  Sun,
  Search,
  Menu,
  X,
  Save,
  Loader2,
  ArrowLeft
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { useReactToPrint } from 'react-to-print';
import { auth, signInWithGoogle, logout, db } from './firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  serverTimestamp 
} from 'firebase/firestore';
import { cn } from './lib/utils';
import { ResumeData, UserProfile } from './types';
import { RESUME_TEMPLATES, INITIAL_RESUME_DATA } from './constants';
import { improveSummary, improveExperience } from './services/geminiService';

// --- UI Components ---

const GlassCard = ({ children, className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div 
    className={cn(
      "bg-white/60 dark:bg-slate-900/40 backdrop-blur-xl border border-white/20 dark:border-slate-700/30 rounded-2xl shadow-xl",
      className
    )} 
    {...props}
  >
    {children}
  </div>
);

const Button = ({ 
  children, 
  className, 
  variant = 'primary', 
  size = 'md',
  isLoading,
  ...props 
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { 
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline',
  size?: 'sm' | 'md' | 'lg',
  isLoading?: boolean
}) => {
  const variants = {
    primary: "bg-orange-500 hover:bg-orange-600 text-white shadow-lg shadow-orange-500/20",
    secondary: "bg-teal-500 hover:bg-teal-600 text-white shadow-lg shadow-teal-500/20",
    ghost: "bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300",
    danger: "bg-red-500 hover:bg-red-600 text-white shadow-lg shadow-red-500/20",
    outline: "bg-transparent border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
  };
  
  const sizes = {
    sm: "px-3 py-1.5 text-sm",
    md: "px-5 py-2.5",
    lg: "px-8 py-3.5 text-lg"
  };

  return (
    <button 
      className={cn(
        "inline-flex items-center justify-center rounded-xl font-medium transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none",
        variants[variant],
        sizes[size],
        className
      )}
      disabled={isLoading}
      {...props}
    >
      {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
      {children}
    </button>
  );
};

const Input = ({ label, icon: Icon, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string, icon?: any }) => (
  <div className="space-y-1.5">
    {label && <label className="text-sm font-medium text-slate-500 dark:text-slate-400 ml-1">{label}</label>}
    <div className="relative group">
      {Icon && <Icon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-slate-400 group-focus-within:text-orange-500 transition-colors" />}
      <input 
        className={cn(
          "w-full bg-white/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 transition-all focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500",
          Icon ? "pl-11 pr-4" : "px-4",
          className
        )}
        {...props}
      />
    </div>
  </div>
);

const TextArea = ({ label, className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) => (
  <div className="space-y-1.5">
    {label && <label className="text-sm font-medium text-slate-500 dark:text-slate-400 ml-1">{label}</label>}
    <textarea 
      className={cn(
        "w-full bg-white/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 transition-all focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 min-h-[120px] resize-none",
        className
      )}
      {...props}
    />
  </div>
);

// --- Main App Component ---

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [currentPage, setCurrentPage] = useState<'auth' | 'dashboard' | 'builder' | 'templates' | 'settings'>('auth');
  const [resumes, setResumes] = useState<ResumeData[]>([]);
  const [currentResume, setCurrentResume] = useState<ResumeData | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const resumeRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: resumeRef,
    documentTitle: currentResume?.title || 'Resume',
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setIsAuthReady(true);
      if (user) {
        setCurrentPage('dashboard');
      } else {
        setCurrentPage('auth');
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'resumes'), where('userId', '==', user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ResumeData));
      setResumes(data);
    });
    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const handleCreateNew = async () => {
    if (!user) return;
    try {
      const newResume = {
        ...INITIAL_RESUME_DATA,
        userId: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const docRef = await addDoc(collection(db, 'resumes'), newResume);
      setCurrentResume({ ...newResume, id: docRef.id });
      setCurrentPage('builder');
      toast.success('New resume created!');
    } catch (error) {
      toast.error('Failed to create resume');
    }
  };

  const handleSave = async () => {
    if (!currentResume?.id) return;
    setIsSaving(true);
    try {
      const { id, ...data } = currentResume;
      await updateDoc(doc(db, 'resumes', id), {
        ...data,
        updatedAt: new Date().toISOString(),
      });
      toast.success('Resume saved successfully');
    } catch (error) {
      toast.error('Failed to save resume');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this resume?')) return;
    try {
      await deleteDoc(doc(db, 'resumes', id));
      toast.success('Resume deleted');
    } catch (error) {
      toast.error('Failed to delete resume');
    }
  };

  const handleAISuggestSummary = async () => {
    if (!currentResume) return;
    setIsGeneratingAI(true);
    try {
      const context = `Name: ${currentResume.personalInfo.fullName}, Skills: ${currentResume.skills.join(', ')}`;
      const suggestion = await improveSummary(currentResume.summary || context);
      setCurrentResume({ ...currentResume, summary: suggestion });
      toast.success('AI suggestion applied!');
    } catch (error) {
      toast.error('AI generation failed');
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const handleLogin = async () => {
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    try {
      await signInWithGoogle();
    } catch (error: any) {
      if (error.code === 'auth/cancelled-popup-request') {
        return;
      }
      if (error.code === 'auth/popup-closed-by-user') {
        toast.error('Login window closed. Please try again.');
        return;
      }
      if (error.code === 'auth/popup-blocked') {
        toast.error('Popup blocked! Please allow popups for this site to sign in.', { duration: 10000 });
        return;
      }
      if (error.code === 'auth/unauthorized-domain') {
        toast.error('Domain not authorized. Please wait 1-2 minutes for Firebase to authorize this preview URL.', { duration: 10000 });
        return;
      }
      console.error('Detailed Login Error:', error);
      toast.error(`Failed to sign in: ${error.message || 'Unknown error'}`, { duration: 10000 });
    } finally {
      setIsLoggingIn(false);
    }
  };

  // --- Page Renderers ---

  const renderAuth = () => (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 relative overflow-hidden">
      {/* Background Gradients */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-orange-500/10 blur-[120px] rounded-full" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-teal-500/10 blur-[120px] rounded-full" />
      
      <div className="w-full max-w-5xl grid lg:grid-cols-2 gap-12 items-center relative z-10">
        <motion.div 
          initial={{ opacity: 0, x: -50 }}
          animate={{ opacity: 1, x: 0 }}
          className="hidden lg:block space-y-6"
        >
          <div className="inline-flex items-center px-4 py-2 bg-orange-500/10 text-orange-600 rounded-full text-sm font-semibold">
            <Sparkles className="w-4 h-4 mr-2" />
            AI-Powered Career Growth
          </div>
          <h1 className="text-6xl font-bold text-slate-900 dark:text-white leading-tight">
            Build Your <span className="text-orange-500">Dream Career</span> with AI.
          </h1>
          <p className="text-lg text-slate-500 dark:text-slate-400 max-w-md">
            Create professional, ATS-friendly resumes in minutes with our intelligent builder.
          </p>
          <div className="flex gap-4">
            <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
              <div className="text-2xl font-bold text-orange-500">10k+</div>
              <div className="text-sm text-slate-500">Resumes Created</div>
            </div>
            <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
              <div className="text-2xl font-bold text-teal-500">95%</div>
              <div className="text-sm text-slate-500">Success Rate</div>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <GlassCard className="p-8 lg:p-12 space-y-8">
            <div className="text-center space-y-2">
              <h2 className="text-3xl font-bold text-slate-900 dark:text-white">Welcome Back</h2>
              <p className="text-slate-500 dark:text-slate-400">Sign in to continue your journey</p>
            </div>
            
            <div className="space-y-4">
              <Button 
                variant="outline" 
                className="w-full py-4 text-lg bg-white dark:bg-slate-900"
                onClick={handleLogin}
                isLoading={isLoggingIn}
              >
                <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-6 h-6 mr-3" alt="Google" />
                Continue with Google
              </Button>
            </div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200 dark:border-slate-800"></div></div>
              <div className="relative flex justify-center text-xs uppercase"><span className="bg-white dark:bg-slate-900 px-2 text-slate-500">Secure Authentication</span></div>
            </div>

            <p className="text-center text-sm text-slate-500">
              By continuing, you agree to our <a href="#" className="text-orange-500 hover:underline">Terms of Service</a> and <a href="#" className="text-orange-500 hover:underline">Privacy Policy</a>.
            </p>

            <div className="pt-4 flex justify-center">
              <button 
                onClick={() => toast.info(`Debug: ${window.location.origin} | ${auth.config.authDomain}`, { duration: 10000 })}
                className="text-[10px] text-slate-400 hover:text-slate-600 transition-colors"
              >
                Show Debug Info
              </button>
            </div>
          </GlassCard>
        </motion.div>
      </div>
    </div>
  );

  const renderDashboard = () => (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Sidebar */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-transform lg:translate-x-0",
        isSidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="p-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center text-white font-bold">R</div>
            <span className="text-xl font-bold dark:text-white">ResumeAI</span>
          </div>
          <button onClick={() => setIsSidebarOpen(false)} className="lg:hidden"><X /></button>
        </div>
        
        <nav className="p-4 space-y-2">
          <Button variant={currentPage === 'dashboard' ? 'primary' : 'ghost'} className="w-full justify-start" onClick={() => setCurrentPage('dashboard')}>
            <Layout className="w-5 h-5 mr-3" /> Dashboard
          </Button>
          <Button variant={currentPage === 'templates' ? 'primary' : 'ghost'} className="w-full justify-start" onClick={() => setCurrentPage('templates')}>
            <FileText className="w-5 h-5 mr-3" /> Templates
          </Button>
          <Button variant={currentPage === 'settings' ? 'primary' : 'ghost'} className="w-full justify-start" onClick={() => setCurrentPage('settings')}>
            <SettingsIcon className="w-5 h-5 mr-3" /> Settings
          </Button>
        </nav>

        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 p-2 mb-4">
            <img src={user?.photoURL || ''} className="w-10 h-10 rounded-full" alt="User" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold truncate dark:text-white">{user?.displayName}</div>
              <div className="text-xs text-slate-500 truncate">{user?.email}</div>
            </div>
          </div>
          <Button variant="ghost" className="w-full justify-start text-red-500 hover:text-red-600" onClick={logout}>
            <LogOut className="w-5 h-5 mr-3" /> Logout
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 lg:ml-64 p-8">
        <header className="flex items-center justify-between mb-12">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Welcome back, {user?.displayName?.split(' ')[0]}!</h1>
            <p className="text-slate-500 dark:text-slate-400">Manage your resumes and track your applications.</p>
          </div>
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={() => setIsDarkMode(!isDarkMode)}>
              {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </Button>
            <Button onClick={handleCreateNew}>
              <Plus className="w-5 h-5 mr-2" /> Create New
            </Button>
          </div>
        </header>

        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
          {resumes.map((resume) => (
            <motion.div 
              key={resume.id}
              whileHover={{ y: -5 }}
              className="group"
            >
              <GlassCard className="p-6 space-y-4 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Button variant="ghost" size="sm" className="text-red-500" onClick={(e) => { e.stopPropagation(); handleDelete(resume.id!); }}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
                <div className="w-full aspect-[3/4] bg-slate-100 dark:bg-slate-800 rounded-xl mb-4 flex items-center justify-center text-slate-400">
                  <FileText className="w-12 h-12" />
                </div>
                <div>
                  <h3 className="font-bold text-lg dark:text-white">{resume.title}</h3>
                  <p className="text-sm text-slate-500">Updated {new Date(resume.updatedAt).toLocaleDateString()}</p>
                </div>
                <Button variant="outline" className="w-full" onClick={() => { setCurrentResume(resume); setCurrentPage('builder'); }}>
                  Edit Resume <ChevronRight className="w-4 h-4 ml-2" />
                </Button>
              </GlassCard>
            </motion.div>
          ))}
          
          <button 
            onClick={handleCreateNew}
            className="border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col items-center justify-center gap-4 text-slate-400 hover:border-orange-500 hover:text-orange-500 transition-all group"
          >
            <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-900 flex items-center justify-center group-hover:bg-orange-500 group-hover:text-white transition-all">
              <Plus className="w-6 h-6" />
            </div>
            <span className="font-medium">Create New Resume</span>
          </button>
        </div>
      </main>
    </div>
  );

  const renderBuilder = () => {
    if (!currentResume) return null;

    return (
      <div className="flex flex-col h-screen bg-slate-50 dark:bg-slate-950">
        {/* Builder Header */}
        <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-50">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={() => setCurrentPage('dashboard')}>
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
            <input 
              value={currentResume.title}
              onChange={(e) => setCurrentResume({ ...currentResume, title: e.target.value })}
              className="bg-transparent font-bold text-lg focus:outline-none dark:text-white"
            />
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={handleSave} isLoading={isSaving}>
              <Save className="w-4 h-4 mr-2" /> Save
            </Button>
            <Button size="sm" onClick={handlePrint}>
              <Download className="w-4 h-4 mr-2" /> Download PDF
            </Button>
          </div>
        </header>

        <div className="flex-1 flex overflow-hidden">
          {/* Editor Panel */}
          <div className="w-full lg:w-1/2 overflow-y-auto p-8 space-y-8 custom-scrollbar">
            {/* Personal Info */}
            <GlassCard className="p-6 space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold flex items-center gap-2 dark:text-white">
                  <User className="w-5 h-5 text-orange-500" /> Personal Info
                </h3>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <Input 
                  label="Full Name" 
                  value={currentResume.personalInfo.fullName}
                  onChange={(e) => setCurrentResume({ ...currentResume, personalInfo: { ...currentResume.personalInfo, fullName: e.target.value } })}
                />
                <Input 
                  label="Email" 
                  icon={Mail}
                  value={currentResume.personalInfo.email}
                  onChange={(e) => setCurrentResume({ ...currentResume, personalInfo: { ...currentResume.personalInfo, email: e.target.value } })}
                />
                <Input 
                  label="Phone" 
                  icon={Phone}
                  value={currentResume.personalInfo.phone}
                  onChange={(e) => setCurrentResume({ ...currentResume, personalInfo: { ...currentResume.personalInfo, phone: e.target.value } })}
                />
                <Input 
                  label="Location" 
                  icon={MapPin}
                  value={currentResume.personalInfo.location}
                  onChange={(e) => setCurrentResume({ ...currentResume, personalInfo: { ...currentResume.personalInfo, location: e.target.value } })}
                />
                <Input 
                  label="Website" 
                  icon={Globe}
                  className="md:col-span-2"
                  value={currentResume.personalInfo.website}
                  onChange={(e) => setCurrentResume({ ...currentResume, personalInfo: { ...currentResume.personalInfo, website: e.target.value } })}
                />
              </div>
            </GlassCard>

            {/* Summary */}
            <GlassCard className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold flex items-center gap-2 dark:text-white">
                  <FileText className="w-5 h-5 text-orange-500" /> Professional Summary
                </h3>
                <Button variant="ghost" size="sm" className="text-orange-500" onClick={handleAISuggestSummary} isLoading={isGeneratingAI}>
                  <Sparkles className="w-4 h-4 mr-2" /> AI Suggest
                </Button>
              </div>
              <TextArea 
                placeholder="Write a brief summary of your professional background..."
                value={currentResume.summary}
                onChange={(e) => setCurrentResume({ ...currentResume, summary: e.target.value })}
              />
            </GlassCard>

            {/* Experience */}
            <GlassCard className="p-6 space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold flex items-center gap-2 dark:text-white">
                  <Briefcase className="w-5 h-5 text-orange-500" /> Work Experience
                </h3>
                <Button variant="ghost" size="sm" onClick={() => {
                  const newExp = { id: Date.now().toString(), company: '', position: '', startDate: '', endDate: '', description: '' };
                  setCurrentResume({ ...currentResume, experience: [...currentResume.experience, newExp] });
                }}>
                  <Plus className="w-4 h-4 mr-2" /> Add
                </Button>
              </div>
              <div className="space-y-6">
                {currentResume.experience.map((exp, idx) => (
                  <div key={exp.id} className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl relative group/item">
                    <button 
                      className="absolute top-2 right-2 p-1 text-slate-400 hover:text-red-500 opacity-0 group-hover/item:opacity-100 transition-opacity"
                      onClick={() => {
                        const newExp = currentResume.experience.filter((_, i) => i !== idx);
                        setCurrentResume({ ...currentResume, experience: newExp });
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <div className="grid md:grid-cols-2 gap-4">
                      <Input label="Company" value={exp.company} onChange={(e) => {
                        const newExp = [...currentResume.experience];
                        newExp[idx].company = e.target.value;
                        setCurrentResume({ ...currentResume, experience: newExp });
                      }} />
                      <Input label="Position" value={exp.position} onChange={(e) => {
                        const newExp = [...currentResume.experience];
                        newExp[idx].position = e.target.value;
                        setCurrentResume({ ...currentResume, experience: newExp });
                      }} />
                      <Input label="Start Date" type="month" value={exp.startDate} onChange={(e) => {
                        const newExp = [...currentResume.experience];
                        newExp[idx].startDate = e.target.value;
                        setCurrentResume({ ...currentResume, experience: newExp });
                      }} />
                      <Input label="End Date" type="month" value={exp.endDate} onChange={(e) => {
                        const newExp = [...currentResume.experience];
                        newExp[idx].endDate = e.target.value;
                        setCurrentResume({ ...currentResume, experience: newExp });
                      }} />
                      <TextArea label="Description" className="md:col-span-2" value={exp.description} onChange={(e) => {
                        const newExp = [...currentResume.experience];
                        newExp[idx].description = e.target.value;
                        setCurrentResume({ ...currentResume, experience: newExp });
                      }} />
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>

            {/* Skills */}
            <GlassCard className="p-6 space-y-4">
              <h3 className="text-xl font-bold flex items-center gap-2 dark:text-white">
                <Code className="w-5 h-5 text-orange-500" /> Skills
              </h3>
              <div className="flex flex-wrap gap-2">
                {currentResume.skills.map((skill, idx) => (
                  <span key={idx} className="px-3 py-1 bg-orange-500/10 text-orange-600 rounded-full text-sm font-medium flex items-center gap-2">
                    {skill}
                    <button onClick={() => {
                      const newSkills = currentResume.skills.filter((_, i) => i !== idx);
                      setCurrentResume({ ...currentResume, skills: newSkills });
                    }}><X className="w-3 h-3" /></button>
                  </span>
                ))}
                <input 
                  placeholder="Add skill..."
                  className="bg-transparent border-none focus:outline-none text-sm dark:text-white"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const val = (e.target as HTMLInputElement).value.trim();
                      if (val) {
                        setCurrentResume({ ...currentResume, skills: [...currentResume.skills, val] });
                        (e.target as HTMLInputElement).value = '';
                      }
                    }
                  }}
                />
              </div>
            </GlassCard>
          </div>

          {/* Preview Panel */}
          <div className="hidden lg:block w-1/2 bg-slate-200 dark:bg-slate-900 p-12 overflow-y-auto custom-scrollbar">
            <div className="max-w-[800px] mx-auto">
              <div 
                ref={resumeRef}
                className="bg-white text-slate-900 shadow-2xl min-h-[1122px] p-12 space-y-8 print:shadow-none"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {/* Header */}
                <div className="text-center space-y-4 border-b pb-8">
                  <h1 className="text-4xl font-bold tracking-tight uppercase">{currentResume.personalInfo.fullName || 'Your Name'}</h1>
                  <div className="flex flex-wrap justify-center gap-4 text-sm text-slate-500">
                    {currentResume.personalInfo.email && <span className="flex items-center gap-1"><Mail className="w-3.5 h-3.5" /> {currentResume.personalInfo.email}</span>}
                    {currentResume.personalInfo.phone && <span className="flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {currentResume.personalInfo.phone}</span>}
                    {currentResume.personalInfo.location && <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {currentResume.personalInfo.location}</span>}
                    {currentResume.personalInfo.website && <span className="flex items-center gap-1"><Globe className="w-3.5 h-3.5" /> {currentResume.personalInfo.website}</span>}
                  </div>
                </div>

                {/* Summary */}
                {currentResume.summary && (
                  <div className="space-y-2">
                    <h2 className="text-lg font-bold uppercase tracking-wider text-orange-500 border-b border-orange-100 pb-1">Professional Summary</h2>
                    <p className="text-sm leading-relaxed text-slate-700">{currentResume.summary}</p>
                  </div>
                )}

                {/* Experience */}
                {currentResume.experience.length > 0 && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-bold uppercase tracking-wider text-orange-500 border-b border-orange-100 pb-1">Work Experience</h2>
                    <div className="space-y-6">
                      {currentResume.experience.map((exp) => (
                        <div key={exp.id} className="space-y-2">
                          <div className="flex justify-between items-start">
                            <div>
                              <h3 className="font-bold text-base">{exp.position}</h3>
                              <p className="text-sm text-slate-600 italic">{exp.company}</p>
                            </div>
                            <span className="text-xs font-medium text-slate-400 uppercase">{exp.startDate} — {exp.endDate || 'Present'}</span>
                          </div>
                          <p className="text-sm text-slate-700 whitespace-pre-line">{exp.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Skills */}
                {currentResume.skills.length > 0 && (
                  <div className="space-y-2">
                    <h2 className="text-lg font-bold uppercase tracking-wider text-orange-500 border-b border-orange-100 pb-1">Skills</h2>
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                      {currentResume.skills.map((skill, i) => (
                        <span key={i} className="text-sm text-slate-700">• {skill}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="w-12 h-12 text-orange-500 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <Toaster position="top-center" richColors />
      <AnimatePresence mode="wait">
        {currentPage === 'auth' && (
          <motion.div key="auth" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {renderAuth()}
          </motion.div>
        )}
        {currentPage === 'dashboard' && (
          <motion.div key="dashboard" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {renderDashboard()}
          </motion.div>
        )}
        {currentPage === 'builder' && (
          <motion.div key="builder" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {renderBuilder()}
          </motion.div>
        )}
      </AnimatePresence>
      
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(0,0,0,0.1);
          border-radius: 10px;
        }
        .dark .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,0.1);
        }
      `}</style>
    </>
  );
}
