/**
 * @file src/components/RoleSwitcher.tsx
 * Accessible navigation switcher allowing role selection across Candidate, HR Verifier, and Public Auditor.
 */

import React from 'react';
import type { Role } from '../types';

interface RoleSwitcherProps {
  currentRole: Role;
  onRoleChange: (role: Role) => void;
  onResetSeed: () => void;
}

export const RoleSwitcher: React.FC<RoleSwitcherProps> = React.memo(
  ({ currentRole, onRoleChange, onResetSeed }) => {
    const roles: { role: Role; label: string; desc: string; icon: string }[] = [
      {
        role: 'candidate',
        label: 'Candidate Portal',
        desc: 'Upload offers, run verification, configure privacy consent',
        icon: '👤',
      },
      {
        role: 'hr',
        label: 'HR / Company Verifier',
        desc: 'Audit offers, inspect tampering, approve with ECDSA digital signature',
        icon: '🏢',
      },
      {
        role: 'auditor',
        label: 'Public Transparency Ledger',
        desc: 'Anonymized salary benchmarks & community fraud blacklist',
        icon: '🌐',
      },
    ];

    return (
      <nav className="role-switcher-container" aria-label="Role switcher">
        <div className="role-tabs" role="tablist">
          {roles.map((item) => {
            const isActive = currentRole === item.role;
            return (
              <button
                key={item.role}
                role="tab"
                type="button"
                id={`tab-${item.role}`}
                aria-selected={isActive}
                aria-controls={`panel-${item.role}`}
                className={`role-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => onRoleChange(item.role)}
              >
                <span className="tab-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="tab-label">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="role-meta-actions">
          <span className="role-indicator-badge">
            Acting as: <strong>{currentRole.toUpperCase()}</strong>
          </span>
          <button
            type="button"
            className="btn-reset-seed"
            onClick={onResetSeed}
            aria-label="Reset application data to initial seed demonstration state"
            title="Reload initial demo data"
          >
            ↻ Reset Demo Data
          </button>
        </div>
      </nav>
    );
  }
);

RoleSwitcher.displayName = 'RoleSwitcher';
