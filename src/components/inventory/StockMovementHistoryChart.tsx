import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  Cell
} from 'recharts';
import {
  TrendingUp,
  Activity,
  Calendar,
  Filter,
  Package,
  Layers,
  ChevronDown,
  ChevronUp,
  Pill,
  ArrowRightLeft,
  Flame,
  CheckCircle2,
  Clock,
  Sparkles,
  BarChart3,
  X,
  Search,
  IndianRupee,
  AlertCircle
} from 'lucide-react';
import {
  MedicationInventory,
  PointOfSaleTransaction,
  DistributorPurchaseOrder
} from '../../types/pharmacy';

interface StockMovementHistoryChartProps {
  inventory: MedicationInventory[];
  transactions: PointOfSaleTransaction[];
  purchaseOrders?: DistributorPurchaseOrder[];
  onSelectMedicine?: (brandName: string) => void;
}

type TimeRangeDays = 7 | 14 | 30;
type ViewMode = 'trend' | 'top_products' | 'day_of_week';
type MetricType = 'units' | 'value' | 'net_flow';

// Helper to parse date string into YYYY-MM-DD
function parseIsoDateKey(timestampStr?: string): string | null {
  if (!timestampStr) return null;
  const match = timestampStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  try {
    const d = new Date(timestampStr);
    if (!isNaN(d.getTime())) {
      return d.toISOString().substring(0, 10);
    }
  } catch {
    // Ignore invalid dates
  }
  return null;
}

export const StockMovementHistoryChart: React.FC<StockMovementHistoryChartProps> = ({
  inventory = [],
  transactions = [],
  purchaseOrders = [],
  onSelectMedicine
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [timeRange, setTimeRange] = useState<TimeRangeDays>(30);
  const [viewMode, setViewMode] = useState<ViewMode>('trend');
  const [metricType, setMetricType] = useState<MetricType>('units');
  const [selectedMedicineId, setSelectedMedicineId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Extract unique categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    inventory.forEach(item => {
      if (item?.category) set.add(item.category);
    });
    return Array.from(set).sort();
  }, [inventory]);

  // Selected medicine details if single medicine chosen
  const selectedMedicine = useMemo(() => {
    if (selectedMedicineId === 'all') return null;
    return inventory.find(i => i.id === selectedMedicineId) || null;
  }, [inventory, selectedMedicineId]);

  // Compute reference end date for the window:
  // If the latest transaction is within 30 days of today, use today.
  // Otherwise, anchor to the latest recorded transaction date so demo/historical data renders rich trends!
  const referenceEndDate = useMemo(() => {
    let maxTxDate = '';
    transactions.forEach(tx => {
      const d = parseIsoDateKey(tx.timestamp);
      if (d && (!maxTxDate || d > maxTxDate)) {
        maxTxDate = d;
      }
    });

    const todayStr = new Date().toISOString().substring(0, 10);
    if (!maxTxDate) return todayStr;

    const diffDaysFromToday =
      (new Date(todayStr).getTime() - new Date(maxTxDate).getTime()) /
      (1000 * 60 * 60 * 24);

    if (diffDaysFromToday <= 30 && diffDaysFromToday >= 0) {
      return todayStr;
    }
    return maxTxDate > todayStr ? maxTxDate : maxTxDate;
  }, [transactions]);

  // Generate continuous daily date sequence for the selected range (7, 14, or 30 days)
  const dateSequence = useMemo(() => {
    const dates: string[] = [];
    const [year, month, day] = referenceEndDate.split('-').map(Number);
    const end = new Date(year, month - 1, day);

    for (let i = timeRange - 1; i >= 0; i--) {
      const d = new Date(end);
      d.setDate(d.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      dates.push(iso);
    }
    return dates;
  }, [referenceEndDate, timeRange]);

  // Aggregate daily consumption and inbound movement data
  const {
    dailyData,
    totalUnitsConsumed,
    totalValueConsumed,
    totalUnitsInbound,
    peakDay,
    fastMovingProducts,
    dayOfWeekStats
  } = useMemo(() => {
    const dailyMap = new Map<
      string,
      {
        date: string;
        label: string;
        dayName: string;
        unitsConsumed: number;
        valueConsumed: number;
        unitsInbound: number;
        transactionCount: number;
        itemBreakdown: Map<string, { brandName: string; qty: number; value: number }>;
      }
    >();

    dateSequence.forEach(dStr => {
      const [y, m, d] = dStr.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d);
      const label = dateObj.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      const dayName = dateObj.toLocaleDateString('en-IN', { weekday: 'short' });

      dailyMap.set(dStr, {
        date: dStr,
        label,
        dayName,
        unitsConsumed: 0,
        valueConsumed: 0,
        unitsInbound: 0,
        transactionCount: 0,
        itemBreakdown: new Map()
      });
    });

    const productSalesMap = new Map<
      string,
      { id: string; name: string; category: string; units: number; revenue: number }
    >();

    const startDateKey = dateSequence[0];
    const endDateKey = dateSequence[dateSequence.length - 1];

    // Filter by medicine/category check
    const isItemEligible = (itemId?: string, brandName?: string) => {
      if (!itemId && !brandName) return true;
      const matchedInv = inventory.find(
        i =>
          (itemId && i.id === itemId) ||
          (brandName && i.brandName.toLowerCase() === brandName.toLowerCase())
      );

      if (selectedMedicineId !== 'all') {
        if (itemId && itemId === selectedMedicineId) return true;
        if (matchedInv && matchedInv.id === selectedMedicineId) return true;
        if (selectedMedicine && brandName && brandName.toLowerCase() === selectedMedicine.brandName.toLowerCase()) {
          return true;
        }
        return false;
      }

      if (selectedCategory !== 'all') {
        if (matchedInv && matchedInv.category !== selectedCategory) return false;
      }

      return true;
    };

    // 1. Process POS Transactions (Stock Outflow / Consumption)
    transactions.forEach(tx => {
      const dateKey = parseIsoDateKey(tx.timestamp);
      if (!dateKey || dateKey < startDateKey || dateKey > endDateKey) return;

      const dayEntry = dailyMap.get(dateKey);
      if (!dayEntry) return;

      let matchedInTx = false;

      (tx.items || []).forEach(item => {
        const brand = item.brandName || item.medicationName || 'Medicine';
        const itemId = item.inventoryId || item.id;

        if (!isItemEligible(itemId, brand)) return;

        const qty = Number(item.quantity) || 1;
        const price = Number(item.sellingPrice || item.unitPrice || item.mrp || 0);
        const itemVal = qty * price;

        dayEntry.unitsConsumed += qty;
        dayEntry.valueConsumed += itemVal;
        matchedInTx = true;

        // Daily item breakdown for tooltips
        const existingItem = dayEntry.itemBreakdown.get(brand) || { brandName: brand, qty: 0, value: 0 };
        existingItem.qty += qty;
        existingItem.value += itemVal;
        dayEntry.itemBreakdown.set(brand, existingItem);

        // Product leaderboard aggregator
        const prodId = itemId || brand;
        const currentProd = productSalesMap.get(prodId) || {
          id: prodId,
          name: brand,
          category: (inventory.find(i => i.id === itemId)?.category) || 'General',
          units: 0,
          revenue: 0
        };
        currentProd.units += qty;
        currentProd.revenue += itemVal;
        productSalesMap.set(prodId, currentProd);
      });

      if (matchedInTx) {
        dayEntry.transactionCount += 1;
      }
    });

    // 2. Process Purchase Orders (Stock Inflow / Restocking)
    purchaseOrders.forEach(po => {
      const poDateKey = parseIsoDateKey(po.date);
      if (!poDateKey || poDateKey < startDateKey || poDateKey > endDateKey) return;

      const dayEntry = dailyMap.get(poDateKey);
      if (!dayEntry) return;

      (po.items || []).forEach(poItem => {
        if (!isItemEligible(poItem.inventoryId, poItem.brandName)) return;
        const qty = Number(poItem.orderQty || poItem.suggestedQty || 0);
        dayEntry.unitsInbound += qty;
      });
    });

    // Format daily data array with 7-day rolling moving average
    const resultDaily: Array<{
      date: string;
      label: string;
      dayName: string;
      unitsConsumed: number;
      valueConsumed: number;
      unitsInbound: number;
      netMovement: number;
      movingAverage: number;
      transactionCount: number;
      topItemsList: Array<{ name: string; qty: number }>;
    }> = [];

    let sumUnits = 0;
    let sumValue = 0;
    let sumInbound = 0;
    let peakDayRecord = { date: '', label: '', units: 0 };

    const entries = Array.from(dailyMap.values());
    entries.forEach((entry, idx) => {
      sumUnits += entry.unitsConsumed;
      sumValue += entry.valueConsumed;
      sumInbound += entry.unitsInbound;

      if (entry.unitsConsumed > peakDayRecord.units) {
        peakDayRecord = {
          date: entry.date,
          label: entry.label,
          units: entry.unitsConsumed
        };
      }

      // Calculate 7-day backward moving average for consumption
      let maSum = 0;
      let maCount = 0;
      for (let k = Math.max(0, idx - 6); k <= idx; k++) {
        maSum += entries[k].unitsConsumed;
        maCount++;
      }
      const movingAverage = maCount > 0 ? Number((maSum / maCount).toFixed(1)) : 0;

      // Extract top 3 items for this day
      const topItemsList = Array.from(entry.itemBreakdown.values())
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 3)
        .map(i => ({ name: i.brandName, qty: i.qty }));

      resultDaily.push({
        date: entry.date,
        label: entry.label,
        dayName: entry.dayName,
        unitsConsumed: entry.unitsConsumed,
        valueConsumed: Math.round(entry.valueConsumed),
        unitsInbound: entry.unitsInbound,
        netMovement: entry.unitsInbound - entry.unitsConsumed,
        movingAverage,
        transactionCount: entry.transactionCount,
        topItemsList
      });
    });

    // Fast-moving products leaderboard (Top 8)
    const fastMoving = Array.from(productSalesMap.values())
      .sort((a, b) => b.units - a.units)
      .slice(0, 8);

    // Day of week distribution (Mon - Sun)
    const dayOfWeekOrder = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const dowMap = new Map<string, { day: string; units: number; daysCount: number }>();
    dayOfWeekOrder.forEach(day => dowMap.set(day, { day, units: 0, daysCount: 0 }));

    resultDaily.forEach(item => {
      const current = dowMap.get(item.dayName);
      if (current) {
        current.units += item.unitsConsumed;
        current.daysCount += 1;
      }
    });

    const dayOfWeekStats = dayOfWeekOrder.map(day => {
      const data = dowMap.get(day)!;
      const avgUnits = data.daysCount > 0 ? Number((data.units / data.daysCount).toFixed(1)) : 0;
      return {
        day,
        totalUnits: data.units,
        avgUnits
      };
    });

    return {
      dailyData: resultDaily,
      totalUnitsConsumed: sumUnits,
      totalValueConsumed: sumValue,
      totalUnitsInbound: sumInbound,
      peakDay: peakDayRecord,
      fastMovingProducts: fastMoving,
      dayOfWeekStats
    };
  }, [dateSequence, transactions, purchaseOrders, inventory, selectedMedicineId, selectedCategory, selectedMedicine]);

  const dailyAvgBurnRate = useMemo(() => {
    return timeRange > 0 ? Number((totalUnitsConsumed / timeRange).toFixed(1)) : 0;
  }, [totalUnitsConsumed, timeRange]);

  // Clean custom tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;
    const data = payload[0]?.payload;
    if (!data) return null;

    return (
      <div className="bg-slate-900/95 backdrop-blur-md text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs min-w-[210px] z-50">
        <div className="flex items-center justify-between border-b border-slate-700/80 pb-1.5 mb-2">
          <div className="flex items-center gap-1.5 font-bold text-slate-200">
            <Calendar className="w-3.5 h-3.5 text-teal-400" />
            <span>{data.label} ({data.dayName})</span>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            {data.transactionCount} {data.transactionCount === 1 ? 'sale' : 'sales'}
          </span>
        </div>

        <div className="space-y-1.5 font-mono text-[11px]">
          <div className="flex items-center justify-between">
            <span className="text-slate-300 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-teal-400"></span>
              Units Dispensed:
            </span>
            <span className="font-bold text-teal-300">{data.unitsConsumed} units</span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-300 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-400"></span>
              7-Day Moving Avg:
            </span>
            <span className="font-bold text-indigo-300">{data.movingAverage} /day</span>
          </div>

          {data.unitsInbound > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-slate-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-400"></span>
                Inbound Restock:
              </span>
              <span className="font-bold text-blue-300">+{data.unitsInbound} units</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-1 border-t border-slate-800">
            <span className="text-slate-400">Dispensed Value:</span>
            <span className="font-bold text-emerald-400">₹{data.valueConsumed.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {/* Top items dispensed on this day */}
        {data.topItemsList && data.topItemsList.length > 0 && selectedMedicineId === 'all' && (
          <div className="mt-2.5 pt-2 border-t border-slate-800">
            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Top Items Dispensed:
            </span>
            <div className="space-y-1">
              {data.topItemsList.map((item: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between text-[10px] text-slate-300">
                  <span className="truncate max-w-[140px]">• {item.name}</span>
                  <span className="font-bold text-teal-300 font-mono">x{item.qty}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      id="stock-movement-history-container"
      className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden transition-all duration-200"
    >
      {/* Top Header Bar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-700/80 bg-gradient-to-r from-slate-50/80 via-white to-teal-50/30 dark:from-slate-800 dark:via-slate-800 dark:to-teal-950/20">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          
          {/* Title and Context */}
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Stock Movement & Consumption Trends
                </h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-700/50 text-[11px] font-semibold">
                  <TrendingUp className="w-3 h-3" />
                  Last {timeRange} Days
                </span>
                {selectedMedicine && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-700/50 text-[11px] font-semibold">
                    <Pill className="w-3 h-3" />
                    {selectedMedicine.brandName}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Visual analysis of medicine dispensations, daily consumption velocity, and inventory turnover patterns.
              </p>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {/* View Mode Toggle */}
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-700/70 border border-slate-200/80 dark:border-slate-600/80 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('trend')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  viewMode === 'trend'
                    ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
                title="View 30-Day Daily Consumption Trend"
              >
                Trend Curve
              </button>
              <button
                type="button"
                onClick={() => setViewMode('top_products')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  viewMode === 'top_products'
                    ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
                title="View Top Fast-Moving Medicines"
              >
                Top Movers
              </button>
              <button
                type="button"
                onClick={() => setViewMode('day_of_week')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  viewMode === 'day_of_week'
                    ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
                title="View Day-of-Week Demand Pattern"
              >
                Weekly Pattern
              </button>
            </div>

            {/* Time Horizon Selector */}
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-700/70 border border-slate-200/80 dark:border-slate-600/80 text-xs">
              {[7, 14, 30].map(days => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setTimeRange(days as TimeRangeDays)}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                    timeRange === days
                      ? 'bg-teal-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>

            {/* Expand / Minimize Toggle */}
            <button
              type="button"
              onClick={() => setIsExpanded(prev => !prev)}
              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-colors cursor-pointer"
              title={isExpanded ? 'Minimize chart' : 'Expand chart'}
            >
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

        </div>
      </div>

      {isExpanded && (
        <div className="p-4 sm:p-5 space-y-4">
          
          {/* Quick Metrics KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            
            {/* 1. Total Consumed */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                {timeRange}d Total Consumption
              </span>
              <div className="text-xl sm:text-2xl font-black font-mono text-slate-900 dark:text-white mt-0.5">
                {totalUnitsConsumed.toLocaleString('en-IN')}{' '}
                <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">units</span>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                {selectedMedicine ? `Across all batches of ${selectedMedicine.brandName}` : 'Total dispensed from pharmacy'}
              </span>
            </div>

            {/* 2. Daily Burn Rate */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Daily Burn Rate (ADS)
              </span>
              <div className="text-xl sm:text-2xl font-black font-mono text-indigo-600 dark:text-indigo-400 mt-0.5">
                {dailyAvgBurnRate}{' '}
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">units/day</span>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                Average Daily Sales velocity
              </span>
            </div>

            {/* 3. Peak Demand Day */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Peak Demand Spike
              </span>
              <div className="text-xl sm:text-2xl font-black font-mono text-rose-600 dark:text-rose-400 mt-0.5">
                {peakDay.units}{' '}
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">units</span>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                {peakDay.label ? `Recorded on ${peakDay.label}` : 'No sales spikes'}
              </span>
            </div>

            {/* 4. Dispensed Value or Inbound Restocks */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                {metricType === 'value' ? 'Total Turnover Value' : 'Turnover Volume'}
              </span>
              <div className="text-xl sm:text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                ₹{totalValueConsumed.toLocaleString('en-IN')}
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                {totalUnitsInbound > 0 ? `+${totalUnitsInbound} units restocked inbound` : 'Gross value of medicines dispensed'}
              </span>
            </div>

          </div>

          {/* Filtering and Dimension Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/60 dark:border-slate-700/50 text-xs">
            
            <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
              {/* Medicine Filter Dropdown */}
              <div className="flex items-center gap-1.5 min-w-[200px] flex-1">
                <Pill className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <select
                  value={selectedMedicineId}
                  onChange={e => setSelectedMedicineId(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer text-xs"
                >
                  <option value="all">⚡ All Medicines (Dispensary Total)</option>
                  {inventory.map(med => (
                    <option key={med.id} value={med.id}>
                      {med.brandName} • Stock: {med.stockQuantity ?? 0} {med.unit || 'Strips'}
                    </option>
                  ))}
                </select>
              </div>

              {/* Category Filter Dropdown (only when All is selected) */}
              {selectedMedicineId === 'all' && (
                <div className="flex items-center gap-1.5 min-w-[150px]">
                  <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <select
                    value={selectedCategory}
                    onChange={e => setSelectedCategory(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer text-xs"
                  >
                    <option value="all">All Categories</option>
                    {categories.map(cat => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Reset Filter Button */}
              {(selectedMedicineId !== 'all' || selectedCategory !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMedicineId('all');
                    setSelectedCategory('all');
                  }}
                  className="px-2 py-1 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg font-bold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  Reset Filter
                </button>
              )}
            </div>

            {/* Metric Mode Select */}
            {viewMode === 'trend' && (
              <div className="flex items-center gap-1 bg-white dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700 shrink-0">
                <button
                  type="button"
                  onClick={() => setMetricType('units')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                    metricType === 'units'
                      ? 'bg-teal-500 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  Units
                </button>
                <button
                  type="button"
                  onClick={() => setMetricType('value')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                    metricType === 'value'
                      ? 'bg-teal-500 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  Value (₹)
                </button>
                <button
                  type="button"
                  onClick={() => setMetricType('net_flow')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                    metricType === 'net_flow'
                      ? 'bg-teal-500 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  Flow (In/Out)
                </button>
              </div>
            )}

          </div>

          {/* Selected Medicine Info Banner (if filtered to single item) */}
          {selectedMedicine && (
            <div className="p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-teal-600 text-white font-bold">
                  <Pill className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-slate-900 dark:text-white text-sm">
                      {selectedMedicine.brandName}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      ({selectedMedicine.genericName || selectedMedicine.saltComposition})
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    <span>
                      Current Stock:{' '}
                      <strong className="text-teal-700 dark:text-teal-400 font-mono">
                        {selectedMedicine.stockQuantity ?? 0} {selectedMedicine.unit || 'units'}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      Rack:{' '}
                      <strong>{selectedMedicine.locationShelf || selectedMedicine.rackNumber || 'A-1'}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Runway:{' '}
                      <strong className="text-indigo-600 dark:text-indigo-400 font-mono">
                        {dailyAvgBurnRate > 0
                          ? `${Math.floor((selectedMedicine.stockQuantity ?? 0) / dailyAvgBurnRate)} days`
                          : 'Sufficient'}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              {onSelectMedicine && (
                <button
                  type="button"
                  onClick={() => onSelectMedicine(selectedMedicine.brandName)}
                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer shrink-0"
                >
                  <Search className="w-3.5 h-3.5" />
                  Filter in Inventory Table
                </button>
              )}
            </div>
          )}

          {/* MAIN CHART VISUALIZATION */}
          <div className="h-[280px] w-full pt-2">
            {totalUnitsConsumed === 0 && totalUnitsInbound === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 p-4 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                <Package className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                <p className="font-semibold text-slate-700 dark:text-slate-300 text-sm">
                  No Stock Movement In This Period
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm text-center mt-1">
                  No sales or dispensations recorded for the selected medicine/category in the past {timeRange} days.
                </p>
              </div>
            ) : viewMode === 'trend' ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="consumptionGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0d9488" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#0d9488" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="valueGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.2} />
                  <XAxis
                    dataKey="label"
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1' }}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={v => (metricType === 'value' ? `₹${v}` : `${v}`)}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '11px', paddingBottom: '8px' }}
                  />

                  {metricType === 'units' && (
                    <>
                      <Area
                        type="monotone"
                        dataKey="unitsConsumed"
                        name="Units Dispensed"
                        stroke="#0d9488"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#consumptionGradient)"
                        dot={{ r: 2.5, fill: '#0d9488' }}
                        activeDot={{ r: 5 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="movingAverage"
                        name="7-Day Moving Avg"
                        stroke="#6366f1"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        dot={false}
                      />
                    </>
                  )}

                  {metricType === 'value' && (
                    <>
                      <Area
                        type="monotone"
                        dataKey="valueConsumed"
                        name="Turnover Value (₹)"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#valueGradient)"
                        dot={{ r: 2.5, fill: '#10b981' }}
                        activeDot={{ r: 5 }}
                      />
                    </>
                  )}

                  {metricType === 'net_flow' && (
                    <>
                      <Bar
                        dataKey="unitsConsumed"
                        name="Dispensed (Outflow)"
                        fill="#0d9488"
                        radius={[4, 4, 0, 0]}
                        opacity={0.85}
                      />
                      <Bar
                        dataKey="unitsInbound"
                        name="Restocked (Inflow)"
                        fill="#3b82f6"
                        radius={[4, 4, 0, 0]}
                        opacity={0.85}
                      />
                      <Line
                        type="monotone"
                        dataKey="movingAverage"
                        name="7-Day Trend"
                        stroke="#f59e0b"
                        strokeWidth={2}
                        dot={false}
                      />
                    </>
                  )}
                </AreaChart>
              </ResponsiveContainer>
            ) : viewMode === 'top_products' ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={fastMovingProducts}
                  layout="vertical"
                  margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#94a3b8" opacity={0.2} />
                  <XAxis type="number" stroke="#94a3b8" fontSize={11} />
                  <YAxis
                    dataKey="name"
                    type="category"
                    stroke="#94a3b8"
                    fontSize={11}
                    width={110}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val: any, name: any, item: any) => [
                      `${val} units (₹${item.payload.revenue.toLocaleString('en-IN')})`,
                      'Dispensed Volume'
                    ]}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px'
                    }}
                  />
                  <Bar
                    dataKey="units"
                    name="Units Dispensed"
                    fill="#0d9488"
                    radius={[0, 6, 6, 0]}
                    onClick={(entry: any) => {
                      if (entry && entry.id) {
                        const matched = inventory.find(i => i.id === entry.id || i.brandName === entry.name);
                        if (matched) {
                          setSelectedMedicineId(matched.id);
                          setViewMode('trend');
                        }
                      }
                    }}
                    cursor="pointer"
                  >
                    {fastMovingProducts.map((_, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={index === 0 ? '#0d9488' : index === 1 ? '#0284c7' : index === 2 ? '#6366f1' : '#14b8a6'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dayOfWeekStats} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    formatter={(val: any, name: any) => [`${val} units`, name === 'avgUnits' ? 'Average Per Day' : 'Total Dispensed']}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px'
                    }}
                  />
                  <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: '11px', paddingBottom: '8px' }} />
                  <Bar dataKey="totalUnits" name="Total Units Dispensed" fill="#0d9488" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="avgUnits" name="Avg Demand Per Day" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Bottom Insights Note */}
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-700/60">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-teal-600" />
              <span>
                Computed from actual POS counter invoices and batch dispensations. 7-day rolling average accounts for weekday vs weekend spikes.
              </span>
            </span>
            <span className="font-mono text-[10px] text-slate-400 shrink-0">
              Analysis Window: {dateSequence[0]} to {dateSequence[dateSequence.length - 1]}
            </span>
          </div>

        </div>
      )}
    </div>
  );
};
