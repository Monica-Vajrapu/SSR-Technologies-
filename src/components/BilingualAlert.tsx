import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { BilingualMessage } from '../../shared/messages';

interface BilingualAlertProps {
  message: BilingualMessage | null;
  variant?: 'error' | 'success' | 'info';
  className?: string;
}

export function BilingualAlert({
  message,
  variant = 'error',
  className = '',
}: BilingualAlertProps) {
  if (!message) return null;

  const styles =
    variant === 'success'
      ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
      : variant === 'info'
        ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
        : 'bg-rose-50/80 border-rose-200 text-rose-950';

  const Icon =
    variant === 'success' ? CheckCircle2 : variant === 'info' ? Info : AlertCircle;

  const iconColor =
    variant === 'success'
      ? 'text-emerald-700'
      : variant === 'info'
        ? 'text-indigo-800'
        : 'text-rose-700';

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`rounded-lg border px-4 py-3 text-sm ${styles} ${className}`}
    >
      <div className="flex items-start gap-3">
        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} aria-hidden="true" />
        <div className="space-y-1 leading-relaxed">
          <p className="font-medium">{message.en}</p>
          <p className="text-[13px] opacity-90">{message.te}</p>
        </div>
      </div>
    </div>
  );
}
