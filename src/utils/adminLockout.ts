/**
 * Admin Brute-Force Protection & Auto-Lock Configuration
 * Enforces 3 consecutive failed attempts -> 30-second lockout countdown.
 */

export const ADMIN_PIN_LENGTH = 6;
export const ADMIN_MAX_ATTEMPTS = 3;
export const ADMIN_LOCKOUT_SECONDS = 30;
export const ADMIN_AUTO_LOCK_SECONDS = 300; // 5 minutes of inactivity
export const ADMIN_HIDDEN_AUTO_LOCK_SECONDS = 60; // 1 minute when tab is hidden

const LOCKOUT_STORAGE_KEY = 'pharmpulse_admin_lockout_v1';

interface StoredLockoutState {
  attempts: number;
  lockoutUntil: number;
}

export interface AdminLockoutStatus {
  attempts: number;
  locked: boolean;
  remainingSeconds: number;
  attemptsRemaining: number;
}

let memoryState: StoredLockoutState = { attempts: 0, lockoutUntil: 0 };

function readRawState(): StoredLockoutState {
  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(LOCKOUT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          typeof parsed?.attempts === 'number' &&
          typeof parsed?.lockoutUntil === 'number'
        ) {
          memoryState = {
            attempts: Math.max(0, parsed.attempts),
            lockoutUntil: Math.max(0, parsed.lockoutUntil)
          };
          return memoryState;
        }
      }
    }
  } catch {
    // Fallback to memoryState
  }
  return memoryState;
}

function writeRawState(next: StoredLockoutState): void {
  memoryState = next;
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (next.attempts === 0 && next.lockoutUntil === 0) {
        sessionStorage.removeItem(LOCKOUT_STORAGE_KEY);
      } else {
        sessionStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(next));
      }
    }
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function getAdminLockoutStatus(): AdminLockoutStatus {
  const now = Date.now();
  const state = readRawState();

  if (state.lockoutUntil > now) {
    const remainingSeconds = Math.ceil((state.lockoutUntil - now) / 1000);
    return {
      attempts: ADMIN_MAX_ATTEMPTS,
      locked: true,
      remainingSeconds,
      attemptsRemaining: 0
    };
  }

  // Lockout expired -> reset cleanly
  if (state.lockoutUntil > 0 && state.lockoutUntil <= now) {
    writeRawState({ attempts: 0, lockoutUntil: 0 });
    return {
      attempts: 0,
      locked: false,
      remainingSeconds: 0,
      attemptsRemaining: ADMIN_MAX_ATTEMPTS
    };
  }

  return {
    attempts: state.attempts,
    locked: false,
    remainingSeconds: 0,
    attemptsRemaining: Math.max(0, ADMIN_MAX_ATTEMPTS - state.attempts)
  };
}

export function recordAdminFailedAttempt(): AdminLockoutStatus {
  const current = getAdminLockoutStatus();
  if (current.locked) {
    return current;
  }

  const nextAttempts = current.attempts + 1;
  if (nextAttempts >= ADMIN_MAX_ATTEMPTS) {
    const lockoutUntil = Date.now() + ADMIN_LOCKOUT_SECONDS * 1000;
    writeRawState({ attempts: ADMIN_MAX_ATTEMPTS, lockoutUntil });
    return {
      attempts: ADMIN_MAX_ATTEMPTS,
      locked: true,
      remainingSeconds: ADMIN_LOCKOUT_SECONDS,
      attemptsRemaining: 0
    };
  }

  writeRawState({ attempts: nextAttempts, lockoutUntil: 0 });
  return {
    attempts: nextAttempts,
    locked: false,
    remainingSeconds: 0,
    attemptsRemaining: ADMIN_MAX_ATTEMPTS - nextAttempts
  };
}

export function syncAdminLockoutFromServer(
  locked?: boolean,
  retryAfterSeconds?: number,
  attemptsRemaining?: number
): AdminLockoutStatus {
  if (locked && typeof retryAfterSeconds === 'number' && retryAfterSeconds > 0) {
    const lockoutUntil = Date.now() + retryAfterSeconds * 1000;
    writeRawState({ attempts: ADMIN_MAX_ATTEMPTS, lockoutUntil });
    return {
      attempts: ADMIN_MAX_ATTEMPTS,
      locked: true,
      remainingSeconds: retryAfterSeconds,
      attemptsRemaining: 0
    };
  }

  if (typeof attemptsRemaining === 'number') {
    const attempts = Math.max(0, Math.min(ADMIN_MAX_ATTEMPTS, ADMIN_MAX_ATTEMPTS - attemptsRemaining));
    writeRawState({ attempts, lockoutUntil: 0 });
    return {
      attempts,
      locked: false,
      remainingSeconds: 0,
      attemptsRemaining: Math.max(0, attemptsRemaining)
    };
  }

  return getAdminLockoutStatus();
}

export function resetAdminLockout(): void {
  writeRawState({ attempts: 0, lockoutUntil: 0 });
}
