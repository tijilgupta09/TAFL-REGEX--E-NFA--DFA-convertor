'use client';

import React, { memo } from 'react';
import { Handle, Position, type NodeProps, useStore } from '@xyflow/react';

/**
 * Custom circular node for automata states.
 * 
 * Visual conventions from Theory of Computation:
 *   - Circle = regular state
 *   - Double circle = accept/final state
 *   - Arrow into node = start state
 *   - Highlighted glow = active during simulation
 * 
 * Handles:
 *   - left/right: default forward edge connections
 *   - top-source/top-target: self-loops (centered)
 *   - top-left-source/target, top-right-source/target: backward arcs over top
 *   - bottom-left-source/target, bottom-right-source/target: backward arcs under bottom
 * 
 * The distributed top/bottom handles let multiple backward edges to/from
 * the same node attach at different physical positions, preventing overlap.
 */

export interface StateNodeData {
  label: string;
  isStart: boolean;
  isAccept: boolean;
  isActive: boolean;
  isFaded?: boolean;
  isGlowing?: boolean;
  isSimActive?: boolean;
  stepInfo?: { isAppearing: boolean };
  [key: string]: unknown;
}

const HANDLE_CLASS = '!w-0 !h-0 !opacity-0 !border-none !min-w-0 !min-h-0 !p-0';

const MIN_VISUAL_SIZE = 26; // Minimum visual pixel diameter on screen

const StateNode = memo(({ data }: NodeProps) => {
  const { label, isStart, isAccept, isActive, isFaded, isGlowing, isSimActive, stepInfo } = data as StateNodeData;
  const isAppearing = stepInfo?.isAppearing ?? false;

  // Track zoom level to prevent nodes from getting too tiny
  const zoom = useStore((s) => s.transform[2]);

  // Outer div diameter is 50px for accept, 48px otherwise.
  const baseSize = isAccept ? 50 : 48;
  const currentVisualSize = baseSize * zoom;
  let inverseScale = 1;

  if (currentVisualSize < MIN_VISUAL_SIZE && zoom > 0.05) {
    inverseScale = MIN_VISUAL_SIZE / currentVisualSize;
  }

  return (
    /* Outer wrapper stays UNSCALED so handles remain at original positions
       for correct edge endpoint calculation by ReactFlow */
    <div className="relative flex items-center justify-center" style={{ width: 50, height: 50 }}>

      {/* ── Visual layer: scales up when zoomed out ──────────────── */}
      <div
        className={`absolute inset-0 flex items-center justify-center pointer-events-none transition-all duration-300 ${isFaded ? 'opacity-30 grayscale' : ''}`}
        style={{
          transform: `scale(${inverseScale})`,
          ...(isGlowing ? { filter: 'drop-shadow(0 0 10px rgba(91, 191, 186, 0.6))' } : {}),
          ...(isSimActive ? { filter: 'drop-shadow(0 0 10px rgba(232, 168, 56, 0.6))' } : {}),
        }}
      >
        {/* Start state arrow indicator */}
        {isStart && (
          <svg
            className="absolute -left-6 top-1/2 -translate-y-1/2"
            width="18"
            height="14"
            viewBox="0 0 20 16"
          >
            <polygon
              points="0,8 14,0 14,16"
              fill={isActive ? '#a8d5ff' : '#b5ddb8'}
            />
          </svg>
        )}

        {/* Outer circle (accept state = double ring) */}
        <div
          className={`
            relative flex items-center justify-center
            rounded-full transition-all duration-300 ease-out
            ${isAccept
              ? 'w-[50px] h-[50px] border-[2.5px] border-pastel-pink p-[2px]'
              : 'w-[48px] h-[48px]'
            }
            ${isActive ? 'scale-110 z-20' : ''}
            ${isAppearing ? 'state-appearing' : ''}
          `}
          style={
            isActive
              ? { filter: 'drop-shadow(0 0 12px rgba(168, 213, 255, 0.7))' }
              : isAppearing
                ? { filter: 'drop-shadow(0 0 8px rgba(181, 221, 184, 0.5))' }
                : {}
          }
        >
          {/* Inner circle (the actual state circle) */}
          <div
            className={`
              w-full h-full rounded-full flex items-center justify-center
              font-mono text-xs font-bold select-none
              border-2 transition-all duration-300
              ${isActive
                ? 'border-pastel-blue bg-pastel-blue/20 text-pastel-blue-dark shadow-lg shadow-pastel-glow'
                : isGlowing
                  ? 'state-glowing text-pastel-teal'
                  : isSimActive
                    ? 'state-sim-active text-pastel-amber'
                    : isStart
                      ? 'border-pastel-green bg-pastel-green/10 text-pastel-green'
                      : 'border-pastel-lavender bg-pastel-lavender/5 text-pastel-charcoal'
              }
              ${isAccept && !isActive && !isGlowing && !isSimActive ? 'border-pastel-pink text-pastel-pink' : ''}
            `}
          >
            {label}
          </div>
        </div>
      </div>

      {/* ── Handle layer: stays UNSCALED for correct edge routing ── */}
      {/* Default forward-edge handles (left → right) */}
      <Handle type="target" position={Position.Left} id="left" className={HANDLE_CLASS} style={{ top: '50%' }} />
      <Handle type="source" position={Position.Right} id="right" className={HANDLE_CLASS} style={{ top: '50%' }} />

      {/* Left-side distributed handles (self-loops left) */}
      <Handle type="source" position={Position.Left} id="left-top-source" className={HANDLE_CLASS} style={{ top: '30%' }} />
      <Handle type="target" position={Position.Left} id="left-bottom-target" className={HANDLE_CLASS} style={{ top: '70%' }} />

      {/* Right-side distributed handles (self-loops right) */}
      <Handle type="source" position={Position.Right} id="right-top-source" className={HANDLE_CLASS} style={{ top: '30%' }} />
      <Handle type="target" position={Position.Right} id="right-bottom-target" className={HANDLE_CLASS} style={{ top: '70%' }} />

      {/* Center top handles (self-loops) */}
      <Handle type="target" position={Position.Top} id="top-target" className={HANDLE_CLASS} style={{ left: '50%' }} />
      <Handle type="source" position={Position.Top} id="top-source" className={HANDLE_CLASS} style={{ left: '50%' }} />

      {/* Distributed top handles (backward edges over top) */}
      <Handle type="target" position={Position.Top} id="top-left-target" className={HANDLE_CLASS} style={{ left: '25%' }} />
      <Handle type="source" position={Position.Top} id="top-left-source" className={HANDLE_CLASS} style={{ left: '25%' }} />
      <Handle type="target" position={Position.Top} id="top-right-target" className={HANDLE_CLASS} style={{ left: '75%' }} />
      <Handle type="source" position={Position.Top} id="top-right-source" className={HANDLE_CLASS} style={{ left: '75%' }} />

      {/* Distributed bottom handles (backward edges under bottom) */}
      <Handle type="target" position={Position.Bottom} id="bottom-target" className={HANDLE_CLASS} style={{ left: '50%' }} />
      <Handle type="source" position={Position.Bottom} id="bottom-source" className={HANDLE_CLASS} style={{ left: '50%' }} />
      <Handle type="target" position={Position.Bottom} id="bottom-left-target" className={HANDLE_CLASS} style={{ left: '25%' }} />
      <Handle type="source" position={Position.Bottom} id="bottom-left-source" className={HANDLE_CLASS} style={{ left: '25%' }} />
      <Handle type="target" position={Position.Bottom} id="bottom-right-target" className={HANDLE_CLASS} style={{ left: '75%' }} />
      <Handle type="source" position={Position.Bottom} id="bottom-right-source" className={HANDLE_CLASS} style={{ left: '75%' }} />
    </div>
  );
});

StateNode.displayName = 'StateNode';
export default StateNode;
