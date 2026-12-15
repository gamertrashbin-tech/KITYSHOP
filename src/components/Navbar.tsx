import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { 
  Search, 
  HelpCircle, 
  Mail, 
  ShieldCheck, 
  ShieldAlert, 
  CalendarDays,
  LayoutDashboard, 
  LogOut, 
  Store,
  Send,
  Menu,
  X,
  User,
  LogIn
} from 'lucide-react';
import type { AppUser } from '../lib/auth';

interface NavbarProps {
  currentSection: string;
  onNavigate: (section: string) => void;
  isAdmin: boolean;
  onAdminLogout: () => void;
  currentUser?: AppUser | null;
  onUserLogout?: () => void;
  telegramUrl?: string;
  telegramSupportUrl?: string;
  websiteName?: string;
  websiteLogoUrl?: string;
  navbarStoreText?: string;
  navbarRulesText?: string;
  navbarTrackText?: string;
  navbarFaqText?: string;
  navbarSupportText?: string;
  navbarTelegramText?: string;
  navbarAdminText?: string;
  navbarMenuText?: string;
  navbarCloseText?: string;
  navbarTagline?: string;
  navbarStoreDescription?: string;
  navbarRulesDescription?: string;
  navbarTrackDescription?: string;
  navbarFaqDescription?: string;
  navbarSupportDescription?: string;
  navbarTelegramDescription?: string;
  navbarAdminDescription?: string;
  rulesTitle?: string;
  rulesSubtitle?: string;
  rulesDoneText?: string;
  setupChannelUrl?: string;
  showUserMenu?: boolean;
  showAdminMenu?: boolean;
  showStoreItem?: boolean;
  showRulesItem?: boolean;
  showTrackItem?: boolean;
  showFaqItem?: boolean;
  showSupportItem?: boolean;
  showTelegramItem?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentSection,
  onNavigate,
  isAdmin,
  onAdminLogout,
  currentUser = null,
  onUserLogout,
  telegramUrl = '',
  telegramSupportUrl = '',
  websiteName = 'Online Shop Shop',
  websiteLogoUrl = '/logo.jpg',
  navbarStoreText = 'Store',
  navbarRulesText = 'Follow Rules',
  navbarTrackText = 'Track Order',
  navbarFaqText = 'FAQ',
  navbarSupportText = 'Support',
  navbarTelegramText = 'Telegram Support',
  navbarAdminText = 'Admin',
  navbarMenuText = 'Menu',
  navbarCloseText = 'Close',
  navbarTagline = 'Instant Digital License & Key Portal',
  navbarStoreDescription = 'Products & Licenses',
  navbarRulesDescription = 'Flag Ban Safety',
  navbarTrackDescription = 'Find Key by Order ID',
  navbarFaqDescription = 'Frequently Asked Questions',
  navbarSupportDescription = 'Contact & Ticket',
  navbarTelegramDescription = 'Telegram Support',
  navbarAdminDescription = 'Login to Control Panel',
  rulesTitle = 'Follow Rules',
  rulesSubtitle = 'Flag Ban Safety Notice',
  rulesDoneText = 'Done & Close',
  setupChannelUrl = '',
  showUserMenu = true,
  showAdminMenu = true,
  showStoreItem = true,
  showRulesItem = true,
  showTrackItem = true,
  showFaqItem = true,
  showSupportItem = true,
  showTelegramItem = true
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const hasUserMenuItems = showUserMenu && (
    showStoreItem || showRulesItem || showTrackItem || showFaqItem || showSupportItem || showTelegramItem
  );
  // The Account / Sign In item is always present in the menu.
  const hasMenuItems = true;

  useEffect(() => {
    if (!showRulesModal) return;
    const previousOverflow = document.body.style.overflow;
    const previousTouchAction = document.body.style.touchAction;
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.touchAction = previousTouchAction;
    };
  }, [showRulesModal]);

  const handleNav = (section: string) => {
    onNavigate(section);
    setIsMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 backdrop-blur-2xl bg-black/55 border-b border-white/10 shadow-[0_10px_40px_-20px_rgba(0,0,0,0.9)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20">
          
          {/* Brand Logo */}
          <div 
            onClick={() => handleNav(showUserMenu ? 'home' : 'admin-login')}
            className="flex items-center gap-2 sm:gap-3 cursor-pointer group select-none"
          >
            <div className="relative flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl overflow-hidden bg-white/5 border border-white/10 group-hover:scale-105 transition-all duration-300 shrink-0 glass-light">
              <img 
                src={websiteLogoUrl || '/logo.jpg'} 
                alt="Online Shop Shop Logo" 
                className="w-full h-full object-cover rounded-xl sm:rounded-2xl"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-base sm:text-xl tracking-tight text-white group-hover:text-emerald-400 transition-colors">
                  {websiteName}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">{navbarTagline}</p>
            </div>
          </div>

          {/* Right Action Items */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Menu Button */}
            {hasMenuItems && <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl btn-glass text-white font-bold text-xs sm:text-sm shadow-md active:scale-95"
            >
              {isMenuOpen ? (
                <>
                  <X className="w-4 h-4 text-emerald-400" />
                  <span>{navbarCloseText}</span>
                </>
              ) : (
                <>
                  <Menu className="w-4 h-4 text-emerald-400" />
                  <span>{navbarMenuText}</span>
                </>
              )}
            </button>}
          </div>
        </div>

        {/* Dropdown Menu Overlay */}
        {isMenuOpen && (
          <div className="absolute top-full left-0 right-0 bg-black/95 border-b border-white/20 backdrop-blur-3xl shadow-2xl p-4 sm:p-6 transition-all animate-in fade-in slide-in-from-top-2 duration-200 glass-deep">
            <div className="max-w-xl mx-auto space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-3 pb-1">
                Navigation Menu
              </div>

              {showUserMenu && showStoreItem && <>
              {/* Store */}
              <button
                onClick={() => handleNav('home')}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl text-sm font-semibold transition-all ${
                  currentSection === 'home'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-black/80 backdrop-blur-md text-slate-200 hover:bg-black/90 hover:text-white border border-white/10'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${currentSection === 'home' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/10 text-slate-400'}`}>
                    <Store className="w-4 h-4" />
                  </div>
                  <span>{navbarStoreText}</span>
                </div>
                <span className="text-xs text-slate-500">{navbarStoreDescription}</span>
              </button>

              </>}

              {/* Follow Rules */}
              {showUserMenu && showRulesItem && <>
              <button onClick={() => { setIsMenuOpen(false); setShowRulesModal(true); }} className="w-full flex items-center justify-between p-3.5 rounded-2xl text-sm font-semibold bg-black/80 backdrop-blur-md text-slate-200 hover:bg-black/90 hover:text-white border border-white/10 transition-all">
                <div className="flex items-center gap-3"><div className="p-2 rounded-xl bg-white/10 text-slate-400"><ShieldAlert className="w-4 h-4" /></div><span>{navbarRulesText}</span></div>
                <span className="text-xs text-slate-500">{navbarRulesDescription}</span>
              </button>
              </>}

              {/* Track Order */}
              {showUserMenu && showTrackItem && <>
              <button
                onClick={() => handleNav('lookup')}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl text-sm font-semibold transition-all ${
                  currentSection === 'lookup'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 glass-orange'
                    : 'bg-black/80 backdrop-blur-md text-slate-200 hover:bg-black/90 hover:text-white border border-white/10'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${currentSection === 'lookup' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/10 text-slate-400'}`}>
                    <Search className="w-4 h-4" />
                  </div>
                  <span>{navbarTrackText}</span>
                </div>
                <span className="text-xs text-slate-500">{navbarTrackDescription}</span>
              </button>
              </>}

              {/* FAQ */}
              {showUserMenu && showFaqItem && <>
              <button
                onClick={() => handleNav('faq')}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl text-sm font-semibold transition-all ${
                  currentSection === 'faq'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 glass-orange'
                    : 'bg-black/80 backdrop-blur-md text-slate-200 hover:bg-black/90 hover:text-white border border-white/10'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${currentSection === 'faq' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/10 text-slate-400'}`}>
                    <HelpCircle className="w-4 h-4" />
                  </div>
                  <span>{navbarFaqText}</span>
                </div>
                <span className="text-xs text-slate-500">{navbarFaqDescription}</span>
              </button>
              </>}

              {/* Support */}
              {showUserMenu && showSupportItem && <>
              <button
                onClick={() => handleNav('contact')}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl text-sm font-semibold transition-all ${
                  currentSection === 'contact'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 glass-orange'
                    : 'bg-black/80 backdrop-blur-md text-slate-200 hover:bg-black/90 hover:text-white border border-white/10'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${currentSection === 'contact' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/10 text-slate-400'}`}>
                    <Mail className="w-4 h-4" />
                  </div>
                  <span>{navbarSupportText}</span>
                </div>
                <span className="text-xs text-slate-500">{navbarSupportDescription}</span>
              </button>
              </>}

              {/* Telegram Live Support Link */}
              {showUserMenu && showTelegramItem && <>
              <a
                href={telegramSupportUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setIsMenuOpen(false)}
                className="w-full flex items-center justify-between p-3.5 rounded-2xl text-sm font-semibold bg-black/80 backdrop-blur-md text-slate-200 hover:bg-black/90 hover:text-white border border-white/10 transition-all"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-white/10 text-slate-400">
                    <Send className="w-4 h-4" />
                  </div>
                  <span>{navbarTelegramText}</span>
                </div>
                <span className="text-xs text-slate-500">{navbarTelegramDescription}</span>
              </a>
              </>}

              {/* Account / Sign In Option (admin panel now lives in the Auth page) */}
              <div className={`${hasUserMenuItems ? 'pt-2 border-t border-white/10' : ''}`}>
                {currentUser ? (
                  <div className="space-y-2">
                    <button
                      onClick={() => handleNav('auth')}
                      className={`w-full flex items-center justify-between p-3.5 rounded-2xl text-sm font-bold transition-all ${
                        currentSection === 'auth'
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 glass-orange'
                          : 'bg-black/80 backdrop-blur-md text-slate-300 hover:text-white hover:bg-black/90 border border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br from-emerald-500 to-amber-500 text-black font-black text-xs flex items-center justify-center">
                          {(currentUser.name || currentUser.email).charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 text-left">
                          <p className="truncate text-xs font-black text-white">{currentUser.name || 'Store User'}</p>
                          <p className="truncate text-[10px] text-slate-500">{currentUser.email}</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 shrink-0">Account</span>
                    </button>
                    <button
                      onClick={() => {
                        onUserLogout?.();
                        setIsMenuOpen(false);
                      }}
                      title="Sign Out"
                      className="w-full flex items-center justify-center gap-2 p-3 rounded-2xl bg-black/80 backdrop-blur-md text-slate-300 hover:text-white hover:bg-black/90 border border-white/10 text-xs font-bold transition-all"
                    >
                      <LogOut className="w-4 h-4" /> Sign Out
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => handleNav('auth')}
                    className={`w-full flex items-center justify-between p-3.5 rounded-2xl text-sm font-semibold transition-all ${
                      currentSection === 'auth'
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 glass-orange'
                        : 'bg-black/80 backdrop-blur-md text-slate-300 hover:text-white hover:bg-black/90 border border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-xl bg-white/5 text-emerald-400">
                        <LogIn className="w-4 h-4" />
                      </div>
                      <span>Sign In</span>
                    </div>
                    <span className="text-xs text-slate-500">Login or Create Account</span>
                  </button>
                )}
              </div>

            </div>
          </div>
        )}
      </div>

      {showRulesModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-2xl overscroll-none" role="dialog" aria-modal="true" aria-label="Follow Rules" onWheel={e=>e.stopPropagation()} onTouchMove={e=>e.stopPropagation()}>
          <div className="relative flex w-full max-w-lg h-[min(760px,calc(100dvh-24px))] sm:h-[min(760px,calc(100dvh-40px))] flex-col overflow-hidden rounded-3xl glass-deep border border-white/10 shadow-2xl shadow-black/80">
            <div className="shrink-0 flex items-center justify-between px-5 sm:px-7 py-5 border-b border-white/10"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center"><ShieldAlert className="w-5 h-5" /></div><div><h3 className="text-base font-extrabold text-white">{rulesTitle}</h3><p className="text-[11px] text-slate-400">{rulesSubtitle}</p></div></div><button onClick={()=>setShowRulesModal(false)} className="p-2 rounded-xl bg-black/80 backdrop-blur-md text-slate-400 hover:text-white hover:bg-black/90 border border-white/10 transition-all" aria-label="Close rules"><X className="w-4 h-4" /></button></div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 sm:px-7 py-5 text-sm leading-7 text-slate-300"><div className="rounded-2xl glass-orange border border-white/10 p-5 space-y-3"><p className="text-center text-lg font-extrabold text-emerald-400">📣 Flag Ban Safety 📣</p><p className="font-extrabold text-white">❗️ IMPORTANT NOTICE – Follow These Rules ❗️</p><p>Guys, please follow these rules strictly 🔺</p><p>🔥 <strong className="text-white">Aimbot is very powerful</strong><br />So don’t misuse it and don’t play like a hacker.</p><p>💀 Don’t play aggressive<br />💀 Don’t kill Rank Pushers<br />💀 Don’t show off</p><p>🎯 <strong className="text-white">Kill Limit: 7–8 only</strong><br />🇺🇸 Play safe<br />📍 Maintain distance<br />📉 Avoid reports at any cost</p><div className="pt-2 border-t border-white/10"><p className="font-extrabold text-white">Remember:</p><p>Play smart = <span className="text-emerald-400 font-bold">Safe ID</span></p><p>Show off = <span className="text-rose-400 font-bold">Flag Ban ❌</span></p></div><p className="text-center font-extrabold text-white pt-2">Stay low. Stay safe</p></div></div>
            <div className="shrink-0 border-t border-white/10 px-5 sm:px-7 py-3 space-y-2">
              {setupChannelUrl.trim() && (
                <a href={setupChannelUrl.trim()} target="_blank" rel="noopener noreferrer" className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs border border-emerald-400 transition-all shadow-lg shadow-emerald-500/20">Setup Guide</a>
              )}
              <button onClick={()=>setShowRulesModal(false)} className="w-full py-3 rounded-xl bg-black/80 backdrop-blur-md text-slate-300 font-extrabold text-xs transition-all">{rulesDoneText}</button>
            </div>
          </div>
        </div>, document.body)}
    </header>
  );
};
