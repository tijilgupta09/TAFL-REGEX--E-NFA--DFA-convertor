'use client';

import React, { useEffect } from 'react';

export interface AnimationPanelState {
  step: number;
  totalSteps: number;
  isPlaying: boolean;
  autoPlaySpeed: number; // base milliseconds per step
  speedMultiplier: number; // 0.25, 0.5, 1, 2, 4
}

interface AnimationControllerProps {
  state: AnimationPanelState;
  onChange: (newState: AnimationPanelState) => void;
  panelName?: string;
}

const SPEED_PRESETS = [
  { label: '0.25x', value: 0.25 },
  { label: '0.5x', value: 0.5 },
  { label: '1x', value: 1 },
  { label: '2x', value: 2 },
  { label: '4x', value: 4 },
];

export default function AnimationController({
  state,
  onChange,
  panelName = 'Animation',
}: AnimationControllerProps) {
  // Auto-play effect - calculate actual speed based on multiplier
  useEffect(() => {
    if (!state.isPlaying || state.step >= state.totalSteps) {
      return;
    }

    const actualSpeed = state.autoPlaySpeed / state.speedMultiplier;
    const timer = setInterval(() => {
      onChange({
        ...state,
        step: Math.min(state.step + 1, state.totalSteps),
        isPlaying: state.step + 1 < state.totalSteps,
      });
    }, actualSpeed);

    return () => clearInterval(timer);
  }, [state, onChange]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        onChange({ ...state, isPlaying: !state.isPlaying });
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        onChange({ ...state, step: Math.max(0, state.step - 1), isPlaying: false });
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        onChange({
          ...state,
          step: Math.min(state.totalSteps, state.step + 1),
          isPlaying: false,
        });
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        onChange({ ...state, step: 0, isPlaying: false });
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [state, onChange]);

  return (
    <div className="bg-white/60 backdrop-blur-sm rounded-lg border border-pastel-blue/30 p-4 shadow-md">
      {/* Step Counter */}
      <div className="mb-4 flex items-center justify-between">
        <div className="text-sm font-mono text-pastel-charcoal font-semibold">
          Step <span className="text-pastel-blue text-lg">{state.step}</span> of{' '}
          <span className="text-pastel-blue text-lg">{state.totalSteps}</span>
        </div>
        <div className="text-xs text-pastel-charcoal/50 font-medium">{panelName}</div>
      </div>

      {/* Play/Pause Controls */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => onChange({ ...state, isPlaying: true })}
          disabled={state.totalSteps === 0 || state.isPlaying}
          className="flex-1 px-3 py-2.5 rounded-lg font-bold uppercase tracking-wider transition-all text-sm bg-pastel-green text-white shadow-md hover:bg-pastel-green/90 disabled:opacity-40 disabled:cursor-not-allowed"
          title="Play Animation"
        >
          ▶ Play
        </button>

        <button
          onClick={() => onChange({ ...state, isPlaying: false })}
          disabled={state.totalSteps === 0 || !state.isPlaying}
          className="flex-1 px-3 py-2.5 rounded-lg font-bold uppercase tracking-wider transition-all text-sm bg-pastel-pink text-white shadow-md hover:bg-pastel-pink/90 disabled:opacity-40 disabled:cursor-not-allowed"
          title="Pause Animation"
        >
          ⏸ Pause
        </button>

        <button
          onClick={() => onChange({ ...state, step: Math.max(0, state.step - 1), isPlaying: false })}
          disabled={state.totalSteps === 0}
          className="px-3 py-2.5 bg-pastel-lavender/60 text-pastel-charcoal rounded-lg hover:bg-pastel-lavender font-bold transition-all text-sm disabled:opacity-40 disabled:cursor-not-allowed"
          title="Step Backward"
        >
          ◀
        </button>

        <button
          onClick={() =>
            onChange({
              ...state,
              step: Math.min(state.totalSteps, state.step + 1),
              isPlaying: false,
            })
          }
          disabled={state.totalSteps === 0}
          className="px-3 py-2.5 bg-pastel-lavender/60 text-pastel-charcoal rounded-lg hover:bg-pastel-lavender font-bold transition-all text-sm disabled:opacity-40 disabled:cursor-not-allowed"
          title="Step Forward"
        >
          ▶
        </button>

        <button
          onClick={() => onChange({ ...state, step: 0, isPlaying: false })}
          disabled={state.totalSteps === 0}
          className="px-4 py-2.5 bg-pastel-blue/60 text-white rounded-lg hover:bg-pastel-blue font-bold transition-all text-sm disabled:opacity-40 disabled:cursor-not-allowed"
          title="Reset"
        >
          ⤴ Reset
        </button>
      </div>

      {/* Speed Controls */}
      <div className="mb-3 space-y-2">
        <label className="text-xs font-bold text-pastel-charcoal block">Speed</label>
        {/* Continuous Slider */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-pastel-charcoal/50 font-mono w-4">S</span>
          <input
            type="range"
            min={200}
            max={4000}
            step={100}
            value={state.autoPlaySpeed / state.speedMultiplier}
            onChange={(e) => {
              const ms = parseInt(e.target.value, 10);
              onChange({ ...state, autoPlaySpeed: ms, speedMultiplier: 1 });
            }}
            disabled={state.totalSteps === 0}
            className="speed-slider flex-1"
          />
          <span className="text-xs text-pastel-charcoal/50 font-mono w-4">F</span>
          <span className="text-xs font-mono text-pastel-charcoal/60 min-w-[4rem] text-right">
            {Math.round(state.autoPlaySpeed / state.speedMultiplier)}ms
          </span>
        </div>
        {/* Quick Presets */}
        <div className="grid grid-cols-5 gap-2">
          {SPEED_PRESETS.map((preset) => (
            <button
              key={preset.label}
              onClick={() => onChange({ ...state, speedMultiplier: preset.value })}
              disabled={state.totalSteps === 0}
              className={`py-2 px-2 rounded-lg font-bold text-xs transition-all border ${
                state.speedMultiplier === preset.value
                  ? 'bg-pastel-blue-dark text-white shadow-md border-pastel-blue-dark'
                  : 'bg-pastel-lavender/40 text-pastel-charcoal hover:bg-pastel-lavender/60 border-pastel-lavender/20'
              } disabled:opacity-40 disabled:cursor-not-allowed disabled:bg-pastel-lavender/20 disabled:text-pastel-charcoal/40`}
              title={`Speed: ${preset.label}`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Keyboard Shortcuts Hint */}
      <div className="text-xs text-pastel-charcoal/60 border-t border-pastel-blue/20 pt-3">
        <div className="font-mono">
          <span className="font-bold">←→</span> Step · <span className="font-bold">R</span> Reset
        </div>
      </div>

      {/* Empty State Message */}
      {state.totalSteps === 0 && (
        <div className="mt-2 p-2 bg-pastel-yellow/20 rounded text-xs text-pastel-charcoal/70 text-center">
          Enter a regex to enable animation
        </div>
      )}
    </div>
  );
}
