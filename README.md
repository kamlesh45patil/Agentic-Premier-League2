# ServiceNow AI Business Rules Automation Platform ⬡

An interactive, high-fidelity developer workspace powered by simulated AI to auto-generate, explain, and troubleshoot ServiceNow server-side Business Rules using plain English requirements.

## 🚀 Key Features

* **Natural Language to Script (Generate Mode):** Synthesizes production-ready, security-hardened ServiceNow JavaScript using the GlideRecord and GlideSystem APIs.
* **Line-by-Line Annotator (Explain Mode):** Paste legacy scripts to receive visual annotations highlighting API query weights, database locks, and risk assessments.
* **Git-Style Diff Debugger (Debug Mode):** Isolate recursion traps or cursor iteration gaps (such as dangerous synchronous `current.update()` statements) and view a side-by-side colorized before/after diff.
* **Compliance Logs & Telemetry (Admin/History):** Immutable storage of developer actions, sliding-window rate limiters, token charts, and JSON/CSV raw data logs.
* **Self-Checking Harness:** An embedded DOM testing environment that validates parsing logic, database state hooks, and warning rules in real time.

---

## 🛠️ Stack & Architecture

* **Frontend Layout:** Semantic HTML5 utilizing sidebar grids and flexible workspace panel adapters.
* **Design Styling:** Tailored HSL dark-slate palette with glassmorphism overlays and CSS keyframe loading skeletons.
* **Application Controller:** Pure JavaScript (`app.js`) coordinating view state routing, local template parsing, code syntax formatting, and browser `localStorage` state persistence.

---

## 💻 Running the Platform

Open `index.html` directly in your browser or serve it locally using Node:

```bash
npx http-server -p 8080
```
Then visit: `http://localhost:8080`
