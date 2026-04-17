'use client';

import React from 'react';
import type { Automaton, DFA, AutomataState } from '../logic/automataLogic';

interface StateTableProps {
  automata: Automaton | DFA | null;
  stage: 'e-nfa' | 'nfa' | 'dfa' | 'min-dfa';
  /** Optional explanation text from the current animation step */
  explanation?: string;
  /** State row to highlight (matches an activeTransition.state) */
  highlightedState?: string;
  /** Symbol column to highlight (matches an activeTransition.symbol) */
  highlightedSymbol?: string;
}

/**
 * Renders a transition table for the given automaton.
 * 
 * Conventions:
 *   → marks the start state
 *   * marks accept (final) states
 *   — indicates no transition defined
 * 
 * When a highlightedState is provided, the matching row is accented and
 * an explanation row is injected immediately below it with a slide-down animation.
 */
export default function StateTable({ automata, stage, explanation, highlightedState, highlightedSymbol }: StateTableProps) {
  if (!automata?.states) {
    return (
      <div className="text-pastel-charcoal/50 text-center py-8 font-medium">
        Enter a valid regex to see the transition table
      </div>
    );
  }

  const { states, startState, acceptStates, alphabet } = automata;

  // Build column headers: for ε-NFA include ε, for others just the alphabet
  const columns = stage === 'e-nfa'
    ? ['ε', ...alphabet.sort()]
    : [...alphabet].sort();

  // Sort states: start state first, then by ID
  let sortedStates = (Object.values(states) as AutomataState[]).sort((a, b) => {
    if (a.id === startState) return -1;
    if (b.id === startState) return 1;
    return a.id.localeCompare(b.id, undefined, { numeric: true });
  });



  // Determine if *any* row matches the highlighted state
  const hasHighlightedRow = highlightedState && sortedStates.some(s => s.id === highlightedState);

  return (
    <div className="overflow-x-auto rounded-lg border border-pastel-blue/20">
      <table className="w-full text-sm font-mono">
        <thead>
          <tr className="bg-pastel-lavender/20">
            <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-pastel-charcoal/70 border-b border-pastel-blue/20">
              State
            </th>
            {columns.map((sym) => (
              <th
                key={sym}
                className={`px-4 py-3 text-center text-xs font-bold uppercase tracking-wider border-b border-l border-pastel-blue/20 ${
                  highlightedSymbol && sym === highlightedSymbol
                    ? 'bg-pastel-blue/15'
                    : ''
                }`}
              >
                <span className={sym === 'ε' ? 'text-pastel-lavender' : 'text-pastel-blue'}>
                  {sym}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedStates.map((state: AutomataState, idx: number) => {
            const isStart = state.id === startState;
            const isAccept = acceptStates.includes(state.id);
            const isHighlightedRow = highlightedState === state.id;

            return (
              <React.Fragment key={state.id}>
                <tr
                  className={`
                    border-b border-pastel-blue/10 transition-colors
                    ${isHighlightedRow
                      ? 'bg-pastel-blue/15 ring-1 ring-inset ring-pastel-blue/30'
                      : idx % 2 === 0
                        ? 'bg-pastel-green/5'
                        : 'bg-pastel-lavender/5'}
                    hover:bg-pastel-blue/10
                  `}
                >
                  <td className="px-4 py-3 font-bold whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-5 text-center text-pastel-blue text-base">
                        {isStart ? '→' : ''}
                      </span>
                      <span className={`${isAccept ? 'text-pastel-pink' : 'text-pastel-charcoal'}`}>
                        {isAccept ? '∗' : ''}
                        {state.id}
                      </span>
                    </span>
                  </td>
                  {columns.map((sym) => {
                    const targets = state.transitions[sym];
                    const display =
                      targets && targets.length > 0
                        ? `{${targets.join(', ')}}`
                        : '—';
                    const isCellHighlighted = isHighlightedRow && highlightedSymbol === sym;

                    return (
                      <td
                        key={sym}
                        className={`px-4 py-3 text-center border-l border-pastel-blue/10 ${
                          isCellHighlighted
                            ? 'bg-pastel-blue/25 text-pastel-charcoal font-bold ring-1 ring-inset ring-pastel-blue/40'
                            : 'text-pastel-charcoal/70'
                        }`}
                      >
                        {display}
                      </td>
                    );
                  })}
                </tr>
                {/* Explanation row — injected immediately below the highlighted state row */}
                {isHighlightedRow && explanation && (
                  <tr className="animate-slideDown">
                    <td
                      colSpan={columns.length + 1}
                      className="px-4 py-3 bg-pastel-blue/8 border-b border-pastel-blue/20"
                    >
                      <div className="flex items-start gap-2 animate-slideInUp">
                        <svg className="w-4 h-4 mt-0.5 flex-shrink-0 text-pastel-blue" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                        </svg>
                        <p className="text-sm text-pastel-charcoal/80 leading-relaxed font-medium">
                          {explanation}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
          {/* Fallback: show explanation below the full table if no specific row matched */}
          {explanation && !hasHighlightedRow && (
            <tr className="animate-slideDown">
              <td
                colSpan={columns.length + 1}
                className="px-4 py-3 bg-pastel-lavender/10 border-t border-pastel-blue/20"
              >
                <div className="flex items-start gap-2 animate-slideInUp">
                  <svg className="w-4 h-4 mt-0.5 flex-shrink-0 text-pastel-lavender" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                  </svg>
                  <p className="text-sm text-pastel-charcoal/80 leading-relaxed font-medium">
                    {explanation}
                  </p>
                </div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
