import React, { useState } from 'react';
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowLeft,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { AppUser, AuthResult, logInUser, signUpUser, logOutUser } from '../lib/auth';

type AuthMode = 'signin' | 'signup' | 'admin';

interface AuthPageProps {
  websiteLogoUrl?: string;
  websiteName: string;
  adminUsername: string;
  adminPassword: string;
  currentUser: AppUser | null;
  onUserLogin: (user: AppUser) => void;
  onUserLogout: () => void;
  onAdminLoginSuccess: () => void;
  onBackToStore: () => void;
}

const formatTs = (ts: number) => (ts ? new Date(ts).toLocaleString() : '—');

export function AuthPage({
  websiteLogoUrl,
  websiteName,
  adminUsername,
  adminPassword,
  currentUser,
  onUserLogin,
  onUserLogout,
  onAdminLoginSuccess,
  onBackToStore,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [adminUserInput, setAdminUserInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setNotice('');
    setPasswordInput('');
    setShowPassword(false);
  };

  const handleUserSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const result: AuthResult =
        mode === 'signup'
          ? await signUpUser(nameInput, emailInput, passwordInput)
          : await logInUser(emailInput, passwordInput);
      if ('error' in result) {
        setError(result.error);
        return;
      }
      onUserLogin(result.user);
      setNotice(mode === 'signup' ? 'Account created successfully!' : `Welcome back, ${result.user.name || result.user.email}!`);
      setPasswordInput('');
    } catch {
      setError('Something went wrong. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError('');
    setNotice('');
    setLoading(true);
    // Small delay keeps the button state visible on fast devices.
    await new Promise((r) => setTimeout(r, 350));
    setLoading(false);
    if (adminUserInput.trim() === adminUsername && adminPassInput === adminPassword) {
      onAdminLoginSuccess();
    } else {
      setError('Invalid administrator credentials.');
    }
  };

  const handleSignOut = () => {
    logOutUser();
    onUserLogout();
    setNotice('');
    setError('');
    setMode('signin');
  };

  const showAccountPanel = mode !== 'admin' && currentUser !== null;

  const tabs: Array<{ id: AuthMode; label: string; icon: typeof Mail }> = [
    { id: 'signin', label: 'Sign In', icon: Lock },
    { id: 'signup', label: 'Create Account', icon: User },
    { id: 'admin', label: 'Admin', icon: ShieldCheck },
  ];

  const inputClass =
    'w-full pl-11 pr-4 py-3.5 rounded-2xl bg-white/5 border border-white/10 text-sm text-white placeholder:text-slate-500 font-medium outline-none transition-all focus:border-emerald-500/60 focus:bg-white/8 focus:shadow-[0_0_0_4px_rgba(255,149,0,0.12)]';

  return (
    <div className="relative min-h-[calc(100dvh-64px)] sm:min-h-[calc(100dvh-80px)] flex items-center justify-center px-4 py-12 overflow-hidden">
      {/* Ambient background orbs */}
      <div className="pointer-events-none absolute -top-32 -left-24 w-[420px] h-[420px] rounded-full bg-emerald-500/15 blur-[110px] animate-floatOrb" />
      <div className="pointer-events-none absolute -bottom-40 -right-28 w-[460px] h-[460px] rounded-full bg-amber-500/10 blur-[120px] animate-floatOrb" style={{ animationDelay: '2.5s' }} />
      <div className="pointer-events-none absolute top-1/3 left-1/2 w-[300px] h-[300px] rounded-full bg-orange-600/8 blur-[100px]" />

      <div className="relative z-10 w-full max-w-md animate-slideUp">
        {/* Card */}
        <div className="glass-deep glass-glow rounded-[28px] border border-white/10 shadow-2xl shadow-black/70 p-6 sm:p-8">
          {/* Brand header */}
          <div className="flex flex-col items-center text-center mb-6">
            <div className="relative mb-4">
              <div className="absolute inset-0 rounded-2xl bg-emerald-500/30 blur-lg" />
              <img
                src={websiteLogoUrl || '/logo.jpg'}
                alt={`${websiteName} logo`}
                className="relative w-16 h-16 rounded-2xl object-cover border border-white/15 shadow-xl"
                onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/logo.jpg'; }}
              />
            </div>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-emerald-400 mb-1">{websiteName}</p>
            <h1 className="text-2xl font-black text-white tracking-tight">
              {mode === 'admin' ? 'Admin Access' : mode === 'signup' ? 'Create your account' : showAccountPanel ? 'Your Account' : 'Welcome back'}
            </h1>
            <p className="text-xs text-slate-400 mt-1.5">
              {mode === 'admin'
                ? 'Authorized personnel only'
                : showAccountPanel
                  ? 'Manage your session and sign out anytime'
                  : mode === 'signup'
                    ? 'Join the store in a few seconds'
                    : 'Sign in to continue to the store'}
            </p>
          </div>

          {/* Segmented tabs */}
          <div className="glass-light rounded-2xl border border-white/10 p-1.5 flex gap-1.5 mb-6">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchMode(tab.id)}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-[11px] sm:text-xs font-black transition-all duration-300 ${
                    active
                      ? 'bg-gradient-to-r from-emerald-500 to-amber-500 text-black shadow-lg shadow-emerald-500/25'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Banners */}
          {error && (
            <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-semibold animate-fadeIn">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />
              <span>{error}</span>
            </div>
          )}
          {notice && !error && (
            <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-semibold animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-px" />
              <span>{notice}</span>
            </div>
          )}

          {/* ---------------------- Account panel ---------------------- */}
          {showAccountPanel && (
            <div className="space-y-5 animate-fadeIn">
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-white/5 border border-white/10">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-amber-500 text-black font-black text-lg flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/20">
                  {(currentUser.name || currentUser.email).charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{currentUser.name || 'Store User'}</p>
                  <p className="text-[11px] text-slate-400 truncate">{currentUser.email}</p>
                </div>
                <span className="ml-auto px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 text-[10px] font-black uppercase tracking-wider shrink-0">
                  {currentUser.status === 'blocked' ? 'Blocked' : 'Active'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                  <p className="text-lg font-black text-white">{currentUser.loginCount}</p>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-0.5">Logins</p>
                </div>
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                  <p className="text-[11px] font-bold text-white leading-tight mt-1">{formatTs(currentUser.createdAt).split(',')[0]}</p>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-1">Joined</p>
                </div>
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                  <p className="text-[11px] font-bold text-white leading-tight mt-1">{currentUser.lastLoginAt ? formatTs(currentUser.lastLoginAt).split(', ')[1] || '—' : '—'}</p>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-1">Last Login</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                className="w-full py-3.5 rounded-2xl bg-white/5 border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 text-sm font-bold transition-all flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
              <button
                type="button"
                onClick={onBackToStore}
                className="w-full flex items-center justify-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-400 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Store
              </button>
            </div>
          )}

          {/* ---------------------- User forms ---------------------- */}
          {!showAccountPanel && mode !== 'admin' && (
            <form onSubmit={handleUserSubmit} className="space-y-3.5 animate-fadeIn">
              {mode === 'signup' && (
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Your name"
                    autoComplete="name"
                    className={inputClass}
                    required
                  />
                </div>
              )}
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="Email address"
                  autoComplete="email"
                  className={inputClass}
                  required
                />
              </div>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={mode === 'signup' ? 'Password (min 6 characters)' : 'Password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  className={`${inputClass} pr-12`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-white transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-amber-500 text-black font-black text-sm shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {loading ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Please wait…</>
                ) : mode === 'signup' ? (
                  <><Sparkles className="w-4 h-4" /> Create Account</>
                ) : (
                  <>Sign In</>
                )}
              </button>

              <p className="text-center text-[11px] text-slate-500">
                {mode === 'signup' ? 'Already have an account? ' : "Don't have an account? "}
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'signup' ? 'signin' : 'signup')}
                  className="text-emerald-400 font-bold hover:text-amber-400 transition-colors"
                >
                  {mode === 'signup' ? 'Sign In' : 'Create one'}
                </button>
              </p>
              <button
                type="button"
                onClick={onBackToStore}
                className="w-full flex items-center justify-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-400 transition-colors pt-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Store
              </button>
            </form>
          )}

          {/* ---------------------- Admin form ---------------------- */}
          {mode === 'admin' && (
            <form onSubmit={handleAdminSubmit} className="space-y-3.5 animate-fadeIn">
              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-emerald-500/8 border border-emerald-500/20 mb-1">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-white">Administrator Panel</p>
                  <p className="text-[10px] text-slate-400 truncate">Store controls, orders & user management</p>
                </div>
              </div>

              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                <input
                  type="text"
                  value={adminUserInput}
                  onChange={(e) => setAdminUserInput(e.target.value)}
                  placeholder="Admin username"
                  autoComplete="username"
                  className={inputClass}
                  required
                />
              </div>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={adminPassInput}
                  onChange={(e) => setAdminPassInput(e.target.value)}
                  placeholder="Admin password"
                  autoComplete="current-password"
                  className={`${inputClass} pr-12`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-white transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-amber-500 text-black font-black text-sm shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {loading ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Verifying…</>
                ) : (
                  <><ShieldCheck className="w-4 h-4" /> Open Admin Panel</>
                )}
              </button>

              <button
                type="button"
                onClick={onBackToStore}
                className="w-full flex items-center justify-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-400 transition-colors pt-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Store
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-[10px] text-slate-600 mt-5 font-medium">
          Secure sign-in · Your data stays private
        </p>
      </div>
    </div>
  );
}
