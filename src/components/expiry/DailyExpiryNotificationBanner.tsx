import React, { useState } from 'react';
import { usePharmacy } from '../../context/PharmacyContext';
import { 
  AlertOctagon, 
  ShieldAlert, 
  RotateCcw, 
  ArrowRight, 
  X, 
  CheckCircle2, 
  Clock, 
  MapPin, 
  ChevronRight,
  Eye,
  Sparkles
} from 'lucide-react';

interface DailyExpiryNotificationBannerProps {
  onOpenDetailsModal?: () => void;
}

export const DailyExpiryNotificationBanner: React.FC<DailyExpiryNotificationBannerProps> = ({
  onOpenDetailsModal
}) => {
  const { 
    expiredItemsCount, 
    criticalExpiringCount, 
    expiredItemsList,
    isDailyExpiryBannerDismissed, 
    dismissDailyExpiryBanner,
    quarantineAllExpired,
    setActiveTab,
    dailyExpiryNotificationEnabled
  } = usePharmacy();

  const [isQuarantining, setIsQuarantining] = useState<boolean>(false);

  // If daily notification is disabled or banner is dismissed, or no expired/critical items -> don't show
  if (!dailyExpiryNotificationEnabled || isDailyExpiryBannerDismissed) {
    return null;
  }

  // Only display if there are expired or critically expiring items
  if (expiredItemsCount === 0 && criticalExpiringCount === 0) {
    return null;
  }

  const handleReviewClick = () => {
    setActiveTab('expiry');
  };

  const handleQuarantineAll = () => {
    setIsQuarantining(true);
    setTimeout(() => {
      quarantineAllExpired();
      setIsQuarantining(false);
    }, 200);
  };

  return (
    <div 
      id="daily-expiry-notification-banner"
      className="bg-gradient-to-r from-rose-950 via-slate-900 to-rose-900 text-white border-b border-rose-800/80 shadow-md relative z-30 transition-all duration-300"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        
        {/* Left: Icon & Alert Message */}
        <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="p-1.5 sm:p-2 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 shrink-0">
            <AlertOctagon className="w-5 h-5 sm:w-5.5 sm:h-5.5 animate-pulse text-rose-400" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black tracking-wider uppercase">
                Daily Expiry Alert
              </span>
              <span className="text-xs font-semibold text-rose-200">
                Morning Dispensary Safety Check
              </span>
            </div>

            <p className="text-xs sm:text-sm text-slate-200 mt-0.5 font-medium">
              {expiredItemsCount > 0 ? (
                <>
                  <strong className="text-rose-400 font-bold">{expiredItemsCount} medicine batch(es)</strong> have expired and must be removed from dispensing racks immediately.
                </>
              ) : (
                <>
                  <strong className="text-amber-400 font-bold">{criticalExpiringCount} medicine(s)</strong> are expiring in ≤ 30 days (Red Alert tier).
                </>
              )}
            </p>
          </div>
        </div>

        {/* Right: Actions & Dismiss */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0 self-end sm:self-auto">
          {expiredItemsCount > 0 && (
            <button
              type="button"
              onClick={handleQuarantineAll}
              disabled={isQuarantining}
              id="banner-quarantine-all-btn"
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white border border-rose-400/40 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Isolate all expired medicines to Quarantine Bay so they cannot be billed at POS"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{isQuarantining ? 'Quarantining...' : `Quarantine All (${expiredItemsCount})`}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleReviewClick}
            id="banner-review-expired-btn"
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <span>Review Expiry Center</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          {onOpenDetailsModal && expiredItemsCount > 0 && (
            <button
              type="button"
              onClick={onOpenDetailsModal}
              id="banner-view-details-btn"
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/15 text-slate-300 border border-white/10 transition-all cursor-pointer"
              title="View expired batch list and rack positions"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={dismissDailyExpiryBanner}
            id="banner-dismiss-btn"
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Dismiss notification for today"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

      </div>
    </div>
  );
};
