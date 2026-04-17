/**
 * automataLogic.ts
 * 
 * Implements the core Theory of Computation algorithms:
 * 
 * 1. Thompson's Construction: Postfix regex → ε-NFA
 *    - Each literal creates a 2-state NFA fragment
 *    - Operators combine fragments using ε-transitions
 * 
 * 2. Subset Construction (Powerset): ε-NFA → DFA
 *    - Each DFA state = set of NFA states (ε-closed)
 *    - BFS explores all reachable symbol-transitions
 * 
 * 3. DFA Simulator: Walks the DFA on an input string
 */

// ─── Type Definitions ────────────────────────────────────────────────

export interface AutomataState {
  id: string;
  isAccept: boolean;
  transitions: Record<string, string[]>;
}

export interface Automaton {
  states: Record<string, AutomataState>;
  startState: string;
  acceptStates: string[];
  alphabet: string[];
}

export interface DFAState extends AutomataState {
  /** The set of NFA state IDs this DFA state represents */
  nfaSet: string[];
}

export interface DFA {
  states: Record<string, DFAState>;
  startState: string;
  acceptStates: string[];
  alphabet: string[];
}

export interface SimulationResult {
  accepted: boolean;
  path: string[];
  /** Details about rejection or errors */
  message: string;
}

// ─── Internal NFA Fragment ───────────────────────────────────────────

interface NFAFragment {
  start: string;
  accept: string;
  states: Map<string, { id: string; isAccept: boolean; transitions: Record<string, string[]> }>;
}

// ─── State Counter ───────────────────────────────────────────────────

let stateCounter = 0;

function nextId(): string {
  return `q${stateCounter++}`;
}

function resetCounter(): void {
  stateCounter = 0;
}

// ─── Helper: Create a fresh state ────────────────────────────────────

function makeState(id: string, isAccept = false) {
  return { id, isAccept, transitions: {} as Record<string, string[]> };
}

function addTransition(
  state: { transitions: Record<string, string[]> },
  symbol: string,
  target: string
): void {
  if (!state.transitions[symbol]) {
    state.transitions[symbol] = [];
  }
  state.transitions[symbol].push(target);
}

// ─── Thompson's Construction ─────────────────────────────────────────

/**
 * Builds an ε-NFA from a postfix regular expression using Thompson's Construction.
 * 
 * For each token in the postfix string:
 * 
 *   Literal 'a':
 *     Create start --a--> accept
 * 
 *   Concatenation '.':
 *     Pop two fragments (left, right)
 *     Connect left.accept --ε--> right.start
 *     Result: left.start ... right.accept
 * 
 *   Union '+':
 *     Pop two fragments (left, right)
 *     New start --ε--> left.start, right.start
 *     left.accept --ε--> new accept
 *     right.accept --ε--> new accept
 * 
 *   Kleene Star '*':
 *     Pop one fragment
 *     New start --ε--> frag.start, new accept (0 occurrences)
 *     frag.accept --ε--> frag.start (loop), new accept
 * 
 * @param postfix - A postfix regular expression string
 * @returns An Automaton representing the ε-NFA, or null on error
 */
export function regexToNFA(postfix: string): Automaton | null {
  resetCounter();

  if (!postfix) return null;

  const stack: NFAFragment[] = [];
  const alphabet = new Set<string>();

  try {
    for (const token of postfix) {
      switch (token) {
        case '.': {
          // ── Concatenation ──────────────────────────────────
          if (stack.length < 2) return null;
          const right = stack.pop()!;
          const left = stack.pop()!;

          // Bridge: left's accept → ε → right's start
          const leftAccept = left.states.get(left.accept)!;
          addTransition(leftAccept, 'ε', right.start);
          leftAccept.isAccept = false;

          // Merge state maps
          for (const [id, state] of right.states) {
            left.states.set(id, state);
          }

          stack.push({ start: left.start, accept: right.accept, states: left.states });
          break;
        }

        case '+': {
          // ── Union ──────────────────────────────────────────
          if (stack.length < 2) return null;
          const right = stack.pop()!;
          const left = stack.pop()!;

          const newStart = makeState(nextId());
          const newAccept = makeState(nextId(), true);

          // Fork: new start → ε → both branches
          addTransition(newStart, 'ε', left.start);
          addTransition(newStart, 'ε', right.start);

          // Merge: both accepts → ε → new accept
          const la = left.states.get(left.accept)!;
          addTransition(la, 'ε', newAccept.id);
          la.isAccept = false;

          const ra = right.states.get(right.accept)!;
          addTransition(ra, 'ε', newAccept.id);
          ra.isAccept = false;

          // Combine all states
          const combined = new Map([...left.states, ...right.states]);
          combined.set(newStart.id, newStart);
          combined.set(newAccept.id, newAccept);

          stack.push({ start: newStart.id, accept: newAccept.id, states: combined });
          break;
        }

        case '*': {
          // ── Kleene Star ────────────────────────────────────
          if (stack.length < 1) return null;
          const frag = stack.pop()!;

          const newStart = makeState(nextId());
          const newAccept = makeState(nextId(), true);

          // Start → ε → fragment start (1+ occurrences)
          addTransition(newStart, 'ε', frag.start);
          // Start → ε → accept (0 occurrences, skip)
          addTransition(newStart, 'ε', newAccept.id);

          // Fragment accept → ε → fragment start (loop back)
          const fragAccept = frag.states.get(frag.accept)!;
          addTransition(fragAccept, 'ε', frag.start);
          // Fragment accept → ε → new accept (exit loop)
          addTransition(fragAccept, 'ε', newAccept.id);
          fragAccept.isAccept = false;

          frag.states.set(newStart.id, newStart);
          frag.states.set(newAccept.id, newAccept);

          stack.push({ start: newStart.id, accept: newAccept.id, states: frag.states });
          break;
        }

        default: {
          // ── Literal ────────────────────────────────────────
          alphabet.add(token);

          const s = makeState(nextId());
          const a = makeState(nextId(), true);
          addTransition(s, token, a.id);

          const m = new Map<string, typeof s>();
          m.set(s.id, s);
          m.set(a.id, a);

          stack.push({ start: s.id, accept: a.id, states: m });
          break;
        }
      }
    }

    if (stack.length !== 1) {
      console.error('Thompson: stack size != 1 after processing, got', stack.length);
      return null;
    }

    const result = stack.pop()!;

    // Serialize the Map into a plain object
    const statesObj: Record<string, AutomataState> = {};
    for (const [id, state] of result.states) {
      statesObj[id] = { ...state };
    }

    return {
      states: statesObj,
      startState: result.start,
      acceptStates: [result.accept],
      alphabet: Array.from(alphabet).sort(),
    };
  } catch (err) {
    console.error('Thompson\'s Construction failed:', err);
    return null;
  }
}

// ─── Subset Construction ─────────────────────────────────────────────

/**
 * Computes the ε-closure of a set of NFA states.
 * 
 * Starting from the given states, follows all ε-transitions recursively
 * to find every state reachable without consuming any input symbol.
 * 
 * @param stateIds - Initial set of NFA state IDs
 * @param nfaStates - The NFA's state map
 * @returns Sorted array of all ε-reachable state IDs
 */
function epsilonClosure(
  stateIds: string[],
  nfaStates: Record<string, AutomataState>
): string[] {
  const closure = new Set(stateIds);
  const worklist = [...stateIds];

  while (worklist.length > 0) {
    const current = worklist.pop()!;
    const epsTargets = nfaStates[current]?.transitions['ε'] ?? [];

    for (const t of epsTargets) {
      if (!closure.has(t)) {
        closure.add(t);
        worklist.push(t);
      }
    }
  }

  return Array.from(closure).sort();
}

/**
 * Computes move(T, a): the set of NFA states reachable from T on symbol a.
 */
function move(
  stateIds: string[],
  symbol: string,
  nfaStates: Record<string, AutomataState>
): string[] {
  const result = new Set<string>();

  for (const id of stateIds) {
    const targets = nfaStates[id]?.transitions[symbol] ?? [];
    for (const t of targets) {
      result.add(t);
    }
  }

  return Array.from(result);
}

/**
 * Converts a Standard NFA (no ε-transitions) to a DFA via Subset Construction.
 * Includes an explicit Dead State (∅) for missing transitions.
 * 
 * Algorithm:
 *   1. The initial DFA state D0 = {NFA start state}
 *   2. For each unmarked DFA state T and each input symbol a:
 *      a. Compute U = move(T, a)
 *      b. If U is empty, route to the Dead state
 *      c. If U is a new set, create a new DFA state for it
 *      d. Add transition T --a--> U (or Dead)
 *   3. A DFA state is accepting if it contains any NFA accept state
 *   4. The Dead state loops to itself on all symbols
 * 
 * @param nfa - A Standard NFA (output of ε-removal, no ε-transitions)
 * @returns A DFA with explicit dead state, or null on error
 */
export function nfaToDFA(nfa: Automaton): DFA | null {
  if (!nfa) return null;

  const { states: nfaStates, startState, acceptStates, alphabet } = nfa;

  // Initial DFA state is simply the start state of the standard NFA
  const initSet = [startState];
  const initKey = initSet.join(',');

  let counter = 0;
  const keyToId: Record<string, string> = { [initKey]: `D${counter}` };

  const dfaStates: Record<string, DFAState> = {};
  const dfaAccepts: string[] = [];
  let needsDeadState = false;

  const isAccepting = (nfaSet: string[]) => nfaSet.some(s => acceptStates.includes(s));

  dfaStates['D0'] = {
    id: 'D0',
    isAccept: isAccepting(initSet),
    transitions: {},
    nfaSet: initSet,
  };

  if (dfaStates['D0'].isAccept) dfaAccepts.push('D0');

  const worklist: string[][] = [initSet];
  counter++;

  while (worklist.length > 0) {
    const currentSet = worklist.shift()!;
    const currentKey = currentSet.join(',');
    const currentDfaId = keyToId[currentKey];

    for (const symbol of alphabet) {
      const moved = move(currentSet, symbol, nfaStates);
      // Sort for canonical key
      const nextSet = [...new Set(moved)].sort();

      if (nextSet.length === 0) {
        // No valid transition → route to Dead state
        dfaStates[currentDfaId].transitions[symbol] = ['DEAD'];
        needsDeadState = true;
        continue;
      }

      const nextKey = nextSet.join(',');
      let targetId: string;

      if (!(nextKey in keyToId)) {
        // New DFA state discovered
        targetId = `D${counter++}`;
        keyToId[nextKey] = targetId;

        const accepting = isAccepting(nextSet);
        dfaStates[targetId] = {
          id: targetId,
          isAccept: accepting,
          transitions: {},
          nfaSet: nextSet,
        };
        if (accepting) dfaAccepts.push(targetId);

        worklist.push(nextSet);
      } else {
        targetId = keyToId[nextKey];
      }

      // Record the transition (DFA: exactly one target per symbol)
      dfaStates[currentDfaId].transitions[symbol] = [targetId];
    }
  }

  // Create explicit Dead state if needed
  if (needsDeadState) {
    const deadTransitions: Record<string, string[]> = {};
    for (const sym of alphabet) {
      deadTransitions[sym] = ['DEAD'];
    }
    dfaStates['DEAD'] = {
      id: 'DEAD',
      isAccept: false,
      transitions: deadTransitions,
      nfaSet: [],
    };
  }

  return {
    states: dfaStates,
    startState: 'D0',
    acceptStates: dfaAccepts,
    alphabet,
  };
}

// ─── DFA Simulator ───────────────────────────────────────────────────

/**
 * Simulates a DFA on an input string.
 * 
 * Walks the DFA from the start state, consuming one character at a time.
 * Records the full path of states visited for visualization highlighting.
 * 
 * @param dfa - The DFA to simulate
 * @param input - The input string to test
 * @returns SimulationResult with acceptance, path, and message
 */
export function simulateDFA(dfa: DFA, input: string): SimulationResult {
  if (!dfa) return { accepted: false, path: [], message: 'No DFA available' };

  let current = dfa.startState;
  const path: string[] = [current];

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const state = dfa.states[current];

    if (!state) {
      return { accepted: false, path, message: `Invalid state "${current}"` };
    }

    const targets = state.transitions[ch];
    if (!targets || targets.length === 0) {
      return {
        accepted: false,
        path,
        message: `No transition from ${current} on '${ch}' (position ${i + 1})`,
      };
    }

    current = targets[0]; // DFA ⇒ exactly one target
    path.push(current);
  }

  const accepted = dfa.acceptStates.includes(current);
  return {
    accepted,
    path,
    message: accepted
      ? `Accepted: ended in accept state ${current}`
      : `Rejected: ended in non-accept state ${current}`,
  };
}

// ─── Stepwise Construction for Animation ──────────────────────────────


/**
 * Step-by-step NFA construction data for animation
 */
export interface NFAConstructionStep {
  stepIndex: number;
  operation: string; // e.g., "Literal 'a'", "Union", "Concatenation", "Kleene Star"
  explanation: string; // Human-readable description of the mathematical step
  visibleStates: Set<string>;
  visibleEdges: Array<{ source: string; target: string; symbol: string }>;
  highlightedStates?: Set<string>;
  highlightedEdges?: Array<{ source: string; target: string; symbol: string }>; // Edges being added in this step
}

/**
 * Step-by-step DFA construction data for animation
 */
export interface DFAConstructionStep {
  stepIndex: number;
  operation: string;
  explanation: string; // Human-readable description of the mathematical step
  visibleStates: Set<string>;
  visibleEdges: Array<{ source: string; target: string; symbol: string }>;
  highlightedStates?: Set<string>;
  highlightedEdges?: Array<{ source: string; target: string; symbol: string }>;
  nfaEquivalence?: Record<string, string[]>; // Map DFA state to NFA states
  activeTransition?: { state: string; symbol: string }; // Which NFA table cell is being read
}

/**
 * Builds an ε-NFA from a postfix regex with step-by-step construction data.
 * Creates intermediate steps showing each transition being added.
 * 
 * @param postfix - A postfix regular expression string
 * @returns Array of NFAConstructionStep objects, or empty array on error
 */
export function regexToNFAStepwise(postfix: string): NFAConstructionStep[] {
  resetCounter();

  if (!postfix) return [];

  const steps: NFAConstructionStep[] = [];
  const stack: NFAFragment[] = [];
  const alphabet = new Set<string>();
  let stepIndex = 0;

  // ── Cumulative tracking: all states and edges built so far ──
  const cumulativeStates = new Set<string>();
  const cumulativeEdges: Array<{ source: string; target: string; symbol: string }> = [];

  // Helper: add an edge to cumulativeEdges if not already present
  const addCumulativeEdge = (source: string, target: string, symbol: string) => {
    const key = `${source}→${target}:${symbol}`;
    if (!cumulativeEdges.some(e => `${e.source}→${e.target}:${e.symbol}` === key)) {
      cumulativeEdges.push({ source, target, symbol });
    }
  };

  // Helper: sync all states and edges from a fragment into cumulatives
  const syncFragment = (states: Map<string, AutomataState>) => {
    for (const state of states.values()) {
      cumulativeStates.add(state.id);
      for (const [sym, targets] of Object.entries(state.transitions)) {
        for (const t of targets) {
          addCumulativeEdge(state.id, t, sym);
        }
      }
    }
  };

  try {
    for (const token of postfix) {
      const operationName = token === '.'
        ? 'Concatenation'
        : token === '+'
          ? 'Union'
          : token === '*'
            ? 'Kleene Star'
            : `Literal '${token}'`;

      switch (token) {
        case '.': {
          // Concatenation: join left and right NFAs with ε-transition
          const right = stack.pop()!;
          const left = stack.pop()!;

          const leftAccept = left.states.get(left.accept)!;
          const eps = 'ε';

          // Create step for the joining ε-transition
          addTransition(leftAccept, eps, right.start);
          leftAccept.isAccept = false;

          for (const [id, state] of right.states) {
            left.states.set(id, state);
          }

          // Sync all states/edges from merged fragment into cumulatives
          syncFragment(left.states);

          steps.push({
            stepIndex,
            operation: `${operationName}: Adding ε-transition from ${left.accept} to ${right.start}`,
            explanation: `Concatenation: connecting the accept state ${left.accept} of the left fragment to the start state ${right.start} of the right fragment via an ε-transition. This ensures the automaton processes the left pattern first, then seamlessly moves to the right pattern, forming L₁·L₂.`,
            visibleStates: new Set(cumulativeStates),
            visibleEdges: [...cumulativeEdges],
            highlightedStates: new Set([left.accept, right.start]),
            highlightedEdges: [{ source: left.accept, target: right.start, symbol: eps }],
          });
          stepIndex++;

          stack.push({ start: left.start, accept: right.accept, states: left.states });
          break;
        }

        case '+': {
          // Union: create new start/accept states and add 4 ε-transitions
          const right = stack.pop()!;
          const left = stack.pop()!;

          const newStart = makeState(nextId());
          const newAccept = makeState(nextId(), true);

          const eps = 'ε';
          const combined = new Map([...left.states, ...right.states]);
          combined.set(newStart.id, newStart);
          combined.set(newAccept.id, newAccept);

          // Add all fragment states to cumulatives (new start/accept included)
          cumulativeStates.add(newStart.id);
          cumulativeStates.add(newAccept.id);
          syncFragment(combined);

          // Step 1: Add transition from newStart to left.start
          addTransition(newStart, eps, left.start);
          addCumulativeEdge(newStart.id, left.start, eps);
          steps.push({
            stepIndex,
            operation: `${operationName}: Adding ε-transition from new start to left branch`,
            explanation: `Union (step 1/4): creating new start state ${newStart.id} and adding an ε-transition to the left branch's start state ${left.start}. This allows the automaton to non-deterministically choose the left alternative of L₁+L₂.`,
            visibleStates: new Set(cumulativeStates),
            visibleEdges: [...cumulativeEdges],
            highlightedStates: new Set([newStart.id, left.start]),
            highlightedEdges: [{ source: newStart.id, target: left.start, symbol: eps }],
          });
          stepIndex++;

          // Step 2: Add transition from newStart to right.start
          addTransition(newStart, eps, right.start);
          addCumulativeEdge(newStart.id, right.start, eps);
          steps.push({
            stepIndex,
            operation: `${operationName}: Adding ε-transition from new start to right branch`,
            explanation: `Union (step 2/4): adding an ε-transition from ${newStart.id} to the right branch's start state ${right.start}. Now the automaton can non-deterministically choose either branch.`,
            visibleStates: new Set(cumulativeStates),
            visibleEdges: [...cumulativeEdges],
            highlightedStates: new Set([newStart.id, right.start]),
            highlightedEdges: [{ source: newStart.id, target: right.start, symbol: eps }],
          });
          stepIndex++;

          // Step 3: Add transition from left.accept to newAccept
          const la = left.states.get(left.accept)!;
          addTransition(la, eps, newAccept.id);
          la.isAccept = false;
          addCumulativeEdge(left.accept, newAccept.id, eps);
          steps.push({
            stepIndex,
            operation: `${operationName}: Adding ε-transition from left accept to new accept`,
            explanation: `Union (step 3/4): merging the left branch's accept state ${left.accept} into the new common accept state ${newAccept.id} via an ε-transition.`,
            visibleStates: new Set(cumulativeStates),
            visibleEdges: [...cumulativeEdges],
            highlightedStates: new Set([left.accept, newAccept.id]),
            highlightedEdges: [{ source: left.accept, target: newAccept.id, symbol: eps }],
          });
          stepIndex++;

          // Step 4: Add transition from right.accept to newAccept
          const ra = right.states.get(right.accept)!;
          addTransition(ra, eps, newAccept.id);
          ra.isAccept = false;
          addCumulativeEdge(right.accept, newAccept.id, eps);
          steps.push({
            stepIndex,
            operation: `${operationName}: Adding ε-transition from right accept to new accept`,
            explanation: `Union (step 4/4): merging the right branch's accept state ${right.accept} into the common accept state ${newAccept.id}. The union construction for L₁+L₂ is now complete.`,
            visibleStates: new Set(cumulativeStates),
            visibleEdges: [...cumulativeEdges],
            highlightedStates: new Set([right.accept, newAccept.id]),
            highlightedEdges: [{ source: right.accept, target: newAccept.id, symbol: eps }],
          });
          stepIndex++;

          stack.push({ start: newStart.id, accept: newAccept.id, states: combined });
          break;
        }

        case '*': {
          // Kleene Star: create new start/accept and add 4 ε-transitions
          const frag = stack.pop()!;

          const newStart = makeState(nextId());
          const newAccept = makeState(nextId(), true);

          const eps = 'ε';
          frag.states.set(newStart.id, newStart);
          frag.states.set(newAccept.id, newAccept);

          // Add all fragment states to cumulatives (new start/accept included)
          cumulativeStates.add(newStart.id);
          cumulativeStates.add(newAccept.id);
          syncFragment(frag.states);

          // Step 1: Add transition from newStart to frag.start
          addTransition(newStart, eps, frag.start);
          addCumulativeEdge(newStart.id, frag.start, eps);
          steps.push({
            stepIndex,
            operation: `${operationName}: Adding ε-transition from new start to fragment start`,
            explanation: `Kleene Star (step 1/4): creating new start state ${newStart.id} and connecting it to the fragment's start ${frag.start} via ε. This begins the L* construction, allowing one or more iterations.`,
            visibleStates: new Set(cumulativeStates),
            visibleEdges: [...cumulativeEdges],
            highlightedStates: new Set([newStart.id, frag.start]),
            highlightedEdges: [{ source: newStart.id, target: frag.start, symbol: eps }],
          });
          stepIndex++;

          // Step 2: Add transition from newStart to newAccept (bypass loop)
          addTransition(newStart, eps, newAccept.id);
          addCumulativeEdge(newStart.id, newAccept.id, eps);
          steps.push({
            stepIndex,
            operation: `${operationName}: Adding ε-transition from new start to new accept (bypass)`,
            explanation: `Kleene Star (step 2/4): adding a bypass ε-transition from ${newStart.id} directly to the new accept state ${newAccept.id}. This allows accepting zero occurrences (the ε case of L*).`,
            visibleStates: new Set(cumulativeStates),
            visibleEdges: [...cumulativeEdges],
            highlightedStates: new Set([newStart.id, newAccept.id]),
            highlightedEdges: [{ source: newStart.id, target: newAccept.id, symbol: eps }],
          });
          stepIndex++;

          // Step 3: Add transition from frag.accept to frag.start (loop back)
          const fragAccept = frag.states.get(frag.accept)!;
          addTransition(fragAccept, eps, frag.start);
          addCumulativeEdge(frag.accept, frag.start, eps);
          steps.push({
            stepIndex,
            operation: `${operationName}: Adding ε-transition from fragment accept to fragment start (loop)`,
            explanation: `Kleene Star (step 3/4): adding a loop-back ε-transition from the fragment's accept state ${frag.accept} to its start ${frag.start}. This enables repeating the pattern multiple times.`,
            visibleStates: new Set(cumulativeStates),
            visibleEdges: [...cumulativeEdges],
            highlightedStates: new Set([frag.accept, frag.start]),
            highlightedEdges: [{ source: frag.accept, target: frag.start, symbol: eps }],
          });
          stepIndex++;

          // Step 4: Add transition from frag.accept to newAccept
          addTransition(fragAccept, eps, newAccept.id);
          fragAccept.isAccept = false;
          addCumulativeEdge(frag.accept, newAccept.id, eps);
          steps.push({
            stepIndex,
            operation: `${operationName}: Adding ε-transition from fragment accept to new accept`,
            explanation: `Kleene Star (step 4/4): connecting the fragment's accept ${frag.accept} to the new accept state ${newAccept.id}. The Kleene Star construction for L* is now complete — supports zero or more repetitions.`,
            visibleStates: new Set(cumulativeStates),
            visibleEdges: [...cumulativeEdges],
            highlightedStates: new Set([frag.accept, newAccept.id]),
            highlightedEdges: [{ source: frag.accept, target: newAccept.id, symbol: eps }],
          });
          stepIndex++;

          stack.push({ start: newStart.id, accept: newAccept.id, states: frag.states });
          break;
        }

        default: {
          // Literal: create two states with direct transition
          alphabet.add(token);

          const s = makeState(nextId());
          const a = makeState(nextId(), true);
          addTransition(s, token, a.id);

          const m = new Map<string, typeof s>();
          m.set(s.id, s);
          m.set(a.id, a);

          // Add new fragment states/edges to cumulatives
          cumulativeStates.add(s.id);
          cumulativeStates.add(a.id);
          addCumulativeEdge(s.id, a.id, token);

          // Capture this step showing the literal transition (cumulative)
          steps.push({
            stepIndex,
            operation: `Literal '${token}': Adding transition on '${token}'`,
            explanation: `Creating a 2-state NFA fragment for literal '${token}': state ${s.id} transitions to accept state ${a.id} on input '${token}'. This is the base case of Thompson's Construction.`,
            visibleStates: new Set(cumulativeStates),
            visibleEdges: [...cumulativeEdges],
            highlightedStates: new Set([s.id, a.id]),
            highlightedEdges: [{ source: s.id, target: a.id, symbol: token }],
          });
          stepIndex++;

          stack.push({ start: s.id, accept: a.id, states: m });
          break;
        }
      }
    }

    return steps;
  } catch (err) {
    console.error('Stepwise Thompson construction failed:', err);
    return [];
  }
}

/**
 * Gets a filtered version of an automaton showing only states/edges visible up to a given step.
 * Works with both NFA and DFA construction steps.
 * 
 * @param fullAutomata - The complete automaton
 * @param steps - Array of construction steps (NFA or DFA)
 * @param stepIndex - Which step to show
 * @returns A filtered automaton with only visible states/edges
 */
export function getVisibleAutomata(
  fullAutomata: Automaton | DFA | null,
  steps: NFAConstructionStep[] | DFAConstructionStep[],
  stepIndex: number
): Automaton | DFA | null {
  if (!fullAutomata || steps.length === 0 || stepIndex >= steps.length) {
    return fullAutomata;
  }

  const step = steps[stepIndex];
  const visibleStateIds = step.visibleStates;
  const visibleEdgeSet = new Set(
    step.visibleEdges.map(e => `${e.source}→${e.target}:${e.symbol}`)
  );

  const filteredStates: Record<string, AutomataState> = {};

  for (const stateId of visibleStateIds) {
    if (fullAutomata.states[stateId]) {
      const state = fullAutomata.states[stateId];
      const filteredTransitions: Record<string, string[]> = {};

      for (const [symbol, targets] of Object.entries(state.transitions)) {
        const filtered = targets.filter(t =>
          visibleEdgeSet.has(`${stateId}→${t}:${symbol}`)
        );
        if (filtered.length > 0) {
          filteredTransitions[symbol] = filtered;
        }
      }

      filteredStates[stateId] = {
        id: state.id,
        isAccept: state.isAccept,
        transitions: filteredTransitions,
      };
    }
  }

  // For DFA states, preserve the nfaSet property if it exists
  if ('nfaSet' in Object.values(fullAutomata.states)[0]) {
    for (const stateId of visibleStateIds) {
      if (fullAutomata.states[stateId] && 'nfaSet' in fullAutomata.states[stateId]) {
        (filteredStates[stateId] as any).nfaSet = (fullAutomata.states[stateId] as any).nfaSet;
      }
    }
  }

  return {
    states: filteredStates,
    startState: fullAutomata.startState,
    acceptStates: fullAutomata.acceptStates.filter(s => visibleStateIds.has(s)),
    alphabet: fullAutomata.alphabet,
  };
}

/**
 * Converts a Standard NFA to a DFA via Subset Construction with step-by-step visualization.
 * No ε-closure is computed — the input NFA must have no ε-transitions.
 * Each step represents the discovery of a new DFA state.
 * 
 * @param nfa - A Standard NFA (output of ε-removal)
 * @returns Array of DFAConstructionStep objects showing the construction process
 */
export function nfaToDFAStepwise(nfa: Automaton): DFAConstructionStep[] {
  if (!nfa) return [];

  const { states: nfaStates, startState, acceptStates, alphabet } = nfa;
  const steps: DFAConstructionStep[] = [];

  // Initial DFA state is the start state from the Standard NFA's transition table
  const initSet = [startState];
  const initKey = initSet.join(',');

  let counter = 0;
  const keyToId: Record<string, string> = { [initKey]: `D${counter}` };
  const idToNfaSet: Record<string, string[]> = { [`D${counter}`]: initSet };
  let needsDeadState = false;

  const isAccepting = (nfaSet: string[]) => nfaSet.some(s => acceptStates.includes(s));

  // Step 0: Initial DFA state creation — reading NFA start state
  steps.push({
    stepIndex: 0,
    operation: `Initial DFA state D0 = {${startState}}`,
    explanation: `Reading NFA Table: the start state is ${startState}. The initial DFA state D0 = {${startState}}.${isAccepting(initSet) ? ` This set contains an accept state, so D0 is an accepting DFA state.` : ` This is not an accept state.`}`,
    visibleStates: new Set(['D0']),
    visibleEdges: [],
    highlightedStates: new Set(['D0']),
    nfaEquivalence: { ['D0']: initSet },
    activeTransition: { state: startState, symbol: '' },
  });

  const worklist: string[][] = [initSet];
  counter++;
  let stepIndex = 1;

  const allVisibleStates = new Set(['D0']);
  const allVisibleEdges: Array<{ source: string; target: string; symbol: string }> = [];

  while (worklist.length > 0) {
    const currentSet = worklist.shift()!;
    const currentKey = currentSet.join(',');
    const currentDfaId = keyToId[currentKey];

    for (const symbol of alphabet) {
      // Reading NFA Table: for each state in currentSet, look up transitions[symbol]
      const moved = move(currentSet, symbol, nfaStates);
      const nextSet = [...new Set(moved)].sort();

      // Build the per-state lookup explanation
      const lookupDetails = currentSet.map(s => {
        const targets = nfaStates[s]?.transitions[symbol] ?? [];
        return `${s} on '${symbol}' → {${targets.length > 0 ? targets.join(', ') : '∅'}}`;
      }).join('; ');

      if (nextSet.length === 0) {
        // No valid transition → Dead state
        needsDeadState = true;
        allVisibleStates.add('DEAD');
        idToNfaSet['DEAD'] = [];
        const deadEdgeKey = `${currentDfaId}→DEAD:${symbol}`;
        if (!allVisibleEdges.some(e => `${e.source}→${e.target}:${e.symbol}` === deadEdgeKey)) {
          allVisibleEdges.push({ source: currentDfaId, target: 'DEAD', symbol });
        }

        // Record a step for dead-state transitions too
        steps.push({
          stepIndex,
          operation: `${currentDfaId} on '${symbol}' → DEAD`,
          explanation: `Reading NFA Table: ${lookupDetails}. Union = ∅. No NFA states reachable, so ${currentDfaId} on '${symbol}' goes to the Dead state.`,
          visibleStates: new Set(allVisibleStates),
          visibleEdges: [...allVisibleEdges],
          highlightedStates: new Set([currentDfaId, 'DEAD']),
          highlightedEdges: [{ source: currentDfaId, target: 'DEAD', symbol }],
          nfaEquivalence: { ...idToNfaSet },
          activeTransition: { state: currentSet[0], symbol },
        });
        stepIndex++;
        continue;
      }

      const nextKey = nextSet.join(',');

      let targetId: string;
      let isNew = false;

      if (!(nextKey in keyToId)) {
        isNew = true;
        targetId = `D${counter++}`;
        keyToId[nextKey] = targetId;
        idToNfaSet[targetId] = nextSet;
        worklist.push(nextSet);
        allVisibleStates.add(targetId);
      } else {
        targetId = keyToId[nextKey];
      }

      // Add edge
      const edgeKey = `${currentDfaId}→${targetId}:${symbol}`;
      if (!allVisibleEdges.some(e => `${e.source}→${e.target}:${e.symbol}` === edgeKey)) {
        allVisibleEdges.push({
          source: currentDfaId,
          target: targetId,
          symbol: symbol,
        });
      }

      // Record step for every transition — new state discovery OR existing state
      steps.push({
        stepIndex,
        operation: isNew
          ? `Discover ${targetId}: move(${currentDfaId}, '${symbol}')`
          : `${currentDfaId} on '${symbol}' → ${targetId}`,
        explanation: `Reading NFA Table: ${lookupDetails}. Union = {${nextSet.join(', ')}}. ${isNew ? `This is a new set of NFA states → create DFA state ${targetId}.` : `Already known as DFA state ${targetId}.`}${isNew && isAccepting(nextSet) ? ` Contains accept state → ${targetId} is accepting.` : ''}`,
        visibleStates: new Set(allVisibleStates),
        visibleEdges: [...allVisibleEdges],
        highlightedStates: new Set([currentDfaId, targetId]),
        highlightedEdges: [{ source: currentDfaId, target: targetId, symbol }],
        nfaEquivalence: { ...idToNfaSet },
        activeTransition: { state: currentSet[0], symbol },
      });
      stepIndex++;
    }
  }

  // Add Dead state step if needed
  if (needsDeadState) {
    // Add self-loop edges for Dead state
    for (const sym of alphabet) {
      const selfEdgeKey = `DEAD→DEAD:${sym}`;
      if (!allVisibleEdges.some(e => `${e.source}→${e.target}:${e.symbol}` === selfEdgeKey)) {
        allVisibleEdges.push({ source: 'DEAD', target: 'DEAD', symbol: sym });
      }
    }

    steps.push({
      stepIndex,
      operation: 'Creating Dead State (∅)',
      explanation: `Creating an explicit Dead/Trap state (DEAD). Any DFA state with no valid transition for a symbol routes to DEAD. The Dead state loops to itself on all symbols (${alphabet.join(', ')}), trapping the automaton permanently.`,
      visibleStates: new Set(allVisibleStates),
      visibleEdges: [...allVisibleEdges],
      highlightedStates: new Set(['DEAD']),
      nfaEquivalence: { ...idToNfaSet },
    });
    stepIndex++;
  }

  return steps;
}

// ─── ε-NFA → NFA Conversion ──────────────────────────────────────────

/**
 * Step-by-step NFA conversion data for animation (ε-removal)
 */
export interface NFAConversionStep {
  stepIndex: number;
  operation: string;
  explanation: string;
  visibleStates: Set<string>;
  visibleEdges: Array<{ source: string; target: string; symbol: string }>;
  highlightedStates?: Set<string>;
  highlightedEdges?: Array<{ source: string; target: string; symbol: string }>;
}

/**
 * Converts an ε-NFA to a standard NFA by removing ε-transitions.
 *
 * For each state s and input symbol a:
 *   new_transitions[s][a] = ε-closure(move(ε-closure({s}), a))
 * A state is accepting if its ε-closure contains any original accept state.
 *
 * Also computes `bypassedStates`: the set of original ε-NFA states that
 * are NOT reachable from the start state using only the new NFA transitions.
 *
 * @param enfa - The ε-NFA to convert
 * @returns The standard NFA plus the set of bypassed states, or null on error
 */
export function epsilonNFAtoNFA(enfa: Automaton): { nfa: Automaton; bypassedStates: Set<string> } | null {
  if (!enfa) return null;

  const { states: enfaStates, startState, acceptStates, alphabet } = enfa;
  const stateIds = Object.keys(enfaStates);

  const newStates: Record<string, AutomataState> = {};
  const newAcceptStates: string[] = [];

  for (const sid of stateIds) {
    const eClosure = epsilonClosure([sid], enfaStates);
    const isAccept = eClosure.some(s => acceptStates.includes(s));

    const transitions: Record<string, string[]> = {};
    for (const symbol of alphabet) {
      const moved = move(eClosure, symbol, enfaStates);
      if (moved.length === 0) continue;
      const reachable = epsilonClosure(moved, enfaStates);
      if (reachable.length > 0) {
        transitions[symbol] = reachable;
      }
    }

    newStates[sid] = {
      id: sid,
      isAccept: isAccept,
      transitions,
    };

    if (isAccept) newAcceptStates.push(sid);
  }

  const nfa: Automaton = {
    states: newStates,
    startState,
    acceptStates: newAcceptStates,
    alphabet,
  };

  // ── Compute bypassed states via BFS from start using only NFA transitions ──
  const reachable = new Set<string>();
  const queue = [startState];
  reachable.add(startState);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const state = newStates[current];
    if (!state) continue;

    for (const symbol of alphabet) {
      const targets = state.transitions[symbol];
      if (!targets) continue;
      for (const t of targets) {
        if (!reachable.has(t)) {
          reachable.add(t);
          queue.push(t);
        }
      }
    }
  }

  const bypassedStates = new Set<string>();
  for (const sid of stateIds) {
    if (!reachable.has(sid)) {
      bypassedStates.add(sid);
    }
  }

  return { nfa, bypassedStates };
}

/**
 * Converts an ε-NFA to NFA with step-by-step visualization.
 * Three-phase process:
 *   Phase 1: Compute ε-closures for all states
 *   Phase 2: Add new direct transitions (bypassing ε-moves)
 *   Phase 3: Remove all ε-transitions to finalize the NFA
 */
export function epsilonNFAtoNFAStepwise(enfa: Automaton): NFAConversionStep[] {
  if (!enfa) return [];

  const { states: enfaStates, startState, acceptStates, alphabet } = enfa;
  const stateIds = Object.keys(enfaStates).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true })
  );

  const steps: NFAConversionStep[] = [];
  let stepIndex = 0;

  // Collect all original edges (including ε) for initial display
  const allOriginalEdges: Array<{ source: string; target: string; symbol: string }> = [];
  for (const sid of stateIds) {
    const state = enfaStates[sid];
    for (const [sym, targets] of Object.entries(state.transitions)) {
      for (const t of targets) {
        allOriginalEdges.push({ source: sid, target: t, symbol: sym });
      }
    }
  }

  // Start with all states and all original edges visible
  const allStateSet = new Set(stateIds);

  // ─── Phase 1: Compute ε-closures ──────────────────────────────────
  const closures: Record<string, string[]> = {};

  for (const sid of stateIds) {
    const eClosure = epsilonClosure([sid], enfaStates);
    closures[sid] = eClosure;
    const isAccept = eClosure.some(s => acceptStates.includes(s));

    steps.push({
      stepIndex,
      operation: `Phase 1: ε-closure({${sid}}) = {${eClosure.join(', ')}}`,
      explanation: `Computing ε-closure of state ${sid}: following all ε-transitions from ${sid} gives {${eClosure.join(', ')}}. ${isAccept ? `This set contains an accept state, so ${sid} becomes accepting in the NFA.` : `No accept states in this closure.`}`,
      visibleStates: new Set(allStateSet),
      visibleEdges: [...allOriginalEdges],
      highlightedStates: new Set(eClosure),
    });
    stepIndex++;
  }

  // ─── Phase 2: Add new direct transitions ──────────────────────────
  // Build the new transition set while keeping original edges visible
  const newEdges: Array<{ source: string; target: string; symbol: string }> = [];
  // Start with non-ε original edges
  for (const e of allOriginalEdges) {
    if (e.symbol !== 'ε') {
      newEdges.push(e);
    }
  }
  // Track which new edges we actually add (beyond original non-ε)
  const currentDisplayEdges = [...allOriginalEdges];

  for (const sid of stateIds) {
    const eClosure = closures[sid];

    for (const symbol of alphabet) {
      const moved = move(eClosure, symbol, enfaStates);
      if (moved.length === 0) continue;
      const reachable = epsilonClosure(moved, enfaStates);
      if (reachable.length === 0) continue;

      // Find edges that are NEW (not in original non-ε edges)
      const addedEdges: Array<{ source: string; target: string; symbol: string }> = [];
      for (const target of reachable) {
        const edgeKey = `${sid}→${target}:${symbol}`;
        if (!currentDisplayEdges.some(e => `${e.source}→${e.target}:${e.symbol}` === edgeKey)) {
          currentDisplayEdges.push({ source: sid, target, symbol });
          addedEdges.push({ source: sid, target, symbol });
        }
        // Also ensure it's in newEdges
        if (!newEdges.some(e => `${e.source}→${e.target}:${e.symbol}` === edgeKey)) {
          newEdges.push({ source: sid, target, symbol });
        }
      }

      if (addedEdges.length > 0) {
        // Find the ε-chain that causes this new transition
        const chainParts: string[] = [];
        if (eClosure.length > 1) {
          chainParts.push(`${sid} --ε--> {${eClosure.filter(s => s !== sid).join(', ')}}`);
        }
        chainParts.push(`{${eClosure.join(', ')}} --${symbol}--> {${moved.join(', ')}}`);
        if (moved.join(',') !== reachable.join(',')) {
          chainParts.push(`ε-closure --> {${reachable.join(', ')}}`);
        }

        steps.push({
          stepIndex,
          operation: `Phase 2: Adding ${sid} --${symbol}--> {${reachable.join(', ')}}`,
          explanation: `Adding direct transition from ${sid} on '${symbol}' to {${reachable.join(', ')}} by following the chain: ${chainParts.join(', then ')}. This bypasses the ε-transitions.`,
          visibleStates: new Set(allStateSet),
          visibleEdges: [...currentDisplayEdges],
          highlightedStates: new Set([sid, ...reachable]),
          highlightedEdges: addedEdges,
        });
        stepIndex++;
      }
    }
  }

  // ─── Phase 3: Remove all ε-transitions ────────────────────────────
  steps.push({
    stepIndex,
    operation: 'Phase 3: Removing all ε-transitions',
    explanation: 'All ε-transitions have been replaced by direct transitions. Removing the ε-edges to finalize the standard NFA. The resulting NFA has the same language but no ε-transitions.',
    visibleStates: new Set(allStateSet),
    visibleEdges: [...newEdges],
    highlightedStates: new Set<string>(),
    highlightedEdges: [],
  });

  return steps;
}

// ─── DFA Minimization (Hopcroft's Algorithm) ─────────────────────────

/**
 * Step-by-step DFA minimization data for animation
 */
export interface MinDFAConstructionStep {
  stepIndex: number;
  operation: string;
  explanation: string;
  visibleStates: Set<string>;
  visibleEdges: Array<{ source: string; target: string; symbol: string }>;
  highlightedStates?: Set<string>;
  highlightedEdges?: Array<{ source: string; target: string; symbol: string }>;
  nfaEquivalence?: Record<string, string[]>; // Maps Min-DFA state to DFA states
  activeTransition?: { state: string; symbol: string }; // Which DFA table cell is being read
  /** true when this step shows the original DFA (partition phase), false for min-DFA states */
  showOriginalDFA?: boolean;
}

/**
 * Minimizes a DFA using Hopcroft's partition-refinement algorithm.
 *
 * 1. Initial partition: {accepting states} and {non-accepting states}
 * 2. Iteratively split groups where states transition to different groups
 * 3. Build minimized DFA from final partition
 *
 * @param dfa - The DFA to minimize
 * @returns A minimized DFA, or null on error
 */
export function minimizeDFA(dfa: DFA): DFA | null {
  if (!dfa) return null;

  const { states, startState, acceptStates, alphabet } = dfa;
  const allStateIds = Object.keys(states);

  // Remove unreachable states first
  const reachable = new Set<string>();
  const queue = [startState];
  reachable.add(startState);
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const symbol of alphabet) {
      const targets = states[current]?.transitions[symbol];
      if (targets && targets.length > 0) {
        const target = targets[0];
        if (!reachable.has(target)) {
          reachable.add(target);
          queue.push(target);
        }
      }
    }
  }

  const reachableIds = allStateIds.filter(s => reachable.has(s));

  // Initial partition: accepting vs non-accepting
  const acceptSet = new Set(acceptStates);
  const accepting = reachableIds.filter(s => acceptSet.has(s));
  const nonAccepting = reachableIds.filter(s => !acceptSet.has(s));

  let partitions: string[][] = [];
  if (accepting.length > 0) partitions.push(accepting);
  if (nonAccepting.length > 0) partitions.push(nonAccepting);

  // Map each state to its partition index
  const getPartitionIndex = (stateId: string): number => {
    for (let i = 0; i < partitions.length; i++) {
      if (partitions[i].includes(stateId)) return i;
    }
    return -1;
  };

  // Iteratively refine
  let changed = true;
  while (changed) {
    changed = false;
    const newPartitions: string[][] = [];

    for (const group of partitions) {
      if (group.length <= 1) {
        newPartitions.push(group);
        continue;
      }

      // Try to split this group
      const subgroups = new Map<string, string[]>();

      for (const stateId of group) {
        // Create a signature: for each symbol, which partition does the transition go to
        const signature = alphabet.map(sym => {
          const targets = states[stateId]?.transitions[sym];
          if (!targets || targets.length === 0) return -1;
          return getPartitionIndex(targets[0]);
        }).join(',');

        if (!subgroups.has(signature)) subgroups.set(signature, []);
        subgroups.get(signature)!.push(stateId);
      }

      if (subgroups.size > 1) changed = true;

      for (const [, subgroup] of subgroups) {
        newPartitions.push(subgroup);
      }
    }

    partitions = newPartitions;
  }

  // Build minimized DFA
  const minStates: Record<string, DFAState> = {};
  const minAccepts: string[] = [];

  // Create partition name mapping
  const partitionNames: string[] = [];
  let startPartition = 0;

  for (let i = 0; i < partitions.length; i++) {
    if (partitions[i].includes(startState)) {
      startPartition = i;
      break;
    }
  }

  // Name partitions: start partition gets M0, rest get M1, M2, ...
  let nameCounter = 0;
  const partitionToName: Record<number, string> = {};
  partitionToName[startPartition] = `M${nameCounter++}`;
  partitionNames[startPartition] = partitionToName[startPartition];

  for (let i = 0; i < partitions.length; i++) {
    if (i === startPartition) continue;
    partitionToName[i] = `M${nameCounter++}`;
    partitionNames[i] = partitionToName[i];
  }

  // Build states
  for (let i = 0; i < partitions.length; i++) {
    const name = partitionToName[i];
    const representative = partitions[i][0];
    const isAccept = partitions[i].some(s => acceptSet.has(s));

    const transitions: Record<string, string[]> = {};
    for (const symbol of alphabet) {
      const targets = states[representative]?.transitions[symbol];
      if (targets && targets.length > 0) {
        const targetPartition = getPartitionIndex(targets[0]);
        if (targetPartition >= 0) {
          transitions[symbol] = [partitionToName[targetPartition]];
        }
      }
    }

    minStates[name] = {
      id: name,
      isAccept,
      transitions,
      nfaSet: partitions[i], // Stores which DFA states this Min-DFA state represents
    };

    if (isAccept) minAccepts.push(name);
  }

  return {
    states: minStates,
    startState: 'M0',
    acceptStates: minAccepts,
    alphabet,
  };
}

/**
 * Minimizes a DFA with step-by-step visualization.
 * During the partition-refinement phase, the original DFA is displayed as the graph.
 * Once partitions are finalized, the minimized DFA states are built progressively.
 */
export function minimizeDFAStepwise(dfa: DFA): MinDFAConstructionStep[] {
  if (!dfa) return [];

  const { states, startState, acceptStates, alphabet } = dfa;
  const allStateIds = Object.keys(states);
  const steps: MinDFAConstructionStep[] = [];
  let stepIndex = 0;

  // Remove unreachable states
  const reachable = new Set<string>();
  const queue = [startState];
  reachable.add(startState);
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const symbol of alphabet) {
      const targets = states[current]?.transitions[symbol];
      if (targets && targets.length > 0) {
        const target = targets[0];
        if (!reachable.has(target)) {
          reachable.add(target);
          queue.push(target);
        }
      }
    }
  }

  const reachableIds = allStateIds.filter(s => reachable.has(s));
  const acceptSet = new Set(acceptStates);
  const accepting = reachableIds.filter(s => acceptSet.has(s));
  const nonAccepting = reachableIds.filter(s => !acceptSet.has(s));

  // ── Pre-compute the original DFA's full graph for partition-phase rendering ──
  const origDfaStates = new Set(reachableIds);
  const origDfaEdges: Array<{ source: string; target: string; symbol: string }> = [];
  for (const sid of reachableIds) {
    for (const sym of alphabet) {
      const targets = states[sid]?.transitions[sym];
      if (targets && targets.length > 0) {
        origDfaEdges.push({ source: sid, target: targets[0], symbol: sym });
      }
    }
  }

  let partitions: string[][] = [];
  if (accepting.length > 0) partitions.push(accepting);
  if (nonAccepting.length > 0) partitions.push(nonAccepting);

  const formatPartitions = (parts: string[][]) =>
    parts.map((p, i) => `P${i} = {${p.join(', ')}}`).join(' | ');

  // Step: Initial partition — show the original DFA with accepting states highlighted
  steps.push({
    stepIndex,
    operation: 'Initial partition: accepting vs non-accepting',
    explanation: `Reading DFA Table: separating states by acceptance. Accepting: {${accepting.join(', ') || '∅'}}. Non-accepting: {${nonAccepting.join(', ') || '∅'}}. Initial partition: ${formatPartitions(partitions)}.`,
    visibleStates: new Set(origDfaStates),
    visibleEdges: [...origDfaEdges],
    highlightedStates: new Set(accepting),
    showOriginalDFA: true,
  });
  stepIndex++;

  const getPartitionIndex = (stateId: string): number => {
    for (let i = 0; i < partitions.length; i++) {
      if (partitions[i].includes(stateId)) return i;
    }
    return -1;
  };

  // Iterative refinement with steps — always showing the original DFA
  let changed = true;
  let iteration = 0;
  while (changed) {
    changed = false;
    iteration++;
    const newPartitions: string[][] = [];

    for (const group of partitions) {
      if (group.length <= 1) {
        newPartitions.push(group);
        continue;
      }

      const subgroups = new Map<string, string[]>();
      const signatures = new Map<string, string>();

      for (const stateId of group) {
        const sig = alphabet.map(sym => {
          const targets = states[stateId]?.transitions[sym];
          if (!targets || targets.length === 0) return '-';
          return `P${getPartitionIndex(targets[0])}`;
        }).join(',');

        signatures.set(stateId, sig);
        if (!subgroups.has(sig)) subgroups.set(sig, []);
        subgroups.get(sig)!.push(stateId);
      }

      if (subgroups.size > 1) {
        changed = true;
        const sigDetails = group.map(s =>
          `${s}: (${alphabet.map(sym => {
            const targets = states[s]?.transitions[sym];
            return targets?.[0] ? `Reading DFA Table: ${s} on '${sym}' → ${targets[0]} ∈ P${getPartitionIndex(targets[0])}` : `${s} on '${sym}' → ∅`;
          }).join('; ')})`
        ).join(' | ');

        const splitResult = Array.from(subgroups.values()).map(sg => `{${sg.join(', ')}}`).join(' and ');

        steps.push({
          stepIndex,
          operation: `Iteration ${iteration}: splitting {${group.join(', ')}}`,
          explanation: `Refining partition {${group.join(', ')}} by checking DFA transitions: ${sigDetails}. States go to different partitions → split into ${splitResult}.`,
          visibleStates: new Set(origDfaStates),
          visibleEdges: [...origDfaEdges],
          highlightedStates: new Set(group),
          showOriginalDFA: true,
          activeTransition: { state: group[0], symbol: alphabet[0] },
        });
        stepIndex++;
      }

      for (const [, subgroup] of subgroups) {
        newPartitions.push(subgroup);
      }
    }

    partitions = newPartitions;
  }

  // Build final minimized DFA and record final steps
  let startPartIdx = 0;
  for (let i = 0; i < partitions.length; i++) {
    if (partitions[i].includes(startState)) {
      startPartIdx = i;
      break;
    }
  }

  let nameCounter = 0;
  const partToName: Record<number, string> = {};
  partToName[startPartIdx] = `M${nameCounter++}`;
  for (let i = 0; i < partitions.length; i++) {
    if (i === startPartIdx) continue;
    partToName[i] = `M${nameCounter++}`;
  }

  // Step: Final partition result — still show original DFA with all states highlighted
  const finalPartStr = partitions.map((p, i) => `${partToName[i]} = {${p.join(', ')}}`).join(', ');
  steps.push({
    stepIndex,
    operation: 'Final partitions — building Minimized DFA',
    explanation: `No further splits possible. Final partition: ${finalPartStr}. Each group collapses into a single Min-DFA state.`,
    visibleStates: new Set(origDfaStates),
    visibleEdges: [...origDfaEdges],
    highlightedStates: new Set(reachableIds),
    showOriginalDFA: true,
  });
  stepIndex++;

  // Build Min-DFA states and show them step-by-step (now showing the NEW graph)
  const allVisibleStates = new Set<string>();
  const allVisibleEdges: Array<{ source: string; target: string; symbol: string }> = [];
  const equivalenceMap: Record<string, string[]> = {};

  for (let i = 0; i < partitions.length; i++) {
    const name = partToName[i];
    const representative = partitions[i][0];
    const isAccept = partitions[i].some(s => acceptSet.has(s));

    allVisibleStates.add(name);
    equivalenceMap[name] = partitions[i];

    // Add transitions — reading from DFA table via representative
    for (const symbol of alphabet) {
      const targets = states[representative]?.transitions[symbol];
      if (targets && targets.length > 0) {
        const targetPartition = getPartitionIndex(targets[0]);
        if (targetPartition >= 0) {
          const targetName = partToName[targetPartition];
          allVisibleStates.add(targetName);
          const edgeKey = `${name}→${targetName}:${symbol}`;
          if (!allVisibleEdges.some(e => `${e.source}→${e.target}:${e.symbol}` === edgeKey)) {
            allVisibleEdges.push({ source: name, target: targetName, symbol });
          }
        }
      }
    }

    steps.push({
      stepIndex,
      operation: `Creating Min-DFA state ${name} from {${partitions[i].join(', ')}}`,
      explanation: `Creating Minimized DFA state ${name} representing DFA states {${partitions[i].join(', ')}}. ${isAccept ? `This is an accepting state.` : 'This is a non-accepting state.'} ${name === 'M0' ? 'This is the start state.' : ''}`,
      visibleStates: new Set(allVisibleStates),
      visibleEdges: [...allVisibleEdges],
      highlightedStates: new Set([name]),
      nfaEquivalence: { ...equivalenceMap },
      showOriginalDFA: false,
    });
    stepIndex++;
  }

  return steps;
}

// ─── Arden's Theorem: DFA → Regex ────────────────────────────────────

/**
 * Step-by-step Arden's Theorem data for animation
 */
export interface ArdensStep {
  stepIndex: number;
  equations: Record<string, string>; // state → equation string
  eliminatedState?: string;         // which state was just eliminated
  explanation: string;              // human-readable description
}

// ── Regex Algebraic Simplification ───────────────────────────────────

/**
 * Simplifies a regex string using algebraic identities:
 *   R + ∅ = R,  ∅ + R = R
 *   R · ε = R,  ε · R = R
 *   R · ∅ = ∅,  ∅ · R = ∅
 *   ∅* = ε
 *   ε* = ε
 *   (R*)* = R*
 *   R + R = R
 */
function simplifyRegex(expr: string): string {
  if (!expr) return '∅';

  let prev = '';
  let result = expr;

  // Iterate until no more simplification happens
  while (prev !== result) {
    prev = result;

    // Remove whitespace
    result = result.replace(/\s+/g, '');

    // ∅* = ε
    result = result.replace(/∅\*/g, 'ε');

    // ε* = ε
    result = result.replace(/ε\*/g, 'ε');

    // R·∅ = ∅ and ∅·R = ∅  (careful with precedence)
    result = result.replace(/([^+()]+)·∅/g, '∅');
    result = result.replace(/∅·([^+()]+)/g, '∅');

    // R·ε = R and ε·R = R
    result = result.replace(/·ε(?!\*)/g, '');
    result = result.replace(/ε·/g, '');

    // ∅ + R = R and R + ∅ = R
    result = result.replace(/∅\+/g, '');
    result = result.replace(/\+∅/g, '');

    // Clean up leading/trailing operators
    result = result.replace(/^·/, '');
    result = result.replace(/·$/, '');
    result = result.replace(/^\+/, '');
    result = result.replace(/\+$/, '');

    // Remove empty parentheses
    result = result.replace(/\(\)/g, '');

    // Remove double parentheses ((R)) = (R)
    result = result.replace(/\(\(([^()]*)\)\)/g, '($1)');

    // (ε) = ε
    result = result.replace(/\(ε\)/g, 'ε');

    // (∅) = ∅
    result = result.replace(/\(∅\)/g, '∅');

    // Single-char in parens: (a) = a
    result = result.replace(/\(([a-zA-Z0-9])\)/g, '$1');

    // If result is empty, it means ε
    if (result === '') result = 'ε';
  }

  return result;
}

/**
 * Wraps an expression in parentheses if it contains a union (+) at the top level.
 */
function wrapIfUnion(expr: string): string {
  if (!expr || expr === '∅' || expr === 'ε') return expr;

  // Check if there's a top-level '+' (not inside parentheses)
  let depth = 0;
  for (const ch of expr) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === '+' && depth === 0) {
      return `(${expr})`;
    }
  }
  return expr;
}

/**
 * Converts a DFA to a regular expression using Arden's Theorem (state elimination).
 *
 * Sets up state equations, iteratively substitutes and applies Arden's rule,
 * then simplifies the final expression.
 *
 * @param dfa - The DFA to convert
 * @returns The equivalent regex string, or null on error
 */
export function dfaToRegexArdens(dfa: DFA): string | null {
  if (!dfa) return null;

  const result = dfaToRegexStepwise(dfa);
  if (result.length === 0) return null;

  const lastStep = result[result.length - 1];
  const startEq = lastStep.equations[dfa.startState];
  return startEq || null;
}

/**
 * Converts a DFA to a regex via Arden's Theorem with step-by-step recording.
 */
export function dfaToRegexStepwise(dfa: DFA): ArdensStep[] {
  if (!dfa) return [];

  const { states, startState, acceptStates, alphabet } = dfa;
  const stateIds = Object.keys(states);
  const steps: ArdensStep[] = [];
  let stepIndex = 0;

  // ── Step 1: Set up state equations ──────────────────────────────────
  // For each state qᵢ:  qᵢ = Σ (aₖ · qⱼ) for each transition qᵢ --aₖ--> qⱼ
  //                          + ε  if qᵢ is accepting

  // equations[stateId] maps to a list of terms like { coefficient: "a", target: "M1" }
  // and a boolean for whether it includes ε (is accepting)
  interface Term {
    coefficient: string; // The input symbol(s) — can become complex after substitution
    target: string | null; // null means this is a free term (no state reference)
  }

  const equations = new Map<string, { terms: Term[]; hasEpsilon: boolean }>();

  for (const sid of stateIds) {
    const state = states[sid];
    const terms: Term[] = [];

    for (const symbol of alphabet) {
      const targets = state.transitions[symbol];
      if (targets && targets.length > 0) {
        terms.push({ coefficient: symbol, target: targets[0] });
      }
    }

    equations.set(sid, {
      terms,
      hasEpsilon: acceptStates.includes(sid),
    });
  }

  // Helper: format equations for display
  const formatEquations = (): Record<string, string> => {
    const result: Record<string, string> = {};
    for (const [sid, eq] of equations) {
      const parts: string[] = [];

      for (const term of eq.terms) {
        if (term.target) {
          parts.push(`${term.coefficient}·${term.target}`);
        } else {
          parts.push(term.coefficient);
        }
      }

      if (eq.hasEpsilon) {
        parts.push('ε');
      }

      result[sid] = parts.length > 0 ? parts.join(' + ') : '∅';
    }
    return result;
  };

  // Record initial equations
  steps.push({
    stepIndex,
    equations: formatEquations(),
    explanation: `Setting up state equations from the DFA transitions. For each state, we express it as a sum of transitions: qᵢ = Σ(aₖ·qⱼ) for each transition qᵢ →aₖ qⱼ, plus ε if the state is accepting.`,
  });
  stepIndex++;

  // ── Step 2: Eliminate states one by one (non-start states first) ────
  const eliminationOrder = stateIds.filter(s => s !== startState);

  for (const elimState of eliminationOrder) {
    const elimEq = equations.get(elimState);
    if (!elimEq) continue;

    // Check for self-loop: terms where target === elimState
    const selfLoopTerms = elimEq.terms.filter(t => t.target === elimState);
    const nonSelfTerms = elimEq.terms.filter(t => t.target !== elimState);

    let selfLoopExpr = '';
    if (selfLoopTerms.length > 0) {
      // Combine self-loop coefficients
      const selfCoeffs = selfLoopTerms.map(t => t.coefficient);
      const selfExpr = selfCoeffs.length === 1
        ? selfCoeffs[0]
        : `(${selfCoeffs.join('+')})`;
      selfLoopExpr = `${wrapIfUnion(selfExpr)}*`;

      // Apply Arden's Lemma: elimState = Q + R·elimState  ⟹  elimState = R*·Q
      // Prepend R* to all non-self terms
      const newTerms: Term[] = nonSelfTerms.map(t => ({
        coefficient: simplifyRegex(`${selfLoopExpr}·${wrapIfUnion(t.coefficient)}`),
        target: t.target,
      }));

      // Handle ε term
      const newHasEpsilon = false; // ε gets absorbed into terms
      if (elimEq.hasEpsilon) {
        newTerms.push({ coefficient: simplifyRegex(selfLoopExpr), target: null });
      }

      elimEq.terms = newTerms;
      elimEq.hasEpsilon = newHasEpsilon;

      steps.push({
        stepIndex,
        equations: formatEquations(),
        eliminatedState: elimState,
        explanation: `Applying Arden's Lemma to ${elimState}: it has a self-loop with coefficient ${selfExpr}. Using the rule R = Q + R·P ⟹ R = P*·Q, we multiply all non-self-referencing terms by ${selfLoopExpr}.`,
      });
      stepIndex++;
    }

    // Now substitute elimState into all other equations
    for (const [sid, eq] of equations) {
      if (sid === elimState) continue;

      const referencingTerms = eq.terms.filter(t => t.target === elimState);
      if (referencingTerms.length === 0) continue;

      const nonReferencingTerms = eq.terms.filter(t => t.target !== elimState);

      // For each term that references elimState, substitute
      for (const refTerm of referencingTerms) {
        for (const elimTerm of elimEq.terms) {
          if (elimTerm.target) {
            // refTerm.coefficient · elimTerm.coefficient · elimTerm.target
            const newCoeff = simplifyRegex(`${wrapIfUnion(refTerm.coefficient)}·${wrapIfUnion(elimTerm.coefficient)}`);
            nonReferencingTerms.push({ coefficient: newCoeff, target: elimTerm.target });
          } else {
            // Free term: refTerm.coefficient · elimTerm.coefficient
            const newCoeff = simplifyRegex(`${wrapIfUnion(refTerm.coefficient)}·${wrapIfUnion(elimTerm.coefficient)}`);
            nonReferencingTerms.push({ coefficient: newCoeff, target: null });
          }
        }

        // If elimState equation had ε and we're referencing it
        if (elimEq.hasEpsilon) {
          nonReferencingTerms.push({ coefficient: refTerm.coefficient, target: null });
        }
      }

      eq.terms = nonReferencingTerms;
    }

    // Remove the eliminated state's equation
    equations.delete(elimState);

    steps.push({
      stepIndex,
      equations: formatEquations(),
      eliminatedState: elimState,
      explanation: `Substituting the resolved equation for ${elimState} into all remaining equations, then removing ${elimState} from the system. ${equations.size} equation(s) remaining.`,
    });
    stepIndex++;
  }

  // ── Step 3: Resolve the start state equation ───────────────────────
  const startEq = equations.get(startState);
  if (startEq) {
    // Check for self-loop on start state
    const selfLoopTerms = startEq.terms.filter(t => t.target === startState);
    const nonSelfTerms = startEq.terms.filter(t => t.target !== startState);
    const freeTerms = nonSelfTerms.filter(t => !t.target);

    if (selfLoopTerms.length > 0) {
      const selfCoeffs = selfLoopTerms.map(t => t.coefficient);
      const selfExpr = selfCoeffs.length === 1
        ? selfCoeffs[0]
        : `(${selfCoeffs.join('+')})`;
      const starExpr = `${wrapIfUnion(selfExpr)}*`;

      // Collect all non-self, non-free terms (should be none at this point ideally)
      const otherTerms = nonSelfTerms.filter(t => t.target);

      // Combine free terms
      const freeCoeffs = freeTerms.map(t => t.coefficient);
      if (startEq.hasEpsilon) freeCoeffs.push('ε');

      const qExpr = freeCoeffs.length === 1
        ? freeCoeffs[0]
        : freeCoeffs.length > 0
          ? `(${freeCoeffs.join('+')})`
          : 'ε';

      const finalExpr = simplifyRegex(`${starExpr}·${wrapIfUnion(qExpr)}`);
      startEq.terms = [{ coefficient: finalExpr, target: null }];
      startEq.hasEpsilon = false;

      // Also handle remaining other terms (shouldn't exist in a proper DFA→regex)
      for (const t of otherTerms) {
        startEq.terms.push(t);
      }
    } else {
      // No self-loop: combine all free terms
      const allFree = startEq.terms.filter(t => !t.target).map(t => t.coefficient);
      if (startEq.hasEpsilon) allFree.push('ε');

      const finalExpr = simplifyRegex(allFree.length === 1
        ? allFree[0]
        : allFree.length > 0
          ? allFree.join('+')
          : '∅');

      startEq.terms = [{ coefficient: finalExpr, target: null }];
      startEq.hasEpsilon = false;
    }

    const finalRegex = startEq.terms.map(t =>
      t.target ? `${t.coefficient}·${t.target}` : t.coefficient
    ).join('+');

    // Update the equation display
    const finalEquations = formatEquations();
    finalEquations[startState] = simplifyRegex(finalRegex);

    steps.push({
      stepIndex,
      equations: finalEquations,
      explanation: `Final resolution: only the start state equation remains. Applying Arden's Lemma one last time if needed. The equivalent Regular Expression is: ${finalEquations[startState]}`,
    });
  }

  return steps;
}
