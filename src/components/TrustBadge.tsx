/**
 * @file src/components/TrustBadge.tsx
 * Accessible, high-contrast status badge component adhering to WCAG AA guidelines.
 * Never relies on color alone; always displays clear, readable text.
 */

import React from 'react';
import type { Verdict } from '../types';

export type BadgeStatus = Verdict | 'Verified Fraud' | 'Under Review' | 'Tampered' | 'Signed';

interface TrustBadgeProps {
  status: BadgeStatus;
  size?: 'small' | 'medium' | 'large';
  className?: string;
}

const BADGE_CONFIG: Record<
  BadgeStatus,
  { label: string; bg: string; text: string; border: string; icon: string }
> = {
  'Likely Genuine': {
    label: 'Likely Genuine',
    bg: '#ecfdf5',
    text: '#065f46',
    border: '#a7f3d0',
    icon: '✓',
  },
  Caution: {
    label: 'Caution',
    bg: '#fffbeb',
    text: '#92400e',
    border: '#fde68a',
    icon: '!',
  },
  'High Risk': {
    label: 'High Risk',
    bg: '#fef2f2',
    text: '#991b1b',
    border: '#fecaca',
    icon: '✕',
  },
  Duplicate: {
    label: 'Duplicate',
    bg: '#faf5ff',
    text: '#6b21a8',
    border: '#e9d5ff',
    icon: '⧉',
  },
  'Verified Fraud': {
    label: 'Verified Fraud',
    bg: '#fee2e2',
    text: '#7f1d1d',
    border: '#ef4444',
    icon: '⚠',
  },
  'Under Review': {
    label: 'Under Review',
    bg: '#fef3c7',
    text: '#854d0e',
    border: '#f59e0b',
    icon: '⏳',
  },
  Tampered: {
    label: 'Tampered',
    bg: '#fdf2f8',
    text: '#831843',
    border: '#f472b6',
    icon: '⚡',
  },
  Signed: {
    label: 'Digitally Signed',
    bg: '#eff6ff',
    text: '#1e40af',
    border: '#93c5fd',
    icon: '🔒',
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
          {config.icon}
        </span>
        <span className="badge-text">{config.label}</span>
      </span>
    );
  }
);

TrustBadge.displayName = 'TrustBadge';
