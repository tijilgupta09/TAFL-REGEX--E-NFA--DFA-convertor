'use client';

import React, { useEffect, useRef, useCallback, useState } from 'react';
import {
  ReactFlow,
  useNodesState,
  useEdgesState,
  Controls,
  Panel,
  Background,
  BackgroundVariant,
  MarkerType,
  ConnectionLineType,
  useReactFlow,
  useStore,
  BaseEdge,
  type Node,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import ELK, { type ElkNode, type ElkExtendedEdge } from 'elkjs/lib/elk.bundled.js';
import StateNode from './StateNode';
import type { Automaton, DFA, DFAState, AutomataState } from '../logic/automataLogic';

const NODE_WIDTH = 50;
const NODE_HEIGHT = 50;
const nodeTypes = { stateNode: StateNode };

// ── Zoom-aware edge shortening ────────────────────────────────────────
// When nodes visually enlarge at low zoom (inverse scale in StateNode),
// edge endpoints must push outward so arrows don't land inside circles.
const MIN_SCREEN_SIZE = 26; // must match StateNode MIN_VISUAL_SIZE
const NODE_WRAPPER = 50;    // must match StateNode wrapper size

function getNodeOvershoot(zoom: number): number {
  const visualGraph = MIN_SCREEN_SIZE / zoom;
  if (visualGraph > NODE_WRAPPER && zoom > 0.05) {
    return (visualGraph - NODE_WRAPPER) / 2;
  }
  return 0;
}

// Enforce minimum visual sizes for edge strokes and labels
const MIN_VISUAL_STROKE = 1.5;  // min px on screen for edge line
const MIN_VISUAL_FONT = 10;     // min px on screen for edge label

function zoomAwareEdgeProps(zoom: number, style?: React.CSSProperties, labelStyle?: React.CSSProperties) {
  const sw = (style?.strokeWidth as number) || 2;
  const fs = (labelStyle?.fontSize as number) || 26;
  return {
    style: { ...style, strokeWidth: Math.max(sw, MIN_VISUAL_STROKE / zoom) },
    labelStyle: { ...labelStyle, fontSize: Math.max(fs, MIN_VISUAL_FONT / zoom) },
  };
}

// ── Custom arc edge for backward transitions ──────────────────────────
// Built-in bezier edges use fixed control point offsets regardless of
// distance. This custom edge scales the arc HEIGHT with the horizontal
// span, so longer backward edges create dramatically taller arcs.

function ArcEdge({
  id, sourceX, sourceY, targetX, targetY,
  style, markerEnd, markerStart,
  label, labelStyle, labelBgStyle, labelBgPadding, labelBgBorderRadius,
}: EdgeProps) {
  const zoom = useStore((s) => s.transform[2]);
  const overshoot = getNodeOvershoot(zoom);
  const sy = sourceY - overshoot;
  const ty = targetY - overshoot;

  const dx = Math.abs(targetX - sourceX);
  const dy = Math.abs(ty - sy);

  // Arc height scales with horizontal distance — longer = much higher
  const arcHeight = Math.max(60, dx * 0.35 + dy * 0.2);

  // Control points go straight up from each endpoint
  const topY = Math.min(sy, ty) - arcHeight;

  const path = `M ${sourceX},${sy} C ${sourceX},${topY} ${targetX},${topY} ${targetX},${ty}`;

  // Label at the apex of the arc (cubic bezier midpoint)
  const labelX = (sourceX + targetX) / 2;
  const labelY = (sy + ty) / 2 - arcHeight * 0.75;

  const za = zoomAwareEdgeProps(zoom, style, labelStyle);

  return (
    <BaseEdge
      id={id}
      path={path}
      style={za.style}
      markerEnd={markerEnd}
      markerStart={markerStart}
      label={label}
      labelX={labelX}
      labelY={labelY}
      labelStyle={za.labelStyle}
      labelBgStyle={labelBgStyle}
      labelBgPadding={labelBgPadding as [number, number]}
      labelBgBorderRadius={labelBgBorderRadius}
    />
  );
}

// Bottom arc for forward edges that need to dodge intermediate nodes
function BottomArcEdge({
  id, sourceX, sourceY, targetX, targetY,
  style, markerEnd, markerStart,
  label, labelStyle, labelBgStyle, labelBgPadding, labelBgBorderRadius,
}: EdgeProps) {
  const zoom = useStore((s) => s.transform[2]);
  const overshoot = getNodeOvershoot(zoom);
  const sy = sourceY + overshoot;
  const ty = targetY + overshoot;

  const dx = Math.abs(targetX - sourceX);
  const dy = Math.abs(ty - sy);

  // Arc height scales with distance — goes BELOW the nodes
  const arcHeight = Math.max(60, dx * 0.25 + dy * 0.2);

  // Control points go straight down from each endpoint
  const bottomY = Math.max(sy, ty) + arcHeight;

  const path = `M ${sourceX},${sy} C ${sourceX},${bottomY} ${targetX},${bottomY} ${targetX},${ty}`;

  // Label at the lowest point of the arc
  const labelX = (sourceX + targetX) / 2;
  const labelY = (sy + ty) / 2 + arcHeight * 0.75;

  const za = zoomAwareEdgeProps(zoom, style, labelStyle);

  return (
    <BaseEdge
      id={id}
      path={path}
      style={za.style}
      markerEnd={markerEnd}
      markerStart={markerStart}
      label={label}
      labelX={labelX}
      labelY={labelY}
      labelStyle={za.labelStyle}
      labelBgStyle={labelBgStyle}
      labelBgPadding={labelBgPadding as [number, number]}
      labelBgBorderRadius={labelBgBorderRadius}
    />
  );
}

// Self-loop edge: loops in the direction with the most empty space
// The direction is encoded in the edge data and handle assignment.
// We detect direction from the handle positions: if source/target are on top → loop UP,
// if on bottom → loop DOWN, if on left → loop LEFT, if on right → loop RIGHT.

function SelfLoopTopEdge({
  id, sourceX, sourceY, targetX, targetY,
  style, markerEnd, markerStart,
  label, labelStyle, labelBgStyle, labelBgPadding, labelBgBorderRadius,
}: EdgeProps) {
  const zoom = useStore((s) => s.transform[2]);
  const overshoot = getNodeOvershoot(zoom);
  const sy = sourceY - overshoot;
  const ty = targetY - overshoot;
  const midX = (sourceX + targetX) / 2;
  const loopHeight = 40;
  const topY = Math.min(sy, ty) - loopHeight;

  const path = `M ${sourceX},${sy} C ${sourceX},${topY - 10} ${targetX},${topY - 10} ${targetX},${ty}`;
  const labelX = midX;
  const labelY = topY - 14;

  const za = zoomAwareEdgeProps(zoom, style, labelStyle);

  return (
    <BaseEdge id={id} path={path} style={za.style} markerEnd={markerEnd} markerStart={markerStart}
      label={label} labelX={labelX} labelY={labelY} labelStyle={za.labelStyle}
      labelBgStyle={labelBgStyle} labelBgPadding={labelBgPadding as [number, number]} labelBgBorderRadius={labelBgBorderRadius} />
  );
}

function SelfLoopBottomEdge({
  id, sourceX, sourceY, targetX, targetY,
  style, markerEnd, markerStart,
  label, labelStyle, labelBgStyle, labelBgPadding, labelBgBorderRadius,
}: EdgeProps) {
  const zoom = useStore((s) => s.transform[2]);
  const overshoot = getNodeOvershoot(zoom);
  const sy = sourceY + overshoot;
  const ty = targetY + overshoot;
  const midX = (sourceX + targetX) / 2;
  const loopHeight = 40;
  const bottomY = Math.max(sy, ty) + loopHeight;

  const path = `M ${sourceX},${sy} C ${sourceX},${bottomY + 10} ${targetX},${bottomY + 10} ${targetX},${ty}`;
  const labelX = midX;
  const labelY = bottomY + 14;

  const za = zoomAwareEdgeProps(zoom, style, labelStyle);

  return (
    <BaseEdge id={id} path={path} style={za.style} markerEnd={markerEnd} markerStart={markerStart}
      label={label} labelX={labelX} labelY={labelY} labelStyle={za.labelStyle}
      labelBgStyle={labelBgStyle} labelBgPadding={labelBgPadding as [number, number]} labelBgBorderRadius={labelBgBorderRadius} />
  );
}

function SelfLoopLeftEdge({
  id, sourceX, sourceY, targetX, targetY,
  style, markerEnd, markerStart,
  label, labelStyle, labelBgStyle, labelBgPadding, labelBgBorderRadius,
}: EdgeProps) {
  const zoom = useStore((s) => s.transform[2]);
  const overshoot = getNodeOvershoot(zoom);
  const sx = sourceX - overshoot;
  const tx = targetX - overshoot;
  const midY = (sourceY + targetY) / 2;
  const loopWidth = 40;
  const leftX = Math.min(sx, tx) - loopWidth;

  const path = `M ${sx},${sourceY} C ${leftX - 10},${sourceY} ${leftX - 10},${targetY} ${tx},${targetY}`;
  const labelX = leftX - 14;
  const labelY = midY;

  const za = zoomAwareEdgeProps(zoom, style, labelStyle);

  return (
    <BaseEdge id={id} path={path} style={za.style} markerEnd={markerEnd} markerStart={markerStart}
      label={label} labelX={labelX} labelY={labelY} labelStyle={za.labelStyle}
      labelBgStyle={labelBgStyle} labelBgPadding={labelBgPadding as [number, number]} labelBgBorderRadius={labelBgBorderRadius} />
  );
}

function SelfLoopRightEdge({
  id, sourceX, sourceY, targetX, targetY,
  style, markerEnd, markerStart,
  label, labelStyle, labelBgStyle, labelBgPadding, labelBgBorderRadius,
}: EdgeProps) {
  const zoom = useStore((s) => s.transform[2]);
  const overshoot = getNodeOvershoot(zoom);
  const sx = sourceX + overshoot;
  const tx = targetX + overshoot;
  const midY = (sourceY + targetY) / 2;
  const loopWidth = 40;
  const rightX = Math.max(sx, tx) + loopWidth;

  const path = `M ${sx},${sourceY} C ${rightX + 10},${sourceY} ${rightX + 10},${targetY} ${tx},${targetY}`;
  const labelX = rightX + 14;
  const labelY = midY;

  const za = zoomAwareEdgeProps(zoom, style, labelStyle);

  return (
    <BaseEdge id={id} path={path} style={za.style} markerEnd={markerEnd} markerStart={markerStart}
      label={label} labelX={labelX} labelY={labelY} labelStyle={za.labelStyle}
      labelBgStyle={labelBgStyle} labelBgPadding={labelBgPadding as [number, number]} labelBgBorderRadius={labelBgBorderRadius} />
  );
}

// Forward bezier edge with zoom-aware endpoint shortening
function ForwardBezierEdge({
  id, sourceX, sourceY, targetX, targetY,
  style, markerEnd, markerStart,
  label, labelStyle, labelBgStyle, labelBgPadding, labelBgBorderRadius,
}: EdgeProps) {
  const zoom = useStore((s) => s.transform[2]);
  const overshoot = getNodeOvershoot(zoom);
  const sx = sourceX + overshoot;
  const tx = targetX - overshoot;

  // Guard: if nodes are too close for the overshoot, use originals
  const finalSx = sx < tx ? sx : sourceX;
  const finalTx = sx < tx ? tx : targetX;

  const midX = (finalSx + finalTx) / 2;
  const path = `M ${finalSx},${sourceY} C ${midX},${sourceY} ${midX},${targetY} ${finalTx},${targetY}`;
  const labelX = (finalSx + finalTx) / 2;
  const labelY = (sourceY + targetY) / 2;

  const za = zoomAwareEdgeProps(zoom, style, labelStyle);

  return (
    <BaseEdge
      id={id}
      path={path}
      style={za.style}
      markerEnd={markerEnd}
      markerStart={markerStart}
      label={label}
      labelX={labelX}
      labelY={labelY}
      labelStyle={za.labelStyle}
      labelBgStyle={labelBgStyle}
      labelBgPadding={labelBgPadding as [number, number]}
      labelBgBorderRadius={labelBgBorderRadius}
    />
  );
}

const edgeTypes = {
  arcEdge: ArcEdge,
  bottomArcEdge: BottomArcEdge,
  selfLoopTop: SelfLoopTopEdge,
  selfLoopBottom: SelfLoopBottomEdge,
  selfLoopLeft: SelfLoopLeftEdge,
  selfLoopRight: SelfLoopRightEdge,
  forwardBezier: ForwardBezierEdge,
};

const elk = new ELK();

const numId = (id: string): number => {
  const m = id.match(/\d+/);
  return m ? parseInt(m[0], 10) : 0;
};

function AutoFitView({ trigger }: { trigger: number }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (trigger > 0) {
      const timer = setTimeout(() => {
        fitView({ padding: 0.2, maxZoom: 1.2, duration: 600 });
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [trigger, fitView]);
  return null;
}

function RecenterButton() {
  const { fitView } = useReactFlow();
  const handleRecenter = useCallback(() => {
    fitView({ padding: 0.2, maxZoom: 1.2, duration: 400 });
  }, [fitView]);

  return (
    <Panel position="bottom-right">
      <button
        onClick={handleRecenter}
        title="Recenter graph"
        className="
          flex items-center gap-1.5 px-3 py-1.5
          bg-white/95 backdrop-blur-sm
          border border-pastel-blue/50
          rounded-lg shadow-md
          text-xs font-semibold text-pastel-charcoal/90
          hover:bg-pastel-blue/30 hover:border-pastel-blue/60 hover:text-pastel-charcoal
          active:scale-95
          transition-all duration-200 cursor-pointer
        "
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <line x1="12" y1="2" x2="12" y2="6" />
          <line x1="12" y1="18" x2="12" y2="22" />
          <line x1="2" y1="12" x2="6" y2="12" />
          <line x1="18" y1="12" x2="22" y2="12" />
        </svg>
        Recenter
      </button>
    </Panel>
  );
}

// ── ELK layout ────────────────────────────────────────────────────────
// Feed ALL non-self-loop edges so ELK can do proper cycle breaking,
// layer assignment, crossing minimization, and node placement.

async function layoutWithELK(
  nodes: Node[],
  allEdges: Edge[]
): Promise<Node[]> {
  if (nodes.length === 0) return nodes;

  const sorted = [...nodes].sort((a, b) => numId(a.id) - numId(b.id));

  const elkEdges: ElkExtendedEdge[] = allEdges
    .filter(e => e.source !== e.target)
    .map(e => ({
      id: e.id,
      sources: [e.source],
      targets: [e.target],
    }));

  const elkGraph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',

      // Generous spacing
      'elk.spacing.nodeNode': '120',
      'elk.layered.spacing.nodeNodeBetweenLayers': '200',
      'elk.spacing.edgeNode': '70',
      'elk.spacing.edgeEdge': '35',
      'elk.layered.spacing.edgeNodeBetweenLayers': '50',
      'elk.layered.spacing.edgeEdgeBetweenLayers': '30',

      // Cycle breaking & layering
      'elk.layered.cycleBreaking.strategy': 'DEPTH_FIRST',
      'elk.layered.layering.strategy': 'LONGEST_PATH',

      // Crossing minimization
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.layered.crossingMinimization.greedySwitch.type': 'TWO_SIDED',

      // Node placement
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',

      // Model order
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',

      // Padding
      'elk.padding': '[top=80,left=80,bottom=80,right=80]',
    },
    children: sorted.map(n => ({
      id: n.id,
      width: NODE_WIDTH + 40,
      height: NODE_HEIGHT + 40,
    })),
    edges: elkEdges,
  };

  const layouted = await elk.layout(elkGraph);

  const posMap = new Map<string, { x: number; y: number }>();
  layouted.children?.forEach(child => {
    posMap.set(child.id, { x: child.x ?? 0, y: child.y ?? 0 });
  });

  return nodes.map(node => ({
    ...node,
    position: posMap.get(node.id) ?? { x: 0, y: 0 },
  }));
}

// ── Edge routing logic ───────────────────────────────────────────────
// ALL backward edges route through TOP handles with bezier curves.
// Strategy:
//   1. Bezier arcs between top handles naturally scale height with distance
//   2. Longer backward edges create taller arcs → they nest OUTSIDE shorter ones
//   3. Like rainbow bands, the arcs never cross each other
//   4. For nodes receiving multiple backward edges, handles are distributed
//      (left → center → right) so curves fan out cleanly at arrival.

// Target handles ordered for fan-out: longest arc arrives at leftmost handle
const TOP_TGT_FAN = ['top-left-target', 'top-target', 'top-right-target'];
const TOP_SRC_FAN = ['top-source', 'top-left-source', 'top-right-source'];

interface BackwardEdgeInfo {
  edgeId: string;
  source: string;
  target: string;
  span: number;
  sourceX: number;
  targetX: number;
  sourceY: number;
  targetY: number;
}

function assignBackwardEdgeHandles(
  backwardEdges: BackwardEdgeInfo[]
): Map<string, { sourceHandle: string; targetHandle: string }> {
  const result = new Map<string, { sourceHandle: string; targetHandle: string }>();

  if (backwardEdges.length === 0) return result;

  // Group by target node, then sort within each group by span descending
  const byTarget = new Map<string, BackwardEdgeInfo[]>();
  for (const e of backwardEdges) {
    const arr = byTarget.get(e.target) || [];
    arr.push(e);
    byTarget.set(e.target, arr);
  }

  // Track which source handles are used per node
  const usedSrcHandles = new Map<string, Set<string>>();
  const pickSrc = (nodeId: string): string => {
    if (!usedSrcHandles.has(nodeId)) usedSrcHandles.set(nodeId, new Set());
    const used = usedSrcHandles.get(nodeId)!;
    for (const h of TOP_SRC_FAN) {
      if (!used.has(h)) {
        used.add(h);
        return h;
      }
    }
    return TOP_SRC_FAN[0];
  };

  for (const [, edges] of byTarget) {
    // Sort by span descending: longest arc gets leftmost target handle (outermost)
    edges.sort((a, b) => b.span - a.span);

    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      const targetHandle = TOP_TGT_FAN[i % TOP_TGT_FAN.length];
      const sourceHandle = pickSrc(edge.source);

      result.set(edge.edgeId, { sourceHandle, targetHandle });
    }
  }

  return result;
}

// ── Node intersection detection ─────────────────────────────────────
// Checks if a straight-line edge between two nodes would pass through
// any intermediate node. Used to reroute forward edges that collide.

const NODE_HALF = (NODE_WIDTH + 40) / 2;
const HIT_RADIUS = NODE_HALF + 15; // generous margin

function pointToSegmentDist(
  px: number, py: number,
  x1: number, y1: number,
  x2: number, y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/**
 * Returns true if the line segment from source to target center
 * passes within HIT_RADIUS of any other node's center.
 */
function edgeHitsNode(
  sourceId: string,
  targetId: string,
  posMap: Map<string, { x: number; y: number }>
): boolean {
  const sp = posMap.get(sourceId);
  const tp = posMap.get(targetId);
  if (!sp || !tp) return false;

  // Source/target centers (positions are top-left, add half-size)
  const sx = sp.x + NODE_HALF;
  const sy = sp.y + NODE_HALF;
  const tx = tp.x + NODE_HALF;
  const ty = tp.y + NODE_HALF;

  for (const [nodeId, pos] of posMap) {
    if (nodeId === sourceId || nodeId === targetId) continue;
    const nx = pos.x + NODE_HALF;
    const ny = pos.y + NODE_HALF;

    // Only check nodes that are horizontally between source and target
    const minX = Math.min(sx, tx);
    const maxX = Math.max(sx, tx);
    if (nx < minX + NODE_HALF || nx > maxX - NODE_HALF) continue;

    const dist = pointToSegmentDist(nx, ny, sx, sy, tx, ty);
    if (dist < HIT_RADIUS) return true;
  }
  return false;
}

// ── Self-loop direction detection ───────────────────────────────────
// Counts how many edges use each side of a node (matching the exact
// same routing logic used for edge handle assignment), then picks the
// side with ZERO edges — the emptiest side.

type SelfLoopDir = 'top' | 'bottom' | 'left' | 'right';

interface SelfLoopConfig {
  edgeType: string;
  sourceHandle: string;
  targetHandle: string;
}

const SELF_LOOP_CONFIGS: Record<SelfLoopDir, SelfLoopConfig> = {
  top: { edgeType: 'selfLoopTop', sourceHandle: 'top-right-source', targetHandle: 'top-left-target' },
  bottom: { edgeType: 'selfLoopBottom', sourceHandle: 'bottom-right-source', targetHandle: 'bottom-left-target' },
  left: { edgeType: 'selfLoopLeft', sourceHandle: 'left-top-source', targetHandle: 'left-bottom-target' },
  right: { edgeType: 'selfLoopRight', sourceHandle: 'right-top-source', targetHandle: 'right-bottom-target' },
};

interface EdgeMetaForDir {
  source: string;
  target: string;
  isSelfLoop: boolean;
}

/**
 * Determines which side of a node each connected edge uses,
 * using the EXACT same logic as the edge routing code:
 *   - Forward edges: source→right, target→left
 *   - Backward edges (dx < -10): both sides use top
 *   - Bottom arc (forward hitting intermediate node): both sides use bottom
 *
 * Then picks the side with the fewest (ideally zero) edges.
 */
function findBestSelfLoopDirection(
  nodeId: string,
  posMap: Map<string, { x: number; y: number }>,
  allEdgeMetas: EdgeMetaForDir[],
  isStartState: boolean,
): SelfLoopDir {
  // Count edges on each side of this node
  const sideCounts: Record<SelfLoopDir, number> = { top: 0, bottom: 0, left: 0, right: 0 };

  // If this is the start state, the left side has the arrow indicator
  if (isStartState) {
    sideCounts.left += 1;
  }

  for (const em of allEdgeMetas) {
    if (em.isSelfLoop) continue;
    if (em.source !== nodeId && em.target !== nodeId) continue;

    const sp = posMap.get(em.source);
    const tp = posMap.get(em.target);
    if (!sp || !tp) continue;

    const dx = tp.x - sp.x;

    if (dx < -10) {
      // Backward edge — uses TOP handles on both source and target
      if (em.source === nodeId) sideCounts.top++;
      if (em.target === nodeId) sideCounts.top++;
    } else if (edgeHitsNode(em.source, em.target, posMap)) {
      // Bottom arc edge — uses BOTTOM handles on both source and target
      if (em.source === nodeId) sideCounts.bottom++;
      if (em.target === nodeId) sideCounts.bottom++;
    } else {
      // Normal forward edge — source uses RIGHT, target uses LEFT
      if (em.source === nodeId) sideCounts.right++;
      if (em.target === nodeId) sideCounts.left++;
    }
  }

  // Pick side with fewest edges (0 = completely free)
  // Tiebreaker preference: top > bottom > right > left
  const preference: SelfLoopDir[] = ['top', 'bottom', 'right', 'left'];
  let bestDir: SelfLoopDir = 'top';
  let bestCount = Infinity;

  for (const dir of preference) {
    if (sideCounts[dir] < bestCount) {
      bestCount = sideCounts[dir];
      bestDir = dir;
    }
  }

  return bestDir;
}

// ── Component ────────────────────────────────────────────────────────

interface AutomataGraphProps {
  automata: Automaton | DFA | null;
  activePath?: string[];
  highlightedEdges?: Array<{ source: string; target: string; symbol: string }>;
  highlightedStates?: Set<string>;
  fadedNodes?: Set<string>;
  /** Callback when hovering a node — provides the NFA state set for DFA/Min-DFA nodes */
  onNodeHover?: (nfaStates: Set<string>) => void;
  /** Set of ε-NFA node IDs to apply "glow" effect (from inter-graph hover) */
  glowingNodes?: Set<string>;
  exportable?: boolean;
}

const EMPTY_SET = new Set<string>();
const EMPTY_ARRAY_STRING: string[] = [];
const EMPTY_ARRAY_EDGES: Array<{ source: string; target: string; symbol: string }> = [];

export default function AutomataGraph(props: AutomataGraphProps) {
  const {
    automata,
    activePath = EMPTY_ARRAY_STRING,
    highlightedEdges = EMPTY_ARRAY_EDGES,
    highlightedStates = EMPTY_SET,
    fadedNodes = EMPTY_SET,
    onNodeHover,
    glowingNodes = EMPTY_SET,
    exportable = false,
  } = props;
  const [nodes, setNodes, onNodesChange] = useNodesState([] as Node[]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([] as Edge[]);
  const layoutVersion = useRef(0);
  const graphRef = useRef<HTMLDivElement>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!automata || !automata.states) {
      setNodes([] as Node[]);
      setEdges([] as Edge[]);
      return;
    }

    const { states, startState, acceptStates } = automata;
    let stateEntries: AutomataState[] = Object.values(states);

    // Filter out states based on visible automata
    const visibleIds = new Set(stateEntries.map(s => s.id));

    const newNodes: Node[] = stateEntries.map((state: AutomataState) => ({
      id: state.id,
      type: 'stateNode',
      position: { x: 0, y: 0 },
      data: {
        label: state.id,
        isStart: state.id === startState,
        isAccept: acceptStates.includes(state.id),
        isActive: activePath.includes(state.id),
        isFaded: fadedNodes.has(state.id),
        isGlowing: glowingNodes.has(state.id),
        isSimActive: false,
        stepInfo: { isAppearing: highlightedStates.has(state.id) },
      },
    }));

    // Merge edges sharing same source→target
    const edgeMap = new Map<string, Set<string>>();
    for (const state of stateEntries) {
      for (const [symbol, targets] of Object.entries(state.transitions)) {
        for (const target of targets as string[]) {
          // Skip edges to/from hidden nodes
          if (!visibleIds.has(target)) continue;
          const key = `${state.id}→${target}`;
          if (!edgeMap.has(key)) edgeMap.set(key, new Set());
          edgeMap.get(key)!.add(symbol);
        }
      }
    }

    const highlightedEdgeSet = new Set(
      highlightedEdges.map(e => `${e.source}→${e.target}`)
    );

    // Collect edge metadata
    interface EdgeMeta {
      key: string;
      source: string;
      target: string;
      label: string;
      hasEpsilon: boolean;
      isSelfLoop: boolean;
      isHighlighted: boolean;
      isActiveEdge: boolean;
      symbols: Set<string>;
    }

    const edgeMetas: EdgeMeta[] = [];
    for (const [key, symbols] of edgeMap) {
      const [source, target] = key.split('→');
      const label = Array.from(symbols).join(', ');
      const hasEpsilon = symbols.has('ε') && symbols.size === 1;
      const isSelfLoop = source === target;
      const isHighlighted = highlightedEdgeSet.has(key);

      let isActiveEdge = false;
      for (let i = 0; i < activePath.length - 1; i++) {
        if (activePath[i] === source && activePath[i + 1] === target) {
          isActiveEdge = true;
          break;
        }
      }

      edgeMetas.push({ key, source, target, label, hasEpsilon, isSelfLoop, isHighlighted, isActiveEdge, symbols });
    }

    // Build preliminary edges for ELK (just source/target)
    const prelimEdges: Edge[] = edgeMetas.map(e => ({
      id: e.key,
      source: e.source,
      target: e.target,
      label: e.label,
      type: 'bezier',
    }));

    const version = ++layoutVersion.current;
    layoutWithELK(newNodes, prelimEdges).then(layoutedNodes => {
      if (version !== layoutVersion.current) return;

      // Build position map
      const posMap = new Map<string, { x: number; y: number }>();
      layoutedNodes.forEach(n => posMap.set(n.id, n.position));

      // Identify backward edges with their positions
      const backwardEdgeInfos: BackwardEdgeInfo[] = [];
      for (const em of edgeMetas) {
        if (em.isSelfLoop) continue;
        const sp = posMap.get(em.source);
        const tp = posMap.get(em.target);
        if (!sp || !tp) continue;
        const dx = tp.x - sp.x;
        if (dx < -10) {
          backwardEdgeInfos.push({
            edgeId: em.key,
            source: em.source,
            target: em.target,
            span: Math.abs(dx),
            sourceX: sp.x,
            targetX: tp.x,
            sourceY: sp.y,
            targetY: tp.y,
          });
        }
      }

      // Assign handle slots to backward edges
      const backwardHandles = assignBackwardEdgeHandles(backwardEdgeInfos);

      // Build final styled edges
      const finalEdges: Edge[] = edgeMetas.map(em => {
        let strokeColor = '#b5ddb8';
        let strokeWidth = 2.5;
        if (em.isHighlighted) {
          strokeColor = '#4ade80';
          strokeWidth = 4.5;
        } else if (em.isActiveEdge) {
          strokeColor = '#a8d5ff';
          strokeWidth = 3.5;
        } else if (em.hasEpsilon) {
          strokeColor = '#d4c5f9';
        }

        // Determine handles
        let sourceHandle: string | undefined;
        let targetHandle: string | undefined;
        let edgeType: string = 'forwardBezier';

        if (em.isSelfLoop) {
          // Find the emptiest side around the node for the self-loop
          const isStart = em.source === automata!.startState;
          const bestDir = findBestSelfLoopDirection(em.source, posMap, edgeMetas, isStart);
          const config = SELF_LOOP_CONFIGS[bestDir];
          sourceHandle = config.sourceHandle;
          targetHandle = config.targetHandle;
          edgeType = config.edgeType;
        } else {
          const sp = posMap.get(em.source);
          const tp = posMap.get(em.target);
          const dx = tp && sp ? tp.x - sp.x : 0;

          if (dx < -10) {
            // Backward edge — use assigned handles + bezier for natural arc scaling
            const handles = backwardHandles.get(em.key);
            if (handles) {
              sourceHandle = handles.sourceHandle;
              targetHandle = handles.targetHandle;
            } else {
              sourceHandle = 'top-source';
              targetHandle = 'top-target';
            }
            edgeType = 'arcEdge';
          } else if (edgeHitsNode(em.source, em.target, posMap)) {
            // Forward edge that passes through another node — curve below
            sourceHandle = 'bottom-source';
            targetHandle = 'bottom-target';
            edgeType = 'bottomArcEdge';
          } else {
            // Forward or same-layer edge (clear path)
            sourceHandle = 'right';
            targetHandle = 'left';
            edgeType = 'forwardBezier';
          }
        }

        return {
          id: em.key,
          source: em.source,
          target: em.target,
          label: em.label,
          animated: em.hasEpsilon || em.isActiveEdge || em.isHighlighted,
          type: edgeType,
          sourceHandle,
          targetHandle,
          style: {
            stroke: strokeColor,
            strokeWidth,
            strokeDasharray: em.hasEpsilon ? '6 3' : undefined,
            filter: em.isHighlighted ? 'drop-shadow(0 0 8px rgba(74, 222, 128, 0.8))' : undefined,
          },
          markerEnd: em.isSelfLoop
            ? undefined
            : {
              type: MarkerType.ArrowClosed,
              width: 24,
              height: 24,
              color: strokeColor,
            },
          labelStyle: {
            fill: strokeColor,
            fontWeight: em.isHighlighted ? 800 : 700,
            fontSize: em.isHighlighted ? 32 : 26,
            fontFamily: 'ui-monospace, monospace',
          },
          labelBgStyle: {
            fill: em.isHighlighted ? '#dcfce7' : '#fef9f3',
            fillOpacity: 0.95,
          },
          labelBgPadding: [2, 1] as [number, number],
          labelBgBorderRadius: 4,
        };
      });

      setNodes(layoutedNodes);
      setEdges(finalEdges);
    });
  }, [automata, activePath, highlightedEdges, setNodes, setEdges]);

  // ── Optimized Visual States Update ────────────────────────────────────
  // Modifies node/edge properties *without* re-triggering ELK layout engine
  useEffect(() => {
    setNodes(nds => nds.map(node => {
      const isFaded = fadedNodes.has(node.id);
      const isGlowing = glowingNodes.has(node.id);
      const isAppearing = highlightedStates.has(node.id);

      const dataAny = node.data as any;
      if (
        dataAny.isFaded !== isFaded ||
        dataAny.isGlowing !== isGlowing ||
        dataAny.stepInfo?.isAppearing !== isAppearing
      ) {
        return {
          ...node,
          data: {
            ...node.data,
            isFaded,
            isGlowing,
            stepInfo: { ...(dataAny.stepInfo || {}), isAppearing },
          }
        };
      }
      return node;
    }));
  }, [fadedNodes, glowingNodes, highlightedStates, setNodes]);

  // ── Node hover handler (debounced 50ms) for inter-graph traceability ─
  const handleNodeMouseEnter = useCallback((_: React.MouseEvent, node: Node) => {
    if (!onNodeHover || !automata) return;
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      const stateData = automata.states[node.id];
      if (stateData && 'nfaSet' in stateData) {
        onNodeHover(new Set((stateData as DFAState).nfaSet));
      }
    }, 50);
  }, [onNodeHover, automata]);

  const handleNodeMouseLeave = useCallback(() => {
    if (!onNodeHover) return;
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      onNodeHover(new Set());
    }, 50);
  }, [onNodeHover]);

  // ── Export handler ──────────────────────────────────────────────────
  const handleExport = useCallback(async (format: 'png' | 'svg') => {
    const el = graphRef.current?.querySelector('.react-flow__viewport') as HTMLElement | null;
    if (!el) return;
    setIsExporting(true);
    try {
      if (format === 'png') {
        const { toPng } = await import('html-to-image');
        const dataUrl = await toPng(el, {
          backgroundColor: '#fef9f3',
          pixelRatio: 2,
          fontEmbedCSS: '',
        });
        const link = document.createElement('a');
        link.download = 'automata-graph.png';
        link.href = dataUrl;
        link.click();
      } else {
        const { toSvg } = await import('html-to-image');
        const dataUrl = await toSvg(el, {
          backgroundColor: '#fef9f3',
          fontEmbedCSS: '',
        });
        const link = document.createElement('a');
        link.download = 'automata-graph.svg';
        link.href = dataUrl;
        link.click();
      }
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setIsExporting(false);
    }
  }, []);

  return (
    <div className="w-full h-full" ref={graphRef}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodeMouseEnter={handleNodeMouseEnter}
        onNodeMouseLeave={handleNodeMouseLeave}
        fitView
        fitViewOptions={{ padding: 0.2, minZoom: 0.02, maxZoom: 1.2 }}
        minZoom={0.02}
        maxZoom={2}
        connectionLineType={ConnectionLineType.Bezier}
        proOptions={{ hideAttribution: true }}
      >
        <AutoFitView trigger={nodes.length + edges.length} />
        <Controls className="!bg-pastel-cream !border-pastel-blue/30 !shadow-lg [&>button]:!bg-pastel-lavender/40 [&>button]:!border-pastel-blue/30 [&>button]:!text-pastel-charcoal [&>button:hover]:!bg-pastel-blue/30" />
        <RecenterButton />
        {exportable && (
          <Panel position="top-left">
            <div className="flex gap-1.5">
              <button
                onClick={() => handleExport('png')}
                disabled={isExporting}
                title="Export as PNG"
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white/95 backdrop-blur-sm border border-pastel-blue/50 rounded-lg shadow-md text-xs font-semibold text-pastel-charcoal/90 hover:bg-pastel-blue/30 hover:border-pastel-blue/60 active:scale-95 transition-all duration-200 cursor-pointer disabled:opacity-40"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                PNG
              </button>
              <button
                onClick={() => handleExport('svg')}
                disabled={isExporting}
                title="Export as SVG"
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white/95 backdrop-blur-sm border border-pastel-blue/50 rounded-lg shadow-md text-xs font-semibold text-pastel-charcoal/90 hover:bg-pastel-blue/30 hover:border-pastel-blue/60 active:scale-95 transition-all duration-200 cursor-pointer disabled:opacity-40"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                SVG
              </button>
            </div>
          </Panel>
        )}
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#e8dff5" />
      </ReactFlow>
    </div>
  );
}
