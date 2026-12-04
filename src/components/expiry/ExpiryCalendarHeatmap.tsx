import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  Tooltip,
  Cell,
  BarChart,
  Bar
} from 'recharts';
import { MedicationInventory, ExpiryAlertTier } from '../../types/pharmacy';
import {
  Calendar,
  Flame,
  AlertTriangle,
  Info,
  DollarSign,
  Package,
  Layers,
  CheckCircle2,
  Filter,
  X,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Clock,
  Sparkles
} from 'lucide-react';

interface ExpiryCalendarHeatmapProps {
  inventory: MedicationInventory[];
  getDaysUntilExpiry: (dateStr: string) => number;
  getExpiryTier: (dateStr: string) => ExpiryAlertTier;
  selectedMonthFilter?: string | null;
  onSelectMonthFilter?: (monthKey: string | null) => void;
}

type MetricMode = 'batches' | 'units' | 'cost';
type MatrixMode = 'weeks' | 'tiers';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const FULL_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const WEEK_LABELS = [
  'W1 (1-7)',
  'W2 (8-14)',
  'W3 (15-21)',
  'W4 (22-28)',
  'W5 (29-31)'
];

const TIER_LABELS = [
  'Red (≤30d)',
  'Amber (31-60d)',
  'Yellow (61-90d)',
  'Safe (>90d)'
];

export interface HeatmapCellData {
  x: number; // Month index: 0-11
  y: number; // Week index: 0-4 (or Tier index: 0-3)
  monthIndex: number;
  monthName: string;
  fullMonthName: string;
  year: number;
  monthKey: string; // e.g. "2026-09"
  periodLabel: string;
  
  // Metrics
  batchCount: number;
  totalUnits: number;
  atRiskCost: number;
  atRiskMrp: number;
  
  // Tier breakdown
  redBatches: number;
  amberBatches: number;
  yellowBatches: number;
  greenBatches: number;
  
  // Specific medications
  items: (MedicationInventory & { daysLeft: number; tier: ExpiryAlertTier })[];
  intensity: number; // 0 to 4
}

export const ExpiryCalendarHeatmap: React.FC<ExpiryCalendarHeatmapProps> = ({
  inventory,
  getDaysUntilExpiry,
  getExpiryTier,
  selectedMonthFilter = null,
  onSelectMonthFilter
}) => {
  // Available years in inventory
  const availableYears = useMemo(() => {
    const years = new Set<number>();
    // Default current/near years
    years.add(2026);
    years.add(2027);
    years.add(2028);

    (inventory || []).forEach(item => {
      if (item?.expirationDate) {
        const d = new Date(item.expirationDate);
        if (!isNaN(d.getTime())) {
          years.add(d.getFullYear());
        }
      }
    });

    return Array.from(years).sort((a, b) => a - b);
  }, [inventory]);

  const [selectedYear, setSelectedYear] = useState<number>(() => {
    return availableYears.includes(2026) ? 2026 : availableYears[0] || 2026;
  });

  const [metricMode, setMetricMode] = useState<MetricMode>('batches');
  const [matrixMode, setMatrixMode] = useState<MatrixMode>('weeks');
  const [hoveredCell, setHoveredCell] = useState<HeatmapCellData | null>(null);

  // Compute heatmap matrix data for the selected year
  const {
    matrixData,
    monthlyTotals,
    yearSummary,
    maxMetricValue
  } = useMemo(() => {
    const activeInventory = (inventory || []).filter(item => item && !item.quarantined);

    // Filter items matching the selected year
    const yearItems: (MedicationInventory & { daysLeft: number; tier: ExpiryAlertTier })[] = [];
    
    activeInventory.forEach(item => {
      if (!item.expirationDate) return;
      const d = new Date(item.expirationDate);
      if (isNaN(d.getTime())) return;
      if (d.getFullYear() === selectedYear) {
        yearItems.push({
          ...item,
          daysLeft: getDaysUntilExpiry(item.expirationDate),
          tier: getExpiryTier(item.expirationDate)
        });
      }
    });

    // 12 months array for bottom distribution
    const mTotals = MONTH_NAMES.map((mName, mIdx) => {
      const monthKey = `${selectedYear}-${String(mIdx + 1).padStart(2, '0')}`;
      return {
        monthIndex: mIdx,
        monthName: mName,
        fullMonthName: FULL_MONTH_NAMES[mIdx],
        monthKey,
        batches: 0,
        units: 0,
        cost: 0,
        redBatches: 0,
        amberBatches: 0,
        yellowBatches: 0,
        greenBatches: 0
      };
    });

    // Initialize cells grid: 12 months x (5 weeks or 4 tiers)
    const yRows = matrixMode === 'weeks' ? 5 : 4;
    const cells: HeatmapCellData[] = [];

    for (let m = 0; m < 12; m++) {
      const monthKey = `${selectedYear}-${String(m + 1).padStart(2, '0')}`;
      for (let y = 0; y < yRows; y++) {
        const periodLabel = matrixMode === 'weeks' ? WEEK_LABELS[y] : TIER_LABELS[y];
        cells.push({
          x: m,
          y,
          monthIndex: m,
          monthName: MONTH_NAMES[m],
          fullMonthName: FULL_MONTH_NAMES[m],
          year: selectedYear,
          monthKey,
          periodLabel,
          batchCount: 0,
          totalUnits: 0,
          atRiskCost: 0,
          atRiskMrp: 0,
          redBatches: 0,
          amberBatches: 0,
          yellowBatches: 0,
          greenBatches: 0,
          items: [],
          intensity: 0
        });
      }
    }

    // Populate cells with items
    yearItems.forEach(item => {
      const d = new Date(item.expirationDate);
      const mIdx = d.getMonth();
      const dayOfMonth = d.getDate();
      const qty = item.stockQuantity || 0;
      const cost = (item.purchaseRate || item.costPrice || 0) * qty;
      const mrp = (item.mrp || 0) * qty;

      // Update monthly totals
      if (mTotals[mIdx]) {
        mTotals[mIdx].batches += 1;
        mTotals[mIdx].units += qty;
        mTotals[mIdx].cost += cost;
        if (item.tier === 'red') mTotals[mIdx].redBatches += 1;
        else if (item.tier === 'amber') mTotals[mIdx].amberBatches += 1;
        else if (item.tier === 'yellow') mTotals[mIdx].yellowBatches += 1;
        else mTotals[mIdx].greenBatches += 1;
      }

      // Determine Y index
      let yIdx = 0;
      if (matrixMode === 'weeks') {
        if (dayOfMonth <= 7) yIdx = 0;
        else if (dayOfMonth <= 14) yIdx = 1;
        else if (dayOfMonth <= 21) yIdx = 2;
        else if (dayOfMonth <= 28) yIdx = 3;
        else yIdx = 4;
      } else {
        // Tiers
        if (item.tier === 'red') yIdx = 0;
        else if (item.tier === 'amber') yIdx = 1;
        else if (item.tier === 'yellow') yIdx = 2;
        else yIdx = 3;
      }

      // Find cell in grid
      const cellIndex = mIdx * yRows + yIdx;
      const cell = cells[cellIndex];
      if (cell) {
        cell.batchCount += 1;
        cell.totalUnits += qty;
        cell.atRiskCost += cost;
        cell.atRiskMrp += mrp;
        cell.items.push(item);

        if (item.tier === 'red') cell.redBatches += 1;
        else if (item.tier === 'amber') cell.amberBatches += 1;
        else if (item.tier === 'yellow') cell.yellowBatches += 1;
        else cell.greenBatches += 1;
      }
    });

    // Find maximum metric value to calculate relative intensity
    let maxVal = 0;
    cells.forEach(c => {
      const val = metricMode === 'batches' ? c.batchCount : metricMode === 'units' ? c.totalUnits : c.atRiskCost;
      if (val > maxVal) maxVal = val;
    });

    // Assign intensity (0: empty, 1: low, 2: moderate, 3: high, 4: peak)
    cells.forEach(c => {
      const val = metricMode === 'batches' ? c.batchCount : metricMode === 'units' ? c.totalUnits : c.atRiskCost;
      if (val === 0) {
        c.intensity = 0;
      } else if (maxVal <= 4) {
        c.intensity = Math.min(4, Math.max(1, c.batchCount));
      } else {
        const ratio = val / maxVal;
        if (ratio < 0.25) c.intensity = 1;
        else if (ratio < 0.5) c.intensity = 2;
        else if (ratio < 0.8) c.intensity = 3;
        else c.intensity = 4;
      }
    });

    // Year Summary
    let totalYearBatches = 0;
    let totalYearUnits = 0;
    let totalYearCost = 0;
    let peakMonthObj = mTotals[0];

    mTotals.forEach(m => {
      totalYearBatches += m.batches;
      totalYearUnits += m.units;
      totalYearCost += m.cost;
      const curMetric = metricMode === 'batches' ? m.batches : metricMode === 'units' ? m.units : m.cost;
      const peakMetric = metricMode === 'batches' ? peakMonthObj.batches : metricMode === 'units' ? peakMonthObj.units : peakMonthObj.cost;
      if (curMetric > peakMetric) {
        peakMonthObj = m;
      }
    });

    return {
      matrixData: cells,
      monthlyTotals: mTotals,
      yearSummary: {
        totalBatches: totalYearBatches,
        totalUnits: totalYearUnits,
        totalCost: totalYearCost,
        peakMonth: peakMonthObj,
        hasData: totalYearBatches > 0
      },
      maxMetricValue: maxVal
    };
  }, [inventory, selectedYear, metricMode, matrixMode, getDaysUntilExpiry, getExpiryTier]);

  // Color mapper based on intensity and presence of critical red items
  const getCellColors = (cell: HeatmapCellData) => {
    const isSelected = selectedMonthFilter === cell.monthKey;
    if (isSelected) {
      return {
        bg: '#0284c7', // Sky-600
        border: '#38bdf8',
        text: '#ffffff',
        highlight: true
      };
    }

    if (cell.batchCount === 0) {
      return {
        bg: 'var(--heatmap-empty-bg, rgba(148, 163, 184, 0.08))',
        border: 'rgba(148, 163, 184, 0.15)',
        text: 'rgba(148, 163, 184, 0.4)',
        highlight: false
      };
    }

    // Has urgent red alert items
    if (cell.redBatches > 0) {
      if (cell.intensity >= 3) {
        return {
          bg: '#e11d48', // Rose-600
          border: '#f43f5e',
          text: '#ffffff',
          highlight: true
        };
      }
      return {
        bg: 'rgba(225, 29, 72, 0.75)', // Rose-600 soft
        border: '#fb7185',
        text: '#ffffff',
        highlight: true
      };
    }

    // Amber / moderate tier
    if (cell.amberBatches > 0 || cell.intensity === 3) {
      return {
        bg: '#f59e0b', // Amber-500
        border: '#fbbf24',
        text: '#ffffff',
        highlight: true
      };
    }

    // Intensity gradient
    switch (cell.intensity) {
      case 4:
        return { bg: '#e11d48', border: '#f43f5e', text: '#ffffff', highlight: true };
      case 3:
        return { bg: '#f59e0b', border: '#fbbf24', text: '#ffffff', highlight: true };
      case 2:
        return { bg: '#0d9488', border: '#14b8a6', text: '#ffffff', highlight: true };
      case 1:
      default:
        return { bg: 'rgba(13, 148, 136, 0.65)', border: '#2dd4bf', text: '#ffffff', highlight: true };
    }
  };

  // Recharts Custom Scatter Shape Renderer
  const renderHeatmapCell = (props: any) => {
    const { cx, cy, payload } = props;
    const cell: HeatmapCellData = payload;
    if (!cell) return null;

    const colors = getCellColors(cell);
    const cellWidth = 52;
    const cellHeight = 30;
    const xPos = cx - cellWidth / 2;
    const yPos = cy - cellHeight / 2;
    const isSelected = selectedMonthFilter === cell.monthKey;

    let displayVal = '';
    if (cell.batchCount > 0) {
      if (metricMode === 'batches') {
        displayVal = `${cell.batchCount}`;
      } else if (metricMode === 'units') {
        displayVal = cell.totalUnits >= 1000 ? `${(cell.totalUnits / 1000).toFixed(1)}k` : `${cell.totalUnits}`;
      } else {
        displayVal = cell.atRiskCost >= 1000 ? `₹${(cell.atRiskCost / 1000).toFixed(0)}k` : `₹${cell.atRiskCost.toFixed(0)}`;
      }
    }

    return (
      <g
        className="cursor-pointer transition-all duration-150"
        onClick={() => {
          if (onSelectMonthFilter) {
            onSelectMonthFilter(isSelected ? null : cell.monthKey);
          }
        }}
        onMouseEnter={() => setHoveredCell(cell)}
        onMouseLeave={() => setHoveredCell(null)}
      >
        {/* Cell Tile */}
        <rect
          x={xPos}
          y={yPos}
          width={cellWidth}
          height={cellHeight}
          rx={6}
          ry={6}
          fill={colors.bg}
          stroke={isSelected ? '#38bdf8' : colors.border}
          strokeWidth={isSelected ? 2.5 : 1}
          className="transition-colors"
          style={{
            filter: isSelected ? 'drop-shadow(0 0 6px rgba(56, 189, 248, 0.6))' : undefined
          }}
        />

        {/* Text inside tile */}
        {cell.batchCount > 0 ? (
          <>
            <text
              x={cx}
              y={cy + 1}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={colors.text}
              fontSize={11}
              fontWeight={700}
              className="pointer-events-none select-none font-mono"
            >
              {displayVal}
            </text>
            {/* Urgent Red Indicator dot if contains <=30d batches */}
            {cell.redBatches > 0 && (
              <circle
                cx={xPos + cellWidth - 5}
                cy={yPos + 5}
                r={2.5}
                fill="#ffffff"
                className="animate-pulse"
              />
            )}
          </>
        ) : (
          <text
            x={cx}
            y={cy + 1}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="currentColor"
            fontSize={9}
            className="pointer-events-none select-none opacity-20 font-mono text-slate-400"
          >
            -
          </text>
        )}
      </g>
    );
  };

  // Custom Tooltip Renderer
  const CustomHeatmapTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;
    const cell: HeatmapCellData = payload[0]?.payload;
    if (!cell) return null;

    const isSelected = selectedMonthFilter === cell.monthKey;

    return (
      <div className="bg-slate-900/95 backdrop-blur-md border border-slate-700 text-white rounded-xl p-3.5 shadow-2xl max-w-xs text-xs space-y-2.5 z-50 pointer-events-none">
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-slate-700/80">
          <div className="flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-rose-400" />
            <span className="font-bold text-slate-100 text-sm">
              {cell.fullMonthName} {cell.year}
            </span>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-slate-200 border border-slate-700">
            {cell.periodLabel}
          </span>
        </div>

        {/* Status Metrics */}
        {cell.batchCount > 0 ? (
          <>
            <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-950/60 p-2 rounded-lg border border-slate-800">
              <div>
                <span className="text-slate-400 block">Expiring Batches:</span>
                <span className="font-bold text-white text-xs font-mono">{cell.batchCount} batch{cell.batchCount > 1 ? 'es' : ''}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Total Units:</span>
                <span className="font-bold text-teal-300 text-xs font-mono">{cell.totalUnits.toLocaleString()} units</span>
              </div>
              <div>
                <span className="text-slate-400 block">At-Risk Cost (PTR):</span>
                <span className="font-bold text-rose-400 text-xs font-mono">₹{cell.atRiskCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Total MRP Value:</span>
                <span className="font-bold text-amber-300 text-xs font-mono">₹{cell.atRiskMrp.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
              </div>
            </div>

            {/* Urgency breakdown */}
            <div className="space-y-1">
              <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">
                Urgency Breakdown:
              </span>
              <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                {cell.redBatches > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                    ● Red: {cell.redBatches} batch{cell.redBatches > 1 ? 'es' : ''}
                  </span>
                )}
                {cell.amberBatches > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    ● Amber: {cell.amberBatches}
                  </span>
                )}
                {cell.yellowBatches > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-yellow-500/20 text-yellow-300 border border-yellow-500/30">
                    ● Yellow: {cell.yellowBatches}
                  </span>
                )}
                {cell.greenBatches > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">
                    ● Safe: {cell.greenBatches}
                  </span>
                )}
              </div>
            </div>

            {/* Sample items */}
            {cell.items.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-slate-800">
                <span className="text-[10px] text-slate-400 block font-medium">Expiring in this window:</span>
                <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                  {cell.items.slice(0, 3).map((it, idx) => (
                    <div key={idx} className="flex items-center justify-between text-[11px] bg-slate-800/60 px-2 py-1 rounded">
                      <span className="font-semibold text-slate-200 truncate max-w-[130px]">{it.brandName}</span>
                      <span className="text-[10px] text-slate-400 font-mono">{it.stockQuantity}u • {it.daysLeft}d left</span>
                    </div>
                  ))}
                  {cell.items.length > 3 && (
                    <div className="text-[10px] text-teal-400 text-center font-medium">
                      +{cell.items.length - 3} more medicines
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="py-2 text-center text-slate-400 text-xs">
            No medicine batches expiring during this period.
          </div>
        )}

        <div className="text-[10px] text-teal-300/90 text-center bg-teal-950/50 rounded py-1 border border-teal-800/40">
          {isSelected ? '✓ Filter active on table below' : '💡 Click tile to filter table by this month'}
        </div>
      </div>
    );
  };

  return (
    <div
      id="calendar-expiry-heatmap-visualization"
      className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden transition-all"
    >
      {/* Header Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-700 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50/60 dark:bg-slate-900/40">
        
        {/* Title & Description */}
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-500/20 shrink-0">
              <Flame className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  Calendar Year Expiry Heatmap ({selectedYear})
                </h3>
                {yearSummary.peakMonth && yearSummary.peakMonth.batches > 0 && (
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                    Peak: {yearSummary.peakMonth.fullMonthName} ({yearSummary.peakMonth.batches} batches)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Density matrix showing concentration of expiring medicine batches across all 12 calendar months to plan distributor returns and stock rotation.
              </p>
            </div>
          </div>
        </div>

        {/* Toolbar Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          
          {/* Year Switcher Buttons */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">
            {availableYears.map(yr => (
              <button
                key={yr}
                onClick={() => setSelectedYear(yr)}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer font-mono ${
                  selectedYear === yr
                    ? 'bg-rose-600 text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>

          {/* Metric Mode Switcher */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">
            <button
              onClick={() => setMetricMode('batches')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                metricMode === 'batches'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Measure density by number of unique batches"
            >
              Batches
            </button>
            <button
              onClick={() => setMetricMode('units')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                metricMode === 'units'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Measure density by total quantity of units (strips/bottles)"
            >
              Units
            </button>
            <button
              onClick={() => setMetricMode('cost')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                metricMode === 'cost'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Measure density by capital at risk (₹ purchase cost)"
            >
              Cost (₹)
            </button>
          </div>

          {/* Matrix Dimension Switcher: Weeks vs Urgency Tiers */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">
            <button
              onClick={() => setMatrixMode('weeks')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                matrixMode === 'weeks'
                  ? 'bg-teal-600 text-white shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Break down months into 5 weekly periods"
            >
              Weeks (1-5)
            </button>
            <button
              onClick={() => setMatrixMode('tiers')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                matrixMode === 'tiers'
                  ? 'bg-teal-600 text-white shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Break down months by urgency tier"
            >
              Risk Tiers
            </button>
          </div>

        </div>

      </div>

      {/* KPI Overview Strip for the Calendar Year */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-700/80 bg-slate-50/30 dark:bg-slate-900/20 border-b border-slate-100 dark:border-slate-700/80 text-xs">
        
        <div className="p-3.5 sm:px-5">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            {selectedYear} Total Batches
          </span>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="text-lg font-black text-rose-600 dark:text-rose-400 font-mono">
              {yearSummary.totalBatches} Batches
            </span>
            <span className="text-[11px] text-slate-400 font-mono">({yearSummary.totalUnits} units)</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">Expiring throughout calendar {selectedYear}</p>
        </div>

        <div className="p-3.5 sm:px-5">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Annual Capital At Risk (PTR)
          </span>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="text-lg font-black text-amber-600 dark:text-amber-400 font-mono">
              ₹{yearSummary.totalCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </span>
            <span className="text-[10px] font-bold text-amber-600 bg-amber-50 dark:bg-amber-950 px-1 py-0.2 rounded font-mono">
              Purchase Cost
            </span>
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">Total acquisition expenditure</p>
        </div>

        <div className="p-3.5 sm:px-5">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Peak Concentration Month
          </span>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="text-lg font-bold text-slate-900 dark:text-white truncate">
              {yearSummary.peakMonth?.fullMonthName || 'N/A'}
            </span>
            {yearSummary.peakMonth && yearSummary.peakMonth.batches > 0 && (
              <span className="text-[11px] text-rose-600 dark:text-rose-400 font-mono font-bold">
                ({yearSummary.peakMonth.batches} b)
              </span>
            )}
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">Requires highest supplier claim follow-up</p>
        </div>

        <div className="p-3.5 sm:px-5">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Monthly Average
          </span>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="text-lg font-bold text-teal-600 dark:text-teal-400 font-mono">
              {(yearSummary.totalBatches / 12).toFixed(1)}
            </span>
            <span className="text-[11px] text-slate-400 font-mono">batches / mo</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">Standard calendar attrition rate</p>
        </div>

      </div>

      {/* Active Month Filter Chip Banner */}
      {selectedMonthFilter && (
        <div className="mx-4 sm:mx-5 mt-4 p-2.5 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-xl flex items-center justify-between text-xs text-teal-800 dark:text-teal-200 animate-in fade-in">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-teal-600 shrink-0" />
            <span>
              Drill-down active for: <strong className="text-slate-900 dark:text-white font-bold">{
                monthlyTotals.find(b => b.monthKey === selectedMonthFilter)?.fullMonthName || selectedMonthFilter
              }</strong>
              <span className="ml-2 font-mono text-teal-600 dark:text-teal-400 font-semibold">
                ({monthlyTotals.find(b => b.monthKey === selectedMonthFilter)?.batches || 0} batches expiring)
              </span>
            </span>
          </div>
          <button
            onClick={() => onSelectMonthFilter && onSelectMonthFilter(null)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-100 dark:bg-teal-900/60 hover:bg-teal-200 text-teal-900 dark:text-teal-100 font-bold transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear Filter</span>
          </button>
        </div>
      )}

      {/* Recharts Scatter Heatmap Matrix Area */}
      <div className="p-4 sm:p-5">
        
        {/* Scrollable Container for Tablet/Mobile responsiveness */}
        <div className="overflow-x-auto pb-2">
          <div className="min-w-[700px] h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart
                margin={{ top: 15, right: 25, bottom: 20, left: 75 }}
              >
                {/* Categorical X-Axis: 12 Calendar Months */}
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Month"
                  domain={[-0.5, 11.5]}
                  ticks={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]}
                  tickFormatter={(val) => MONTH_NAMES[val] || ''}
                  tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: '#88888830' }}
                  tickLine={false}
                />

                {/* Categorical Y-Axis: Weeks (W1-W5) or Tiers */}
                <YAxis
                  type="number"
                  dataKey="y"
                  name={matrixMode === 'weeks' ? 'Week' : 'Risk Tier'}
                  domain={matrixMode === 'weeks' ? [-0.5, 4.5] : [-0.5, 3.5]}
                  ticks={matrixMode === 'weeks' ? [0, 1, 2, 3, 4] : [0, 1, 2, 3]}
                  tickFormatter={(val) => {
                    if (matrixMode === 'weeks') {
                      return WEEK_LABELS[val] || '';
                    }
                    return TIER_LABELS[val] || '';
                  }}
                  tick={{ fill: '#64748b', fontSize: 11, fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                  width={70}
                />

                {/* ZAxis dummy for sizing */}
                <ZAxis type="number" range={[100, 100]} />

                <Tooltip content={<CustomHeatmapTooltip />} />

                {/* Scatter plot with Custom Heatmap Cells */}
                <Scatter
                  data={matrixData}
                  shape={renderHeatmapCell}
                />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 12-Month Aggregate Volume Strip (Mini Recharts Bar Graph) */}
        <div className="mt-3 pt-4 border-t border-slate-100 dark:border-slate-700/80">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-teal-600" />
              <span>12-Month Expiry Volume Profile ({selectedYear})</span>
            </div>
            <div className="text-[11px] text-slate-400">
              Click any month bar to filter inventory
            </div>
          </div>

          <div className="h-16 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyTotals}
                margin={{ top: 2, right: 10, left: 10, bottom: 0 }}
                onClick={(e: any) => {
                  if (e && e.activePayload && e.activePayload.length > 0) {
                    const mKey = e.activePayload[0].payload.monthKey;
                    if (onSelectMonthFilter) {
                      onSelectMonthFilter(selectedMonthFilter === mKey ? null : mKey);
                    }
                  }
                }}
              >
                <Bar
                  dataKey={metricMode === 'batches' ? 'batches' : metricMode === 'units' ? 'units' : 'cost'}
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                >
                  {monthlyTotals.map((entry, idx) => {
                    const isSelected = selectedMonthFilter === entry.monthKey;
                    const hasRed = entry.redBatches > 0;
                    const hasAmber = entry.amberBatches > 0;
                    const fill = isSelected
                      ? '#38bdf8'
                      : hasRed
                      ? '#f43f5e'
                      : hasAmber
                      ? '#f59e0b'
                      : entry.batches > 0
                      ? '#14b8a6'
                      : 'rgba(148, 163, 184, 0.2)';
                    return <Cell key={`m-bar-${idx}`} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Heatmap Intensity Legend & Help Guide */}
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-700/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          
          {/* Concentration Intensity Scale */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Heat Intensity:
            </span>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1">
                <span className="w-3.5 h-3 rounded bg-slate-200 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 inline-block" />
                <span>0</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3.5 h-3 rounded bg-teal-600 border border-teal-500 inline-block" />
                <span>Low (1-2)</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3.5 h-3 rounded bg-amber-500 border border-amber-400 inline-block" />
                <span>Moderate (3-4)</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3.5 h-3 rounded bg-rose-600 border border-rose-500 inline-block" />
                <span>High (5+)</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3.5 h-3 rounded bg-sky-500 border border-sky-300 inline-block" />
                <span>Selected</span>
              </span>
            </div>
          </div>

          {/* Interactive Drill-down Hint */}
          <div className="flex items-center gap-1.5 text-slate-400 text-[11px]">
            <Info className="w-3.5 h-3.5 text-teal-500 shrink-0" />
            <span>Click any tile or month bar to isolate matching medicines in the table below.</span>
          </div>

        </div>

      </div>

    </div>
  );
};
