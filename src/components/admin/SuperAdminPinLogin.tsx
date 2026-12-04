import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ShieldCheck, Lock, AlertCircle, ChevronLeft, Delete } from 'lucide-react';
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

interface SuperAdminPinLoginProps {
  onSuccess?: () => void;
  onSwitchToStore?: () => void;
}

export const SuperAdminPinLogin: React.FC<SuperAdminPinLoginProps> = ({
  onSuccess,
  onSwitchToStore
}) => {
  const { superAdminLogin, isLoading } = useAuth();
  const { addToast } = usePharmacy();

  const [pinDigits, setPinDigits] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [shakeError, setShakeError] = useState<boolean>(false);
  const [lockoutStatus, setLockoutStatus] = useState<AdminLockoutStatus>(() => getAdminLockoutStatus());

  const autoSubmitTimerRef = useRef<number | null>(null);
  const isSubmittingRef = useRef<boolean>(false);

  // Sync lockout status from server on mount
  useEffect(() => {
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
      .catch(() => {});

    return () => {
      if (autoSubmitTimerRef.current) {
        window.clearTimeout(autoSubmitTimerRef.current);
      }
    };
  }, []);

  // Countdown tick during 30s lockout
  useEffect(() => {
    if (!lockoutStatus.locked) return;
    const timer = window.setInterval(() => {
      const latest = getAdminLockoutStatus();
      setLockoutStatus(latest);
      if (!latest.locked) {
        setErrorMessage(null);
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [lockoutStatus.locked]);

  const submitWithPin = useCallback(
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
      setErrorMessage(null);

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
        if (onSuccess) onSuccess();
        return;
      }

      setPinDigits('');
      setShakeError(true);
      window.setTimeout(() => setShakeError(false), 420);

      const updatedStatus = getAdminLockoutStatus();
      setLockoutStatus(updatedStatus);

      if (updatedStatus.locked || res.locked) {
        setErrorMessage(
          `Too many incorrect attempts. Locked for ${updatedStatus.remainingSeconds || ADMIN_LOCKOUT_SECONDS}s.`
        );
      } else {
        setErrorMessage(
          res.error ||
            `Incorrect PIN · ${updatedStatus.attemptsRemaining} attempt${updatedStatus.attemptsRemaining === 1 ? '' : 's'} remaining`
        );
      }
    },
    [superAdminLogin, addToast, onSuccess]
  );

  const handleDigitPress = useCallback(
    (digit: string) => {
      if (isVerifying || isLoading || lockoutStatus.locked || isSubmittingRef.current) return;
      if (!/^\d$/.test(digit)) return;

      setErrorMessage(null);
      setPinDigits((prev) => {
        if (prev.length >= ADMIN_PIN_LENGTH) return prev;
        const next = prev + digit;
        if (next.length === ADMIN_PIN_LENGTH) {
          if (autoSubmitTimerRef.current) {
            window.clearTimeout(autoSubmitTimerRef.current);
          }
          autoSubmitTimerRef.current = window.setTimeout(() => {
            submitWithPin(next);
          }, 110);
        }
        return next;
      });
    },
    [isVerifying, isLoading, lockoutStatus.locked, submitWithPin]
  );

  const handleDeleteDigit = useCallback(() => {
    if (isVerifying || isLoading || lockoutStatus.locked) return;
    if (autoSubmitTimerRef.current) {
      window.clearTimeout(autoSubmitTimerRef.current);
      autoSubmitTimerRef.current = null;
    }
    setPinDigits((prev) => prev.slice(0, -1));
    setErrorMessage(null);
  }, [isVerifying, isLoading, lockoutStatus.locked]);

  const handleClearPin = useCallback(() => {
    if (isVerifying || isLoading || lockoutStatus.locked) return;
    if (autoSubmitTimerRef.current) {
      window.clearTimeout(autoSubmitTimerRef.current);
      autoSubmitTimerRef.current = null;
    }
    setPinDigits('');
    setErrorMessage(null);
  }, [isVerifying, isLoading, lockoutStatus.locked]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lockoutStatus.locked || isVerifying || isLoading) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigitPress(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteDigit();
      } else if (e.key === 'Delete') {
        e.preventDefault();
        handleClearPin();
      } else if (e.key === 'Enter' && pinDigits.length === ADMIN_PIN_LENGTH) {
        e.preventDefault();
        submitWithPin(pinDigits);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lockoutStatus.locked, isVerifying, isLoading, pinDigits, handleDigitPress, handleDeleteDigit, handleClearPin, submitWithPin]);

  const isLocked = lockoutStatus.locked;
  const countdownProgress = isLocked
    ? Math.max(0, Math.min(100, (lockoutStatus.remainingSeconds / ADMIN_LOCKOUT_SECONDS) * 100))
    : 0;
  const formattedTimer = `00:${String(lockoutStatus.remainingSeconds).padStart(2, '0')}`;

  return (
    <div
      id="super-admin-gateway"
      className="min-h-screen min-h-[100dvh] bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6 text-slate-100 font-sans select-none"
    >
      <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onSwitchToStore}
            id="btn-return-store-login"
            className="text-xs font-medium text-slate-400 hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Store Login</span>
          </button>
        </div>

        <div className="text-center space-y-2">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto border transition-colors ${
              isLocked
                ? 'bg-rose-950/80 border-rose-500/40 text-rose-400'
                : 'bg-slate-800 border-slate-700 text-teal-400'
            }`}
          >
            {isLocked ? <Lock className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
          </div>
          <h1 className="text-lg font-bold tracking-tight text-white">
            PharmPulse SaaS Super Admin Hub
          </h1>
          <p className="text-xs text-slate-400">
            {isLocked
              ? 'Temporarily locked after 3 failed attempts'
              : 'Enter 6-digit master PIN to unlock'}
          </p>
        </div>

        {isLocked ? (
          <div className="rounded-xl bg-rose-950/50 border border-rose-800/70 p-4 text-center space-y-2.5">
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
            <div
              aria-label={`Entered ${pinDigits.length} of ${ADMIN_PIN_LENGTH} digits`}
              className={`flex items-center justify-center gap-3 py-3 transition-transform ${
                shakeError ? 'animate-bounce' : ''
              }`}
            >
              {Array.from({ length: ADMIN_PIN_LENGTH }).map((_, idx) => {
                const filled = pinDigits.length > idx;
                return (
                  <span
                    key={idx}
                    className={`w-3.5 h-3.5 rounded-full border transition-all duration-150 ${
                      shakeError
                        ? 'bg-rose-500 border-rose-400'
                        : filled
                        ? 'bg-teal-400 border-teal-300 scale-110 shadow-sm shadow-teal-400/50'
                        : 'bg-slate-950 border-slate-600'
                    }`}
                  />
                );
              })}
            </div>

            <div className="min-h-[20px] flex items-center justify-center text-center">
              {errorMessage ? (
                <p className="text-xs text-rose-400 font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errorMessage}</span>
                </p>
              ) : isVerifying || isLoading ? (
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

        <div className="grid grid-cols-3 gap-2.5 max-w-[264px] mx-auto">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => handleDigitPress(num)}
              disabled={isLocked || isVerifying || isLoading}
              className="h-12 rounded-xl bg-slate-950 hover:bg-slate-800 active:bg-teal-600/30 border border-slate-800 hover:border-slate-600 text-lg font-semibold font-mono tabular-nums text-white transition-colors flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              {num}
            </button>
          ))}

          <button
            type="button"
            onClick={handleClearPin}
            disabled={isLocked || isVerifying || isLoading || pinDigits.length === 0}
            className="h-12 rounded-xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-400 hover:text-white transition-colors flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Clear
          </button>

          <button
            type="button"
            onClick={() => handleDigitPress('0')}
            disabled={isLocked || isVerifying || isLoading}
            className="h-12 rounded-xl bg-slate-950 hover:bg-slate-800 active:bg-teal-600/30 border border-slate-800 hover:border-slate-600 text-lg font-semibold font-mono tabular-nums text-white transition-colors flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleDeleteDigit}
            disabled={isLocked || isVerifying || isLoading || pinDigits.length === 0}
            aria-label="Delete last digit"
            className="h-12 rounded-xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white transition-colors flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <Delete className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
