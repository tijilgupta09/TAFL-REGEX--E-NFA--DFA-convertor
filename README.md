# Regex to DFA Pipeline Visualizer 🚀  
*A comprehensive Theory of Computation (TAFL) pipeline built for modern classrooms.*

This project is an interactive, step-by-step visualizer that takes any Regular Expression and transforms it through the entire automata pipeline: **Regex → ε-NFA → DFA → Regex (Arden's Theorem)**. 

Designed natively for a seamless classroom teaching experience, this visualizer tracks computational state conversions mathematically and presents them via perfectly synced graphical animations.

## 🌟 Key Features

* **Complete Automata Pipeline**: 
  * Parses standard regular expressions (supporting union `+`, concatenation, and Kleene star `*`).
  * Converts Regex to an **ε-NFA** using Thompson's Construction Algorithm.
  * Converts the ε-NFA to a formal **DFA** using the Subset Construction algorithm.
  * Solves the state equations using **Arden's Theorem** to strictly prove equivalence back to a Regex.
* **Granular Step-by-Step Animations**: Features timeline sliders allowing educators to pause on any individual algorithmic step, with real-time traceability that glows overlapping computational sets between graphs (e.g. visualizing exactly which NFA nodes compose a DFA node).
* **Transition Tables & Formal Definitions**: Mathematically rigorous and strictly typed 5-tuple mappings *(Q, Σ, δ, q₀, F)* render dynamically alongside the graph.
* **Exportable Graphics**: Easily snapshot any construction stage to high-resolution PNG or SVG for presentation slides or assignments.
* **Live Node Simulation**: Type test strings dynamically into the DFA to watch the state transitions highlight across the UI.

## 🛠 Tech Stack

- **Framework**: Next.js (React 18)
- **Styling**: Tailwind CSS (Custom pastel theme engine)
- **Graph Layouts**: `@xyflow/react` powered by `elkjs` for complex directed-graph routing algorithms.
- **Languages**: TypeScript (Strict mathematical typing for state mapping arrays)

## ⚡ Getting Started Locally

First, clone the repository and install the dependencies:

```bash
npm install
```

Then, run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the visualizer engine running.

## 🎓 Academic Context
This application was developed from the ground up as an interactive educational aid for the Theory of Automata and Formal Languages (TAFL) curriculum. 

* **Developer:** Tijil Gupta
