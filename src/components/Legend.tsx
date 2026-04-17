'use client';

import React from 'react';

/**
 * Visual legend explaining the automaton graph notation.
 * Pastel theme with state types and transition styles.
 */
export default function Legend() {
  return (
    <div className="bg-white/60 backdrop-blur-sm rounded-xl border border-pastel-blue/30 p-5 shadow-lg">
      <h3 className="text-sm font-bold text-pastel-charcoal uppercase tracking-widest mb-4">
        Graph Legend
      </h3>
      <div className="grid grid-cols-2 gap-4 text-sm text-pastel-charcoal">
        {/* Start State */}
        <div className="flex items-center gap-3">
          <div className="relative w-8 h-8 rounded-full border-2 border-pastel-green bg-pastel-green/10 flex items-center justify-center">
            <svg className="absolute -left-4 top-1/2 -translate-y-1/2" width="12" height="10" viewBox="0 0 12 10">
              <polygon points="0,5 8,0 8,10" fill="#b5ddb8" />
            </svg>
            <span className="text-[9px] font-mono font-bold text-pastel-green">q₀</span>
          </div>
          <span className="font-medium">Start State</span>
        </div>

        {/* Accept State */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full border-[2.5px] border-pastel-pink bg-pastel-pink/10 flex items-center justify-center">
            <div className="w-4 h-4 rounded-full border-2 border-pastel-pink"></div>
          </div>
          <span className="font-medium">Accept State</span>
        </div>

        {/* ε-Transition */}
        <div className="flex items-center gap-3">
          <svg width="44" height="16" viewBox="0 0 44 16">
            <line x1="2" y1="8" x2="34" y2="8" stroke="#d4c5f9" strokeWidth="2" strokeDasharray="5 3" />
            <polygon points="34,4 42,8 34,12" fill="#d4c5f9" />
          </svg>
          <span className="text-pastel-lavender font-medium">ε-Transition</span>
        </div>

        {/* Input Transition */}
        <div className="flex items-center gap-3">
          <svg width="44" height="16" viewBox="0 0 44 16">
            <line x1="2" y1="8" x2="34" y2="8" stroke="#b5ddb8" strokeWidth="2" />
            <polygon points="34,4 42,8 34,12" fill="#b5ddb8" />
          </svg>
          <span className="text-pastel-green font-medium">Input Transition</span>
        </div>

        {/* State Types Summary */}
        <div className="col-span-2 border-t border-pastel-blue/20 pt-3 mt-2">
          <div className="text-xs space-y-1.5 text-pastel-charcoal/80">
            <div className="flex items-center gap-2">
              <span className="inline-block w-4 h-4 rounded-full border border-pastel-blue bg-pastel-blue/10"></span>
              <span>Normal State</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-block w-4 h-4 rounded-full border-2 border-pastel-green bg-pastel-green/10"></span>
              <span>Start State</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-block w-4 h-4 rounded-full border-2 border-pastel-pink bg-pastel-pink/10"></span>
              <span>Accept/Final State</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
