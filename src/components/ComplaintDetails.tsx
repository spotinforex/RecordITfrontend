import React, { useState, useEffect, useCallback } from 'react';
import { X, Bot, AlertCircle, Calendar, Phone, User, Hash, Tag, Radio, Users, MessageSquare } from 'lucide-react';
import { fetchComplaint, handbackToAI } from '../lib/api';
import { toast } from 'sonner';
import { format } from 'date-fns';

// ─── Types ────────────────────────────────────────────────────────────────────

type Complaint = {
  id: string;
  date?: string;
  complainant_code?: string;
  cohort?: string;
  type_of_complainant?: string;
  complainant_name?: string;
  phone_number?: string;
  complaint_category?: string;
  communication_channel?: string;
  complainant_feedback?: string;
  message?: string;
  is_human_mode?: boolean;
  sender?: string;
  timestamp?: string;
  status?: string;
  [key: string]: any;
};

// ─── Constants ────────────────────────────────────────────────────────────────

const KNOWN_KEYS = new Set([
  'id', 'date', 'complainant_code', 'cohort', 'type_of_complainant',
  'complainant_name', 'phone_number', 'complaint_category',
  'communication_channel', 'complainant_feedback', 'is_human_mode',
  'sender', 'message', 'timestamp', 'status',
]);

// ─── Sub-components ───────────────────────────────────────────────────────────

function Field({
  icon: Icon,
  label,
  children,
}: {
  icon?: React.ElementType;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="flex items-center gap-1.5 text-xs font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">
        {Icon && <Icon size={12} className="shrink-0" />}
        {label}
      </dt>
      <dd className="text-sm text-neutral-900 dark:text-neutral-100">{children}</dd>
    </div>
  );
}

function SkeletonField() {
  return (
    <div className="flex flex-col gap-2">
      <div className="h-3 w-20 rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
      <div className="h-4 w-36 rounded bg-neutral-100 dark:bg-neutral-700 animate-pulse" />
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-6 p-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {Array.from({ length: 8 }).map((_, i) => (
          <SkeletonField key={i} />
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <div className="h-3 w-24 rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
        <div className="h-24 w-full rounded-lg bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function ComplaintDetails({
  id,
  onClose,
  onHandback,
}: {
  id: string;
  onClose: () => void;
  onHandback: () => void;
}) {
  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [handingBack, setHandingBack] = useState(false);

  const loadComplaint = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchComplaint(id);
      setComplaint(res.complaint ?? res);
    } catch (err: any) {
      const msg = err.message || 'Failed to load complaint details';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadComplaint();
  }, [loadComplaint]);

  // Close on backdrop click
  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const handleHandback = async () => {
    if (!complaint?.sender) return;
    try {
      setHandingBack(true);
      await handbackToAI(complaint.sender);
      toast.success(`AI restored for ${complaint.sender}`);
      onHandback();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to hand back to AI');
    } finally {
      setHandingBack(false);
    }
  };

  const extraKeys = complaint
    ? Object.keys(complaint).filter(k => !KNOWN_KEYS.has(k))
    : [];

  const formatDate = (val?: string) => {
    if (!val) return '—';
    try { return format(new Date(val), 'MMM d, yyyy · HH:mm'); }
    catch { return val; }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={handleBackdropClick}
    >
      <div className="bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-neutral-200 dark:border-neutral-800 overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Complaint Details
            </h2>
            {complaint?.id && (
              <p className="text-xs font-mono text-neutral-400 dark:text-neutral-500 mt-0.5">
                #{complaint.id}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {complaint?.is_human_mode && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/25">
                <Bot size={11} />
                Human Mode
              </span>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-all"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <LoadingSkeleton />
          ) : error ? (
            <div className="flex flex-col items-center justify-center gap-4 py-16 px-6 text-center">
              <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-500/10 flex items-center justify-center">
                <AlertCircle size={22} className="text-red-500" />
              </div>
              <div>
                <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">Failed to load complaint</p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">{error}</p>
              </div>
              <button
                onClick={loadComplaint}
                className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium rounded-lg transition-all"
              >
                Try Again
              </button>
            </div>
          ) : !complaint ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 px-6 text-center">
              <p className="text-sm text-neutral-500 dark:text-neutral-400">Complaint not found.</p>
            </div>
          ) : (
            <div className="p-6 space-y-6">

              {/* Core fields grid */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
                <Field icon={Calendar} label="Date">
                  {formatDate(complaint.date)}
                </Field>
                <Field icon={Hash} label="Complainant Code">
                  <span className="font-mono">{complaint.complainant_code || '—'}</span>
                </Field>
                <Field icon={User} label="Name">
                  {complaint.complainant_name || '—'}
                </Field>
                <Field icon={Phone} label="Phone">
                  <span className="font-mono">{complaint.phone_number || '—'}</span>
                </Field>
                <Field icon={Users} label="Cohort">
                  {complaint.cohort || '—'}
                </Field>
                <Field icon={User} label="Type of Complainant">
                  {complaint.type_of_complainant || '—'}
                </Field>
                <Field icon={Radio} label="Channel">
                  {complaint.communication_channel || '—'}
                </Field>
                <Field icon={Tag} label="Category">
                  {complaint.complaint_category ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-200/60 dark:border-orange-500/20">
                      {complaint.complaint_category}
                    </span>
                  ) : '—'}
                </Field>
              </dl>

              {/* Divider */}
              <div className="border-t border-neutral-100 dark:border-neutral-800" />

              {/* Feedback */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">
                  <MessageSquare size={12} />
                  Feedback / Message
                </h3>
                <div className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 text-sm text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap leading-relaxed min-h-[80px]">
                  {complaint.complainant_feedback || complaint.message || (
                    <span className="text-neutral-400 dark:text-neutral-600 italic">No feedback provided.</span>
                  )}
                </div>
              </div>

              {/* Extra fields */}
              {extraKeys.length > 0 && (
                <>
                  <div className="border-t border-neutral-100 dark:border-neutral-800" />
                  <div className="space-y-2">
                    <h3 className="text-xs font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">
                      Additional Data
                    </h3>
                    <dl className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
                      {extraKeys.map(k => (
                        <div key={k} className="flex flex-col gap-0.5">
                          <dt className="text-xs font-medium text-neutral-400 dark:text-neutral-500 capitalize">
                            {k.replace(/_/g, ' ')}
                          </dt>
                          <dd className="text-sm text-neutral-900 dark:text-neutral-100 break-words">
                            {complaint[k] === null || complaint[k] === undefined
                              ? '—'
                              : typeof complaint[k] === 'object'
                              ? <pre className="text-xs font-mono text-neutral-600 dark:text-neutral-400 whitespace-pre-wrap">{JSON.stringify(complaint[k], null, 2)}</pre>
                              : String(complaint[k])}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-neutral-200 dark:border-neutral-800 flex justify-end gap-2.5 shrink-0 bg-neutral-50/50 dark:bg-neutral-950/30">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all"
          >
            Close
          </button>
          {complaint?.is_human_mode && (
            <button
              onClick={handleHandback}
              disabled={handingBack}
              className="px-4 py-2 text-sm font-medium bg-orange-500 hover:bg-orange-600 active:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-all flex items-center gap-2 shadow-sm"
            >
              <Bot size={15} className={handingBack ? 'animate-pulse' : ''} />
              {handingBack ? 'Restoring…' : 'Hand Back to AI'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
