import React from 'react';
import { AlertTriangle, Clock } from 'lucide-react';
import { SpDeadlineInfo } from '../utils/spDeadline';

interface SpDeadlineBadgeProps {
  info: SpDeadlineInfo;
  className?: string;
}

export const SpDeadlineBadge: React.FC<SpDeadlineBadgeProps> = ({ info, className = '' }) => {
  const isUrgent = info.level === 'expired' || info.level === 'due-today';
  const styleClass = isUrgent
    ? 'bg-danger-container text-on-danger-container border-danger/35'
    : 'bg-warning-container text-on-warning-container border-warning/40';

  return (
    <span
      title={info.label}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-label text-[11px] whitespace-nowrap tabular-nums ${styleClass} ${className}`}
    >
      {isUrgent ? (
        <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden={true} />
      ) : (
        <Clock className="w-3 h-3 shrink-0" aria-hidden={true} />
      )}
      <span>{info.shortLabel}</span>
    </span>
  );
};
