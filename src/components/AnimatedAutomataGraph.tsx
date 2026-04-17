'use client';

import React, { useEffect, useState } from 'react';
import AutomataGraph from './AutomataGraph';
import type { Automaton, DFA, NFAConstructionStep, DFAConstructionStep, NFAConversionStep, MinDFAConstructionStep } from '../logic/automataLogic';
import { getVisibleAutomata } from '../logic/automataLogic';

/** Union type for construction steps from any automata stage */
type ConstructionStep = NFAConstructionStep | DFAConstructionStep | NFAConversionStep | MinDFAConstructionStep;

/**
 * Props for AnimatedAutomataGraph component
 */
interface AnimatedAutomataGraphProps {
  /** Full automaton (complete state after all construction steps) */
  fullAutomata: Automaton | DFA | null;
  /** Array of construction steps */
  steps: ConstructionStep[];
  /** Current step index to display */
  currentStep: number;
  /** Title/label for the panel */
  label?: string;
  /** Set of node IDs to visually dim/fade */
  fadedNodes?: Set<string>;
  /** Fallback automaton to use when the step references states not in fullAutomata (e.g. DFA during Min-DFA partition phase) */
  fallbackAutomata?: Automaton | DFA | null;
  /** Callback when hovering a node — for inter-graph traceability */
  onNodeHover?: (nfaStates: Set<string>) => void;
  /** Set of ε-NFA node IDs to apply "glow" effect */
  glowingNodes?: Set<string>;
  /** Whether to show the export button panel */
  exportable?: boolean;
}

/**
 * AnimatedAutomataGraph
 * 
 * Displays an automaton with step-by-step animation support.
 * For a given step index, renders only the states and edges visible up to that step.
 * 
 * Features:
 * - Filters automaton to show only visible states/edges at current step
 * - Falls back to a secondary automaton when step states aren't in the primary
 * - Highlights states that appeared in the current step
 * - Shows operation description at the bottom
 * - Smooth transitions between steps
 */
export default function AnimatedAutomataGraph({
  fullAutomata,
  steps,
  currentStep,
  label = 'Automata Visualization',
  fadedNodes,
  fallbackAutomata,
  onNodeHover,
  glowingNodes,
  exportable,
}: AnimatedAutomataGraphProps) {
  const [displayedAutomata, setDisplayedAutomata] = useState<Automaton | DFA | null>(null);
  const [highlightedStates, setHighlightedStates] = useState<Set<string>>(new Set());
  const [highlightedEdges, setHighlightedEdges] = useState<Array<{ source: string; target: string; symbol: string }>>([]);
  const [operationDescription, setOperationDescription] = useState('');

  // Filter automata based on current step
  useEffect(() => {
    if (!fullAutomata || steps.length === 0) {
      setDisplayedAutomata(fullAutomata);
      setHighlightedStates(new Set());
      setHighlightedEdges([]);
      setOperationDescription('');
      return;
    }

    if (currentStep >= steps.length) {
      // Show all states after final step
      setDisplayedAutomata(fullAutomata);
      setHighlightedStates(new Set());
      setHighlightedEdges([]);
      setOperationDescription('Complete');
      return;
    }

    const step = steps[currentStep];

    // Determine whether to use fallback automaton for this step.
    // For MinDFAConstructionStep, if showOriginalDFA is true, use the fallback (original DFA).
    const usesFallback = fallbackAutomata &&
      'showOriginalDFA' in step &&
      (step as MinDFAConstructionStep).showOriginalDFA === true;

    const targetAutomata = usesFallback ? fallbackAutomata! : fullAutomata;
    const filtered = getVisibleAutomata(targetAutomata, steps, currentStep);

    setDisplayedAutomata(filtered);
    setHighlightedStates(step.highlightedStates ?? new Set());
    setHighlightedEdges(step.highlightedEdges ?? []);
    setOperationDescription(step.operation);
  }, [fullAutomata, fallbackAutomata, steps, currentStep]);


  return (
    <div className="w-full h-full relative flex flex-col">
      {/* Main Graph */}
      <div className="flex-1 min-h-[400px] relative">
        {displayedAutomata ? (
          <AutomataGraph
            automata={displayedAutomata}
            activePath={[]}
            highlightedEdges={highlightedEdges}
            highlightedStates={highlightedStates}
            fadedNodes={fadedNodes}
            onNodeHover={onNodeHover}
            glowingNodes={glowingNodes}
            exportable={exportable}
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-pastel-charcoal/30 gap-2">
            <svg className="w-12 h-12 opacity-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            <span className="text-sm font-medium">Enter a valid regex to start</span>
          </div>
        )}
      </div>

      {/* Operation Description Footer */}
      {operationDescription && (
        <div className="absolute bottom-4 left-4 bg-pastel-lavender/90 backdrop-blur-sm px-4 py-2.5 rounded-lg text-sm font-semibold text-pastel-charcoal shadow-lg border border-pastel-lavender/50 animate-fadeIn">
          {operationDescription}
        </div>
      )}

      {/* Step Indicator */}
      <div className="absolute top-4 right-4 bg-white/80 backdrop-blur-sm px-3 py-1.5 rounded-lg text-xs font-bold text-pastel-charcoal shadow-md border border-pastel-blue/20">
        {steps.length > 0 ? `Step ${currentStep}/${steps.length}` : 'No steps'}
      </div>
    </div>
  );
}
