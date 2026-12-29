import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { 
  Product, 
  Duration, 
  Price, 
  LicenseKey, 
  TrialKey,
  Coupon, 
  Order, 
  Settings,
  PreBooking,
} from './types';
import { 
  subscribeToPath, 
  firebaseConfig
} from './lib/firebase';
import { Navbar } from './components/Navbar';
import { StoreFront } from './components/StoreFront';
import { SuccessPage } from './components/SuccessPage';
import { OrderLookup } from './components/OrderLookup';
import { FaqPage } from './components/FaqPage';
import { ContactPage } from './components/ContactPage';
import { AdminPortal } from './components/AdminPortal';
import { AuthPage } from './components/AuthPage';
import { AppUser, loadSession, saveSession, clearSession } from './lib/auth';
import { OfflineScreen } from './components/OfflineScreen';
import { Download, ShieldCheck, Heart } from 'lucide-react';

const USER_PANEL_SECTIONS = new Set(['home', 'success', 'lookup', 'faq', 'contact']);
const ADMIN_PANEL_SECTIONS = new Set(['admin', 'admin-login']);
const CONNECTION_TIMEOUT_MS = 7000;
const NATIVE_APP_BRAND_NAME = 'Online Shop';
const WEBSITE_BRAND_NAME = 'Online Shop';
// Android APK stays an admin-only control panel; the website always opens
// on the customer Store (Firebase can still hide panels per platform).
const ADMIN_ONLY_APP = Capacitor.isNativePlatform();

const displayBrandName = (value: string | undefined, fallback = WEBSITE_BRAND_NAME) => {
  const trimmedValue = value?.trim();
  return !trimmedValue || trimmedValue === 'Online Shop Shop' ? fallback : trimmedValue;
};

type ConnectionStatus = 'checking' | 'online' | 'offline';

export default function App() {
  const isNativeApp = Capacitor.isNativePlatform();
  // This separate APK is intentionally an admin-only control panel. It shares
  // the live store database but never exposes the customer Store screens.
  const initialSection = ADMIN_ONLY_APP ? 'admin-login' : (loadSession() ? 'home' : 'auth');
  // Navigation State
  const [currentSection, setCurrentSection] = useState<string>(initialSection);
  const [focusPreBooking, setFocusPreBooking] = useState(false);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(false);
  const isAdminLoggedInRef = useRef(false);
  const setAdminLoggedInSynced = useCallback((value: boolean) => {
    isAdminLoggedInRef.current = value;
    setIsAdminLoggedIn(value);
  }, []);
  // Signed-in store account (from the Auth page) — restored from localStorage.
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => loadSession());
  const currentUserRef = useRef<AppUser | null>(currentUser);
  const setCurrentUserSynced = useCallback((user: AppUser | null) => {
    currentUserRef.current = user;
    setCurrentUser(user);
  }, []);
  const currentSectionRef = useRef(initialSection);
  const navigationHistoryRef = useRef<string[]>([]);
  const connectionCheckIdRef = useRef(0);
  // Mirrors settings.authPageEnabled for the stable gateSection callback below.
  const authPageEnabledRef = useRef(true);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('checking');
  const [isRetryingConnection, setIsRetryingConnection] = useState(false);

  // Signed-out visitors are sent to the Auth page instead of the Store —
  // the menu itself never lists any auth option. An active admin session
  // also unlocks the Store (admin logs in without a user account). When the
  // admin disables the Auth page, the Store is public (guest checkout) and
  // nobody is ever redirected to Auth.
  const gateSection = useCallback((section: string) => {
    if (ADMIN_ONLY_APP) return section;
    if (!authPageEnabledRef.current) return section === 'auth' ? 'home' : section;
    if (USER_PANEL_SECTIONS.has(section) && !currentUserRef.current && !isAdminLoggedInRef.current) return 'auth';
    return section;
  }, []);

  const navigateTo = useCallback((section: string) => {
    const target = gateSection(section);
    const current = currentSectionRef.current;
    if (current === target) return;

    navigationHistoryRef.current.push(current);
    currentSectionRef.current = target;
    setCurrentSection(target);
  }, [gateSection]);

  const returnToHome = useCallback(() => {
    navigationHistoryRef.current = [];
    const destination = gateSection('home');
    currentSectionRef.current = destination;
    setCurrentSection(destination);
  }, [gateSection]);

  // Every section change starts the new screen at the top of the page —
  // BEFORE paint, so there is no flash. Without this, the previous screen's
  // scroll offset carries over and the new page renders mid-way with its
  // content sitting underneath the sticky navbar (the "navbar overlap"
  // seen while scrolling). StoreFront's #prebooking scrollIntoView runs
  // 100-150ms later in a timeout, so it still lands afterwards.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [currentSection]);

  const checkConnection = useCallback(async (showCheckingState = false) => {
    const currentCheckId = ++connectionCheckIdRef.current;

    // Android's native network listener is more reliable than a WebView's
    // navigator.onLine value after the app is already open.
    if (Capacitor.isNativePlatform()) {
      try {
        const nativeStatus = await Network.getStatus();
        if (!nativeStatus.connected) {
          if (currentCheckId === connectionCheckIdRef.current) {
            setConnectionStatus('offline');
          }
          return false;
        }
      } catch {
        // Use the browser fallback below if the native status is unavailable.
      }
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (currentCheckId === connectionCheckIdRef.current) {
        setConnectionStatus('offline');
      }
      return false;
    }

    if (showCheckingState) {
      setConnectionStatus('checking');
    }
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), CONNECTION_TIMEOUT_MS);

    try {
      // The request is only a lightweight reachability test. A response of any
      // kind means the app can reach the same Firebase service it uses for data.
      await fetch(`${firebaseConfig.databaseURL}/.json?shallow=true`, {
        cache: 'no-store',
        mode: 'no-cors',
        signal: controller.signal
      });

      if (currentCheckId === connectionCheckIdRef.current) {
        setConnectionStatus('online');
      }
      return true;
    } catch {
      if (currentCheckId === connectionCheckIdRef.current) {
        setConnectionStatus('offline');
      }
      return false;
    } finally {
      window.clearTimeout(timeoutId);
    }
  }, []);

  const retryConnection = useCallback(async () => {
    setIsRetryingConnection(true);
    await checkConnection(true);
    setIsRetryingConnection(false);
  }, [checkConnection]);

  useEffect(() => {
    let nativeNetworkListener: { remove: () => Promise<void> } | undefined;
    let isUnmounted = false;

    void checkConnection(true);

    const handleOnline = () => { void checkConnection(true); };
    const handleOffline = () => {
      ++connectionCheckIdRef.current;
      setConnectionStatus('offline');
    };

    if (Capacitor.isNativePlatform()) {
      void Network.addListener('networkStatusChange', (status) => {
        if (status.connected) {
          void checkConnection(true);
        } else {
          handleOffline();
        }
      }).then((listener) => {
        if (isUnmounted) {
          void listener.remove();
        } else {
          nativeNetworkListener = listener;
        }
      }).catch(() => {
        // The periodic check below still covers older Android WebViews.
      });
    }

    // This covers devices that do not emit an Android network-change event
    // immediately when mobile data is switched off while the app is open.
    const connectionCheckInterval = window.setInterval(() => {
      void checkConnection();
    }, 8000);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      isUnmounted = true;
      window.clearInterval(connectionCheckInterval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (nativeNetworkListener) void nativeNetworkListener.remove();
    };
  }, [checkConnection]);

  const goToPreviousSection = useCallback(() => {
    const previousSection = navigationHistoryRef.current.pop();

    if (previousSection) {
      currentSectionRef.current = previousSection;
      setCurrentSection(previousSection);
      return true;
    }

    if (currentSectionRef.current !== 'home') {
      currentSectionRef.current = 'home';
      setCurrentSection('home');
      return true;
    }

    return false;
  }, []);

  // Android's left/right edge-back gesture and its system Back button now
  // follow the in-app screen history; pressing Back on the Store exits the app.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let listener: { remove: () => Promise<void> } | undefined;
    let isUnmounted = false;

    void CapacitorApp.addListener('backButton', () => {
      if (!goToPreviousSection()) {
        void CapacitorApp.exitApp();
      }
    }).then((handle) => {
      if (isUnmounted) {
        void handle.remove();
      } else {
        listener = handle;
      }
    });

    return () => {
      isUnmounted = true;
      if (listener) void listener.remove();
    };
  }, [goToPreviousSection]);

  // Database Collections State
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isWebsiteSettingsReady, setIsWebsiteSettingsReady] = useState<boolean>(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [durations, setDurations] = useState<Duration[]>([]);
  const [prices, setPrices] = useState<Price[]>([]);
  const [licenseKeys, setLicenseKeys] = useState<LicenseKey[]>([]);
  const [trialKeys, setTrialKeys] = useState<TrialKey[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [preBookings, setPreBookings] = useState<PreBooking[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<Settings>({
    famGatewayApiKey: '',
    telegramBotToken: '',
    adminUsername: 'admin',
    adminPassword: 'password123',
    apkUrl: '',
    apkAppName: 'Online Shop Shop',
    apkVersion: 'v1.0.0',
    telegramUrl: '',
    setupChannelUrl: '',
    websiteLogoUrl: '/logo.jpg',
    websiteName: 'Online Shop Shop',
    freeTrialEnabled: true,
    redeemTrialCodeEnabled: true,
    couponEnabled: true,
    showUserPanelOnWebsite: true,
    showAdminPanelOnWebsite: true,
    webMenuStoreEnabled: true,
    webMenuRulesEnabled: true,
    webMenuTrackEnabled: true,
    webMenuFaqEnabled: true,
    webMenuSupportEnabled: true,
    webMenuTelegramEnabled: true,
    authPageEnabled: true,
    navbarStoreText: 'Store',
    navbarRulesText: 'Follow Rules',
    navbarTrackText: 'Track Order',
    navbarFaqText: 'FAQ',
    navbarSupportText: 'Support',
    navbarTelegramText: 'Telegram Support',
    navbarAdminText: 'Admin',
    navbarMenuText: 'Menu',
    navbarCloseText: 'Close',
    navbarTagline: 'Instant Digital License & Key Portal',
    navbarStoreDescription: 'Products & Licenses',
    navbarRulesDescription: 'Flag Ban Safety',
    navbarTrackDescription: 'Find Key by Order ID',
    navbarFaqDescription: 'Frequently Asked Questions',
    navbarSupportDescription: 'Contact & Ticket',
    navbarTelegramDescription: 'Telegram Support',
    navbarAdminDescription: 'Login to Control Panel',
    rulesTitle: 'Follow Rules',
    rulesSubtitle: 'Flag Ban Safety Notice',
    rulesDoneText: 'Done & Close',
    heroEyebrow: 'Auto-Delivery License Portal',
    heroTitle: 'Online Shop Shop',
    heroEyebrowVisible: true,
    heroTitleVisible: true,
    heroSubtitle: 'Select your software or gaming pass below. Receive your original license key immediately upon payment.',
    maintenanceEnabled: false,
    websiteMaintenanceEnabled: false,
    maintenanceTitle: 'Website Under Maintenance',
    maintenanceMessage: 'We are currently updating the website. Please check back soon.',
    maintenanceContactText: 'Contact Support',
    maintenanceContactUrl: '',
    footerBrandText: 'Online Shop Shop',
    footerYearText: '2026',
    footerCopyrightText: 'All rights reserved.',
    footerStoreText: 'Store',
    footerTrackText: 'Track Order',
    footerFaqText: 'FAQ',
    footerSupportText: 'Support',
    productLogos: {}
  });

  // Setup Realtime Listeners for all store collections
  useEffect(() => {
    // 1. Subscribe Products
    const unsubProducts = subscribeToPath<Record<string, Omit<Product, 'id'>>>('products', (data) => {
      if (data) {
        const list = Object.entries(data).map(([id, val]) => ({ ...val, id } as Product));
        setProducts(list);
      } else {
        setProducts([]);
      }
      setIsLoading(false);
    });

    // 2. Subscribe Durations
    const unsubDurations = subscribeToPath<Record<string, Omit<Duration, 'id'>>>('durations', (data) => {
      if (data) {
        const list = Object.entries(data).map(([id, val]) => ({ ...val, id } as Duration));
        setDurations(list);
      } else {
        setDurations([]);
      }
    });

    // 3. Subscribe Prices
    const unsubPrices = subscribeToPath<Record<string, Omit<Price, 'id'>>>('prices', (data) => {
      if (data) {
        const list = Object.entries(data).map(([id, val]) => ({ ...val, id } as Price));
        setPrices(list);
      } else {
        setPrices([]);
      }
    });

    // 4. Subscribe License Keys
    const unsubKeys = subscribeToPath<Record<string, Omit<LicenseKey, 'id'>>>('licenseKeys', (data) => {
      if (data) {
        const list = Object.entries(data).map(([id, val]) => ({ ...val, id } as LicenseKey));
        setLicenseKeys(list);
      } else {
        setLicenseKeys([]);
      }
    });

    // 5. Subscribe Trial Keys
    const unsubTrialKeys = subscribeToPath<Record<string, Omit<TrialKey, 'id'>>>('trialKeys', (data) => {
      if (data) {
        const list = Object.entries(data).map(([id, val]) => ({ ...val, id } as TrialKey));
        setTrialKeys(list);
      } else {
        setTrialKeys([]);
      }
    });

    // 6. Subscribe Coupons
    const unsubCoupons = subscribeToPath<Record<string, Omit<Coupon, 'id'>>>('coupons', (data) => {
      if (data) {
        const list = Object.entries(data).map(([id, val]) => ({ ...val, id } as Coupon));
        setCoupons(list);
      } else {
        setCoupons([]);
      }
    });

    // 7. Subscribe Pre-Bookings
    const unsubPreBookings = subscribeToPath<Record<string, Omit<PreBooking, 'id'>>>('preBookings', (data) => {
      if (data) {
        const list = Object.entries(data).map(([id, val]) => ({ ...val, id } as PreBooking));
        setPreBookings(list);
      } else {
        setPreBookings([]);
      }
    });

    // 7. Subscribe Orders
    const unsubOrders = subscribeToPath<Record<string, Omit<Order, 'id'>>>('orders', (data) => {
      if (data) {
        const list = Object.entries(data).map(([id, val]) => ({ ...val, id } as Order));
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setOrders(list);
      } else {
        setOrders([]);
      }
    });

    // 8. Subscribe Settings
    const unsubFamGatewaySettings = subscribeToPath<{ apiKey?: string }>('settings/famgateway', (fam) => {
      setSettings(prev => ({
        ...prev,
        famGatewayApiKey: fam?.apiKey ?? prev.famGatewayApiKey ?? ''
      }));
    });

    // Telegram bot token used by /api/send-qr — edited in the Admin panel so
    // the admin chooses which bot delivers the QR image to the customer.
    const unsubTelegramSettings = subscribeToPath<{ botToken?: string }>('settings/telegram', (tg) => {
      setSettings(prev => ({
        ...prev,
        telegramBotToken: tg?.botToken ?? prev.telegramBotToken ?? ''
      }));
    });

    const unsubAdminSettings = subscribeToPath<{ username?: string; password?: string }>('settings/admin', (adm) => {
      setSettings(prev => ({
        ...prev,
        adminUsername: adm?.username ?? 'admin',
        adminPassword: adm?.password ?? 'password123'
      }));
    });

    const unsubWebsiteSettings = subscribeToPath<Partial<Settings>>('settings/website', (website) => {
      if (website) setSettings(prev => ({ ...prev, ...website }));
      // Don't show the default branding first. React batches this with the
      // settings update, so users only see the saved logo and website text.
      setIsWebsiteSettingsReady(true);
    });

    const unsubSetupSettings = subscribeToPath<{ channelUrl?: string }>('settings/setup', (setup) => {
      setSettings(prev => ({ ...prev, setupChannelUrl: setup?.channelUrl ?? '' }));
    });

    const unsubApkSettings = subscribeToPath<{ url?: string; appName?: string; version?: string }>('settings/apk', (apk) => {
      setSettings(prev => ({
        ...prev,
        apkUrl: apk?.url ?? '',
        apkAppName: apk?.appName ?? 'Online Shop Shop',
        apkVersion: apk?.version ?? 'v1.0.0'
      }));
    });

    return () => {
      unsubProducts();
      unsubDurations();
      unsubPrices();
      unsubKeys();
      unsubTrialKeys();
      unsubCoupons();
      unsubPreBookings();
      unsubOrders();
      unsubFamGatewaySettings();
      unsubTelegramSettings();
      unsubAdminSettings();
      unsubApkSettings();
      unsubWebsiteSettings();
      unsubSetupSettings();
    };
  }, []);

  // Order Success Callback
  const handleOrderSuccess = (order: Order) => {
    setLastOrder(order);
    navigateTo('success');
  };

  // The Android APK is admin-only: the store panel never renders there, so no
  // app-side panel toggles exist. Website visibility is controlled by the editor.
  // Auth page (Sign In / Create Account). OFF = the Store is public and
  // checkout asks for an email; ON = login required, account email is used.
  const authPageEnabled = settings.authPageEnabled !== false;
  authPageEnabledRef.current = authPageEnabled;
  const showUserPanel = ADMIN_ONLY_APP ? false : settings.showUserPanelOnWebsite === true;
  // Website Editor toggle — it only hides the Admin entry from the menu.
  // Exception: with the Auth page OFF the Admin menu entry is the ONLY route
  // to the control panel, so it stays visible — you can never lock yourself out.
  const showAdminPanelSetting = ADMIN_ONLY_APP ? true : (settings.showAdminPanelOnWebsite !== false || !authPageEnabled);
  // A signed-in admin can ALWAYS open the control panel, even when the toggle
  // is off — otherwise turning it off would blank the page after login.
  const showAdminPanel = showAdminPanelSetting || isAdminLoggedIn;
  // Every website Menu entry has its own on/off switch in the Website Editor.
  const showStoreMenuItem = settings.webMenuStoreEnabled !== false;
  const showRulesMenuItem = settings.webMenuRulesEnabled !== false;
  const showTrackMenuItem = settings.webMenuTrackEnabled !== false;
  const showFaqMenuItem = settings.webMenuFaqEnabled !== false;
  const showSupportMenuItem = settings.webMenuSupportEnabled !== false;
  const showTelegramMenuItem = settings.webMenuTelegramEnabled !== false && Boolean(settings.telegramUrl);
  // The legacy Online Shop display name is upgraded in the UI while custom
  // names saved later in Website Editor remain untouched.
  const websiteBrandName = displayBrandName(settings.websiteName);
  const visibleBrandName = isNativeApp ? NATIVE_APP_BRAND_NAME : websiteBrandName;
  const visibleHeroTitle = isNativeApp
    ? NATIVE_APP_BRAND_NAME
    : displayBrandName(settings.heroTitle, websiteBrandName);
  const visibleApkAppName = isNativeApp
    ? NATIVE_APP_BRAND_NAME
    : displayBrandName(settings.apkAppName, websiteBrandName);
  const visibleFooterBrand = isNativeApp
    ? NATIVE_APP_BRAND_NAME
    : displayBrandName(settings.footerBrandText, websiteBrandName);
  const manualMaintenanceEnabled = settings.websiteMaintenanceEnabled ?? (settings.maintenanceEnabled === true);
  const isMaintenanceScreen = showUserPanel && manualMaintenanceEnabled === true &&
    currentSection !== 'admin' && currentSection !== 'admin-login' && currentSection !== 'auth';
  const maintenanceTitle = isNativeApp
    ? 'App Under Maintenance'
    : (settings.maintenanceTitle ?? 'Website Under Maintenance');
  const maintenanceMessage = isNativeApp
    ? `The ${NATIVE_APP_BRAND_NAME} app is currently being updated. Please check back soon.`
    : (settings.maintenanceMessage ?? 'We are currently updating the website. Please check back soon.');

  const returnFromAdmin = useCallback(() => {
    setAdminLoggedInSynced(false);
    navigationHistoryRef.current = [];
    // The Store has no sign-out option, so logging out of the admin panel
    // returns to the Auth page unless a store account is still signed in.
    // With the Auth page disabled, guests always land on the Store.
    const destination = ADMIN_ONLY_APP
      ? 'admin-login'
      : ((currentUserRef.current && showUserPanel) || !authPageEnabledRef.current ? 'home' : 'auth');
    currentSectionRef.current = destination;
    setCurrentSection(destination);
  }, [showUserPanel]);

  // ---- Auth page (store accounts + admin sign-in) ----
  const handleUserLogin = useCallback((user: AppUser) => {
    saveSession(user);
    setCurrentUserSynced(user);
    // Login gate: after signing in the Store opens directly.
    navigationHistoryRef.current = [];
    currentSectionRef.current = 'home';
    setCurrentSection('home');
  }, [setCurrentUserSynced]);

  const handleUserLogout = useCallback(() => {
    clearSession();
    setCurrentUserSynced(null);
    // Signing out returns to the Auth page (Store requires login) — or to the
    // Store itself when the admin has disabled the Auth page.
    navigationHistoryRef.current = [];
    const destination = authPageEnabledRef.current ? 'auth' : 'home';
    currentSectionRef.current = destination;
    setCurrentSection(destination);
  }, [setCurrentUserSynced]);

  const handleAdminLoginFromAuth = useCallback(() => {
    // Admin credentials on the Auth page open the admin panel directly.
    setAdminLoggedInSynced(true);
    navigationHistoryRef.current = [];
    currentSectionRef.current = 'admin';
    setCurrentSection('admin');
  }, [setAdminLoggedInSynced]);

  // Menu Logout — ends BOTH the store session and the admin session and
  // returns to the Auth page (the Store itself has no sign-out option).
  const handleFullLogout = useCallback(() => {
    clearSession();
    setCurrentUserSynced(null);
    setAdminLoggedInSynced(false);
    navigationHistoryRef.current = [];
    const destination = authPageEnabledRef.current ? 'auth' : 'home';
    currentSectionRef.current = destination;
    setCurrentSection(destination);
  }, [setCurrentUserSynced, setAdminLoggedInSynced]);

  // With the Auth page disabled, the website is a public store: any visit to
  // the 'auth' section (fresh load without a session, stale tab) is sent to
  // the Store before paint so guests never see the login screen.
  useLayoutEffect(() => {
    if (!isWebsiteSettingsReady || ADMIN_ONLY_APP) return;
    if (authPageEnabled || currentSectionRef.current !== 'auth') return;
    navigationHistoryRef.current = [];
    currentSectionRef.current = 'home';
    setCurrentSection('home');
  }, [isWebsiteSettingsReady, authPageEnabled]);

  // Keep each platform on an available panel when an admin changes its
  // visibility settings in real time.
  useEffect(() => {
    if (!isWebsiteSettingsReady) return;

    const section = currentSectionRef.current;
    if (!showUserPanel && USER_PANEL_SECTIONS.has(section) && showAdminPanel) {
      navigationHistoryRef.current = [];
      currentSectionRef.current = 'admin-login';
      setCurrentSection('admin-login');
    } else if (!showAdminPanel && ADMIN_PANEL_SECTIONS.has(section) && showUserPanel) {
      navigationHistoryRef.current = [];
      currentSectionRef.current = 'home';
      setCurrentSection('home');
    }
  }, [isWebsiteSettingsReady, showUserPanel, showAdminPanel]);

  // The navbar, hero and footer use Firebase-controlled branding. Holding this
  // neutral launch screen until the connection check and first snapshot arrive
  // prevents a flash of the built-in logo/text whenever the native app opens.
  if (!isWebsiteSettingsReady) {
    if (connectionStatus === 'offline') {
      return <OfflineScreen isRetrying={isRetryingConnection} onRetry={retryConnection} storeName={NATIVE_APP_BRAND_NAME} />;
    }

    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="w-11 h-11 rounded-2xl border-2 border-emerald-400/25 border-t-emerald-400 animate-spin" />
        <p className="text-sm font-semibold tracking-wide text-slate-400">{connectionStatus === 'checking' ? 'Checking connection…' : 'Loading your store…'}</p>
      </div>
    );
  }

  return (
    <div className="app-shell min-h-screen flex flex-col text-slate-100 font-sans selection:bg-emerald-500/30 selection:text-emerald-200 overflow-x-clip w-full max-w-full relative">
      <div className="ambient-bg" />
      
      {/* The public navigation is hidden in maintenance mode so users only see
          the maintenance card; the admin route remains available as usual. */}
      {/* No navbar on the Auth page — it is a full-screen sign-in experience.
          The native APK renders no public navbar at all (it is the admin
          control panel), so its menu never lists an "Admin" entry — the
          website menu keeps that entry. */}
      {!ADMIN_ONLY_APP && currentSection !== 'auth' && !isMaintenanceScreen && <Navbar
        currentSection={currentSection}
        onNavigate={(sec) => {
          if (!showUserPanel && (USER_PANEL_SECTIONS.has(sec) || sec === 'prebooking')) return;
          if (!showAdminPanel && ADMIN_PANEL_SECTIONS.has(sec)) return;

          if (sec === 'prebooking') {
            setFocusPreBooking(true);
            returnToHome();
            return;
          }
          navigateTo(sec);
        }}
        isAdmin={isAdminLoggedIn}
        onAdminLogout={returnFromAdmin}
        onLogout={authPageEnabled || isAdminLoggedIn ? handleFullLogout : undefined}
        telegramUrl={settings.telegramUrl}
        telegramSupportUrl={settings.telegramUrl}
        websiteName={visibleBrandName}
        websiteLogoUrl={settings.websiteLogoUrl}
        navbarStoreText={settings.navbarStoreText}
        navbarRulesText={settings.navbarRulesText}
        navbarTrackText={settings.navbarTrackText}
        navbarFaqText={settings.navbarFaqText}
        navbarSupportText={settings.navbarSupportText}
        navbarTelegramText={settings.navbarTelegramText}
        navbarAdminText={settings.navbarAdminText}
        navbarMenuText={settings.navbarMenuText}
        navbarCloseText={settings.navbarCloseText}
        navbarTagline={settings.navbarTagline}
        navbarStoreDescription={settings.navbarStoreDescription}
        navbarRulesDescription={settings.navbarRulesDescription}
        navbarTrackDescription={settings.navbarTrackDescription}
        navbarFaqDescription={settings.navbarFaqDescription}
        navbarSupportDescription={settings.navbarSupportDescription}
        navbarTelegramDescription={settings.navbarTelegramDescription}
        navbarAdminDescription={settings.navbarAdminDescription}
        rulesTitle={settings.rulesTitle}
        rulesSubtitle={settings.rulesSubtitle}
        rulesDoneText={settings.rulesDoneText}
        showUserMenu={showUserPanel}
        showAdminMenu={!ADMIN_ONLY_APP && showAdminPanel}
        showStoreItem={showStoreMenuItem}
        showRulesItem={showRulesMenuItem}
        showTrackItem={showTrackMenuItem}
        showFaqItem={showFaqMenuItem}
        showSupportItem={showSupportMenuItem}
        showTelegramItem={showTelegramMenuItem}
      />}

      {/* Main Dynamic View Content — keyed by section so each navigation
          plays the premium crossfade (section-enter in index.css). */}
      <main key={currentSection} className="flex-1 section-enter">
        {isMaintenanceScreen ? (
          <div className="min-h-screen flex items-center justify-center px-4 py-16">
            <div className="max-w-xl w-full text-center bg-slate-900/80 border border-slate-800 rounded-3xl p-8 sm:p-12 shadow-2xl">
              <div className="mx-auto mb-5 w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <ShieldCheck className="w-8 h-8" />
              </div>
              <h1 className="text-3xl font-black text-white">{maintenanceTitle}</h1>
              <p className="mt-3 text-slate-400 leading-7">{maintenanceMessage}</p>
              {settings.maintenanceContactUrl && (
                <a href={settings.maintenanceContactUrl} target="_blank" rel="noreferrer" className="inline-flex mt-7 px-5 py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm hover:bg-emerald-400 transition">
                  {settings.maintenanceContactText ?? 'Contact Support'}
                </a>
              )}
            </div>
          </div>
        ) : (
          <>
        {showUserPanel && currentSection === 'home' && (
          <StoreFront
            products={products}
            durations={durations}
            prices={prices}
            licenseKeys={licenseKeys}
            trialKeys={trialKeys}
            coupons={coupons}
            preBookings={preBookings}
            famGatewayApiKey={settings.famGatewayApiKey ?? ''}
            telegramUrl={settings.telegramUrl}
            apkUrl={settings.apkUrl}
            apkAppName={visibleApkAppName}
            apkVersion={settings.apkVersion}
            setupChannelUrl={settings.setupChannelUrl}
            websiteLogoUrl={settings.websiteLogoUrl}
            productLogos={settings.productLogos}
            focusPreBooking={focusPreBooking}
            onPreBookingFocusHandled={() => setFocusPreBooking(false)}
            heroEyebrow={settings.heroEyebrow}
            heroTitle={visibleHeroTitle}
            heroEyebrowVisible={settings.heroEyebrowVisible !== false}
            heroTitleVisible={settings.heroTitleVisible !== false}
            heroSubtitle={settings.heroSubtitle}
            freeTrialEnabled={settings.freeTrialEnabled !== false}
            redeemTrialCodeEnabled={settings.redeemTrialCodeEnabled !== false}
            couponEnabled={settings.couponEnabled !== false}
            userEmail={currentUser?.email ?? ''}
            isLoading={isLoading}
            onOrderSuccess={handleOrderSuccess}
          />
        )}

        {showUserPanel && currentSection === 'success' && lastOrder && (
          <SuccessPage
            order={lastOrder}
            apkUrl={settings.apkUrl}
            apkAppName={visibleApkAppName}
            apkVersion={settings.apkVersion}
            apkLinks={products.find(p => p.id === lastOrder.productId)?.apkLinks || []}
            setupChannelUrl={settings.setupChannelUrl}
            productLogoUrl={settings.productLogos?.[lastOrder.productId] || settings.websiteLogoUrl}
            onReturnHome={returnToHome}
          />
        )}

        {showUserPanel && currentSection === 'lookup' && (
          <OrderLookup 
            orders={orders} 
            products={products}
            apkUrl={settings.apkUrl}
            apkAppName={visibleApkAppName}
            apkVersion={settings.apkVersion}
          />
        )}

        {showUserPanel && currentSection === 'faq' && (
          <FaqPage storeName={visibleBrandName} />
        )}

        {showUserPanel && currentSection === 'contact' && (
          <ContactPage 
            telegramUrl={settings.telegramUrl} 
            telegramGroupUrl={settings.telegramUrl}
            telegramSupportUrl={settings.telegramUrl}
            storeName={visibleBrandName}
          />
        )}

        {/* Auth page — user sign in / create account + admin credentials.
            Hidden entirely when the admin disables it in the Website Editor. */}
        {!ADMIN_ONLY_APP && authPageEnabled && currentSection === 'auth' && (
          <AuthPage
            websiteLogoUrl={settings.websiteLogoUrl}
            websiteName={visibleBrandName}
            adminUsername={settings.adminUsername ?? 'admin'}
            adminPassword={settings.adminPassword ?? 'password123'}
            currentUser={currentUser}
            onUserLogin={handleUserLogin}
            onUserLogout={handleUserLogout}
            onAdminLoginSuccess={handleAdminLoginFromAuth}
            onBackToStore={returnToHome}
          />
        )}

        {showAdminPanel && (currentSection === 'admin' || currentSection === 'admin-login') && (
          <div>
          <AdminPortal
            products={products}
            durations={durations}
            prices={prices}
            licenseKeys={licenseKeys}
            trialKeys={trialKeys}
            coupons={coupons}
            preBookings={preBookings}
            orders={orders}
            settings={settings}
            settingsReady={isWebsiteSettingsReady}
            isAdminLoggedIn={isAdminLoggedIn}
            onAdminLoginSuccess={() => {
              setAdminLoggedInSynced(true);
              navigateTo('admin');
            }}
            onAdminLogout={returnFromAdmin}
          />
          </div>
        )}
        </>
        )}
      </main>

      {/* Footer */}
      {!ADMIN_ONLY_APP && showUserPanel && currentSection !== 'auth' && !isMaintenanceScreen && <footer className="glass-footer py-8 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <img
              src={settings.websiteLogoUrl || '/logo.jpg'}
              alt={`${visibleFooterBrand} logo`}
              className="w-7 h-7 shrink-0 rounded-lg object-cover border border-white/10"
              onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/logo.jpg'; }}
            />
            <span className="font-bold text-slate-300">{visibleFooterBrand}</span>
            <span>&copy; {settings.footerYearText ?? '2026'} {settings.footerCopyrightText ?? 'All rights reserved.'}</span>
          </div>

          {/* Footer links follow the Website Editor's Menu & Panels switches —
              a menu item turned OFF disappears from the footer too. */}
          {(showStoreMenuItem || showTrackMenuItem || showFaqMenuItem || showSupportMenuItem) && (
            <div className="flex items-center gap-4 text-slate-400">
              {showStoreMenuItem && <button onClick={returnToHome} className="hover:text-white transition-colors">{settings.footerStoreText ?? 'Store'}</button>}
              {showTrackMenuItem && <button onClick={() => navigateTo('lookup')} className="hover:text-white transition-colors">{settings.footerTrackText ?? 'Track Order'}</button>}
              {showFaqMenuItem && <button onClick={() => navigateTo('faq')} className="hover:text-white transition-colors">{settings.footerFaqText ?? 'FAQ'}</button>}
              {showSupportMenuItem && <button onClick={() => navigateTo('contact')} className="hover:text-white transition-colors">{settings.footerSupportText ?? 'Support'}</button>}
            </div>
          )}
        </div>
      </footer>}

      {/* Keep the current page mounted while the connection is unavailable.
          That preserves the user's scroll position and in-progress checkout. */}
      {connectionStatus === 'offline' && (
        <div className="fixed inset-0 z-[100]">
          <OfflineScreen isRetrying={isRetryingConnection} onRetry={retryConnection} storeName={NATIVE_APP_BRAND_NAME} />
        </div>
      )}

    </div>
  );
}
