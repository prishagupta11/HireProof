/**
 * @file src/components/HeaderNav.tsx
 * Formal top navigation bar for HireProof.
 * Displays brand identity, contextual navigation links, user menu,
 * sample evaluation session notice, and idle session expiration alert.
 */

import React from 'react';
import type { AuthSession } from '../types';
import { ShieldIcon, UserIcon, BuildingIcon, ClockIcon } from './Icons';

interface HeaderNavProps {
  session: AuthSession | null;
  activeView: 'candidate' | 'candidate_my_offers' | 'hr' | 'auditor' | 'auth';
  onNavigate: (view: 'candidate' | 'candidate_my_offers' | 'hr' | 'auditor' | 'auth') => void;
  onSignOut: () => void;
  isSessionExpiringSoon: boolean;
  onExtendSession: () => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  session,
  activeView,
  onNavigate,
  onSignOut,
  isSessionExpiringSoon,
  onExtendSession,
}) => {
  const user = session?.user;

  return (
    <header className="app-header">
      {/* Idle Session Warning Banner */}
      {isSessionExpiringSoon && (
        <div className="session-warning-bar" role="alert" aria-live="assertive">
          <div className="session-warning-content">
            <ClockIcon size={16} />
            <span>Your session is about to expire due to inactivity.</span>
            <button
              type="button"
              className="btn-primary btn-xs"
              onClick={onExtendSession}
            >
              Stay signed in
            </button>
          </div>
        </div>
      )}

      {/* Sample Session Banner */}
      {session?.isSample && (
        <div className="sample-session-bar" role="status">
          <div className="sample-session-content">
            <span className="sample-pill">Sample evaluation session</span>
            <span>
              Acting as {user?.fullName} ({user?.accountType === 'hr' ? `HR for ${user.company}` : 'Candidate'}). Changes are local.
            </span>
          </div>
        </div>
      )}

      <div className="header-container">
        {/* Brand */}
        <div className="brand-wrapper" onClick={() => onNavigate(user ? (user.accountType === 'hr' ? 'hr' : 'candidate') : 'auditor')} style={{ cursor: 'pointer' }}>
          <ShieldIcon size={26} className="brand-icon-svg" />
          <div>
            <h1 className="brand-title">HireProof</h1>
            <p className="brand-tagline">Recruitment &amp; Offer Verification</p>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="header-nav-links" aria-label="Main navigation">
          {user?.accountType === 'candidate' && (
            <>
              <button
                type="button"
                className={`nav-link-btn ${activeView === 'candidate' ? 'active' : ''}`}
                onClick={() => onNavigate('candidate')}
              >
                Verify an offer
              </button>
              <button
                type="button"
                className={`nav-link-btn ${activeView === 'candidate_my_offers' ? 'active' : ''}`}
                onClick={() => onNavigate('candidate_my_offers')}
              >
                My offers
              </button>
            </>
          )}

          {user?.accountType === 'hr' && (
            <button
              type="button"
              className={`nav-link-btn ${activeView === 'hr' ? 'active' : ''}`}
              onClick={() => onNavigate('hr')}
            >
              {user.company ? `${user.company} Verification` : 'Company verification'}
            </button>
          )}

          <button
            type="button"
            className={`nav-link-btn ${activeView === 'auditor' ? 'active' : ''}`}
            onClick={() => onNavigate('auditor')}
          >
            Public ledger
          </button>
        </nav>

        {/* User Account Menu / Sign In Button */}
        <div className="header-user-actions">
          {user ? (
            <div className="user-profile-menu">
              <div className="user-profile-details">
                <span className="user-profile-name">
                  {user.accountType === 'hr' ? <BuildingIcon size={14} /> : <UserIcon size={14} />}
                  <strong>{user.fullName}</strong>
                </span>
                <span className="user-profile-meta">
                  {user.accountType === 'hr' ? `HR (${user.company || 'Enterprise'})` : 'Candidate'}
                </span>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={onSignOut}
              >
                Sign out
              </button>
            </div>
          ) : (
            <div className="visitor-actions">
              <span className="visitor-label">Visitor access</span>
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={() => onNavigate('auth')}
              >
                Sign in
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
