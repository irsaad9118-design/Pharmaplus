import React, { useState, useMemo } from 'react';
import { usePharmacy } from '../../context/PharmacyContext';
import { 
  AlertOctagon, 
  ShieldAlert, 
  X, 
  MapPin, 
  Search, 
  CheckCircle2, 
  ExternalLink,
  Package,
  Clock,
  RotateCcw
} from 'lucide-react';

interface DailyExpiryDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DailyExpiryDetailsModal: React.FC<DailyExpiryDetailsModalProps> = ({
  isOpen,
  onClose
}) => {
  const { 
    expiredItemsList, 
    quarantineItem, 
    quarantineAllExpired, 
    setActiveTab,
    runDailyExpiryCheck
  } = usePharmacy();

  const [searchTerm, setSearchTerm] = useState('');

  const filteredItems = useMemo(() => {
    if (!searchTerm.trim()) return expiredItemsList;
    const q = searchTerm.toLowerCase();
    return expiredItemsList.filter(i => 
      i.brandName.toLowerCase().includes(q) ||
      i.batchNumber.toLowerCase().includes(q) ||
      (i.genericName || '').toLowerCase().includes(q) ||
      (i.locationShelf || '').toLowerCase().includes(q)
    );
  }, [expiredItemsList, searchTerm]);

  if (!isOpen) return null;

  const handleGoToCenter = () => {
    onClose();
    setActiveTab('expiry');
  };

  return (
    <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 bg-rose-50/60 dark:bg-rose-950/30 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-600 text-white shadow-xs">
              <AlertOctagon className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                Daily Expired Stock Audit
              </h3>
              <p className="text-xs text-rose-800 dark:text-rose-300">
                {expiredItemsList.length} expired item(s) found during daily dispensary check
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Actions Bar */}
        <div className="p-3 sm:p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs bg-slate-50/50 dark:bg-slate-850">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search expired medicines, batch, shelf..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-1 focus:ring-rose-500"
            />
          </div>

          {expiredItemsList.length > 0 && (
            <button
              type="button"
              onClick={() => {
                quarantineAllExpired();
                onClose();
              }}
              className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1.5 shadow-xs cursor-pointer shrink-0 transition-colors"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Quarantine All ({expiredItemsList.length})</span>
            </button>
          )}
        </div>

        {/* Items List */}
        <div className="p-4 overflow-y-auto space-y-3 flex-1">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500 mb-2 opacity-80" />
              <p className="font-bold text-slate-700 dark:text-slate-200 text-sm">
                No Expired Items Found
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                All shelf stock has been checked and verified safe for dispensing.
              </p>
            </div>
          ) : (
            filteredItems.map(item => (
              <div 
                key={item.id}
                className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                      {item.brandName}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white font-black text-[10px] uppercase font-mono tracking-wider">
                      Expired
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 flex items-center gap-3 flex-wrap font-mono">
                    <span>Batch: <strong>{item.batchNumber}</strong></span>
                    <span>•</span>
                    <span className="text-rose-600 dark:text-rose-400 font-bold">Exp: {item.expirationDate}</span>
                    <span>•</span>
                    <span>Stock: <strong>{item.stockQuantity ?? 0} {item.unit || 'units'}</strong></span>
                  </div>

                  <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span>Location: <strong>{item.locationShelf || `${item.rackNumber || 'Rack A'} • ${item.shelfRow || 'Shelf 1'}`}</strong></span>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => quarantineItem(item.id, 'Quarantined from Daily Expiry Audit')}
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1 cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Quarantine Item</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => runDailyExpiryCheck(true)}
            className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Re-scan Shelves</span>
          </button>

          <button
            type="button"
            onClick={handleGoToCenter}
            className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
          >
            <span>Open Full Expiry Center</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>

      </div>
    </div>
  );
};
