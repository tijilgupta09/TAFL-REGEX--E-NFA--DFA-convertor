'use client';

import React from 'react';
import type { ArdensStep } from '../logic/automataLogic';

interface ArdensProofProps {
  steps: ArdensStep[];
  currentStep: number;
}

/**
 * ArdensProof — Renders Arden's Theorem state equations as a styled mathematical proof.
 *
 * Displays the current system of equations with:
 * - State labels on the left (colored by type)
 * - Equation expressions on the right with styled operators
 * - Highlight on the equation being eliminated
 * - Final resolved regex displayed prominently
 */
export default function ArdensProof({ steps, currentStep }: ArdensProofProps) {
  if (steps.length === 0) {
    return (
      <div className="text-pastel-charcoal/50 text-center py-12 font-medium">
        Enter a valid regex to see Arden&apos;s Theorem proof
      </div>
    );
  }

  const step = currentStep < steps.length ? steps[currentStep] : steps[steps.length - 1];
  const isLastStep = currentStep >= steps.length - 1;
  const equations = step.equations;
  const eliminatedState = step.eliminatedState;
  const stateIds = Object.keys(equations).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true })
  );

  /**
   * Renders an equation string with styled tokens:
   * - State references (Mx) in blue
   * - Operators (+, ·, *) in distinct colors
   * - ε and ∅ in lavender
   */
  function renderEquation(eq: string) {
    const parts: React.ReactNode[] = [];
    let i = 0;
    let key = 0;

    while (i < eq.length) {
      const ch = eq[i];

      // State reference: M followed by digit(s)
      if (ch === 'M' && i + 1 < eq.length && /\d/.test(eq[i + 1])) {
        let j = i + 1;
        while (j < eq.length && /\d/.test(eq[j])) j++;
        const stateRef = eq.slice(i, j);
        parts.push(
          <span key={key++} className="text-pastel-blue font-bold">
            {stateRef}
          </span>
        );
        i = j;
        continue;
      }

      // Operators
      if (ch === '+') {
        parts.push(
          <span key={key++} className="text-pastel-pink font-bold mx-1">
            +
          </span>
        );
        i++;
        continue;
      }

      if (ch === '·') {
        parts.push(
          <span key={key++} className="text-pastel-charcoal/50 mx-0.5">
            ·
          </span>
        );
        i++;
        continue;
      }

      if (ch === '*') {
        parts.push(
          <sup key={key++} className="text-pastel-amber font-bold text-[0.7em]">
            *
          </sup>
        );
        i++;
        continue;
      }

      // Special symbols
      if (ch === 'ε') {
        parts.push(
          <span key={key++} className="text-pastel-lavender font-semibold italic">
            ε
          </span>
        );
        i++;
        continue;
      }

      if (ch === '∅') {
        parts.push(
          <span key={key++} className="text-pastel-charcoal/30 font-semibold">
            ∅
          </span>
        );
        i++;
        continue;
      }

      // Parentheses
      if (ch === '(' || ch === ')') {
        parts.push(
          <span key={key++} className="text-pastel-charcoal/60 font-medium">
            {ch}
          </span>
        );
        i++;
        continue;
      }

      // Space
      if (ch === ' ') {
        parts.push(<span key={key++}>&nbsp;</span>);
        i++;
        continue;
      }

      // Literal characters (a-z, 0-9)
      parts.push(
        <span key={key++} className="text-pastel-green font-bold">
          {ch}
        </span>
      );
      i++;
    }

    return parts;
  }

  // Extract the final regex for prominent display
  const finalRegex = isLastStep && stateIds.length === 1
    ? equations[stateIds[0]]
    : null;

  return (
    <div className="space-y-4">
      {/* Equation System */}
      <div className="space-y-1">
        {stateIds.map((sid, idx) => {
          const isEliminated = eliminatedState === sid;
          const isOnlyRemaining = stateIds.length === 1;

          return (
            <div
              key={sid}
              className={`
                flex items-baseline gap-3 px-4 py-2.5 rounded-lg font-mono text-sm transition-all duration-300
                ${isEliminated
                  ? 'bg-pastel-amber/15 border border-pastel-amber/40 shadow-sm'
                  : isOnlyRemaining && isLastStep
                    ? 'bg-pastel-green/10 border border-pastel-green/40 shadow-sm'
                    : idx % 2 === 0
                      ? 'bg-pastel-lavender/5'
                      : 'bg-pastel-blue/5'
                }
              `}
            >
              {/* State label */}
              <span className={`
                font-bold min-w-[3rem] text-right
                ${isEliminated ? 'text-pastel-amber' : 'text-pastel-blue'}
              `}>
                {sid}
              </span>

              {/* Equals sign */}
              <span className="text-pastel-charcoal/50 font-bold">=</span>

              {/* Equation expression */}
              <span className="flex-1 break-words leading-relaxed">
                {renderEquation(equations[sid])}
              </span>

              {/* Elimination badge */}
              {isEliminated && (
                <span className="text-xs px-2 py-0.5 rounded bg-pastel-amber/20 text-pastel-amber font-bold uppercase tracking-wider whitespace-nowrap">
                  Eliminating
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Final Regex Result */}
      {finalRegex && (
        <div className="mt-6 p-5 rounded-xl bg-gradient-to-r from-pastel-green/15 via-pastel-blue/10 to-pastel-lavender/15 border border-pastel-green/40 shadow-md animate-fadeIn">
          <div className="text-xs font-bold uppercase tracking-[0.15em] text-pastel-green mb-2">
            ✓ Equivalent Regular Expression
          </div>
          <div className="font-mono text-lg font-bold text-pastel-charcoal leading-relaxed">
            {renderEquation(finalRegex)}
          </div>
          <div className="mt-3 text-xs text-pastel-charcoal/60 font-medium">
            The full cycle is complete: Regex → ε-NFA → NFA → DFA → Min-DFA → Regex
          </div>
        </div>
      )}
    </div>
  );
}
