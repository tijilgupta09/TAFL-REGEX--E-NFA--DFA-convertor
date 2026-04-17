'use client';

import React, { useState } from 'react';
import type { Automaton, DFA } from '../logic/automataLogic';

interface FormalDefinitionProps {
  automata: Automaton | DFA | null;
  stage: 'e-nfa' | 'nfa' | 'dfa' | 'min-dfa';
  accentColor?: string;
}

/**
 * Collapsible panel showing the 5‑tuple (Q, Σ, δ, q₀, F) for an automaton.
 * Reads directly from the automata object — no recalculation.
 */
export default function FormalDefinition({ automata, stage, accentColor = 'pastel-blue' }: FormalDefinitionProps) {
  const [open, setOpen] = useState(false);

  if (!automata?.states) return null;

  const stateIds = Object.keys(automata.states).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true })
  );

  const Q = stateIds;
  const sigma = [...automata.alphabet].sort();
  const q0 = automata.startState;
  const F = [...automata.acceptStates].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true })
  );

  // Machine type label
  const typeLabel =
    stage === 'e-nfa' ? 'ε-NFA'
      : stage === 'nfa' ? 'NFA'
        : stage === 'dfa' ? 'DFA'
          : 'Min-DFA';

  // For ε-NFA, include ε in the alphabet display
  const sigmaDisplay = stage === 'e-nfa'
    ? ['{' + sigma.join(', ') + '} ∪ {ε}']
    : ['{' + sigma.join(', ') + '}'];

  return (
    <div className={`rounded-lg border border-${accentColor}/30 overflow-hidden transition-all duration-300`}>
      <button
        onClick={() => setOpen(!open)}
        className={`w-full flex items-center justify-between px-4 py-2.5 bg-${accentColor}/5 hover:bg-${accentColor}/10 transition-colors cursor-pointer`}
      >
        <span className="text-xs font-bold uppercase tracking-[0.15em] text-pastel-charcoal flex items-center gap-2">
          <svg className={`w-3.5 h-3.5 text-${accentColor}`} fill="currentColor" viewBox="0 0 20 20">
            <path d="M10 2a.75.75 0 01.75.75v5.59l1.95-2.1a.75.75 0 111.1 1.02l-3.25 3.5a.75.75 0 01-1.1 0L6.2 7.26a.75.75 0 011.1-1.02l1.95 2.1V2.75A.75.75 0 0110 2zM3 14.25a.75.75 0 01.75-.75h12.5a.75.75 0 010 1.5H3.75a.75.75 0 01-.75-.75z" />
          </svg>
          Formal Definition — {typeLabel}
        </span>
        <svg
          className={`w-4 h-4 text-pastel-charcoal/50 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          fill="none" stroke="currentColor" viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="px-4 py-3 bg-white/50 border-t border-pastel-blue/10 animate-slideDown">
          <div className="font-mono text-sm space-y-2 text-pastel-charcoal">
            {/* Header: M = (Q, Σ, δ, q₀, F) */}
            <div className="text-xs text-pastel-charcoal/60 font-semibold mb-3">
              <span className="text-pastel-lavender italic">M</span> = (
              <span className="text-pastel-blue">Q</span>,{' '}
              <span className="text-pastel-green">Σ</span>,{' '}
              <span className="text-pastel-amber">δ</span>,{' '}
              <span className="text-pastel-teal">q₀</span>,{' '}
              <span className="text-pastel-pink">F</span>)
            </div>

            {/* Q — Set of states */}
            <div className="flex items-start gap-2">
              <span className="text-pastel-blue font-bold min-w-[2rem]">Q</span>
              <span className="text-pastel-charcoal/50">=</span>
              <span className="break-all">
                {'{'}{Q.map((s, i) => (
                  <span key={s}>
                    <span className="text-pastel-blue">{s}</span>
                    {i < Q.length - 1 && <span className="text-pastel-charcoal/40">, </span>}
                  </span>
                ))}{'}'}
              </span>
              <span className="text-pastel-charcoal/40 text-xs ml-auto whitespace-nowrap">|Q| = {Q.length}</span>
            </div>

            {/* Σ — Alphabet */}
            <div className="flex items-start gap-2">
              <span className="text-pastel-green font-bold min-w-[2rem]">Σ</span>
              <span className="text-pastel-charcoal/50">=</span>
              <span className="text-pastel-green">{sigmaDisplay}</span>
            </div>

            {/* δ — Transition function */}
            <div className="flex items-start gap-2">
              <span className="text-pastel-amber font-bold min-w-[2rem]">δ</span>
              <span className="text-pastel-charcoal/50">:</span>
              <span className="text-pastel-charcoal/70 text-xs">
                {stage === 'e-nfa' || stage === 'nfa'
                  ? 'Q × (Σ ∪ {ε}) → P(Q)'
                  : 'Q × Σ → Q'}
                {' '}
                <span className="text-pastel-charcoal/40">(see transition table)</span>
              </span>
            </div>

            {/* q₀ — Start state */}
            <div className="flex items-start gap-2">
              <span className="text-pastel-teal font-bold min-w-[2rem]">q₀</span>
              <span className="text-pastel-charcoal/50">=</span>
              <span className="text-pastel-teal font-semibold">{q0}</span>
            </div>

            {/* F — Accept states */}
            <div className="flex items-start gap-2">
              <span className="text-pastel-pink font-bold min-w-[2rem]">F</span>
              <span className="text-pastel-charcoal/50">=</span>
              <span className="break-all">
                {F.length === 0 ? (
                  <span className="text-pastel-charcoal/40">∅</span>
                ) : (
                  <>{'{'}{F.map((s, i) => (
                    <span key={s}>
                      <span className="text-pastel-pink">{s}</span>
                      {i < F.length - 1 && <span className="text-pastel-charcoal/40">, </span>}
                    </span>
                  ))}{'}'}</>
                )}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
