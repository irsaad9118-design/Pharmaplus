import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  Send, 
  FileDown, 
  Plus, 
  X, 
  Phone, 
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Check
} from 'lucide-react';
import { PointOfSaleTransaction } from '../../types/pharmacy';
import { usePharmacy } from '../../context/PharmacyContext';
import { generateInvoicePdf } from '../../utils/invoicePdfGenerator';

interface BillCompletedModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: PointOfSaleTransaction | null;
  onNextSale: () => void;
  onOpenThermalReceipt?: () => void;
}

export const BillCompletedModal: React.FC<BillCompletedModalProps> = ({
  isOpen,
  onClose,
  transaction,
  onNextSale
}) => {
  const { shopSettings, formatWhatsAppInvoice, currentPharmacist, addToast } = usePharmacy();
  
  const [phoneNumberInput, setPhoneNumberInput] = useState('');
  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const [hasSentWhatsApp, setHasSentWhatsApp] = useState(false);
  const [hasDownloadedPdf, setHasDownloadedPdf] = useState(false);

  useEffect(() => {
    if (transaction) {
      const existingPhone = transaction.customerPhone || transaction.contactNumber || (transaction as any).patientPhone || '';
      const digits = existingPhone.replace(/\D/g, '').slice(-10);
      setPhoneNumberInput(digits);
      setIsEditingPhone(!digits || digits.length < 10);
      setHasSentWhatsApp(false);
      setHasDownloadedPdf(false);
    }
  }, [transaction]);

  if (!isOpen || !transaction) return null;

  const invoiceNo = transaction.invoiceNumber || transaction.receiptNumber || `#INV-${transaction.id?.substring(0, 6) || '1001'}`;
  const customerName = transaction.customerName || (transaction as any).patientName || 'Walk-in Customer';
  const grandTotal = Number(transaction.grandTotal || 0);
  const paymentMode = transaction.paymentMode || (transaction as any).paymentMethod || 'Cash';
  const totalItemsCount = (transaction.items || []).reduce((sum, it) => sum + Number(it.quantity || 1), 0);
  const storeName = (shopSettings?.storeName || shopSettings?.shopName || 'PHARMPULSE HEALTHCARE').toUpperCase();

  // 1. WhatsApp Bill Dispatch
  const handleSendWhatsApp = () => {
    const cleanDigits = phoneNumberInput.replace(/\D/g, '');
    const effectivePhone = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : undefined;
    const { waUrl } = formatWhatsAppInvoice(transaction, effectivePhone);
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    setHasSentWhatsApp(true);
    
    addToast({
      type: 'success',
      title: 'WhatsApp Bill Dispatched',
      message: effectivePhone 
        ? `e-Bill message opened for +91 ${effectivePhone}` 
        : 'Opened WhatsApp share tray for bill dispatch.'
    });
  };

  // 2. PDF Bill Download
  const handleDownloadPdf = () => {
    try {
      generateInvoicePdf({
        transaction,
        shopSettings,
        cashierName: (transaction.pharmacistName || currentPharmacist || 'Pharmacist').split(',')[0]
      });
      setHasDownloadedPdf(true);
      addToast({
        type: 'success',
        title: 'PDF Bill Downloaded',
        message: `Standard Pharmacy Tax Invoice ${invoiceNo} downloaded.`
      });
    } catch (err) {
      console.error('PDF error:', err);
      addToast({
        type: 'error',
        title: 'PDF Generation Error',
        message: 'Could not generate PDF invoice.'
      });
    }
  };

  // 3. Next Sale
  const handleNextSaleClick = () => {
    onClose();
    onNextSale();
  };

  return (
    <div 
      id="bill-completed-success-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto no-print animate-in fade-in duration-200"
    >
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[94vh] animate-in zoom-in-95 duration-200">
        
        {/* Clean Green Header */}
        <div className="p-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between shrink-0 relative overflow-hidden">
          <div className="flex items-center gap-3 relative z-10">
            <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-xs text-white flex items-center justify-center shadow-inner">
              <CheckCircle2 className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-black text-base leading-tight">Bill Completed!</span>
                <Sparkles className="w-3.5 h-3.5 text-emerald-200" />
              </div>
              <p className="text-xs text-emerald-100 font-mono mt-0.5">
                Invoice {invoiceNo}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-emerald-100 hover:text-white hover:bg-emerald-800/40 transition-colors cursor-pointer relative z-10"
            title="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          
          {/* Bill Summary Card */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Customer:</span>
              <span className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[180px]">
                {customerName}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Items Billed:</span>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {transaction.items?.length || 0} items ({totalItemsCount} units) • {paymentMode}
              </span>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Grand Total:</span>
              <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                ₹{grandTotal.toFixed(2)}
              </span>
            </div>
          </div>

          {/* THE 2 ONLY BILL ACTIONS */}
          <div className="space-y-3 pt-1">
            
            {/* 1. WHATSAPP BILL (Simple & Direct) */}
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-400/80 dark:border-emerald-700 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                  <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>WhatsApp Mobile Number</span>
                </label>
                {phoneNumberInput && !isEditingPhone && (
                  <button
                    type="button"
                    onClick={() => setIsEditingPhone(true)}
                    className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                )}
              </div>

              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  +91
                </span>
                <input
                  type="tel"
                  maxLength={10}
                  value={phoneNumberInput}
                  onChange={(e) => setPhoneNumberInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 10-digit WhatsApp number"
                  className="w-full pl-11 pr-3 py-2 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                type="button"
                id="share-bill-whatsapp-btn"
                onClick={handleSendWhatsApp}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-98 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-700/25 cursor-pointer transition-all"
              >
                <Send className="w-4 h-4" />
                <span>{hasSentWhatsApp ? '✓ Sent! Resend WhatsApp Bill' : '💬 Send WhatsApp Bill'}</span>
              </button>
            </div>

            {/* 2. PDF BILL (Standard Tax Invoice) */}
            <div className="p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border-2 border-teal-400/80 dark:border-teal-700 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-teal-950 dark:text-teal-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>Official GST Tax Invoice (PDF)</span>
                </span>
                <span className="text-[10px] font-mono text-teal-700 dark:text-teal-300 font-semibold">
                  A4 / 80mm Ready
                </span>
              </div>

              <button
                type="button"
                id="modal-download-pdf-btn"
                onClick={handleDownloadPdf}
                className="w-full py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 active:scale-98 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md shadow-teal-700/25 cursor-pointer transition-all"
              >
                <FileDown className="w-4 h-4" />
                <span>{hasDownloadedPdf ? '✓ Downloaded! Download Again' : '📄 Download PDF Bill'}</span>
              </button>
            </div>

          </div>

        </div>

        {/* Bottom Action: Next Sale */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
          <button
            type="button"
            id="modal-next-sale-btn"
            onClick={handleNextSaleClick}
            className="w-full py-3 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-black text-sm flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer active:scale-98"
          >
            <Plus className="w-4 h-4" />
            <span>Start Next Bill</span>
            <ArrowRight className="w-4 h-4 ml-1" />
          </button>

          <p className="text-[10px] text-center text-slate-400 font-medium">
            {storeName} • Dispensed by Pharmacist On Duty
          </p>
        </div>

      </div>
    </div>
  );
};
