import React from 'react';
import { AssignmentStatus } from '../types';

const STATUS_STYLE_MAP: Record<AssignmentStatus, string> = {
  Draft: 'bg-draft-surface text-on-draft-surface',
  Diajukan: 'bg-primary-container text-on-primary-container',
  Verifikasi: 'bg-accent-purple-container text-on-accent-purple-container',
  'Menunggu Persetujuan Irban': 'bg-accent-cyan-container text-on-accent-cyan-container',
  'Menunggu Persetujuan': 'bg-warning-container text-on-warning-container',
  Disetujui: 'bg-success-container text-on-success-container',
  Dikembalikan: 'bg-danger-container text-on-danger-container',
  Diterbitkan: 'bg-navy-header text-on-navy-header',
  Selesai: 'bg-success-container text-on-success-container',
};

const STATUS_SHORT_MAP: Partial<Record<AssignmentStatus, string>> = {
  'Menunggu Persetujuan Irban': 'Persetujuan Irban',
};

interface StatusBadgeProps {
  status: AssignmentStatus;
  compact?: boolean;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  compact = false,
  className = '',
}) => {
  const label = compact ? STATUS_SHORT_MAP[status] || status : status;
  return (
    <span
      className={`inline-flex items-center px-3 py-1 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 ${STATUS_STYLE_MAP[status]} ${className}`}
    >
      {label}
    </span>
  );
};
