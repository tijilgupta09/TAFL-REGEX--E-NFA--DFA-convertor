'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { infixToPostfix } from '../logic/regexParser';
import {
  regexToNFA, nfaToDFA, simulateDFA,
  regexToNFAStepwise, nfaToDFAStepwise, getVisibleAutomata,
  epsilonNFAtoNFA,
  minimizeDFA, minimizeDFAStepwise,
  dfaToRegexStepwise,
} from '../logic/automataLogic';
import type {
  Automaton, DFA, DFAState, SimulationResult,
  NFAConstructionStep, DFAConstructionStep,
  MinDFAConstructionStep,
  ArdensStep,
} from '../logic/automataLogic';

import AutomataGraph from '../components/AutomataGraph';
import AnimatedAutomataGraph from '../components/AnimatedAutomataGraph';
import AnimationController, { type AnimationPanelState } from '../components/AnimationController';
import StateTable from '../components/StateTable';
import Legend from '../components/Legend';
import ArdensProof from '../components/ArdensProof';
import FormalDefinition from '../components/FormalDefinition';

// ── Example Gallery ───────────────────────────────────────────────────
const EXAMPLE_REGEXES = [
  { label: "Ends with 'ab'", regex: "(a+b)*ab" },
  { label: "Even number of 0s", regex: "(1*01*01*)*" },
  { label: "Contains '110'", regex: "(0+1)*110(0+1)*" },
  { label: "Starts with 'a'", regex: "a(a+b)*" },
  { label: "All strings over {a,b}", regex: "(a+b)*" },
  { label: "Single character 'a'", regex: "a" },
  { label: "(a+b)*abb", regex: "(a+b)*abb" },
  { label: "a*b* (Zero or more)", regex: "a*b*" },
  { label: "Invalid: unmatched paren", regex: "(a+b" },
];

/** Render a regex/postfix string with every `*` as React superscript nodes. */
function renderWithSuperscriptStar(text: string) {
  const parts: React.ReactNode[] = [];
  let key = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '*') {
      parts.push(<sup key={key++} className="star-sup">*</sup>);
    } else {
      parts.push(<span key={key++}>{text[i]}</span>);
    }
  }
  return parts;
}

/** Explanation box that shows the current step's explanation text. */
function ExplanationBox({ steps, currentStep, accentColor = 'pastel-blue' }: {
  steps: Array<{ explanation?: string }>;
  currentStep: number;
  accentColor?: string;
}) {
  const step = currentStep < steps.length ? steps[currentStep] : null;
  const explanation = step?.explanation;

  if (!explanation) return null;

  return (
    <div className={`mt-3 p-3.5 rounded-lg bg-${accentColor}/5 border border-${accentColor}/30 animate-slideInUp`}>
      <div className="flex items-start gap-2">
        <svg className={`w-4 h-4 mt-0.5 flex-shrink-0 text-${accentColor}`} fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
        </svg>
        <p className="text-sm text-pastel-charcoal/80 leading-relaxed font-medium">{explanation}</p>
      </div>
    </div>
  );
}

/** Compute ε-closure from a set of NFA state IDs against an ε-NFA */
function epsilonClosureSet(stateIds: string[], enfaStates: Record<string, { transitions: Record<string, string[]> }>): Set<string> {
  const closure = new Set(stateIds);
  const worklist = [...stateIds];
  while (worklist.length > 0) {
    const current = worklist.pop()!;
    const epsTargets = enfaStates[current]?.transitions['ε'] ?? [];
    for (const t of epsTargets) {
      if (!closure.has(t)) {
        closure.add(t);
        worklist.push(t);
      }
    }
  }
  return closure;
}

const DEFAULT_PANEL: AnimationPanelState = {
  step: 0,
  totalSteps: 0,
  isPlaying: false,
  autoPlaySpeed: 1500,
  speedMultiplier: 1,
};

export default function Home() {
  // ── State ──────────────────────────────────────────────────────────
  const [regex, setRegex] = useState('(a+b)*abb');
  const [postfix, setPostfix] = useState('');
  const [error, setError] = useState<string | null>(null);

  // ── Automata ───────────────────────────────────────────────────────
  const [enfa, setEnfa] = useState<Automaton | null>(null);
  const [standardNfa, setStandardNfa] = useState<Automaton | null>(null);
  const [bypassedStates, setBypassedStates] = useState<Set<string>>(new Set());
  const [dfa, setDfa] = useState<DFA | null>(null);
  const [minDfa, setMinDfa] = useState<DFA | null>(null);

  // ── Table toggle for ε-NFA section ─────────────────────────────────
  const [activeNfaTable, setActiveNfaTable] = useState<'e-nfa' | 'nfa'>('e-nfa');

  // ── Steps ──────────────────────────────────────────────────────────
  const [enfaSteps, setEnfaSteps] = useState<NFAConstructionStep[]>([]);
  const [dfaSteps, setDfaSteps] = useState<DFAConstructionStep[]>([]);
  const [minDfaSteps, setMinDfaSteps] = useState<MinDFAConstructionStep[]>([]);
  const [ardensSteps, setArdensSteps] = useState<ArdensStep[]>([]);

  // ── Animation Panel States ─────────────────────────────────────────
  const [enfaPanelState, setEnfaPanelState] = useState<AnimationPanelState>({ ...DEFAULT_PANEL });
  const [dfaPanelState, setDfaPanelState] = useState<AnimationPanelState>({ ...DEFAULT_PANEL });
  const [minDfaPanelState, setMinDfaPanelState] = useState<AnimationPanelState>({ ...DEFAULT_PANEL });
  const [ardensPanelState, setArdensPanelState] = useState<AnimationPanelState>({ ...DEFAULT_PANEL });

  // ── Simulation (original per-section) ──────────────────────────────
  const [testString, setTestString] = useState('ababb');
  const [simResult, setSimResult] = useState<SimulationResult>({
    accepted: false,
    path: [],
    message: '',
  });

  // ══════════════════════════════════════════════════════════════════
  // ═ NEW TEACHING TOOL STATE ═══════════════════════════════════════
  // ══════════════════════════════════════════════════════════════════

  // ── Feature 1: Inter-Graph Traceability ────────────────────────────
  const [hoveredNfaStates, setHoveredNfaStates] = useState<Set<string>>(new Set());

  // ── Feature 4: Pedagogical Toggles ─────────────────────────────────
  const [hideBypassed, setHideBypassed] = useState(false);
  const [hideDeadStates, setHideDeadStates] = useState(false);

  // ── Feature 5: Teacher UX ──────────────────────────────────────────
  const [largeTextMode, setLargeTextMode] = useState(false);

  // ── Regex → ε-NFA → NFA → DFA → Min-DFA → Regex pipeline ─────────
  useEffect(() => {
    const timer = setTimeout(() => {
      const resetAll = () => {
        setPostfix('');
        setError(null);
        setEnfa(null);
        setStandardNfa(null);
        setBypassedStates(new Set());
        setDfa(null);
        setMinDfa(null);
        setEnfaSteps([]);
        setDfaSteps([]);
        setMinDfaSteps([]);
        setArdensSteps([]);
        setEnfaPanelState({ ...DEFAULT_PANEL });
        setDfaPanelState({ ...DEFAULT_PANEL });
        setMinDfaPanelState({ ...DEFAULT_PANEL });
        setArdensPanelState({ ...DEFAULT_PANEL });
      };

      if (!regex.trim()) {
        resetAll();
        return;
      }

      const { postfix: pf, error: parseErr } = infixToPostfix(regex);
      if (parseErr) {
        resetAll();
        setError(parseErr);
        return;
      }

      setPostfix(pf);
      setError(null);

      // Stage 1: ε-NFA
      const newEnfa = regexToNFA(pf);
      if (!newEnfa) {
        resetAll();
        setError('Failed to construct ε-NFA');
        return;
      }
      setEnfa(newEnfa);

      const enfaConstructionSteps = regexToNFAStepwise(pf);
      setEnfaSteps(enfaConstructionSteps);
      setEnfaPanelState(p => ({ ...p, step: 0, totalSteps: enfaConstructionSteps.length, isPlaying: false }));

      // Stage 2: NFA (ε-removal) — compute standard NFA + bypassed states
      const nfaResult = epsilonNFAtoNFA(newEnfa);
      if (nfaResult) {
        setStandardNfa(nfaResult.nfa);
        setBypassedStates(nfaResult.bypassedStates);
      } else {
        setStandardNfa(null);
        setBypassedStates(new Set());
      }
      const newNfa = nfaResult?.nfa ?? null;

      // Stage 3: DFA (subset construction) — takes NFA from Stage 2
      const newDfa = newNfa ? nfaToDFA(newNfa) : null;
      setDfa(newDfa);

      const dfaConstructionSteps = newNfa ? nfaToDFAStepwise(newNfa) : [];
      setDfaSteps(dfaConstructionSteps);
      setDfaPanelState(p => ({ ...p, step: 0, totalSteps: dfaConstructionSteps.length, isPlaying: false }));

      // Stage 4: Min-DFA (Hopcroft's)
      const newMinDfa = newDfa ? minimizeDFA(newDfa) : null;
      setMinDfa(newMinDfa);

      const minDfaConstructionSteps = newDfa ? minimizeDFAStepwise(newDfa) : [];
      setMinDfaSteps(minDfaConstructionSteps);
      setMinDfaPanelState(p => ({ ...p, step: 0, totalSteps: minDfaConstructionSteps.length, isPlaying: false }));

      // Stage 5: Arden's Theorem (Min-DFA → Regex)
      const ardensConstructionSteps = newMinDfa ? dfaToRegexStepwise(newMinDfa) : [];
      setArdensSteps(ardensConstructionSteps);
      setArdensPanelState(p => ({ ...p, step: 0, totalSteps: ardensConstructionSteps.length, isPlaying: false }));
    }, 300);

    return () => clearTimeout(timer);
  }, [regex]);

  // ── DFA Simulation (debounced) ─────────────────────────────────────
  useEffect(() => {
    const target = minDfa || dfa;
    if (!target) {
      setSimResult({ accepted: false, path: [], message: '' });
      return;
    }

    const timer = setTimeout(() => {
      setSimResult(simulateDFA(target, testString));
    }, 150);

    return () => clearTimeout(timer);
  }, [minDfa, dfa, testString]);

  // ══════════════════════════════════════════════════════════════════
  // ═ PEDAGOGICAL TOGGLE LOGIC ═════════════════════════════════════
  // ══════════════════════════════════════════════════════════════════

  const enfaHiddenNodes = useMemo(() => {
    if (hideBypassed) return bypassedStates;
    return new Set<string>();
  }, [hideBypassed, bypassedStates]);

  const dfaHiddenNodes = useMemo(() => {
    if (hideDeadStates && dfa) {
      const hidden = new Set<string>();
      if (dfa.states['DEAD']) hidden.add('DEAD');
      return hidden;
    }
    return new Set<string>();
  }, [hideDeadStates, dfa]);

  const minDfaHiddenNodes = useMemo(() => {
    if (hideDeadStates && minDfa) {
      const hidden = new Set<string>();
      // Check for any state named DEAD or that has empty nfaSet
      Object.values(minDfa.states).forEach(s => {
        if (s.id === 'DEAD' || ((s as DFAState).nfaSet?.length === 0)) {
          hidden.add(s.id);
        }
      });
      return hidden;
    }
    return new Set<string>();
  }, [hideDeadStates, minDfa]);

  // ── Derived (visible automata at current step) ─────────────────────
  const visibleEnfa = enfa && enfaSteps.length > 0 ? getVisibleAutomata(enfa, enfaSteps, enfaPanelState.step) : enfa;
  const visibleDfa = dfa && dfaSteps.length > 0 ? getVisibleAutomata(dfa, dfaSteps, dfaPanelState.step) : dfa;
  // For Min-DFA: during partition phase (showOriginalDFA), filter against the original DFA
  const currentMinDfaStep = minDfaPanelState.step < minDfaSteps.length ? minDfaSteps[minDfaPanelState.step] : null;
  const minDfaUsesOriginal = currentMinDfaStep?.showOriginalDFA === true;
  const visibleMinDfa = minDfa && minDfaSteps.length > 0
    ? getVisibleAutomata(minDfaUsesOriginal ? dfa! : minDfa, minDfaSteps, minDfaPanelState.step)
    : minDfa;

  // ── Step-derived explanation/highlight data for tables ──────────────
  const enfaExplanation = enfaPanelState.step < enfaSteps.length ? enfaSteps[enfaPanelState.step]?.explanation : undefined;

  const dfaStep = dfaPanelState.step < dfaSteps.length ? dfaSteps[dfaPanelState.step] : null;
  const dfaExplanation = dfaStep?.explanation;
  const dfaActiveState = dfaStep?.activeTransition?.state;
  const dfaActiveSymbol = dfaStep?.activeTransition?.symbol;

  const minDfaStepData = minDfaPanelState.step < minDfaSteps.length ? minDfaSteps[minDfaPanelState.step] : null;
  const minDfaExplanation = minDfaStepData?.explanation;
  const minDfaActiveState = minDfaStepData?.activeTransition?.state;
  const minDfaActiveSymbol = minDfaStepData?.activeTransition?.symbol;

  // ── Hover callback for DFA/Min-DFA nodes ───────────────────────────
  const handleDfaNodeHover = useCallback((nfaStates: Set<string>) => {
    if (!enfa) {
      setHoveredNfaStates(nfaStates);
      return;
    }
    // Compute ε-closure for traceability back to ε-NFA
    if (nfaStates.size > 0) {
      const closure = epsilonClosureSet(Array.from(nfaStates), enfa.states);
      setHoveredNfaStates(closure);
    } else {
      setHoveredNfaStates(new Set());
    }
  }, [enfa]);

  return (
    <div className={`min-h-screen bg-gradient-to-br from-pastel-cream via-pastel-lavender/40 to-pastel-cream text-pastel-charcoal ${largeTextMode ? 'large-text-mode' : ''}`}>
      {/* ─── Header ───────────────────────────────────────────────── */}
      <header className="border-b border-pastel-blue/60 bg-white/95 backdrop-blur-xl sticky top-0 z-50 shadow-sm">
        <div className="max-w-[1600px] mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              <span className="bg-gradient-to-r from-pastel-blue via-pastel-lavender to-pastel-green bg-clip-text text-transparent">
                Regex → ε-NFA → NFA → DFA → Min-DFA → Regex
              </span>
            </h1>
            <p className="text-sm text-pastel-charcoal mt-0.5 font-medium">
              Full Theory of Computation Pipeline Visualizer
            </p>
          </div>

          {/* ── Header Controls ─────────────────────────────────── */}
          <div className="flex items-center gap-4 flex-wrap">
            {/* Pedagogical Toggles */}
            <div className="flex items-center gap-4 text-xs">
              <label
                className="flex items-center gap-2 cursor-pointer select-none"
                onClick={() => setHideBypassed(!hideBypassed)}
              >
                <div className={`toggle-switch ${hideBypassed ? 'active' : ''}`} />
                <span className="font-semibold text-pastel-charcoal/70 whitespace-nowrap">Hide Bypassed</span>
              </label>
              <label
                className="flex items-center gap-2 cursor-pointer select-none"
                onClick={() => setHideDeadStates(!hideDeadStates)}
              >
                <div className={`toggle-switch ${hideDeadStates ? 'active' : ''}`} />
                <span className="font-semibold text-pastel-charcoal/70 whitespace-nowrap">Hide Dead States</span>
              </label>
            </div>

            {/* Large Text Toggle */}
            <button
              onClick={() => setLargeTextMode(!largeTextMode)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all border cursor-pointer ${largeTextMode
                ? 'bg-pastel-blue text-white border-pastel-blue shadow-md'
                : 'bg-transparent text-pastel-charcoal/60 border-pastel-blue/30 hover:bg-pastel-blue/10'
                }`}
              title="Toggle large text for classroom projectors"
            >
              Aa+
            </button>

            <span className="hidden sm:inline-flex px-2 py-1 rounded bg-pastel-lavender/50 border border-pastel-blue/60 text-xs text-pastel-charcoal">
              TAFL Project
            </span>
          </div>
        </div>
      </header>

      {/* ─── Main Content ─────────────────────────────────────────── */}
      <main className="mx-auto px-6 py-6 space-y-6">

        {/* ── Top Section: Regex Input ──────────────────────────── */}
        <div className="max-w-[1600px] mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Regex Input Card */}
            <div className="lg:col-span-2 relative bg-white backdrop-blur-sm rounded-xl border border-pastel-blue/60 p-5 shadow-md overflow-hidden group hover:border-pastel-blue/80 transition-colors duration-300">
              <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-pastel-blue via-pastel-lavender to-pastel-green" />
              <label className="block text-xs font-bold uppercase tracking-[0.15em] text-pastel-charcoal mb-2">
                Regular Expression
              </label>
              <div className="flex gap-3 items-start">
                <div className="relative flex-1">
                  <input
                    id="regex-input"
                    type="text"
                    value={regex}
                    onChange={(e) => setRegex(e.target.value)}
                    onKeyDown={(e) => e.stopPropagation()}
                    placeholder="e.g. (a|b)*abb"
                    spellCheck={false}
                    autoComplete="off"
                    className="regex-input-real w-full bg-transparent border border-pastel-blue/60 rounded-lg px-4 py-3 text-lg font-mono text-transparent caret-pastel-charcoal placeholder-pastel-charcoal/60 focus:outline-none focus:ring-2 focus:ring-pastel-blue/80 focus:border-pastel-blue/80 transition-all relative z-10 selection:bg-pastel-blue/30 selection:text-transparent"
                  />
                  {/* Visible formatted overlay */}
                  <div
                    className="regex-input-overlay absolute inset-0 flex items-center px-4 py-3 text-lg font-mono text-pastel-charcoal pointer-events-none rounded-lg"
                    aria-hidden="true"
                  >
                    {renderWithSuperscriptStar(regex)}
                  </div>
                </div>
                {/* Examples Gallery Dropdown */}
                <select
                  onChange={(e) => {
                    if (e.target.value) setRegex(e.target.value);
                    e.target.value = '';
                  }}
                  defaultValue=""
                  className="px-3 py-3 bg-white border border-pastel-blue/60 rounded-lg text-sm text-pastel-charcoal focus:outline-none focus:ring-2 focus:ring-pastel-blue/80 cursor-pointer min-w-[160px]"
                >
                  <option value="" disabled>Examples...</option>
                  {EXAMPLE_REGEXES.map(ex => (
                    <option key={ex.label} value={ex.regex}>
                      {ex.label}
                    </option>
                  ))}
                </select>
              </div>
              {error && (
                <p className="mt-3 text-pastel-pink font-medium text-sm flex items-center gap-1.5">
                  <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z" clipRule="evenodd" />
                  </svg>
                  {error}
                </p>
              )}
              {postfix && !error && (
                <div className="mt-3 flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-pastel-charcoal">Postfix</span>
                  <code className="text-sm font-mono text-pastel-green bg-pastel-green/25 px-2.5 py-1 rounded-md border border-pastel-green/60">{renderWithSuperscriptStar(postfix)}</code>
                </div>
              )}
            </div>

            {/* Legend Card */}
            <div>
              <Legend />
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════ */}
        {/* ── Stage 1: ε-NFA (Thompson's Construction) ───────────── */}
        {/* ══════════════════════════════════════════════════════════ */}
        <div className="max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          <div className="lg:col-span-2 flex flex-col">
            <h2 className="text-xl font-bold text-pastel-lavender uppercase tracking-wider mb-4">
              Stage 1: Thompson&apos;s ε-NFA
            </h2>
            <div className="h-[600px] bg-white backdrop-blur-sm rounded-xl border border-pastel-lavender/60 shadow-md overflow-hidden">
              {enfa && enfaSteps.length > 0 ? (
                <AnimatedAutomataGraph
                  fullAutomata={enfa}
                  steps={enfaSteps}
                  currentStep={enfaPanelState.step}
                  label="ε-NFA Construction"
                  fadedNodes={!hideBypassed && activeNfaTable === 'nfa' ? bypassedStates : undefined}
                  glowingNodes={hoveredNfaStates}
                  hiddenNodes={enfaHiddenNodes}
                  exportable
                />
              ) : enfa ? (
                <AutomataGraph
                  automata={enfa}
                  activePath={[]}
                  fadedNodes={!hideBypassed && activeNfaTable === 'nfa' ? bypassedStates : undefined}
                  glowingNodes={hoveredNfaStates}
                  hiddenNodes={enfaHiddenNodes}
                  exportable
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-pastel-charcoal/70">
                  <span className="text-center">Enter a regex to visualize ε-NFA</span>
                </div>
              )}
            </div>
            {/* Formal Definition */}
            <div className="mt-3">
              <FormalDefinition automata={enfa} stage="e-nfa" accentColor="pastel-lavender" />
            </div>
          </div>
          <div className="flex flex-col gap-4 h-[644px]">
            <div className="bg-white backdrop-blur-sm rounded-xl border border-pastel-blue/60 p-5 shadow-md flex-1 overflow-auto min-h-0">
              {/* ── Table Toggle ── */}
              <div className="flex items-center gap-1 mb-4 sticky top-0 bg-white z-10 pb-2">
                <button
                  onClick={() => setActiveNfaTable('e-nfa')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 ${activeNfaTable === 'e-nfa'
                    ? 'bg-pastel-lavender/60 text-pastel-charcoal border border-pastel-lavender'
                    : 'bg-transparent text-pastel-charcoal/50 border border-transparent hover:bg-pastel-lavender/20'
                    }`}
                >
                  ε-NFA Table
                </button>
                <button
                  onClick={() => setActiveNfaTable('nfa')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 ${activeNfaTable === 'nfa'
                    ? 'bg-pastel-blue/50 text-pastel-charcoal border border-pastel-blue'
                    : 'bg-transparent text-pastel-charcoal/50 border border-transparent hover:bg-pastel-blue/20'
                    }`}
                >
                  Standard NFA Table
                </button>
              </div>
              {activeNfaTable === 'e-nfa' ? (
                <StateTable
                  automata={visibleEnfa}
                  stage="e-nfa"
                  explanation={activeNfaTable === 'e-nfa' ? enfaExplanation : undefined}
                />
              ) : (
                <StateTable
                  automata={standardNfa}
                  stage="nfa"
                />
              )}
            </div>
            <AnimationController
              state={enfaPanelState}
              onChange={setEnfaPanelState}
              panelName="ε-NFA"
            />
          </div>
        </div>


        {/* ── Stage 2: DFA (Subset Construction) ─────────────────── */}
        <div className="max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          <div className="lg:col-span-2 flex flex-col">
            <h2 className="text-xl font-bold text-pastel-pink uppercase tracking-wider mb-4">
              Stage 2: Subset Construction DFA
            </h2>
            <div className="h-[600px] bg-white backdrop-blur-sm rounded-xl border border-pastel-pink/60 shadow-md overflow-hidden">
              {dfa && dfaSteps.length > 0 ? (
                <AnimatedAutomataGraph
                  fullAutomata={dfa}
                  steps={dfaSteps}
                  currentStep={dfaPanelState.step}
                  label="DFA Construction"
                  onNodeHover={handleDfaNodeHover}
                  hiddenNodes={dfaHiddenNodes}
                  exportable
                />
              ) : dfa ? (
                <AutomataGraph
                  automata={dfa}
                  activePath={[]}
                  onNodeHover={handleDfaNodeHover}
                  hiddenNodes={dfaHiddenNodes}
                  exportable
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-pastel-charcoal/70">
                  <span className="text-center">Enter a regex to visualize DFA</span>
                </div>
              )}
            </div>
            {/* Formal Definition */}
            <div className="mt-3">
              <FormalDefinition automata={dfa} stage="dfa" accentColor="pastel-pink" />
            </div>
          </div>
          <div className="flex flex-col gap-4 h-[644px]">
            <div className="bg-white backdrop-blur-sm rounded-xl border border-pastel-blue/60 p-5 shadow-md flex-1 overflow-auto min-h-0">
              <h3 className="text-xs font-bold uppercase tracking-[0.15em] text-pastel-charcoal mb-4 sticky top-0 bg-white">
                DFA Transition Table
              </h3>
              <StateTable
                automata={visibleDfa}
                stage="dfa"
                explanation={dfaExplanation}
                highlightedState={dfaActiveState}
                highlightedSymbol={dfaActiveSymbol}
              />
            </div>
            <AnimationController
              state={dfaPanelState}
              onChange={setDfaPanelState}
              panelName="DFA"
            />
          </div>
        </div>

        {/* ── Stage 3: Minimized DFA (Hopcroft's) ────────────────── */}
        <div className="max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          <div className="lg:col-span-2 flex flex-col">
            <h2 className="text-xl font-bold text-pastel-teal uppercase tracking-wider mb-4">
              Stage 3: Minimized DFA
            </h2>
            <div className="h-[600px] bg-white backdrop-blur-sm rounded-xl border border-pastel-teal/60 shadow-md overflow-hidden">
              {minDfa && minDfaSteps.length > 0 ? (
                <AnimatedAutomataGraph
                  fullAutomata={minDfa}
                  steps={minDfaSteps}
                  currentStep={minDfaPanelState.step}
                  label="Min-DFA Construction"
                  fallbackAutomata={dfa}
                  onNodeHover={handleDfaNodeHover}
                  hiddenNodes={minDfaHiddenNodes}
                  exportable
                />
              ) : minDfa ? (
                <AutomataGraph
                  automata={minDfa}
                  activePath={simResult.path}
                  onNodeHover={handleDfaNodeHover}
                  hiddenNodes={minDfaHiddenNodes}
                  exportable
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-pastel-charcoal/70">
                  <span className="text-center">Enter a regex to visualize Min-DFA</span>
                </div>
              )}
            </div>
            {/* Formal Definition */}
            <div className="mt-3">
              <FormalDefinition automata={minDfa} stage="min-dfa" accentColor="pastel-teal" />
            </div>
          </div>
          <div className="flex flex-col gap-4 h-[644px]">
            {/* Simulation Card */}
            <div className="bg-white backdrop-blur-sm rounded-xl border border-pastel-blue/60 p-5 shadow-md shrink-0">
              <label className="block text-xs font-bold uppercase tracking-[0.15em] text-pastel-charcoal mb-3">
                Test String on Min-DFA
              </label>
              <div className="flex flex-wrap sm:flex-nowrap gap-3">
                <input
                  id="test-string-input"
                  type="text"
                  value={testString}
                  onChange={(e) => setTestString(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  placeholder="Type test string..."
                  className="flex-1 min-w-0 bg-white border border-pastel-blue/60 rounded-lg px-4 py-2 text-lg font-mono text-pastel-charcoal placeholder-pastel-charcoal/60 focus:outline-none focus:ring-2 focus:ring-pastel-blue/80"
                />
                {(minDfa || dfa) && testString !== '' && (
                  <div
                    className={`px-4 py-2 rounded-lg font-bold uppercase tracking-wider text-sm whitespace-nowrap ${simResult.accepted
                      ? 'bg-pastel-green/40 text-pastel-green border border-pastel-green/70'
                      : 'bg-pastel-pink/40 text-pastel-pink border border-pastel-pink/70'
                      }`}
                  >
                    {simResult.accepted ? '✓ Accept' : '✗ Reject'}
                  </div>
                )}
              </div>
              {(minDfa || dfa) && testString !== '' && simResult.message && (
                <p className={`mt-2 text-xs font-medium ${simResult.accepted ? 'text-pastel-green' : 'text-pastel-pink'}`}>
                  {simResult.message}
                </p>
              )}
            </div>

            {/* Transition Table */}
            <div className="bg-white backdrop-blur-sm rounded-xl border border-pastel-blue/60 p-5 shadow-md flex-1 overflow-auto min-h-0">
              <h3 className="text-xs font-bold uppercase tracking-[0.15em] text-pastel-charcoal mb-4 sticky top-0 bg-white">
                Min-DFA Transition Table
              </h3>
              <StateTable
                automata={visibleMinDfa}
                stage="min-dfa"
                explanation={minDfaExplanation}
                highlightedState={minDfaActiveState}
                highlightedSymbol={minDfaActiveSymbol}
              />
            </div>

            <AnimationController
              state={minDfaPanelState}
              onChange={setMinDfaPanelState}
              panelName="Min-DFA"
            />
          </div>
        </div>

        {/* ── Stage 4: Arden's Theorem (Min-DFA → Regex) ─────────── */}
        <div className="max-w-[1600px] mx-auto mb-6">
          <h2 className="text-xl font-bold text-pastel-amber uppercase tracking-wider mb-4">
            Stage 4: Arden&apos;s Theorem — Min-DFA to Regex
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left: Proof Display */}
            <div className="lg:col-span-2">
              <div className="bg-white backdrop-blur-sm rounded-xl border border-pastel-amber/60 p-6 shadow-md min-h-[400px]">
                <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-pastel-amber via-pastel-yellow to-pastel-green rounded-t-xl" />
                <h3 className="text-xs font-bold uppercase tracking-[0.15em] text-pastel-charcoal mb-5">
                  State Equations &amp; Arden&apos;s Lemma
                </h3>
                <ArdensProof
                  steps={ardensSteps}
                  currentStep={ardensPanelState.step}
                />
              </div>
              <ExplanationBox steps={ardensSteps} currentStep={ardensPanelState.step} accentColor="pastel-amber" />
            </div>

            {/* Right: Controls */}
            <div className="flex flex-col gap-4">
              <AnimationController
                state={ardensPanelState}
                onChange={setArdensPanelState}
                panelName="Arden's"
              />

              {/* Cycle Summary */}
              <div className="bg-white/60 backdrop-blur-sm rounded-xl border border-pastel-amber/30 p-5 shadow-lg">
                <h3 className="text-sm font-bold text-pastel-charcoal uppercase tracking-widest mb-4">
                  Pipeline Summary
                </h3>
                <div className="space-y-2 text-sm text-pastel-charcoal">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-pastel-lavender"></span>
                    <span>ε-NFA: {enfa ? Object.keys(enfa.states).length : '—'} states</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-pastel-blue"></span>
                    <span>NFA: {standardNfa ? Object.keys(standardNfa.states).length : '—'} states</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-pastel-pink"></span>
                    <span>DFA: {dfa ? Object.keys(dfa.states).length : '—'} states</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-pastel-teal"></span>
                    <span>Min-DFA: {minDfa ? Object.keys(minDfa.states).length : '—'} states</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-pastel-amber"></span>
                    <span>Regex: {ardensSteps.length > 0 ? (ardensSteps[ardensSteps.length - 1].equations[minDfa?.startState || 'M0'] || '—') : '—'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

      </main>
      {/* ── Footer ──────────────────────────────────────────────────────────── */}
      <footer className="w-full bg-white/60 border-t border-pastel-blue/30 py-6 mt-8">
        <div className="max-w-[1600px] mx-auto px-6 flex flex-col items-center justify-center text-pastel-charcoal/60 text-sm">
          <p>© 2026 TAFL Project. All rights reserved.</p>
          <p className="mt-1">
            Made with love by <span className="font-semibold text-pastel-blue-dark">Tijil Gupta</span> in guidance of{' '}
            <span className="font-semibold text-pastel-blue-dark">Dr. Vijay Kumar Bohat</span>
          </p>
        </div>
      </footer>
    </div>
  );
}
