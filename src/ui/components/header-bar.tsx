'use client';

import { Moon, RotateCcw, ShieldCheck, Sun } from 'lucide-react';

export type WorkflowStep = 'intake' | 'verify' | 'actions';

interface HeaderBarProps {
  currentStep: WorkflowStep;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onReset: () => void;
}

const STEPS: ReadonlyArray<{ id: WorkflowStep; label: string }> = [
  { id: 'intake', label: '1. Messy Intake' },
  { id: 'verify', label: '2. Verify & Edit' },
  { id: 'actions', label: '3. Life-Saving Actions' },
];

/**
 * Top application bar with brand identity, step indicator, theme switcher, and session reset.
 */
export function HeaderBar({ currentStep, theme, onToggleTheme, onReset }: HeaderBarProps) {
  return (
    <header className="card no-print stack-sm" role="banner">
      <div className="row-between">
        <div className="row-wrap">
          <ShieldCheck size={28} aria-hidden="true" color="var(--primary)" />
          <div>
            <h1 className="heading-hero">MedBridge</h1>
            <p className="muted m-0">
              Universal bridge: messy medical history &rarr; RxNorm/FDA-verified actions
            </p>
          </div>
        </div>

        <div className="row-wrap">
          <button
            type="button"
            className="btn"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          >
            {theme === 'light' ? (
              <Moon size={16} aria-hidden="true" />
            ) : (
              <Sun size={16} aria-hidden="true" />
            )}
            <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
          </button>
          <button type="button" className="btn" onClick={onReset}>
            <RotateCcw size={16} aria-hidden="true" />
            <span>Reset Session</span>
          </button>
        </div>
      </div>

      <nav aria-label="MedBridge workflow progress">
        <ol className="step-list">
          {STEPS.map((step) => {
            const active = step.id === currentStep;
            return (
              <li
                key={step.id}
                className={active ? 'badge badge-active' : 'badge'}
                aria-current={active ? 'step' : undefined}
              >
                {step.label}
              </li>
            );
          })}
        </ol>
      </nav>
    </header>
  );
}
