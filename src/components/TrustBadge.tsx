/**
 * @file src/components/TrustBadge.tsx
 * Accessible, high-contrast status badge component adhering to WCAG AA guidelines.
 * Displays calm, human-friendly status labels with accessible inline SVG icons.
 */

import React from 'react';
import type { BlacklistStatus, Verdict } from '../types';
import { CheckIcon, AlertTriangleIcon, AlertCircleIcon, LockIcon } from './Icons';

export type BadgeStatus =
  | Verdict
  | BlacklistStatus
  | 'Tampered'
  | 'Signed'
  | 'Sample Signed';

interface TrustBadgeProps {
  status: BadgeStatus;
  size?: 'small' | 'medium' | 'large';
  className?: string;
}

interface BadgeConfig {
  label: string;
  bg: string;
  text: string;
  border: string;
  icon: (size: number) => React.ReactNode;
}

const BADGE_CONFIG: Record<BadgeStatus, BadgeConfig> = {
  'Likely Genuine': {
    label: 'Looks genuine',
    bg: '#ecfdf5',
    text: '#065f46',
    border: '#a7f3d0',
    icon: (s) => <CheckIcon size={s} />,
  },
  Caution: {
    label: 'Proceed with caution',
    bg: '#fffbeb',
    text: '#92400e',
    border: '#fde68a',
    icon: (s) => <AlertTriangleIcon size={s} />,
  },
  'High Risk': {
    label: 'High risk – do not share money or documents',
    bg: '#fef2f2',
    text: '#991b1b',
    border: '#fecaca',
    icon: (s) => <AlertCircleIcon size={s} />,
  },
  Duplicate: {
    label: 'Already on file',
    bg: '#faf5ff',
    text: '#6b21a8',
    border: '#e9d5ff',
    icon: (s) => <AlertTriangleIcon size={s} />,
  },
  'Verified Fraud': {
    label: 'Confirmed fraud',
    bg: '#fee2e2',
    text: '#7f1d1d',
    border: '#ef4444',
    icon: (s) => <AlertCircleIcon size={s} />,
  },
  'Confirmed fraud': {
    label: 'Confirmed fraud',
    bg: '#fee2e2',
    text: '#7f1d1d',
    border: '#ef4444',
    icon: (s) => <AlertCircleIcon size={s} />,
  },
  'Under Review': {
    label: 'Under review',
    bg: '#fef3c7',
    text: '#854d0e',
    border: '#f59e0b',
    icon: (s) => <AlertTriangleIcon size={s} />,
  },
  'Under review': {
    label: 'Under review',
    bg: '#fef3c7',
    text: '#854d0e',
    border: '#f59e0b',
    icon: (s) => <AlertTriangleIcon size={s} />,
  },
  Reported: {
    label: 'Reported',
    bg: '#fef3c7',
    text: '#854d0e',
    border: '#f59e0b',
    icon: (s) => <AlertTriangleIcon size={s} />,
  },
  Dismissed: {
    label: 'Dismissed',
    bg: '#f5f5f4',
    text: '#57534e',
    border: '#d6d3d1',
    icon: (s) => <CheckIcon size={s} />,
  },
  Tampered: {
    label: 'Document modified',
    bg: '#fdf2f8',
    text: '#831843',
    border: '#f472b6',
    icon: (s) => <AlertCircleIcon size={s} />,
  },
  Signed: {
    label: 'Confirmed by the company',
    bg: '#eff6ff',
    text: '#1e40af',
    border: '#93c5fd',
    icon: (s) => <LockIcon size={s} />,
  },
  'Sample Signed': {
    label: 'Sample signature (not company-verified)',
    bg: '#fef3c7',
    text: '#854d0e',
    border: '#f59e0b',
    icon: (s) => <AlertTriangleIcon size={s} />,
  },
};

export const TrustBadge: React.FC<TrustBadgeProps> = React.memo(
  ({ status, size = 'medium', className = '' }) => {
    const config = BADGE_CONFIG[status] || BADGE_CONFIG.Caution;

    const sizeClasses = {
      small: 'badge-sm',
      medium: 'badge-md',
      large: 'badge-lg',
    }[size];

    const iconSize = size === 'small' ? 12 : size === 'large' ? 18 : 14;

    return (
      <span
        className={`trust-badge ${sizeClasses} ${className}`}
        style={{
          backgroundColor: config.bg,
          color: config.text,
          borderColor: config.border,
        }}
        role="status"
        aria-label={`Status: ${config.label}`}
      >
        <span className="badge-icon" aria-hidden="true">
          {config.icon(iconSize)}
        </span>
        <span className="badge-label">{config.label}</span>
      </span>
    );
  }
);

TrustBadge.displayName = 'TrustBadge';
