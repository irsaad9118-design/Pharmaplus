import React, { useState, useRef, useEffect } from 'react';
import { usePharmacy } from '../../context/PharmacyContext';
import { 
  Bell, 
  AlertOctagon, 
  ShieldAlert, 
  CheckCircle2, 
  Clock, 
  MapPin, 
  RotateCcw, 
  ChevronRight, 
  Plus, 
  X,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  ExternalLink
} from 'lucide-react';

export const DailyExpiryNotificationBell: React.FC = () => {
  const { 
    expiredItemsCount, 
    criticalExpiringCount, 
    expiredItemsList,
    dailyExpiryNotificationEnabled,
    setDailyExpiryNotificationEnabled,
    runDailyExpiryCheck,
    quarantineAllExpired,
    quarantineItem,
    addSampleExpiredItem,
    setActiveTab
  } = usePharmacy();

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleOpenExpiryCenter = () => {
    setIsOpen(false);
    setActiveTab('expiry');
  };

  const handleQuarantineAll = () => {
    quarantineAllExpired();
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        type="button"
        id="header-daily-expiry-bell-btn"
        onClick={() => setIsOpen(prev => !prev)}
        className={`relative p-2 sm:p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-center min-h-[36px] sm:min-h-[38px] ${
          expiredItemsCount > 0
            ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700/80 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 shadow-2xs'
            : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/70'
        }`}
        title={`Daily Expiry Notifications (${expiredItemsCount} expired)`}
      >
        <Bell className="w-4 h-4 sm:w-4.5 sm:h-4.5" />

        {/* Red Badge for Expired items */}
        {expiredItemsCount > 0 ? (
          <span className="absolute -top-1 -right-1 px-1.5 py-0.2 min-w-[18px] h-[18px] rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-xs animate-pulse">
            {expiredItemsCount}
          </span>
        ) : criticalExpiringCount > 0 ? (
          <span className="absolute -top-1 -right-1 px-1.5 py-0.2 min-w-[18px] h-[18px] rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-xs">
            {criticalExpiringCount}
          </span>
        ) : null}
      </button>

      {/* Dropdown Popover */}
      {isOpen && (
        <div 
          id="daily-expiry-dropdown-panel"
          className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150"
        >
          {/* Header */}
          <div className="p-3.5 sm:p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-850 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className={`p-1.5 rounded-lg ${expiredItemsCount > 0 ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400' : 'bg-teal-500/15 text-teal-600 dark:text-teal-400'}`}>
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  Daily Expiry Notifications
                </h4>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                  Automated shelf scan for safe dispensing
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Status Strip */}
          <div className="px-3.5 py-2 bg-slate-100/70 dark:bg-slate-800/60 border-b border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-[11px]">
            <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5 font-medium">
              <span className={`w-2 h-2 rounded-full ${dailyExpiryNotificationEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
              Daily Check: {dailyExpiryNotificationEnabled ? 'Active' : 'Muted'}
            </span>
            <button
              type="button"
              onClick={() => runDailyExpiryCheck(true)}
              className="text-[10px] font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Scan Now
            </button>
          </div>

          {/* Content Body: List of Expired Medicines */}
          <div className="max-h-72 overflow-y-auto p-3 space-y-2 divide-y divide-slate-100 dark:divide-slate-800/80">
            {expiredItemsCount === 0 ? (
              <div className="py-6 text-center text-slate-400">
                <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2 opacity-80" />
                <p className="font-bold text-slate-700 dark:text-slate-200 text-xs">
                  Zero Expired Medicines on Shelves
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-0.5">
                  All active inventory is within safe shelf-life limits. Daily check keeps dispensing compliant.
                </p>
                {criticalExpiringCount > 0 && (
                  <div className="mt-3 p-2 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-semibold">
                    ⚠️ {criticalExpiringCount} item(s) expiring within 30 days.
                  </div>
                )}
              </div>
            ) : (
              expiredItemsList.map(item => (
                <div key={item.id} className="pt-2 first:pt-0 flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-slate-900 dark:text-white truncate">
                        {item.brandName}
                      </span>
                      <span className="px-1.5 py-0.2 bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 rounded text-[10px] font-black uppercase font-mono">
                        Expired
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5 mt-0.5 font-mono">
                      <div>Batch: <strong className="text-slate-700 dark:text-slate-300">{item.batchNumber}</strong> (Exp: {item.expirationDate})</div>
                      <div className="flex items-center gap-1 text-[10px]">
                        <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                        <span>{item.locationShelf || item.rackNumber || 'Dispensary Shelf'}</span>
                        <span>•</span>
                        <span className="text-rose-600 dark:text-rose-400 font-bold">{item.stockQuantity ?? 0} {item.unit || 'units'}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => quarantineItem(item.id, 'Daily Expiry Check: Past expiration date')}
                    className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-bold shrink-0 transition-colors cursor-pointer"
                    title="Quarantine this item"
                  >
                    Quarantine
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Footer Actions */}
          <div className="p-3 bg-slate-50 dark:bg-slate-850 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
            {expiredItemsCount > 0 && (
              <button
                type="button"
                onClick={handleQuarantineAll}
                className="w-full py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Quarantine All Expired ({expiredItemsCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenExpiryCenter}
              className="w-full py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Go to Expiry Alert Center</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            {/* Notification Setting & Sample Item Buttons */}
            <div className="flex items-center justify-between pt-1 border-t border-slate-200/50 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={() => setDailyExpiryNotificationEnabled(!dailyExpiryNotificationEnabled)}
                className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
              >
                {dailyExpiryNotificationEnabled ? (
                  <ToggleRight className="w-4 h-4 text-emerald-500 inline" />
                ) : (
                  <ToggleLeft className="w-4 h-4 text-slate-400 inline" />
                )}
                <span>Daily Morning Alert: {dailyExpiryNotificationEnabled ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => addSampleExpiredItem()}
                className="text-[10px] text-teal-600 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                title="Add a sample expired medicine to verify the alert"
              >
                + Test Sample
              </button>
            </div>
          </div>

        </div>
      )}
    </div>
  );
};
