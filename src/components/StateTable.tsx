'use client';

import React from 'react';
import type { Automaton, DFA, AutomataState } from '../logic/automataLogic';

interface StateTableProps {
  automata: Automaton | DFA | null;
  stage: 'e-nfa' | 'nfa' | 'dfa' | 'min-dfa';
}

/**
 * Renders a transition table for the given automaton.
 * 
 * Conventions:
 *   → marks the start state
 *   * marks accept (final) states
 *   — indicates no transition defined
 */
export default function StateTable({ automata, stage }: StateTableProps) {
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
  const sortedStates = (Object.values(states) as AutomataState[]).sort((a, b) => {
    if (a.id === startState) return -1;
    if (b.id === startState) return 1;
    return a.id.localeCompare(b.id, undefined, { numeric: true });
  });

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
                className="px-4 py-3 text-center text-xs font-bold uppercase tracking-wider border-b border-l border-pastel-blue/20"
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

            return (
              <tr
                key={state.id}
                className={`
                  border-b border-pastel-blue/10 transition-colors
                  ${idx % 2 === 0 ? 'bg-pastel-green/5' : 'bg-pastel-lavender/5'}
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

                  return (
                    <td
                      key={sym}
                      className="px-4 py-3 text-center border-l border-pastel-blue/10 text-pastel-charcoal/70"
                    >
                      {display}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
