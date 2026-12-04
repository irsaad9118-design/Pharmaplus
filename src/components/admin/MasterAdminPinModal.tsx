import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ShieldCheck, Lock, X, AlertCircle, Delete } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePharmacy } from '../../context/PharmacyContext';
import {
  ADMIN_PIN_LENGTH,
  ADMIN_MAX_ATTEMPTS,
  ADMIN_LOCKOUT_SECONDS,
  getAdminLockoutStatus,
  syncAdminLockoutFromServer,
  AdminLockoutStatus
} from '../../utils/adminLockout';

interface MasterAdminPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const MasterAdminPinModal: React.FC<MasterAdminPinModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const { superAdminLogin, navigateToSuperAdmin } = useAuth();
  const { addToast } = usePharmacy();

  const [pinDigits, setPinDigits] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [shakeError, setShakeError] = useState<boolean>(false);
  const [lockoutStatus, setLockoutStatus] = useState<AdminLockoutStatus>(() => getAdminLockoutStatus());

  const autoSubmitTimerRef = useRef<number | null>(null);
  const isSubmittingRef = useRef<boolean>(false);

  // Sync lockout status from local storage and server whenever modal opens
  useEffect(() => {
    if (!isOpen) {
      if (autoSubmitTimerRef.current) {
        window.clearTimeout(autoSubmitTimerRef.current);
        autoSubmitTimerRef.current = null;
      }
      isSubmittingRef.current = false;
      return;
    }

    setPinDigits('');
    setErrorMsg(null);
    setShakeError(false);
    setLockoutStatus(getAdminLockoutStatus());

    fetch('/api/auth/super-admin/lockout-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.locked === 'boolean') {
          const synced = syncAdminLockoutFromServer(
            data.locked,
            data.retryAfterSeconds,
            data.attemptsRemaining
          );
          setLockoutStatus(synced);
        }
      })
      .catch(() => {
        // Offline: rely on sessionStorage lockout state
      });
  }, [isOpen]);

  // Live 1-second countdown timer during 30-second brute-force lockout
  useEffect(() => {
    if (!isOpen || !lockoutStatus.locked) return;

    const timer = window.setInterval(() => {
      const latest = getAdminLockoutStatus();
      setLockoutStatus(latest);
      if (!latest.locked) {
        setErrorMsg(null);
        window.clearInterval(timer);
      }
    }, 250);

    return () => window.clearInterval(timer);
  }, [isOpen, lockoutStatus.locked]);

  const triggerVerify = useCallback(
    async (candidatePin: string) => {
      if (isSubmittingRef.current) return;
      const currentLockout = getAdminLockoutStatus();
      if (currentLockout.locked) {
        setLockoutStatus(currentLockout);
        setPinDigits('');
        return;
      }
      if (candidatePin.length !== ADMIN_PIN_LENGTH) return;

      isSubmittingRef.current = true;
      setIsVerifying(true);
      setErrorMsg(null);

      const res = await superAdminLogin(candidatePin);

      setIsVerifying(false);
      isSubmittingRef.current = false;

      if (res.success) {
        setPinDigits('');
        setLockoutStatus(getAdminLockoutStatus());
        addToast({
          type: 'success',
          title: 'Admin Hub Unlocked',
          message: 'PharmPulse SaaS Super Admin Hub ready.'
        });
        onClose();
        if (onSuccess) {
          onSuccess();
        } else {
          navigateToSuperAdmin();
        }
        return;
      }

      // Wrong PIN: shake, clear dots, update brute-force lockout state
      setPinDigits('');
      setShakeError(true);
      window.setTimeout(() => setShakeError(false), 420);

      const updatedStatus = getAdminLockoutStatus();
      setLockoutStatus(updatedStatus);

      if (updatedStatus.locked || res.locked) {
        setErrorMsg(
          `Too many incorrect attempts. Locked for ${updatedStatus.remainingSeconds || ADMIN_LOCKOUT_SECONDS}s.`
        );
      } else {
        setErrorMsg(
          res.error ||
            `Incorrect PIN · ${updatedStatus.attemptsRemaining} attempt${updatedStatus.attemptsRemaining === 1 ? '' : 's'} remaining`
        );
      }
    },
    [superAdminLogin, addToast, onClose, onSuccess, navigateToSuperAdmin]
  );

  const handleDigitPress = useCallback(
    (digit: string) => {
      if (isVerifying || lockoutStatus.locked || isSubmittingRef.current) return;
      if (!/^\d$/.test(digit)) return;

      setErrorMsg(null);
      setPinDigits((prev) => {
        if (prev.length >= ADMIN_PIN_LENGTH) return prev;
        const next = prev + digit;
        if (next.length === ADMIN_PIN_LENGTH) {
          if (autoSubmitTimerRef.current) {
            window.clearTimeout(autoSubmitTimerRef.current);
          }
          autoSubmitTimerRef.current = window.setTimeout(() => {
            triggerVerify(next);
          }, 110);
        }
        return next;
      });
    },
    [isVerifying, lockoutStatus.locked, triggerVerify]
  );

  const handleBackspace = useCallback(() => {
    if (isVerifying || lockoutStatus.locked) return;
    if (autoSubmitTimerRef.current) {
      window.clearTimeout(autoSubmitTimerRef.current);
      autoSubmitTimerRef.current = null;
    }
    setPinDigits((prev) => prev.slice(0, -1));
    setErrorMsg(null);
  }, [isVerifying, lockoutStatus.locked]);

  const handleClear = useCallback(() => {
    if (isVerifying || lockoutStatus.locked) return;
    if (autoSubmitTimerRef.current) {
      window.clearTimeout(autoSubmitTimerRef.current);
      autoSubmitTimerRef.current = null;
    }
    setPinDigits('');
    setErrorMsg(null);
  }, [isVerifying, lockoutStatus.locked]);

  // Keyboard support for physical numeric entry, Backspace, Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (lockoutStatus.locked || isVerifying) return;

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigitPress(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Delete') {
        e.preventDefault();
        handleClear();
      } else if (e.key === 'Enter' && pinDigits.length === ADMIN_PIN_LENGTH) {
        e.preventDefault();
        triggerVerify(pinDigits);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, lockoutStatus.locked, isVerifying, pinDigits, onClose, handleDigitPress, handleBackspace, handleClear, triggerVerify]);

  if (!isOpen) return null;

  const isLocked = lockoutStatus.locked;
  const countdownProgress = isLocked
    ? Math.max(0, Math.min(100, (lockoutStatus.remainingSeconds / ADMIN_LOCKOUT_SECONDS) * 100))
    : 0;
  const formattedTimer = `00:${String(lockoutStatus.remainingSeconds).padStart(2, '0')}`;

  return (
    <div
      id="master-admin-pin-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-pin-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-150 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm bg-slate-900 border border-slate-700/80 rounded-2xl p-6 shadow-2xl text-slate-100 relative space-y-5">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Admin Login"
          className="absolute top-4 right-4 w-9 h-9 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="text-center space-y-2 pt-1">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto border transition-colors ${
              isLocked
                ? 'bg-rose-950/80 border-rose-500/40 text-rose-400'
                : 'bg-slate-800 border-slate-700 text-teal-400'
            }`}
          >
            {isLocked ? <Lock className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
          </div>
          <div>
            <h3 id="admin-pin-modal-title" className="text-base font-bold text-white tracking-tight">
              Super Admin Access
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {isLocked
                ? 'Temporarily locked after 3 failed attempts'
                : 'Enter 6-digit master PIN to continue'}
            </p>
          </div>
        </div>

        {/* Masked 6-Dot Indicator OR Lockout Countdown */}
        {isLocked ? (
          <div
            id="admin-lockout-banner"
            className="rounded-xl bg-rose-950/50 border border-rose-800/70 p-4 text-center space-y-2.5"
          >
            <div className="text-xs font-medium text-rose-300">
              Brute-force protection active
            </div>
            <div className="text-3xl font-bold font-mono tabular-nums text-white tracking-wider">
              {formattedTimer}
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-rose-500 transition-all duration-200 ease-linear"
                style={{ width: `${countdownProgress}%` }}
              />
            </div>
            <p className="text-[11px] text-rose-300/80">
              Please wait {lockoutStatus.remainingSeconds} second{lockoutStatus.remainingSeconds === 1 ? '' : 's'} before retrying.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* 6 Masked PIN Dots — digits are never displayed */}
            <div
              aria-label={`Entered ${pinDigits.length} of ${ADMIN_PIN_LENGTH} digits`}
              className={`flex items-center justify-center gap-3 py-3 transition-transform ${
                shakeError ? 'animate-bounce' : ''
              }`}
            >
              {Array.from({ length: ADMIN_PIN_LENGTH }).map((_, idx) => {
                const isFilled = pinDigits.length > idx;
                return (
                  <span
                    key={idx}
                    className={`w-3.5 h-3.5 rounded-full border transition-all duration-150 ${
                      shakeError
                        ? 'bg-rose-500 border-rose-400'
                        : isFilled
                        ? 'bg-teal-400 border-teal-300 scale-110 shadow-sm shadow-teal-400/50'
                        : 'bg-slate-950 border-slate-600'
                    }`}
                  />
                );
              })}
            </div>

            {/* Attempt / Error Feedback */}
            <div className="min-h-[20px] flex items-center justify-center text-center">
              {errorMsg ? (
                <p className="text-xs text-rose-400 font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errorMsg}</span>
                </p>
              ) : isVerifying ? (
                <p className="text-xs text-teal-400 font-medium">Verifying master PIN...</p>
              ) : (
                <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {lockoutStatus.attempts > 0
                    ? `${lockoutStatus.attemptsRemaining} of ${ADMIN_MAX_ATTEMPTS} attempts remaining`
                    : 'Masked entry · Auto-lock enabled'}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Tactile 3x4 Masked Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2.5 max-w-[264px] mx-auto">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={isLocked || isVerifying}
              onClick={() => handleDigitPress(digit)}
              className="h-12 rounded-xl bg-slate-950 hover:bg-slate-800 active:bg-teal-600/30 border border-slate-800 hover:border-slate-600 text-lg font-semibold font-mono tabular-nums text-white transition-colors flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            disabled={isLocked || isVerifying || pinDigits.length === 0}
            onClick={handleClear}
            className="h-12 rounded-xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-400 hover:text-white transition-colors flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            Clear
          </button>

          <button
            type="button"
            disabled={isLocked || isVerifying}
            onClick={() => handleDigitPress('0')}
            className="h-12 rounded-xl bg-slate-950 hover:bg-slate-800 active:bg-teal-600/30 border border-slate-800 hover:border-slate-600 text-lg font-semibold font-mono tabular-nums text-white transition-colors flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            0
          </button>

          <button
            type="button"
            disabled={isLocked || isVerifying || pinDigits.length === 0}
            onClick={handleBackspace}
            aria-label="Delete last digit"
            className="h-12 rounded-xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white transition-colors flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <Delete className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
