import React, { useState, useEffect, useRef } from 'react';
import { 
  ShoppingBag, 
  Tag, 
  CreditCard, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  ShieldCheck, 
  Zap, 
  Clock, 
  Lock, 
  Send, 
  ArrowRight,
  Gift,
  Key,
  HelpCircle,
  Copy,
  Info,
  Eye,
  EyeOff,
  Download,
  Smartphone,
  X
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence } from 'motion/react';
import { Product, Duration, Price, LicenseKey, TrialKey, Coupon, Order, PreBooking } from '../types';
import { recordTrialActivation } from '../lib/firebase';
import { StoreSkeleton } from './StoreSkeleton';

interface StoreFrontProps {
  products: Product[];
  durations: Duration[];
  prices: Price[];
  licenseKeys: LicenseKey[];
  trialKeys?: TrialKey[];
  coupons: Coupon[];
  preBookings: PreBooking[];
  famGatewayApiKey?: string;
  telegramUrl?: string;
  apkUrl?: string;
  apkAppName?: string;
  apkVersion?: string;
  setupChannelUrl?: string;
  focusPreBooking?: boolean;
  onPreBookingFocusHandled?: () => void;
  websiteLogoUrl?: string;
  productLogos?: Record<string, string>;
  heroEyebrow?: string;
  heroTitle?: string;
  heroEyebrowVisible?: boolean;
  heroTitleVisible?: boolean;
  heroSubtitle?: string;
  freeTrialEnabled?: boolean;
  redeemTrialCodeEnabled?: boolean;
  couponEnabled?: boolean;
  /** Auth page ON = login required, account email is auto-applied in checkout.
   *  OFF = public store, checkout shows an email input field. */
  authPageEnabled?: boolean;
  /** Signed-in account email — auto-applied as the license key email. */
  userEmail?: string;
  isLoading?: boolean;
  onOrderSuccess: (order: Order) => void;
}

interface PickerOption {
  value: string;
  label: string;
}

interface DarkPickerProps {
  value: string;
  placeholder: string;
  options: PickerOption[];
  icon: React.ReactNode;
  disabled?: boolean;
  onChange: (value: string) => void;
}

// This picker deliberately avoids the browser's native <select> UI. Android
// WebView renders that control with the phone's own colors, which can differ
// from the website even when the same CSS is used.
const DarkPicker: React.FC<DarkPickerProps> = ({
  value,
  placeholder,
  options,
  icon,
  disabled = false,
  onChange
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const selectedOption = options.find(option => option.value === value);

  useEffect(() => {
    if (!isOpen) return;

    const closePicker = (event: PointerEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const closeWithEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('pointerdown', closePicker);
    document.addEventListener('keydown', closeWithEscape);
    return () => {
      document.removeEventListener('pointerdown', closePicker);
      document.removeEventListener('keydown', closeWithEscape);
    };
  }, [isOpen]);

  return (
    <div ref={pickerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(open => !open)}
        className="w-full flex items-center justify-between gap-3 bg-black/80 border border-white/20 hover:border-emerald-500 focus:border-emerald-500 text-left font-medium text-sm rounded-2xl p-4 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed backdrop-blur-md"
      >
        <span className={selectedOption ? 'text-white truncate' : 'text-slate-400 truncate'}>
          {selectedOption?.label ?? placeholder}
        </span>
        <span className="flex items-center gap-2.5 shrink-0 text-slate-400">
          {icon}
          <ArrowRight className={`w-4 h-4 text-emerald-400 transition-transform ${isOpen ? '-rotate-90' : 'rotate-90'}`} />
        </span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            role="listbox"
            className="absolute z-50 mt-2 w-full overflow-hidden rounded-3xl border border-white/20 bg-black/90 backdrop-blur-xl shadow-2xl shadow-black/80"
          >
            {options.length > 0 ? options.map(option => {
              const isSelected = option.value === value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left text-sm transition-colors ${isSelected ? 'bg-emerald-500/15 text-emerald-300 border-l-2 border-l-emerald-400' : 'text-slate-200 hover:bg-white/10'}`}
                >
                  <span className="truncate">{option.label}</span>
                  {isSelected && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />}
                </button>
              );
            }) : (
              <p className="px-4 py-3.5 text-sm text-slate-500">No options available</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const StoreFront: React.FC<StoreFrontProps> = ({
  products,
  durations,
  prices,
  licenseKeys,
  trialKeys = [],
  coupons,
  preBookings,
  famGatewayApiKey = '',
  telegramUrl,
  apkUrl = '',
  apkAppName = 'Online Shop Shop',
  apkVersion = 'v2.4.0',
  setupChannelUrl = '',
  focusPreBooking = false,
  onPreBookingFocusHandled,
  websiteLogoUrl = '/logo.jpg',
  productLogos = {},
  heroEyebrow = '{heroEyebrow}',
  heroTitle = 'Online Shop Shop',
  heroEyebrowVisible = true,
  heroTitleVisible = true,
  heroSubtitle = '{heroSubtitle}',
  freeTrialEnabled = true,
  redeemTrialCodeEnabled = true,
  couponEnabled = true,
  authPageEnabled = true,
  userEmail = '',
  isLoading = false,
  onOrderSuccess
}) => {
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedDurationId, setSelectedDurationId] = useState<string>('');
  const [couponCodeInput, setCouponCodeInput] = useState<string>('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponMessage, setCouponMessage] = useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(null);
  // Auth ON — the signed-in account's email is applied automatically and no
  // email field is shown. Auth OFF (guest checkout) — the customer types the
  // email themselves, so the manual input is the source of truth.
  const [manualEmail, setManualEmail] = useState<string>('');
  const validAccountEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail.trim());
  const customerEmail = authPageEnabled && validAccountEmail ? userEmail.trim() : manualEmail.trim();
  // Guest checkout (Auth OFF) — prefill the box with a signed-in account
  // email so returning users never retype it. Runs only when the auth mode or
  // account email changes, so a user can still clear the field afterwards.
  useEffect(() => {
    if (!authPageEnabled && validAccountEmail && !manualEmail.trim()) setManualEmail(userEmail.trim());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authPageEnabled, validAccountEmail, userEmail]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [checkoutNotice, setCheckoutNotice] = useState<{ title: string; message: string } | null>(null);
  const [isPreBooking, setIsPreBooking] = useState(false);
  const [, setCountdownTick] = useState(0);
  useEffect(() => { const timer = setInterval(() => setCountdownTick(v => v + 1), 60000); return () => clearInterval(timer); }, []);

  // Zero-fee UPI checkout (the store's only payment method). The API key
  // comes from the admin's Firebase settings; when it is missing the checkout
  // shows a generic unavailable notice without naming any provider.
  const famGatewayEnabled = Boolean(famGatewayApiKey && famGatewayApiKey.trim().length > 5);
  const [famCheckout, setFamCheckout] = useState<{
    famOrderId: string;
    amount?: number;
    qrUrl?: string;
    upiIntent?: string;
    upiId?: string;
  } | null>(null);
  const [famStatusText, setFamStatusText] = useState<string>('');
  const [famExpired, setFamExpired] = useState<boolean>(false);
  const famPollRef = useRef<number | null>(null);
  const famExpiryRef = useRef<number | null>(null);
  const stopFamPolling = () => {
    if (famPollRef.current !== null) {
      window.clearTimeout(famPollRef.current);
      famPollRef.current = null;
    }
    if (famExpiryRef.current !== null) {
      window.clearTimeout(famExpiryRef.current);
      famExpiryRef.current = null;
    }
  };
  const closeFamCheckout = () => {
    stopFamPolling();
    setFamCheckout(null);
    setFamStatusText('');
    setFamExpired(false);
    setIsProcessing(false);
    setQrSentState('idle');
  };
  // Clean up any pending poll when the storefront unmounts.
  useEffect(() => () => stopFamPolling(), []);

  // Telegram Mini App WebViews block custom upi:// navigations ("Oops, failed to load").
  // Open our own HTTPS UPI launcher in the external browser via Telegram.WebApp.openLink.
  const getTelegramWebApp = () => (window as any)?.Telegram?.WebApp;
  const isTelegramMiniApp = () => {
    const tg = getTelegramWebApp();
    if (!tg || typeof tg.openLink !== 'function') return false;
    return Boolean(
      (tg.platform && tg.platform !== 'unknown') ||
      tg.initData ||
      'TelegramWebviewProxy' in window
    );
  };
  useEffect(() => {
    try { getTelegramWebApp()?.ready?.(); } catch { /* Optional Telegram SDK */ }
  }, []);

  // QR delivery status shown as a single line under the Download button.
  // No separate "Save QR" card — pressing Download sends the image to the
  // user's Telegram bot chat directly.
  const [qrSentState, setQrSentState] = useState<'idle' | 'sending' | 'sent' | 'saved' | 'failed'>('idle');

  const handleDownloadQr = async () => {
    if (!famCheckout?.qrUrl) return;
    const orderId = famCheckout.famOrderId;
    const proxyUrl = `${window.location.origin}/api/qr-image?url=${encodeURIComponent(famCheckout.qrUrl)}`;
    const fileName = `UPI-QR-${orderId || 'payment'}.png`;

    // 1) Primary path: push the QR image into the user's Telegram chat.
    //    The customer long-presses it there and picks "Save to Gallery".
    if (orderId) {
      setQrSentState('sending');
      try {
        const r = await fetch('/api/send-qr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId }),
        });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) {
          setQrSentState('sent');
          return;
        }
      } catch {
        /* no network / no API — fall through to a local save */
      }
    }

    // 2) Fallback (normal browser, or the bot could not be reached): save the
    //    image on the device — share sheet first, then a direct download.
    try {
      const res = await fetch(proxyUrl);
      if (res.ok) {
        const blob = await res.blob();
        const file = new File([blob], fileName, { type: blob.type || 'image/png' });
        if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: 'UPI QR Code' });
            setQrSentState('saved');
            return;
          } catch {
            /* user closed the sheet — continue below */
          }
        }

        if (!isTelegramMiniApp()) {
          const blobUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
          setQrSentState('saved');
          return;
        }
      }
    } catch {
      /* both delivery paths failed */
    }

    setQrSentState('failed');
  };

  // A disabled coupon section must never leave an earlier discount active.
  useEffect(() => {
    if (!couponEnabled) {
      setCouponCodeInput('');
      setAppliedCoupon(null);
      setCouponMessage(null);
    }
  }, [couponEnabled]);

  // Free Trial Modal & manual-code redemption state
  const [showTrialModal, setShowTrialModal] = useState<boolean>(false);
  const [trialInputCode, setTrialInputCode] = useState<string>('');
  const [trialSelectedProductId, setTrialSelectedProductId] = useState<string>('');
  const [trialUserEmail, setTrialUserEmail] = useState<string>('');
  const [trialErrorMessage, setTrialErrorMessage] = useState<string>('');
  const [claimedTrialResult, setClaimedTrialResult] = useState<{
    key: string;
    productName: string;
    durationName: string;
    orderId: string;
    productId: string;
  } | null>(null);
  const [showTrialKeyText, setShowTrialKeyText] = useState<boolean>(false);
  const [copiedTrialKey, setCopiedTrialKey] = useState<boolean>(false);

  const showCheckoutNotice = (title: string, message: string) => {
    setCheckoutNotice({ title, message });
  };

  // Hide an already-open trial popup immediately when an admin disables the
  // public manual trial-code offer from the Website settings panel.
  const freeTrialCardVisible = freeTrialEnabled && redeemTrialCodeEnabled;

  useEffect(() => {
    if (!freeTrialCardVisible) setShowTrialModal(false);
  }, [freeTrialCardVisible]);

  // Lock the page behind the Trial Success modal; only the modal panel can scroll.
  useEffect(() => {
    if (!showTrialModal) return;
    const previousBodyOverflow = document.body.style.overflow;
    const previousBodyTouchAction = document.body.style.touchAction;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousHtmlOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
    document.documentElement.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.body.style.touchAction = previousBodyTouchAction;
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.documentElement.style.overscrollBehavior = previousHtmlOverscroll;
    };
  }, [showTrialModal]);

  // Active enabled products
  const enabledProducts = products.filter(p => p.enabled !== false);

  // Keep the customer picker predictable even when durations were added to
  // Firebase in a different order: Hours → Days → Weeks → Months → Years.
  const durationUnitOrder: Record<Duration['unit'], number> = {
    hours: 0,
    days: 1,
    weeks: 2,
    months: 3,
    years: 4
  };
  const availableDurations = durations
    .filter(d => d.productId === selectedProductId)
    .sort((first, second) => {
      const unitDifference = durationUnitOrder[first.unit] - durationUnitOrder[second.unit];
      if (unitDifference !== 0) return unitDifference;

      const firstAmount = Number.parseFloat(first.name.match(/\d+(?:\.\d+)?/)?.[0] ?? 'Infinity');
      const secondAmount = Number.parseFloat(second.name.match(/\d+(?:\.\d+)?/)?.[0] ?? 'Infinity');
      if (firstAmount !== secondAmount) return firstAmount - secondAmount;

      return first.name.localeCompare(second.name);
    });

  // Find price for product + duration
  const currentPriceObj = prices.find(
    p => p.productId === selectedProductId && p.durationId === selectedDurationId
  );
  const normalPrice = currentPriceObj ? currentPriceObj.price : 0;

  // Selected Product & Duration objects
  const selectedProduct = products.find(p => p.id === selectedProductId);
  const selectedDuration = durations.find(d => d.id === selectedDurationId);
  const activePreBooking = preBookings.find(p => p.productId === selectedProductId && p.durationId === selectedDurationId && p.enabled !== false);
  const preBookingOpen = !!activePreBooking && (() => {
    const now = Date.now();
    const start = activePreBooking.startDate ? new Date(activePreBooking.startDate).getTime() : 0;
    const end = activePreBooking.endDate ? new Date(activePreBooking.endDate).getTime() : 0;
    const slots = Number(activePreBooking.slots || 0);
    const booked = Number(activePreBooking.bookedCount || 0);
    return (!start || now >= start) && (!end || now <= end) && (!slots || booked < slots);
  })();
  const preBookingCountdownText = activePreBooking?.endDate ? (() => {
    const diff = Math.max(0, new Date(activePreBooking.endDate).getTime() - Date.now());
    const d=Math.floor(diff/86400000), h=Math.floor(diff%86400000/3600000), m=Math.floor(diff%3600000/60000);
    return `${d}d ${h}h ${m}m`;
  })() : 'No closing date';
  const currentPrice = (isPreBooking && activePreBooking?.priceOverride != null) ? Number(activePreBooking.priceOverride) : normalPrice;
  const checkoutBasePrice = currentPrice;

  // A coupon may be scoped to a product / duration / price. Empty scope = works
  // everywhere, so global coupons still match before anything is selected.
  const scopeWeight = (coupon: Coupon) =>
    (coupon.priceId ? 4 : 0) + (coupon.durationId ? 2 : 0) + (coupon.productId ? 1 : 0);
  const couponMatchesSelection = (coupon: Coupon) => {
    if (coupon.productId && coupon.productId !== selectedProductId) return false;
    if (coupon.durationId && coupon.durationId !== selectedDurationId) return false;
    if (coupon.priceId && coupon.priceId !== (currentPriceObj?.id || '')) return false;
    return true;
  };
  // Coupons that can discount the current selection. The coupon box only shows
  // when at least one exists — click a product/duration that has a coupon and
  // the "Coupon Code" option appears right away. Pre-booking-only codes are
  // offered only while the pre-booking option is selected.
  const applicableCoupons = coupons.filter(c =>
    c.active !== false
    && couponMatchesSelection(c)
    && (!c.prebookingOnly || isPreBooking)
  );
  const showCouponSection = couponEnabled && applicableCoupons.length > 0;

  // Reset duration and coupon when product changes
  useEffect(() => {
    setSelectedDurationId('');
    setAppliedCoupon(null);
    setCouponMessage(null);
    setIsPreBooking(false);
  }, [selectedProductId]);

  // Focus the first available pre-booking configuration when the navbar/menu
  // Pre-Booking action is used. This keeps the user on the real store card
  // and automatically selects a configured product + duration instead of
  // leaving the pre-booking area looking empty.
  useEffect(() => {
    if (!focusPreBooking) return;
    const configured = preBookings.find(p => p.enabled !== false && products.some(prod => prod.id === p.productId && prod.enabled !== false));
    if (configured) {
      setSelectedProductId(configured.productId);
      // Product-change reset runs after the product state changes, so apply
      // the configured duration/pre-booking selection on the next tick.
      window.setTimeout(() => {
        setSelectedDurationId(configured.durationId);
        setIsPreBooking(true);
        document.getElementById('prebooking')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        onPreBookingFocusHandled?.();
      }, 150);
    } else {
      window.setTimeout(() => {
        document.getElementById('prebooking')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        onPreBookingFocusHandled?.();
      }, 100);
    }
  }, [focusPreBooking, preBookings, products, onPreBookingFocusHandled]);

  // Re-validate the applied coupon whenever the selection or coupon list
  // changes: it must still exist, still be in scope, and meet its minimum.
  useEffect(() => {
    if (!appliedCoupon) return;
    if (!coupons.some(c => c.id === appliedCoupon.id && c.active !== false)) {
      setAppliedCoupon(null);
      setCouponMessage({ type: 'warning', text: 'Coupon removed — it is no longer active.' });
      return;
    }
    if (!couponMatchesSelection(appliedCoupon)) {
      setAppliedCoupon(null);
      setCouponMessage({ type: 'warning', text: 'Coupon removed — it does not apply to this selection.' });
      return;
    }
    if (appliedCoupon.prebookingOnly && !isPreBooking) {
      setAppliedCoupon(null);
      setCouponMessage({ type: 'warning', text: 'Coupon removed — it is valid for pre-booking only.' });
      return;
    }
    if (appliedCoupon.minOrderValue && checkoutBasePrice > 0 && checkoutBasePrice < appliedCoupon.minOrderValue) {
      setAppliedCoupon(null);
      setCouponMessage({
        type: 'warning',
        text: `Coupon removed — requires minimum order of ₹${appliedCoupon.minOrderValue}`
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDurationId, selectedProductId, checkoutBasePrice, appliedCoupon, coupons, isPreBooking]);

  // Return Skeleton Loader while loading products and prices from DB
  if (isLoading) {
    return <StoreSkeleton />;
  }

  // Calculate Discounts
  let discountAmount = 0;
  if (appliedCoupon && checkoutBasePrice > 0) {
    if (appliedCoupon.type === 'percentage') {
      discountAmount = Math.round((checkoutBasePrice * appliedCoupon.value) / 100);
    } else {
      discountAmount = appliedCoupon.value;
    }
  }
  const finalAmount = Math.max(0, checkoutBasePrice - discountAmount);

  // Coupon Handler — pass a code to apply a suggested chip directly.
  const handleApplyCoupon = (codeOverride?: string) => {
    const code = (codeOverride ?? couponCodeInput).trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      setCouponMessage(null);
      return;
    }

    if (!selectedProductId || !selectedDurationId || checkoutBasePrice <= 0) {
      setCouponMessage({
        type: 'error',
        text: 'Please select a product and duration first.'
      });
      return;
    }

    // The same code may exist for several product/duration/price scopes.
    // Prefer the entry that matches this exact selection (most specific wins).
    const sameCode = coupons.filter(c => c.code.toUpperCase() === code && c.active !== false);
    const scopedMatches = sameCode.filter(couponMatchesSelection)
      .sort((first, second) => scopeWeight(second) - scopeWeight(first));
    const matchedCoupon = scopedMatches[0];
    if (sameCode.length > 0 && !matchedCoupon) {
      setAppliedCoupon(null);
      setCouponMessage({ type: 'error', text: 'This coupon is not valid for the selected product, duration or price.' });
      return;
    }
    if (matchedCoupon && matchedCoupon.prebookingOnly && !isPreBooking) {
      setAppliedCoupon(null);
      setCouponMessage({ type: 'error', text: 'This coupon is valid for pre-booking only.' });
      return;
    }
    if (matchedCoupon && Number(matchedCoupon.usageLimit || 0) > 0 && Number(matchedCoupon.usageCount || 0) >= Number(matchedCoupon.usageLimit)) {
      setAppliedCoupon(null);
      setCouponMessage({ type: 'error', text: 'This coupon has reached its usage limit.' });
      return;
    }
    if (!matchedCoupon) {
      setAppliedCoupon(null);
      setCouponMessage({ type: 'error', text: 'Invalid coupon code.' });
      return;
    }

    // Check expiry date
    if (matchedCoupon.expiryDate) {
      const expDate = new Date(matchedCoupon.expiryDate);
      expDate.setHours(23, 59, 59, 999);
      if (expDate < new Date()) {
        setAppliedCoupon(null);
        setCouponMessage({ type: 'error', text: 'Coupon code has expired.' });
        return;
      }
    }

    // Check minimum order value
    const minVal = matchedCoupon.minOrderValue || 0;
    if (checkoutBasePrice < minVal) {
      setAppliedCoupon(null);
      setCouponMessage({
        type: 'error',
        text: `Minimum order value of ₹${minVal} required for this coupon.`
      });
      return;
    }

    // Apply valid coupon
    setAppliedCoupon(matchedCoupon);
    const savings = matchedCoupon.type === 'percentage'
      ? Math.round((checkoutBasePrice * matchedCoupon.value) / 100)
      : matchedCoupon.value;
    setCouponMessage({
      type: 'success',
      text: `Coupon applied! You saved ₹${savings}.`
    });
  };

  // Redeem an Existing Admin-Generated Trial Key Code
  const handleRedeemTrialCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrialErrorMessage('');

    const cleanInput = trialInputCode.trim();
    if (!cleanInput) {
      setTrialErrorMessage('Please enter a Trial Code.');
      return;
    }

    // Search in database for matching key by trialCode or fallback key
    const matchedKey = (trialKeys || []).find(
      t => (t.trialCode && t.trialCode.trim().toLowerCase() === cleanInput.toLowerCase()) ||
           (t.key && t.key.trim().toLowerCase() === cleanInput.toLowerCase())
    );

    if (!matchedKey) {
      setTrialErrorMessage('Invalid Trial Code! This trial code does not exist in the system.');
      return;
    }

    // Trial codes are reusable: the same code can be activated by unlimited users.
    // We only increment an atomic usage counter; the code remains active.
    try {
      await recordTrialActivation(matchedKey.id, trialUserEmail || userEmail);
    } catch (activationError) {
      console.error('Trial activation error:', activationError);
      setTrialErrorMessage('Trial activation failed. Please try again.');
      return;
    }

    const prod = products.find(p => p.id === matchedKey.productId);
    const prodName = prod ? prod.name : 'VIP Game Loader';
    const trialOrderId = `TRL-${Math.floor(100000 + Math.random() * 900000)}`;

    // Reveal the ACTUAL SAVED KEY attached by Admin
    const keyToDeliver = matchedKey.actualKey || matchedKey.key || matchedKey.trialCode;

    setClaimedTrialResult({
      key: keyToDeliver,
      productName: prodName,
      durationName: matchedKey.durationName || 'Free Trial',
      orderId: trialOrderId,
      productId: matchedKey.productId
    });
    setShowTrialKeyText(false);

    // Fire celebratory confetti cannons
    try {
      confetti({
        particleCount: 80,
        spread: 80,
        origin: { y: 0.55 },
        colors: ['#ff9500', '#ffb13a', '#ff9e52', '#ffa800', '#ff6b3d']
      });
    } catch (err) {
      console.warn('Confetti effect optional error:', err);
    }
  };

  // UPI orders are verified server-side by polling the Vercel API, which
  // checks the gateway (same verify-order contract as the bot flow).
  const pollFamOrder = (apiBase: string, famOrderId: string) => {
    const poll = async () => {
      try {
        const response = await fetch(`${apiBase}/api/verify-and-issue-key`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ famOrderId })
        });
        const payload = await response.json().catch(() => ({}));
        if (response.ok && payload?.order) {
          stopFamPolling();
          setFamCheckout(null);
          setFamStatusText('');
          setIsProcessing(false);
          try { confetti({ particleCount: 80, spread: 80, origin: { y: 0.55 }, colors: ['#ff9500', '#ffb13a', '#ff9e52', '#ffa800', '#ff6b3d'] }); } catch { /* Success stands without animation. */ }
          onOrderSuccess(payload.order as Order);
          return;
        }
        if (response.status !== 202 && payload?.error && /manual review|needs a (delivery )?review/i.test(String(payload.error))) {
          stopFamPolling();
          setFamCheckout(null);
          setFamStatusText('');
          setIsProcessing(false);
          showCheckoutNotice('Delivery needs review', String(payload.error));
          return;
        }
        setFamStatusText(response.status === 202 ? 'Waiting for your UPI payment...' : 'Verifying payment...');
      } catch {
        // Transient network error — keep polling until the order expires.
        setFamStatusText('Checking payment status...');
      }
      famPollRef.current = window.setTimeout(poll, 5000);
    };
    famPollRef.current = window.setTimeout(poll, 3500);
  };

  // Initiate a secure server-priced UPI order, then have the server
  // verify its signature before assigning a manually-added key from stock.
  const handleInitiatePayment = async () => {
    if (!selectedProductId || !selectedDurationId || finalAmount <= 0) return;

    if (!isPreBooking && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      showCheckoutNotice(
        authPageEnabled ? 'Account email missing' : 'Email required',
        authPageEnabled
          ? 'Your account has no valid email address. Please contact support.'
          : 'Please enter your email address so we can deliver your license key.'
      );
      return;
    }

    if (isPreBooking && !preBookingOpen) {
      showCheckoutNotice('Pre-booking unavailable', 'Pre-booking is currently closed or sold out.');
      return;
    }

    // Single UPI checkout path — used for regular purchases and pre-bookings.
    if (!famGatewayEnabled) {
      showCheckoutNotice('Checkout unavailable', 'Online payment is currently unavailable. Please contact the store owner to complete your order.');
      return;
    }

    setIsProcessing(true);
    try {
      const startResponse = await fetch('/api/create-payment-order', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: selectedProductId,
          durationId: selectedDurationId,
          couponCode: appliedCoupon?.code || '',
          customerEmail,
          // Telegram user id — lets the server push the QR into the user's
          // bot chat so they can save it to the gallery natively.
          tgUserId: (() => {
            try {
              const uid = getTelegramWebApp()?.initDataUnsafe?.user?.id;
              return typeof uid === 'number' && uid > 0 ? uid : 0;
            } catch { return 0; }
          })(),
          ...(isPreBooking && activePreBooking ? { orderType: 'prebooking', preBookingId: activePreBooking.id } : {})
        })
      });
      const checkout = await startResponse.json().catch(() => ({}));
      if (!startResponse.ok || !checkout?.famOrderId) throw new Error(checkout?.error || 'Unable to start UPI payment.');
      setFamExpired(false);
      setFamStatusText('Waiting for your UPI payment...');
      setFamCheckout({
        famOrderId: checkout.famOrderId,
        amount: checkout.displayAmount ?? finalAmount,
        qrUrl: checkout.qrUrl || '',
        upiIntent: checkout.upiIntent || '',
        upiId: checkout.upiId || ''
      });
      pollFamOrder('', checkout.famOrderId);
      // UPI orders expire in ~10 minutes; stop polling at expiry.
      if (famExpiryRef.current !== null) window.clearTimeout(famExpiryRef.current);
      famExpiryRef.current = window.setTimeout(() => {
        stopFamPolling();
        setFamExpired(true);
        setFamStatusText('');
      }, 10 * 60 * 1000);
    } catch (error: any) {
      showCheckoutNotice('Checkout unavailable', error?.message || 'Unable to start UPI payment.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="relative py-8 sm:py-12 overflow-x-clip">
      {/* Background Glow Orbs */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-emerald-500/8 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-2/3 right-0 w-[500px] h-[500px] bg-teal-500/6 rounded-full blur-[120px] pointer-events-none" />

      <div className="max-w-4xl mx-auto px-4 sm:px-6">

        {/* Hero Tagline */}
        <div className="text-center mb-8 sm:mb-10">
          {heroEyebrowVisible && <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-emerald-400 text-xs font-semibold tracking-wide uppercase mb-3 glass-light">
            <Zap className="w-3.5 h-3.5" />
            {heroEyebrow}
          </div>}
          {heroTitleVisible && <h1 className="text-3xl sm:text-6xl font-black tracking-[-0.04em] leading-[1.02] bg-gradient-to-r from-white via-white to-emerald-300 bg-clip-text text-transparent drop-shadow-[0_0_40px_rgba(255,149,0,0.35)]">
            {heroTitle}
          </h1>}
          <p className={`${heroEyebrowVisible || heroTitleVisible ? 'mt-5' : ''} text-sm sm:text-lg text-slate-400 max-w-xl mx-auto leading-relaxed`}>
            {heroSubtitle}
          </p>
        </div>

        {/* Free Trial Callout Banner */}
        {freeTrialCardVisible && <div className="mb-8 p-5 rounded-3xl glass-orange border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 glass-glow">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/20 text-emerald-400 flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
                <span>Want to test first? Redeem a Free Trial Code!</span>
                <span className="bg-emerald-500 text-slate-950 font-extrabold text-[9px] px-1.5 py-0.5 rounded">FREE</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Enter the trial code shared by the admin to activate your manual trial key.</p>
            </div>
          </div>
          <button
            onClick={() => {
              setTrialSelectedProductId(selectedProductId || (enabledProducts[0]?.id || ''));
              setClaimedTrialResult(null);
              setTrialErrorMessage('');
              setShowTrialModal(true);
            }}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs shadow-lg shadow-emerald-500/25 transition-all shrink-0 flex items-center justify-center gap-1.5"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Redeem Trial Code</span>
          </button>
        </div>}

        {/* Store Purchase / Pre-Booking Card */}
        <div id="prebooking" className="relative scroll-mt-24 glass border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl glass-glow">
          
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            
            {/* Left Form Column */}
            <div className="md:col-span-7 space-y-6">

              {/* 1. Product Selection */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center justify-between">
                  <span>1. Choose Product</span>
                  {selectedProduct && (
                    <span className="text-[10px] normal-case font-medium text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                      {selectedProduct.category || 'Software'}
                    </span>
                  )}
                </label>

                <DarkPicker
                    value={selectedProductId}
                    placeholder="Select Product"
                    options={enabledProducts.map(prod => ({ value: prod.id, label: prod.name }))}
                    icon={<ShoppingBag className="w-5 h-5" />}
                    onChange={setSelectedProductId}
                  />

                {selectedProduct && selectedProduct.description && (
                  <p className="mt-2 text-xs text-slate-400 bg-white/5 p-3 rounded-xl border border-white/10 leading-relaxed">
                    <Info className="w-3.5 h-3.5 text-emerald-400 inline mr-1.5" />
                    {selectedProduct.description}
                  </p>
                )}
              </div>

              {/* 2. Duration Selection */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center justify-between">
                  <span>2. Select Access Duration</span>
                </label>

                <DarkPicker
                    value={selectedDurationId}
                    placeholder={!selectedProductId ? 'Choose a product first' : 'Select Duration'}
                    disabled={!selectedProductId}
                    options={availableDurations.map(dur => {
                      const durPriceObj = prices.find(
                        p => p.productId === selectedProductId && p.durationId === dur.id
                      );
                      const unitStr = dur.unit ? dur.unit.charAt(0).toUpperCase() + dur.unit.slice(1) : '';
                      const priceLabel = durPriceObj ? ` — ₹${durPriceObj.price}` : '';
                      return { value: dur.id, label: `${dur.name} (${unitStr})${priceLabel}` };
                    })}
                    icon={<Clock className="w-5 h-5" />}
                    onChange={setSelectedDurationId}
                  />

              </div>

              {/* 3. Pre-Booking */}
              {activePreBooking && (
                <div className={`p-4 rounded-3xl border ${preBookingOpen ? 'bg-amber-500/10 border-amber-500/30' : 'bg-white/5 border-white/10'}`}>
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="shrink-0 text-[9px] font-extrabold uppercase tracking-widest bg-emerald-500 text-slate-950 px-2 py-1 rounded">{activePreBooking.badgeText || 'PRE-BOOKING'}</span>
                        <span className="text-xs font-bold text-white break-words">{activePreBooking.title || 'Reserve this product early'}</span>
                      </div>
                      <p className="text-[11px] leading-5 text-slate-400 mt-2">{activePreBooking.description || 'Pay the full amount now and reserve your release.'}</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
                        {activePreBooking.endDate && <p className="text-[10px] text-emerald-300 font-bold">Closes in {preBookingCountdownText}</p>}
                        {Number(activePreBooking.slots || 0) > 0 && <p className="text-[10px] text-slate-500 font-bold">{Number(activePreBooking.slots)-Number(activePreBooking.bookedCount||0)} slots remaining</p>}
                      </div>
                    </div>
                    <button type="button" disabled={!preBookingOpen} onClick={() => setIsPreBooking(v => !v)} className={`w-full sm:w-auto shrink-0 inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-[10px] font-extrabold transition-colors ${isPreBooking ? 'bg-amber-400 text-black hover:bg-amber-300' : 'bg-amber-400 text-black hover:bg-amber-300'} disabled:opacity-40 disabled:cursor-not-allowed`}>{isPreBooking ? 'Pre-Booking Selected' : 'Pre-Book Now'}</button>
                  </div>
                  {isPreBooking && activePreBooking.rules && <div className="mt-3 p-3 rounded-xl bg-white/5 border border-white/10 text-[10px] leading-5 text-slate-400 whitespace-pre-line">{activePreBooking.rules}</div>}
                </div>
              )}

              {/* Coupon Code — appears as soon as the selected product/duration
                  has at least one coupon that can discount it. */}
              {showCouponSection && <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  {isPreBooking ? 3 : 3}. Coupon Code (Optional)
                </label>
                {!appliedCoupon && applicableCoupons.length > 0 && (
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider">Available for this selection:</span>
                    {applicableCoupons.map(c => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => { setCouponCodeInput(c.code); handleApplyCoupon(c.code); }}
                        className="px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-black font-mono hover:bg-emerald-500/20 transition"
                        title={`Apply ${c.code}`}
                      >
                        {c.code} · {c.type === 'percentage' ? `${c.value}% OFF` : `₹${c.value} OFF`}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      placeholder="ENTER COUPON CODE"
                      value={couponCodeInput}
                      onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                      className="w-full bg-white/5 border border-white/10 focus:border-emerald-500 text-white font-mono text-sm uppercase rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all"
                    />
                    <Tag className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyCoupon()}
                    className="px-5 py-3 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-bold transition-all active:scale-95 hover:bg-white/10"
                  >
                    Apply
                  </button>
                </div>

                {couponMessage && (
                  <div className={`mt-2 text-xs flex items-center gap-1.5 font-medium ${
                    couponMessage.type === 'success' ? 'text-emerald-400' :
                    couponMessage.type === 'warning' ? 'text-amber-400' : 'text-rose-400'
                  }`}>
                    {couponMessage.type === 'success' ? <CheckCircle2 className="w-3.5 h-3.5" /> :
                     couponMessage.type === 'warning' ? <AlertTriangle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                    {couponMessage.text}
                  </div>
                )}
              </div>}

              {/* License key email — Auth ON: taken from the account (the field
                  only appears if that email is missing). Auth OFF: guest
                  checkout always shows the email input. */}
              {(!authPageEnabled || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Email Address {isPreBooking ? '(Optional for Receipt)' : '(Required for License Key)'}
                  </label>
                  <input
                    type="email"
                    placeholder="your.email@example.com"
                    value={manualEmail}
                    onChange={(e) => setManualEmail(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 focus:border-emerald-500 text-white text-sm rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  />
                </div>
              )}

            </div>

            {/* Right Summary Column */}
            <div className="md:col-span-5 flex flex-col justify-between glass border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl glass-glow">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-4 pb-3 border-b border-white/10 flex items-center justify-between">
                  <span>{isPreBooking ? 'Pre-Booking Summary' : 'Order Summary'}</span>
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                </h3>

                <div className="space-y-3 text-xs mb-6">
                  <div className="flex justify-between text-slate-400">
                    <span>Product</span>
                    <span className="text-white font-semibold text-right">
                      {selectedProduct ? selectedProduct.name : 'Not selected'}
                    </span>
                  </div>

                  <div className="flex justify-between text-slate-400">
                    <span>Duration</span>
                    <span className="text-white font-semibold">
                      {selectedDuration ? `${selectedDuration.name} (${selectedDuration.unit})` : 'Not selected'}
                    </span>
                  </div>

                  <div className="flex justify-between text-slate-400">
                    <span>{isPreBooking ? 'Base Price' : 'Price'}</span>
                    <span className="text-slate-200 font-mono font-medium">
                      ₹{currentPrice}
                    </span>
                  </div>

                  {!isPreBooking && <>
                    <div className="flex justify-between text-slate-400"><span>Subtotal</span><span className="text-slate-200 font-mono">₹{checkoutBasePrice}</span></div>
                  </>}

                  {discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-400 font-medium pt-1 border-t border-white/10">
                      <span>Discount ({appliedCoupon?.code})</span>
                      <span className="font-mono">-₹{discountAmount}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-slate-400 pt-1">
                    <span>Delivery Mode</span>
                    <span className="text-emerald-400 font-semibold flex items-center gap-1">
                      <Zap className="w-3 h-3" /> {isPreBooking ? 'Reserved on Release' : 'Instant Key'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Total Display Box */}
              <div>
                <div className="p-4 rounded-2xl glass border border-white/10 mb-5 text-center">
                  <span className="text-xs uppercase font-semibold text-slate-400 tracking-wider">Total Payable</span>
                  <div className="mt-1 flex items-center justify-center gap-2">
                    {discountAmount > 0 && (
                      <span className="text-sm text-slate-500 line-through font-mono">
                        ₹{checkoutBasePrice}
                      </span>
                    )}
                    <span className="text-3xl font-extrabold text-emerald-400 font-mono tracking-tight">
                      ₹{finalAmount}
                    </span>
                  </div>
                </div>

                {/* Purchase Button */}
                <button
                  type="button"
                  onClick={handleInitiatePayment}
                  disabled={!selectedProductId || !selectedDurationId || finalAmount <= 0 || (isPreBooking && !preBookingOpen) || isProcessing}
                  className="w-full group relative flex items-center justify-center gap-2.5 px-6 py-4 rounded-2xl font-bold text-sm text-slate-950 bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/35 transition-all duration-200 active:scale-[0.98]"
                >
                  {isProcessing ? (
                    <>
                      <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                      <span>Confirming Payment...</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4 group-hover:scale-110 transition-transform" />
                      <span>{isPreBooking ? 'Pay Full Amount & Pre-Book' : 'Complete Purchase'}</span>
                      <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
                </button>

                <p className="mt-3 text-[11px] text-center text-slate-500 flex items-center justify-center gap-1">
                  <Lock className="w-3 h-3 text-slate-400" />
                  Secure UPI payment — verified before your key is delivered
                </p>
              </div>

            </div>

          </div>

        </div>

      </div>

      {/* UPI QR Checkout Modal (scan & pay, live verification) */}
      {famCheckout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xl animate-fadeIn">
          <div className="bg-white/5 border border-white/10 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative text-center glass-deep glass-glow">
            <button
              onClick={closeFamCheckout}
              className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 border border-white/10 text-slate-400 hover:text-white hover:bg-white/10 transition-all"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center mx-auto mb-4">
              <Zap className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white">Pay ₹{famCheckout.amount ?? finalAmount} via UPI</h3>
            <p className="mt-1 text-xs text-slate-400">
              {selectedProduct?.name} · {selectedDuration?.name}
            </p>

            <div className="my-3 flex flex-col items-center gap-2">
              {famCheckout.qrUrl ? (
                <>
                  <div className="p-3 rounded-2xl bg-white border border-white/20 shadow-2xl shadow-orange-500/10">
                    <img src={`/api/qr-image?url=${encodeURIComponent(famCheckout.qrUrl)}`} alt="UPI Payment QR" className="w-40 h-40 object-contain" />
                  </div>
                  <div className="flex items-center gap-2 text-orange-400 text-xs font-bold">
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Scan with GPay / PhonePe / Paytm</span>
                  </div>
                  <p className="text-[10px] text-slate-400 text-center leading-relaxed">
                    Open any UPI app → Scan this QR → Pay
                  </p>
                </>
              ) : (
                <div className="text-center py-3">
                  <p className="text-sm text-slate-400 mb-1">Preparing payment QR...</p>
                  <p className="text-[10px] text-slate-500">QR code will appear shortly</p>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2">
              {famCheckout.qrUrl && (
                <button
                  type="button"
                  onClick={handleDownloadQr}
                  disabled={qrSentState === 'sending'}
                  className="w-full py-2.5 rounded-2xl bg-orange-500 hover:bg-orange-400 text-black font-bold text-xs shadow-lg shadow-orange-500/30 flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  {qrSentState === 'sending' ? 'Sending to your Telegram chat…' : 'Download QR Code'}
                </button>
              )}

              {/* One-line delivery status — replaces the old Save QR card.
                  Emoji ticks are replaced with lucide SVG icons. */}
              {qrSentState !== 'idle' && (
                <p className={`text-[11px] font-bold text-center leading-relaxed flex items-center justify-center gap-1.5 ${
                  qrSentState === 'sent' || qrSentState === 'saved' ? 'text-emerald-400' :
                  qrSentState === 'failed' ? 'text-rose-400' : 'text-orange-400'
                }`}>
                  {(qrSentState === 'sent' || qrSentState === 'saved') && (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  {qrSentState === 'failed' && (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {qrSentState === 'sending' && 'Sending the QR code to your Telegram chat…'}
                    {qrSentState === 'sent' && 'QR code sent to your Telegram chat — open the chat, long-press the image and choose “Save to Gallery”.'}
                    {qrSentState === 'saved' && 'QR code saved to your device.'}
                    {qrSentState === 'failed' && 'Could not send the QR code. Please try again or contact support.'}
                  </span>
                </p>
              )}
              <button
                onClick={closeFamCheckout}
                className="w-full py-2.5 rounded-xl btn-glass text-slate-400 hover:text-white hover:bg-white/10 border border-white/10 text-xs font-bold"
              >
                Cancel Payment
              </button>
            </div>

            <div className="mt-4 flex items-center justify-center gap-2 text-xs">
              {!famExpired ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-slate-400">{famStatusText || 'Waiting for your UPI payment...'}</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                  <span className="text-rose-400">Payment window expired. Start a new order to try again.</span>
                </>
              )}
            </div>
            <p className="mt-2 text-[10px] text-slate-500">Do not close this screen until payment completes — the key is delivered automatically once verified.</p>
          </div>
        </div>
      )}

      {/* Free Trial Modal Popup */}
      {freeTrialCardVisible && showTrialModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xl animate-fadeIn">
          <div className={`w-full max-w-lg bg-white/5 border border-white/10 rounded-3xl shadow-2xl relative overflow-hidden glass-deep glass-glow ${claimedTrialResult ? 'flex flex-col h-[min(760px,calc(100dvh-24px))] sm:h-[min(760px,calc(100dvh-40px))]' : 'p-6 sm:p-8'}`}>
            
            <button
              onClick={() => setShowTrialModal(false)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 border border-white/10 text-slate-400 hover:text-white hover:bg-white/10 transition-all"
            >
              <X className="w-4 h-4" />
            </button>

            {!claimedTrialResult ? (
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0"><Gift className="w-5 h-5" /></div>
                  <div>
                    <h3 className="text-base font-bold text-white">Free Trial Access</h3>
                    <p className="text-xs text-slate-400">Redeem the manual trial code shared by the admin.</p>
                  </div>
                </div>

                {trialErrorMessage && <div className="p-3 mb-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-medium">{trialErrorMessage}</div>}

                <form onSubmit={handleRedeemTrialCode} className="space-y-4 my-2">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">Enter Trial Code</label>
                      <input type="text" placeholder="e.g. TRIAL-OS-8X92-A2K4" value={trialInputCode} onChange={(e) => setTrialInputCode(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500 uppercase tracking-wider font-bold" />
                      <p className="text-[11px] text-slate-500 mt-1">Type or paste the trial code given to you by the Admin.</p>
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">Your Email Address (Optional)</label>
                      <input type="email" placeholder="user@example.com" value={trialUserEmail || userEmail} onChange={(e) => setTrialUserEmail(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white font-medium text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500" />
                    </div>
                    <button type="submit" className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2"><Zap className="w-4 h-4" /><span>Activate Trial Code</span></button>
                </form>
              </div>
            ) : (
              /* TRIAL SUCCESS CARD (ANIMATED WITH MOTION, LOGO & APK DOWNLOAD) */
              <motion.div
                initial={{ opacity: 0, scale: 0.88, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: 'spring', damping: 18, stiffness: 220 }}
                className="flex flex-col min-h-0 flex-1"
              >
                <div className="shrink-0 px-6 sm:px-8 pt-6 sm:pt-8 pb-4 text-center">
                  {/* Animated Success Icon with Ripples */}
                  <div className="relative inline-block mb-3">
                    <span className="absolute inset-0 rounded-full bg-emerald-500/30 animate-ping opacity-75" />
                    <span className="absolute -inset-2 rounded-full bg-emerald-500/20 animate-pulse blur-md" />

                    <motion.div 
                      initial={{ scale: 0, rotate: -45 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: 'spring', damping: 12, stiffness: 200, delay: 0.15 }}
                      className="relative z-10 w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-400 via-teal-400 to-cyan-500 text-slate-950 flex items-center justify-center mx-auto shadow-xl shadow-emerald-500/30"
                    >
                      <CheckCircle2 className="w-9 h-9 stroke-[2.5]" />
                    </motion.div>
                  </div>

                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.25 }}
                  >
                    <span className="inline-flex items-center gap-1.5 text-[10px] uppercase font-extrabold tracking-widest text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20 shadow-sm mb-2">
                      <Zap className="w-3.5 h-3.5" />
                      Trial Activated Successfully
                    </span>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-1.5">{claimedTrialResult.productName}</h3>
                    <p className="text-xs text-slate-400 mt-1">{claimedTrialResult.durationName} • Ref: <span className="font-mono text-emerald-300 font-bold">{claimedTrialResult.orderId}</span></p>
                  </motion.div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 sm:px-8 pb-4" style={{ scrollbarGutter: 'stable' }}>

                {/* Trial Key Container with Blur Toggle & Copy */}
                <motion.div 
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.35 }}
                  className="p-4 rounded-2xl bg-white/5 border border-white/10 mb-6 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs text-slate-400 font-bold uppercase tracking-wider">
                    <span>Your Trial License Key</span>
                    <button
                      type="button"
                      onClick={() => setShowTrialKeyText(!showTrialKeyText)}
                      className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 text-[11px] normal-case font-bold"
                    >
                      {showTrialKeyText ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showTrialKeyText ? 'Hide Key' : 'Reveal Key'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 overflow-hidden bg-white/5 border border-white/10 p-3 rounded-xl relative">
                    <code className={`min-w-0 flex-1 block font-mono text-sm font-bold text-emerald-400 tracking-wide whitespace-nowrap overflow-hidden text-ellipsis transition-all ${!showTrialKeyText ? 'blur-sm select-none pointer-events-none opacity-60' : 'select-all'}`}>
                      {claimedTrialResult.key}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        const keyText = claimedTrialResult.key;
                        try {
                          navigator.clipboard.writeText(keyText).then(() => {
                            setCopiedTrialKey(true);
                            setTimeout(() => setCopiedTrialKey(false), 2000);
                          }).catch(() => {
                            const ta = document.createElement('textarea');
                            ta.value = keyText;
                            ta.style.position = 'fixed';
                            ta.style.opacity = '0';
                            document.body.appendChild(ta);
                            ta.select();
                            document.execCommand('copy');
                            document.body.removeChild(ta);
                            setCopiedTrialKey(true);
                            setTimeout(() => setCopiedTrialKey(false), 2000);
                          });
                        } catch {
                          const ta = document.createElement('textarea');
                          ta.value = keyText;
                          ta.style.position = 'fixed';
                          ta.style.opacity = '0';
                          document.body.appendChild(ta);
                          ta.select();
                          document.execCommand('copy');
                          document.body.removeChild(ta);
                          setCopiedTrialKey(true);
                          setTimeout(() => setCopiedTrialKey(false), 2000);
                        }
                      }}
                      className={`shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all shadow-md ${copiedTrialKey ? 'bg-emerald-500 text-slate-950 shadow-emerald-500/20' : 'bg-white/10 hover:bg-white/20 text-white border border-white/10'}`}
                      title="Copy Trial Key"
                    >
                      {copiedTrialKey ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedTrialKey ? 'Copied!' : 'Copy'}</span>
                    </button>
                  </div>
                </motion.div>

                {/* Product APK Download Links */}
                {(() => {
                  const trialProduct = products.find(p => p.id === claimedTrialResult.productId);
                  const trialApkLinks = trialProduct?.apkLinks || [];
                  if (trialApkLinks.length === 0) return null;
                  return (
                    <>
                      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }} className="mb-6 p-5 rounded-2xl bg-gradient-to-r from-teal-950/80 to-slate-950 border border-teal-500/30 text-left relative overflow-hidden">
                        <div className="flex flex-col gap-4">
                          <div className="flex items-start gap-3 min-w-0 w-full">
                            <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/20 overflow-hidden shrink-0 p-0.5 shadow-md flex items-center justify-center">
                              <img src={productLogos?.[claimedTrialResult.productId] || websiteLogoUrl || '/logo.jpg'} alt={`${claimedTrialResult.productName} Logo`} className="w-full h-full object-cover rounded-xl" />
                            </div>
                            <div className="min-w-0 flex-1"><h4 className="text-sm font-bold text-white leading-tight">Download APK Files</h4><p className="text-xs text-slate-400 mt-1 leading-relaxed">Download the APK version you need for this product.</p></div>
                          </div>
                          <div className="space-y-2">
                            {trialApkLinks.map(link => (
                              <a key={link.id} href={link.url} target="_blank" rel="noopener noreferrer" className="w-full flex flex-col gap-2.5 p-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors">
                                <div className="flex flex-col items-start gap-1"><span className="text-xs font-bold text-white break-words">{link.name}</span>{link.version && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">{link.version}</span>}</div><span className="w-full text-center px-3 py-2 rounded-lg bg-teal-400 text-slate-950 text-[10px] font-bold">Download APK</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    </>
                  );
                })()}

                </div>
                <div className="shrink-0 border-t border-white/10 px-6 sm:px-8 py-3 space-y-2">
                  {setupChannelUrl?.trim() && <a href={setupChannelUrl.trim()} target="_blank" rel="noopener noreferrer" className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs border border-emerald-400 transition-all shadow-lg shadow-emerald-500/20">Setup Guide</a>}
                <button
                  onClick={() => setShowTrialModal(false)}
                  className="w-full py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition-all active:scale-[0.98] border border-white/10"
                >
                  Done & Close
                </button>
                </div>
              </motion.div>
            )}

          </div>
        </div>
      )}

      <AnimatePresence>
        {checkoutNotice && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-5 backdrop-blur-2xl"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="checkout-notice-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ type: 'spring', damping: 22, stiffness: 280 }}
              className="w-full max-w-sm overflow-hidden rounded-3xl border border-white/10 bg-white/5 shadow-2xl shadow-black/60 glass"
            >
              <div className="h-1 bg-gradient-to-r from-amber-400 via-emerald-400 to-cyan-400" />
              <div className="p-6">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-emerald-500/10 text-emerald-400">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <h3 id="checkout-notice-title" className="text-lg font-black text-white">{checkoutNotice.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{checkoutNotice.message}</p>
                <button
                  type="button"
                  onClick={() => setCheckoutNotice(null)}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-950/40 transition hover:bg-emerald-400 active:scale-[0.98]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Got it
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
};
