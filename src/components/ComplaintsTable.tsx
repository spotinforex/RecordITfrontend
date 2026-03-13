import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  getPaginationRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  type SortingState,
  type ColumnFiltersState,
} from '@tanstack/react-table';
import { format } from 'date-fns';
import {
  Eye, Bot, ArrowDownToLine, RefreshCw,
  Search, Filter, ChevronUp, ChevronDown,
  ChevronsUpDown, AlertCircle, Inbox,
} from 'lucide-react';
import { fetchComplaints, exportComplaints, handbackToAI } from '../lib/api';
import { toast } from 'sonner';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell,
} from 'recharts';

// ─── Types ────────────────────────────────────────────────────────────────────

type Complaint = {
  id: string;
  date: string;
  complainant_code: string;
  cohort: string;
  type_of_complainant: string;
  complainant_name: string;
  phone_number: string;
  complaint_category: string;
  communication_channel: string;
  complainant_feedback: string;
  is_human_mode?: boolean;
  sender?: string;
  [key: string]: any;
};

type Period = '' | 'today' | '7d' | '30d' | '90d';

// ─── Constants ────────────────────────────────────────────────────────────────

const CHART_COLORS = [
  '#f97316', '#fb923c', '#fdba74', '#fed7aa',
  '#fbbf24', '#f59e0b', '#d97706', '#b45309',
];

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: '', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
];

// ─── Sub-components ───────────────────────────────────────────────────────────

function SortIcon({ sorted }: { sorted: false | 'asc' | 'desc' }) {
  if (sorted === 'asc') return <ChevronUp size={14} className="text-orange-500" />;
  if (sorted === 'desc') return <ChevronDown size={14} className="text-orange-500" />;
  return <ChevronsUpDown size={14} className="text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity" />;
}

function CategoryBadge({ value }: { value: string }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-200/60 dark:border-orange-500/20 whitespace-nowrap">
      {value}
    </span>
  );
}

function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <tr>
      <td colSpan={100} className="px-6 py-16 text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center">
            <Inbox size={22} className="text-neutral-400 dark:text-neutral-500" />
          </div>
          <p className="text-sm font-medium text-neutral-600 dark:text-neutral-400">
            {filtered ? 'No results match your filters' : 'No complaints found for this period'}
          </p>
          {filtered && (
            <p className="text-xs text-neutral-400 dark:text-neutral-500">
              Try adjusting your search or filter criteria
            </p>
          )}
        </div>
      </td>
    </tr>
  );
}

function LoadingRows({ cols }: { cols: number }) {
  return (
    <>
      {Array.from({ length: 6 }).map((_, i) => (
        <tr key={i} className="border-b border-neutral-100 dark:border-neutral-800">
          {Array.from({ length: cols }).map((_, j) => (
            <td key={j} className="px-6 py-4">
              <div
                className="h-4 rounded-md bg-neutral-200 dark:bg-neutral-800 animate-pulse"
                style={{ width: `${55 + ((i * 3 + j * 7) % 35)}%`, animationDelay: `${(i + j) * 60}ms` }}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

// ─── Custom Tooltip ───────────────────────────────────────────────────────────

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg px-3 py-2 shadow-lg text-sm">
      <p className="font-medium text-neutral-800 dark:text-neutral-200 mb-0.5">{label}</p>
      <p className="text-orange-600 dark:text-orange-400">
        {payload[0].value} complaint{payload[0].value !== 1 ? 's' : ''}
      </p>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

const columnHelper = createColumnHelper<Complaint>();

export default function ComplaintsTable({
  onViewDetails,
  refreshTrigger,
}: {
  onViewDetails: (id: string) => void;
  refreshTrigger: number;
}) {
  const [data, setData] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [period, setPeriod] = useState<Period>('');
  const [exporting, setExporting] = useState(false);
  const [handbackLoading, setHandbackLoading] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchComplaints(period || undefined);
      setData(Array.isArray(res) ? res : (res.complaints ?? []));
    } catch (err: any) {
      const msg = err.message || 'Failed to load complaints';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTrigger]);

  const handleExport = async () => {
    try {
      setExporting(true);
      await exportComplaints(period || undefined);
      toast.success('Export downloaded successfully');
    } catch (err: any) {
      toast.error(err.message || 'Failed to export data');
    } finally {
      setExporting(false);
    }
  };

  const handleHandback = async (sender: string) => {
    try {
      setHandbackLoading(sender);
      await handbackToAI(sender);
      toast.success(`AI restored for ${sender}`);
      await loadData();
    } catch (err: any) {
      toast.error(err.message || 'Failed to hand back to AI');
    } finally {
      setHandbackLoading(null);
    }
  };

  // ── Derived data ────────────────────────────────────────────────────────────

  const categoryData = useMemo(() => {
    const counts: Record<string, number> = {};
    data.forEach(c => {
      const cat = c.complaint_category || 'Unknown';
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [data]);

  const uniqueCategories = useMemo(
    () => Array.from(new Set(data.map(c => c.complaint_category).filter(Boolean))).sort(),
    [data]
  );

  // ── Columns ─────────────────────────────────────────────────────────────────

  const columns = useMemo(() => [
    columnHelper.accessor('complainant_code', {
      header: 'Code',
      cell: info => (
        <span className="font-mono text-xs font-semibold text-neutral-600 dark:text-neutral-300 tracking-wide">
          {info.getValue() || '—'}
        </span>
      ),
    }),
    columnHelper.accessor('date', {
      header: 'Date',
      cell: info => {
        const val = info.getValue();
        if (!val) return <span className="text-neutral-400">—</span>;
        try {
          return (
            <span className="text-neutral-600 dark:text-neutral-300 tabular-nums text-xs">
              {format(new Date(val), 'MMM d, yyyy')}
            </span>
          );
        } catch {
          return <span className="text-neutral-600 dark:text-neutral-300 text-xs">{val}</span>;
        }
      },
    }),
    columnHelper.accessor('complainant_name', {
      header: 'Name',
      cell: info => (
        <span className="font-medium text-neutral-900 dark:text-neutral-100">
          {info.getValue() || '—'}
        </span>
      ),
    }),
    columnHelper.accessor('phone_number', {
      header: 'Phone',
      cell: info => (
        <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
          {info.getValue() || '—'}
        </span>
      ),
    }),
    columnHelper.accessor('complaint_category', {
      header: 'Category',
      cell: info => info.getValue() ? <CategoryBadge value={info.getValue()} /> : <span className="text-neutral-400">—</span>,
    }),
    columnHelper.accessor('complainant_feedback', {
      header: 'Feedback',
      enableSorting: false,
      cell: info => (
        <div
          className="max-w-xs truncate text-xs text-neutral-500 dark:text-neutral-400"
          title={info.getValue()}
        >
          {info.getValue() || '—'}
        </div>
      ),
    }),
    columnHelper.display({
      id: 'actions',
      header: 'Actions',
      cell: props => {
        const row = props.row.original;
        const senderKey = row.sender || row.phone_number;
        const isHandingBack = handbackLoading === senderKey;

        return (
          <div className="flex items-center gap-1">
            <button
              onClick={() => onViewDetails(row.complainant_code)}
              className="p-1.5 rounded-md text-neutral-400 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 transition-all"
              title="View details"
            >
              <Eye size={15} />
            </button>

            {row.is_human_mode && (
              <button
                onClick={() => handleHandback(senderKey)}
                disabled={isHandingBack}
                className="p-1.5 rounded-md text-neutral-400 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                title="Hand back to AI"
              >
                <Bot size={15} className={isHandingBack ? 'animate-pulse' : ''} />
              </button>
            )}
          </div>
        );
      },
    }),
  ], [handbackLoading, onViewDetails]);

  // ── Table instance ──────────────────────────────────────────────────────────

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter, columnFilters },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 15 } },
  });

  const filteredCount = table.getFilteredRowModel().rows.length;
  const pageRows = table.getRowModel().rows;
  const isFiltered = globalFilter.length > 0 || columnFilters.length > 0;

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5">

      {/* ── Chart ── */}
      {!loading && categoryData.length > 0 && (
        <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-white tracking-tight">
              Complaints by Category
            </h3>
            <span className="text-xs text-neutral-400 dark:text-neutral-500">
              {data.length} total
            </span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }} barCategoryGap="30%">
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-neutral-100 dark:text-neutral-800" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: 'currentColor' }}
                  tickLine={false}
                  axisLine={false}
                  className="text-neutral-500 dark:text-neutral-400"
                  interval={0}
                  angle={categoryData.length > 5 ? -30 : 0}
                  textAnchor={categoryData.length > 5 ? 'end' : 'middle'}
                  height={categoryData.length > 5 ? 48 : 24}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: 'currentColor' }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  className="text-neutral-500 dark:text-neutral-400"
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(249,115,22,0.06)' }} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={48}>
                  {categoryData.map((_, index) => (
                    <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ── Table card ── */}
      <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">

        {/* Toolbar */}
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">

            {/* Search */}
            <div className="relative min-w-[200px] flex-1 sm:flex-none sm:max-w-xs">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" size={14} />
              <input
                type="text"
                placeholder="Search name, code, phone…"
                value={globalFilter}
                onChange={e => setGlobalFilter(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-400 transition-all"
              />
              {globalFilter && (
                <button
                  onClick={() => setGlobalFilter('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
                >
                  ×
                </button>
              )}
            </div>

            {/* Category filter */}
            <div className="relative">
              <Filter className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" size={13} />
              <select
                value={(table.getColumn('complaint_category')?.getFilterValue() as string) ?? ''}
                onChange={e => table.getColumn('complaint_category')?.setFilterValue(e.target.value || undefined)}
                className="pl-8 pr-7 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-400 transition-all appearance-none cursor-pointer"
              >
                <option value="">All Categories</option>
                {uniqueCategories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            {/* Period filter */}
            <select
              value={period}
              onChange={e => setPeriod(e.target.value as Period)}
              className="px-3 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-400 transition-all cursor-pointer"
            >
              {PERIOD_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>

            {/* Refresh */}
            <button
              onClick={loadData}
              disabled={loading}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 disabled:opacity-40 transition-all"
              title="Refresh"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>

          {/* Export */}
          <button
            onClick={handleExport}
            disabled={exporting || data.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-500 hover:bg-orange-600 active:bg-orange-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-all shadow-sm"
          >
            <ArrowDownToLine size={14} />
            {exporting ? 'Exporting…' : 'Export'}
          </button>
        </div>

        {/* Error banner */}
        {error && (
          <div className="px-4 py-3 bg-red-50 dark:bg-red-500/10 border-b border-red-200 dark:border-red-500/20 flex items-center gap-2 text-sm text-red-700 dark:text-red-400">
            <AlertCircle size={15} className="shrink-0" />
            {error}
            <button onClick={loadData} className="ml-auto text-red-600 dark:text-red-400 hover:underline font-medium text-xs">
              Retry
            </button>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-950/60">
              {table.getHeaderGroups().map(headerGroup => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map(header => (
                    <th
                      key={header.id}
                      onClick={header.column.getToggleSortingHandler()}
                      className="group px-5 py-3 text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap select-none"
                      style={{ cursor: header.column.getCanSort() ? 'pointer' : 'default' }}
                    >
                      <div className="flex items-center gap-1">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getCanSort() && (
                          <SortIcon sorted={header.column.getIsSorted()} />
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {loading ? (
                <LoadingRows cols={columns.length} />
              ) : pageRows.length === 0 ? (
                <EmptyState filtered={isFiltered} />
              ) : (
                pageRows.map(row => (
                  <tr
                    key={row.id}
                    className="hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40 transition-colors"
                  >
                    {row.getVisibleCells().map(cell => (
                      <td key={cell.id} className="px-5 py-3.5">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4 bg-neutral-50/50 dark:bg-neutral-950/30">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {loading ? (
              'Loading…'
            ) : (
              <>
                Showing <span className="font-medium text-neutral-700 dark:text-neutral-300">{pageRows.length}</span>
                {' of '}
                <span className="font-medium text-neutral-700 dark:text-neutral-300">{filteredCount}</span>
                {isFiltered && data.length !== filteredCount && (
                  <> (filtered from {data.length})</>
                )}
              </>
            )}
          </p>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="px-3 py-1.5 text-xs font-medium border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 rounded-md disabled:opacity-40 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-all"
            >
              Previous
            </button>
            <span className="text-xs text-neutral-500 dark:text-neutral-400 px-1 tabular-nums">
              {table.getState().pagination.pageIndex + 1} / {Math.max(1, table.getPageCount())}
            </span>
            <button
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="px-3 py-1.5 text-xs font-medium border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 rounded-md disabled:opacity-40 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-all"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
