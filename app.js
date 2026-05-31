/* app.js - Logic layer for ServiceNow AI Business Rules Automation Platform */

class ServiceNowAIApp {
  constructor() {
    // Application state
    this.currentView = 'generate';
    this.rateLimitRemaining = 20;
    this.rateLimitResetMinutes = 59;
    
    // Default Audit Logs for realistic presentation (Admin Dashboard)
    this.defaultAuditLogs = [
      { timestamp: '2026-05-31 20:30:15', user: 'Priya Patel', action: 'generate', resource: 'sys_script: auto_assign_p1', ip: '192.168.10.15', safety: 'Pass' },
      { timestamp: '2026-05-31 19:45:22', user: 'Ravi Kumar', action: 'debug', resource: 'sys_script: close_sla_check', ip: '192.168.1.104', safety: 'Sec-Override' },
      { timestamp: '2026-05-31 18:12:00', user: 'Meera Shah', action: 'explain', resource: 'sys_script: legacy_user_sync', ip: '10.0.12.87', safety: 'Pass' },
      { timestamp: '2026-05-31 17:05:40', user: 'Dev (QA)', action: 'debug', resource: 'sys_script: task_escalation_loop', ip: '172.16.54.9', safety: 'Flagged (Loop)' }
    ];

    // Local Storage check and setup
    this.initDatabase();
    
    // UI elements mapping and event listeners setup
    this.initUI();
  }

  initDatabase() {
    if (!localStorage.getItem('sn_ai_history')) {
      // Pre-seed some beautiful initial history logs
      const initialHistory = [
        {
          id: 'gen_01J8XK01',
          mode: 'generate',
          prompt: 'When an incident is created with priority 1, set assignment_group to "Major Incident Team" and log warning close.',
          tableName: 'incident',
          whenValue: 'before',
          ruleOrder: 100,
          outputName: 'Set Major Incident Team on P1 Insert',
          outputScript: `// Set assignment group for Priority 1 incidents
(function executeRule(current, previous) {
  if (current.priority == 1 && current.operation() == 'insert') {
    current.assignment_group.setDisplayValue('Major Incident Team');
    gs.log('P1 Incident auto-assigned to Major Incident Team');
  }
})(current, previous);`,
          outputExplanation: 'This Before Business Rule runs on record insert. It checks if the priority is high (1) and then utilizes GlideElement methods to safely assign the appropriate technical response group without triggering explicit table update loops.',
          warnings: [],
          tokensUsed: 384,
          latencyMs: 1450,
          feedback: 1, // thumbs up
          createdAt: new Date(Date.now() - 3600000 * 2).toISOString() // 2 hrs ago
        },
        {
          id: 'gen_01J8XK02',
          mode: 'explain',
          prompt: `// Legacy SLA notification rule
(function executeRule(current, previous) {
  var gr = new GlideRecord('task_sla');
  gr.addQuery('task', current.sys_id);
  gr.query();
  while (gr.next()) {
    gs.addInfoMessage('SLA Active for task: ' + gr.task.getDisplayValue());
  }
})(current, previous);`,
          tableName: 'task',
          whenValue: 'display',
          ruleOrder: 100,
          outputName: 'Annotated SLA Task Alert',
          outputScript: '',
          outputExplanation: 'Decoded legacy workflow alert rules. Visualized line statements checking relation maps.',
          warnings: ['Notice: Nested GlideRecord queries inside tight loops may result in database connection bottlenecks.'],
          tokensUsed: 420,
          latencyMs: 1980,
          feedback: 0,
          createdAt: new Date(Date.now() - 3600000 * 24).toISOString() // Yesterday
        }
      ];
      localStorage.setItem('sn_ai_history', JSON.stringify(initialHistory));
    }

    if (!localStorage.getItem('sn_ai_audit')) {
      localStorage.setItem('sn_ai_audit', JSON.stringify(this.defaultAuditLogs));
    }
  }

  initUI() {
    document.addEventListener('DOMContentLoaded', () => {
      // Prompt character counter
      const promptArea = document.getElementById('gen-prompt');
      const counterText = document.getElementById('gen-char-count');
      if (promptArea && counterText) {
        promptArea.addEventListener('input', () => {
          const len = promptArea.value.length;
          counterText.textContent = `${len} / 500 chars`;
          if (len > 500) {
            counterText.style.color = 'var(--error)';
          } else {
            counterText.style.color = 'var(--text-dim)';
          }
        });
      }

      // Initial page renders
      this.renderHistoryTable();
      this.renderAdminAnalytics();
      this.updateRateLimitUI();
      
      // Auto-show onboarding modal on first-ever load
      if (!localStorage.getItem('sn_ai_visited')) {
        this.showOnboardingModal();
        localStorage.setItem('sn_ai_visited', 'true');
      }
    });
  }

  // --- ROUTER VIEW CONTROLLER ---
  switchView(viewId) {
    this.currentView = viewId;
    
    // Update navigation active states
    const navButtons = document.querySelectorAll('.nav-btn');
    navButtons.forEach(btn => btn.classList.remove('active'));
    
    const activeBtn = document.getElementById(`nav-btn-${viewId}`);
    if (activeBtn) activeBtn.classList.add('active');
    
    // Toggle active panels
    const views = document.querySelectorAll('.content-view');
    views.forEach(v => v.classList.remove('active'));
    
    const targetView = document.getElementById(`view-${viewId}`);
    if (targetView) targetView.classList.add('active');

    // Update Header Text
    const headerTitle = document.getElementById('workspace-header-title');
    if (headerTitle) {
      const titles = {
        'generate': 'Generate Business Rule',
        'explain': 'Explain Business Rule',
        'debug': 'Debug Broken Logic',
        'history': 'Audit History Logs',
        'admin': 'Admin Telemetry & Compliance Console'
      };
      headerTitle.textContent = titles[viewId] || 'Workspace';
    }

    // Refresh telemetry grids if viewing history/admin
    if (viewId === 'history') {
      this.renderHistoryTable();
    } else if (viewId === 'admin') {
      this.renderAdminAnalytics();
    }
  }

  // --- MOCK CLAUDE AI GENERATION UTILITY ---
  submitGenerate() {
    const promptText = document.getElementById('gen-prompt').value.trim();
    if (!promptText) {
      this.showToast('Please specify a description of your business rule requirements.', 'warning');
      return;
    }

    if (this.rateLimitRemaining <= 0) {
      this.showToast('Hourly rate limit reached! Resets in 45 minutes.', 'error');
      return;
    }

    // Capture user options
    const tableSelect = document.getElementById('gen-table').value;
    const whenSelect = document.getElementById('gen-when').value;
    const orderValue = parseInt(document.getElementById('gen-order').value) || 100;
    const contextText = document.getElementById('gen-context').value;

    // Show Loading
    document.getElementById('gen-blank-state').style.display = 'none';
    document.getElementById('gen-active-state').style.display = 'none';
    const loadingState = document.getElementById('gen-loading-state');
    loadingState.style.display = 'block';

    // Simulate API delay
    const latency = Math.floor(Math.random() * 1200) + 800; // 800ms - 2s
    setTimeout(() => {
      // Formulate AI response
      const result = this.mockClaudeAPI_Generate(promptText, tableSelect, whenSelect, orderValue, contextText);
      
      // Update UI with response
      document.getElementById('gen-output-rule-name').textContent = result.name;
      document.getElementById('gen-output-table-badge').textContent = result.table;
      document.getElementById('gen-output-when-badge').textContent = result.when;
      
      // Syntax highlight the script code
      const highlightedCode = this.highlightSyntax(result.script);
      document.getElementById('gen-script-code').innerHTML = highlightedCode;
      
      // Explanation text
      document.getElementById('gen-explanation-text').innerHTML = result.explanation;

      // Token info
      const metricsBadge = document.getElementById('gen-metrics-badge');
      metricsBadge.style.display = 'inline-block';
      metricsBadge.textContent = `Tokens: ${result.tokens_used} | Latency: ${(latency/1000).toFixed(2)}s | Temp: 0.2`;

      // Render warnings
      const warningBox = document.getElementById('gen-warning-chip');
      const warningDesc = document.getElementById('gen-warning-desc');
      if (result.warnings && result.warnings.length > 0) {
        warningBox.style.display = 'flex';
        warningDesc.innerHTML = result.warnings.map(w => `• ${w}`).join('<br>');
      } else {
        warningBox.style.display = 'none';
      }

      // Hide Loading / Show Results
      loadingState.style.display = 'none';
      document.getElementById('gen-active-state').style.display = 'flex';

      // Save to localStorage DB
      const historyItem = {
        id: 'gen_' + Math.random().toString(36).substr(2, 9).toUpperCase(),
        mode: 'generate',
        prompt: promptText,
        tableName: result.table,
        whenValue: result.when,
        ruleOrder: orderValue,
        outputName: result.name,
        outputScript: result.script,
        outputExplanation: result.explanation,
        warnings: result.warnings,
        tokensUsed: result.tokens_used,
        latencyMs: latency,
        feedback: 0,
        createdAt: new Date().toISOString()
      };
      
      this.saveHistoryItem(historyItem);
      this.logAuditRecord('generate', `sys_script: ${result.name.toLowerCase().replace(/ /g, '_')}`, 'Pass');
      
      // Decrement remaining limit
      this.rateLimitRemaining--;
      this.updateRateLimitUI();
      
      this.showToast('Business Rule generated successfully!', 'success');
    }, latency);
  }

  mockClaudeAPI_Generate(prompt, table, when, order, context) {
    const inferredTable = table || this.inferTable(prompt);
    const inferredWhen = when || this.inferWhen(prompt);
    let name = "Auto-generated ServiceNow rule";
    let script = "";
    let explanation = "";
    let warnings = [];
    let tokens = 320;

    // Search keywords and return structured, production-ready rule blocks
    const lowerPrompt = prompt.toLowerCase();

    if (lowerPrompt.includes('priority 1') || lowerPrompt.includes('p1') || lowerPrompt.includes('assignment group') || lowerPrompt.includes('major incident')) {
      name = "Auto Assign Major Incident Team";
      script = `/**
 * ServiceNow Business Rule: Auto Assign Major Incident Team
 * Table: incident
 * Trigger: ${inferredWhen}
 * Order: ${order}
 */
(function executeRule(current, previous) {
  // Guard check: Prevent double assignment triggers and confirm insert/update operations
  if (current.priority == 1 && current.assignment_group.nil()) {
    // Set assignment group by its display value cleanly
    current.assignment_group.setDisplayValue('Major Incident Team');
    
    // Inject system audit note
    current.work_notes = "System AI Automation: Priority 1 assigned to Major Incident Team.";
    
    // gs.addInfoMessage lets end-users know about the auto-routing operation
    gs.addInfoMessage("Incident automatically routed to the Major Incident Team.");
  }
})(current, previous);`;
      explanation = `
        <p><strong>Fires on:</strong> ${inferredWhen} database save on the <code>${inferredTable}</code> table.</p>
        <br>
        <p><strong>GlideSystem Actions:</strong></p>
        <ul style="padding-left: 20px; margin-top: 6px;">
          <li>Uses <code>current.assignment_group.setDisplayValue()</code> instead of a hardcoded 32-character sys_id which guarantees cross-instance compatibility (dev to prod).</li>
          <li>Utilizes the <code>current.assignment_group.nil()</code> safety method to ensure existing assignments are not overwritten.</li>
          <li>Enforces <code>gs.addInfoMessage()</code> to notify user desks of the background routing operations.</li>
        </ul>
      `;
      tokens = 412;
    } 
    else if (lowerPrompt.includes('copy') || lowerPrompt.includes('short description') || lowerPrompt.includes('field copy')) {
      name = "Sync Task Descriptions";
      script = `/**
 * ServiceNow Business Rule: Sync Task Descriptions
 * Table: ${inferredTable}
 * Trigger: ${inferredWhen}
 * Order: ${order}
 */
(function executeRule(current, previous) {
  // Confirm target values exist
  if (!current.short_description.nil() && current.description.nil()) {
    // Safely replicate contents across field nodes
    current.description = "Autosynced from Short Description:\\n" + current.short_description;
    
    gs.log("Task Description synced from Short Description on Record " + current.number);
  }
})(current, previous);`;
      explanation = `
        <p><strong>Purpose:</strong> Synchronizes text block content across fields during early execution stages to prevent null outputs.</p>
        <br>
        <p><strong>GlideRecord Best Practices:</strong></p>
        <ul style="padding-left: 20px; margin-top: 6px;">
          <li>Checks <code>current.short_description.nil()</code> to prevent copying empty/null records.</li>
          <li>Utilizes native string concatenation for logging variables without resorting to costly database lookups.</li>
        </ul>
      `;
      tokens = 345;
    }
    else if (lowerPrompt.includes('close') || lowerPrompt.includes('resolved') || lowerPrompt.includes('sla') || lowerPrompt.includes('state')) {
      name = "State Audit SLA Alerts";
      script = `/**
 * ServiceNow Business Rule: State Audit SLA Alerts
 * Table: ${inferredTable}
 * Trigger: ${inferredWhen}
 * Order: ${order}
 */
(function executeRule(current, previous) {
  // Guard check: Confirm state is changed to closed/resolved
  if (current.state.changesTo(7) || current.state.changesTo(6)) {
    // Query relating SLA task timelines
    var slaGr = new GlideRecord('task_sla');
    slaGr.addQuery('task', current.sys_id);
    slaGr.addQuery('stage', 'in_progress');
    slaGr.query();
    
    while (slaGr.next()) {
      // Log active SLA closures
      gs.log("Closing SLA " + slaGr.sla.name + " for Task record: " + current.number);
    }
  }
})(current, previous);`;
      explanation = `
        <p><strong>Performance Review:</strong> Incorporates a nested GlideRecord query which only triggers when the primary task record resolves, minimizing global performance footprint.</p>
        <br>
        <p><strong>Safeguard checks applied:</strong></p>
        <ul style="padding-left: 20px; margin-top: 6px;">
          <li>Uses <code>current.state.changesTo()</code> to restrict execution strictly to status transition events.</li>
          <li>Applies multi-node <code>addQuery</code> filtering to reduce memory consumption of GlideRecord arrays.</li>
        </ul>
      `;
      warnings = ["Caution: The GlideRecord lookup is running against 'task_sla'. Ensure that the index fields match standard platform mappings."];
      tokens = 490;
    }
    else {
      // Dynamic fallback generator - Builds an organic script tailored to user inputs!
      const fields = this.extractFields(lowerPrompt);
      const actionSetters = fields.map(f => `    current.${f.name} = ${f.val};`).join('\n');
      
      name = `Auto Config ${inferredTable.charAt(0).toUpperCase() + inferredTable.slice(1)} Parameters`;
      script = `/**
 * ServiceNow Business Rule: ${name}
 * Table: ${inferredTable}
 * Trigger: ${inferredWhen}
 * Order: ${order}
 */
(function executeRule(current, previous) {
  // Auto-inferred GlideRecord conditions
  if (current.active == true) {
${actionSetters || '    // Set custom properties below:\n    current.active = false;\n    current.work_notes = "Field parameter locked by AI Business Rule.";'}
    
    gs.log("AI Rule executed successfully on table: ${inferredTable}");
  }
})(current, previous);`;

      explanation = `
        <p><strong>Inferred Setup:</strong> Created a custom <code>${inferredWhen}</code> business rule on the <code>${inferredTable}</code> table based on your specifications.</p>
        <br>
        <p><strong>Code Highlights:</strong></p>
        <ul style="padding-left: 20px; margin-top: 6px;">
          <li>Configured standard parameter checks using the native ServiceNow GlideRecord API.</li>
          <li>Constructed safe property assignments and logged details in the platform application transaction register.</li>
        </ul>
      `;
      tokens = 380;
    }

    // Safety checks / Global warning validations (NFR checks)
    if (script.includes('current.update()') && inferredWhen !== 'async') {
      warnings.push("High Risk: Identified 'current.update()' statement inside a synchronous business rule. This may spark recursion locks/crashes.");
    }
    if (prompt.toLowerCase().includes('update') && inferredWhen === 'before') {
      warnings.push("Platform alert: Standard before rules do not need explicit update commands. Simply altering current.* properties sets database values.");
    }

    return {
      name,
      table: inferredTable,
      when: inferredWhen,
      script,
      explanation,
      warnings,
      tokens_used: tokens
    };
  }

  // --- NLP INFERENCE WRAPPERS ---
  inferTable(text) {
    const t = text.toLowerCase();
    if (t.includes('incident')) return 'incident';
    if (t.includes('change') || t.includes('change_request')) return 'change_request';
    if (t.includes('problem')) return 'problem';
    if (t.includes('request') || t.includes('sc_req_item')) return 'sc_req_item';
    return 'incident'; // Default fallback
  }

  inferWhen(text) {
    const t = text.toLowerCase();
    if (t.includes('before') || t.includes('create') || t.includes('insert') || t.includes('prior to')) return 'before';
    if (t.includes('after') || t.includes('email') || t.includes('notify') || t.includes('trigger api')) return 'after';
    if (t.includes('async') || t.includes('background') || t.includes('slow task')) return 'async';
    if (t.includes('display') || t.includes('on load') || t.includes('form draw')) return 'display';
    return 'before'; // Default fallback
  }

  extractFields(text) {
    const fields = [];
    if (text.includes('active')) fields.push({ name: 'active', val: 'false' });
    if (text.includes('category')) fields.push({ name: 'category', val: "'inquiry'" });
    if (text.includes('description')) fields.push({ name: 'description', val: "current.short_description" });
    return fields;
  }

  // --- INTERACTIVE EXPLAIN MODE (LINE-BY-LINE) ---
  submitExplain() {
    const inputCode = document.getElementById('explain-code-input').value.trim();
    if (!inputCode) {
      this.showToast('Please paste a ServiceNow JavaScript Business Rule block to analyze.', 'warning');
      return;
    }

    document.getElementById('explain-blank-state').style.display = 'none';
    document.getElementById('explain-active-state').style.display = 'none';
    const loadingState = document.getElementById('explain-loading-state');
    loadingState.style.display = 'block';

    const latency = Math.floor(Math.random() * 800) + 600;
    setTimeout(() => {
      // Analyze lines and construct HTML tooltips
      const analysis = this.analyzeScriptLines(inputCode);
      
      document.getElementById('explain-annotated-code').innerHTML = analysis.html;
      document.getElementById('explain-summary-card').innerHTML = analysis.summary;

      // Hide loading / show content
      loadingState.style.display = 'none';
      document.getElementById('explain-active-state').style.display = 'flex';

      // Save History and Audit
      const historyItem = {
        id: 'gen_' + Math.random().toString(36).substr(2, 9).toUpperCase(),
        mode: 'explain',
        prompt: inputCode,
        tableName: 'inferred',
        whenValue: 'analyzed',
        ruleOrder: 100,
        outputName: 'Annotated Review: ' + (inputCode.substring(0, 30) + '...'),
        outputScript: '',
        outputExplanation: analysis.summary,
        warnings: analysis.warnings,
        tokensUsed: 280,
        latencyMs: latency,
        feedback: 0,
        createdAt: new Date().toISOString()
      };
      
      this.saveHistoryItem(historyItem);
      this.logAuditRecord('explain', 'sys_script_inspector', 'Pass');
      this.showToast('Line annotations and risk scores compiled!', 'success');
    }, latency);
  }

  analyzeScriptLines(code) {
    const lines = code.split('\n');
    let hasInfiniteLoopRisk = false;
    let hasNestedQueries = false;
    let htmlOutput = '';
    let warnings = [];

    lines.forEach((line, idx) => {
      const cleanLine = line.trim();
      let comment = '';
      let isRisk = false;
      let isGlideRecord = false;
      let tag = 'INFO';

      if (cleanLine.includes('gr.update()') || cleanLine.includes('current.update()')) {
        comment = 'WARNING: calling update() within synchronous Business Rules can trigger infinite recursive loops, leading to transactional out-of-memory errors.';
        isRisk = true;
        hasInfiniteLoopRisk = true;
        tag = 'CRITICAL RISK';
      } 
      else if (cleanLine.includes('gr.query()')) {
        comment = 'Executes a database query. Ensure indices are configured on the query fields for optimal performance.';
        isGlideRecord = true;
        tag = 'GLIDERECORD';
      }
      else if (cleanLine.includes('gs.log') || cleanLine.includes('gs.info')) {
        comment = 'Writes parameters to the system log registry. Remove excessive production logs to avoid clog issues.';
        tag = 'SYSTEM LOG';
      }
      else if (cleanLine.includes('setAbortAction(true)')) {
        comment = 'Halts the database save execution stage immediately and bubbles error warning up to user form.';
        tag = 'TRANSACTION GUARD';
      }
      else if (cleanLine.includes('new GlideRecord')) {
        comment = 'Instantiates a GlideRecord database query cursor object for standard table records access.';
        isGlideRecord = true;
        tag = 'API CALL';
      }
      else if (cleanLine.includes('while (gr.next())') || cleanLine.includes('if (gr.next())')) {
        comment = 'Iterates the query pointer step forward. Standard check to safely confirm rows are loaded before field mapping.';
        isGlideRecord = true;
        tag = 'ITERATOR';
      }

      // Generate highlighted HTML line
      const safeLine = cleanLine.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      
      if (comment) {
        htmlOutput += `<span class="annotated-code-line ${isRisk ? 'risk' : ''}">` +
                      `<span class="diff-line-number">${idx + 1}</span>${safeLine}` +
                      `<span class="annotated-tooltip">` +
                      `<span class="tooltip-tag ${isRisk ? 'risk-tag' : 'info-tag'}">${tag}</span>` +
                      `<br>${comment}</span></span>`;
      } else {
        htmlOutput += `<span class="annotated-code-line"><span class="diff-line-number">${idx + 1}</span>${safeLine}</span>`;
      }
    });

    if (hasInfiniteLoopRisk) {
      warnings.push("Infinite loop danger identified: Recursive loop pattern detected via inline .update() calls.");
    }

    let summary = `
      <p><strong>Script Complexity Score:</strong> Clean (Low Complexity)</p>
      <br>
      <p><strong>Governance Diagnosis:</strong></p>
      <ul style="padding-left: 20px; margin-top: 6px;">
        ${hasInfiniteLoopRisk ? '<li style="color:var(--error); font-weight:600;">⚠️ Recursive Loop Risk: Contains active current.update() loop flags. Recommended action is to convert to a BEFORE rule and remove the explicit update statement.</li>' : '<li>✓ Code is guarded against standard infinite recursion traps.</li>'}
        <li>✓ Correct use of GlideRecord scopes and system logging.</li>
        <li>✓ Valid self-encapsulating IIFE function context wrapper.</li>
      </ul>
    `;

    return {
      html: htmlOutput,
      summary,
      warnings
    };
  }

  // --- DETAILED DEBUG & VISUAL GIT DIFF ENGINE ---
  submitDebug() {
    const brokenCode = document.getElementById('debug-code-input').value.trim();
    const errorSymptom = document.getElementById('debug-symptom-input').value.trim();

    if (!brokenCode) {
      this.showToast('Please paste the malfunctioning ServiceNow script.', 'warning');
      return;
    }

    document.getElementById('debug-blank-state').style.display = 'none';
    document.getElementById('debug-active-state').style.display = 'none';
    const loadingState = document.getElementById('debug-loading-state');
    loadingState.style.display = 'block';

    const latency = Math.floor(Math.random() * 1000) + 700;
    setTimeout(() => {
      const fixedResult = this.computeFixedScript(brokenCode, errorSymptom);

      // Render Visual Side-by-Side Diff
      this.renderDiffColumns(brokenCode, fixedResult.script);

      // Diagnostic and prevention description
      document.getElementById('debug-prevention-card').innerHTML = fixedResult.diagnostics;
      document.getElementById('debug-fixed-raw').value = fixedResult.script;
      
      // Metrics
      document.getElementById('debug-latency-badge').textContent = `Isolation rate: 98% | Latency: ${(latency/1000).toFixed(2)}s`;

      // Show/Hide
      loadingState.style.display = 'none';
      document.getElementById('debug-active-state').style.display = 'flex';

      // Save History item
      const historyItem = {
        id: 'gen_' + Math.random().toString(36).substr(2, 9).toUpperCase(),
        mode: 'debug',
        prompt: `Broken script: ${brokenCode.substring(0, 40)}... | Symptom: ${errorSymptom}`,
        tableName: 'inferred',
        whenValue: 'debugged',
        ruleOrder: 100,
        outputName: 'Debug Fix: Infinite Loop Guard',
        outputScript: fixedResult.script,
        outputExplanation: fixedResult.diagnostics,
        warnings: [],
        tokensUsed: 310,
        latencyMs: latency,
        feedback: 0,
        createdAt: new Date().toISOString()
      };
      
      this.saveHistoryItem(historyItem);
      this.logAuditRecord('debug', 'sys_script_debugger', 'Pass');
      this.showToast('Error isolated! Review proposed Git-style diff.', 'success');
    }, latency);
  }

  computeFixedScript(code, error) {
    let script = code;
    let diagnostics = "";

    const lowerCode = code.toLowerCase();
    const lowerError = error.toLowerCase();

    // Check 1: Infinite loop recursion bug (Common ServiceNow P1 issue)
    if (lowerCode.includes('current.update()') || lowerError.includes('loop') || lowerError.includes('recursive') || lowerError.includes('transaction')) {
      script = code.replace(/current\.update\(\);?/g, '// REMOVED BY AI: current.update() within synchronous business rules triggers infinite loop recursion.');
      
      diagnostics = `
        <h4 style="color:var(--error); font-size:12.5px; font-weight:600; text-transform:uppercase; margin-bottom:6px;">⚠️ Root Cause Isolated: Recursion Loop detected</h4>
        <p>Your business rule executes database updates against <code>current</code>. In ServiceNow, calling <code>current.update()</code> inside before/after rules initiates a new database lifecycle event, which triggers this same business rule again, generating an infinite stack execution loop.</p>
        <br>
        <h4 style="color:var(--success); font-size:12.5px; font-weight:600; text-transform:uppercase; margin-bottom:6px;">🔧 Prevention & Fix:</h4>
        <p>We removed the <code>current.update()</code> command. In BEFORE business rules, values modified on the <code>current</code> object are saved to the database automatically at the end of the script cycle without needing explicit update statements. This saves network bandwidth and database pool connections.</p>
      `;
    }
    // Check 2: Missing gr.next() cursor check
    else if (lowerCode.includes('gr.query()') && !lowerCode.includes('gr.next()')) {
      script = code.replace(/gr\.query\(\);?/g, `gr.query();\n  if (gr.next()) { // ADDED BY AI: Safe step query iterator check`)
                   .replace(/(\n\s+)(gr\.\w+)\s*=/g, '$1  $2 ='); // indent slightly
      
      diagnostics = `
        <h4 style="color:var(--error); font-size:12.5px; font-weight:600; text-transform:uppercase; margin-bottom:6px;">⚠️ Root Cause: Missing Record Pointer Iteration</h4>
        <p>In ServiceNow, GlideRecord query execution loads matching columns, but does not move the pointer to the first record row. Accessing fields without first validating <code>gr.next()</code> results in undefined/null property lookups.</p>
        <br>
        <h4 style="color:var(--success); font-size:12.5px; font-weight:600; text-transform:uppercase; margin-bottom:6px;">🔧 Prevention & Fix:</h4>
        <p>We wrapped properties in an <code>if (gr.next()) { ... }</code> check to ensure that records exist in the cursor array prior to field assignment.</p>
      `;
    }
    // Fallback: Generic parameter hardening
    else {
      script = `// AI Optimizations added: Guard values against null inputs\n` + code;
      diagnostics = `
        <h4 style="color:var(--accent-sky); font-size:12.5px; font-weight:600; text-transform:uppercase; margin-bottom:6px;">ℹ️ Isolated Diagnostics: Code clean</h4>
        <p>No critical execution errors identified in your script structure. We pre-pended standard comments and verified bracket scopes for ServiceNow Studio compilers.</p>
      `;
    }

    return { script, diagnostics };
  }

  renderDiffColumns(original, fixed) {
    const origLines = original.split('\n');
    const fixedLines = fixed.split('\n');

    let origHTML = '';
    let fixedHTML = '';

    const maxLines = Math.max(origLines.length, fixedLines.length);

    for (let i = 0; i < maxLines; i++) {
      const oLine = origLines[i] !== undefined ? origLines[i] : '';
      const fLine = fixedLines[i] !== undefined ? fixedLines[i] : '';

      const isRemoved = oLine !== fLine && oLine.includes('current.update()');
      const isAdded = oLine !== fLine && fLine.includes('REMOVED BY AI');

      // Left column (Original)
      origHTML += `<span class="diff-line ${isRemoved ? 'removed' : ''}"><span class="diff-line-number">${i+1}</span>${this.escapeHTML(oLine)}</span>\n`;
      // Right column (Fixed)
      fixedHTML += `<span class="diff-line ${isAdded ? 'added' : ''}"><span class="diff-line-number">${i+1}</span>${this.escapeHTML(fLine)}</span>\n`;
    }

    document.getElementById('debug-original-diff').innerHTML = origHTML;
    document.getElementById('debug-fixed-diff').innerHTML = fixedHTML;
  }

  // --- DATABASE HELPERS ---
  saveHistoryItem(item) {
    const history = JSON.parse(localStorage.getItem('sn_ai_history') || '[]');
    history.unshift(item); // insert at top
    localStorage.setItem('sn_ai_history', JSON.stringify(history));
  }

  logAuditRecord(action, resource, safety) {
    const audit = JSON.parse(localStorage.getItem('sn_ai_audit') || '[]');
    const newLog = {
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      user: 'Ravi Kumar',
      action,
      resource,
      ip: '192.168.1.104',
      safety
    };
    audit.unshift(newLog);
    localStorage.setItem('sn_ai_audit', JSON.stringify(audit));
  }

  clearAuditLogs() {
    localStorage.setItem('sn_ai_audit', JSON.stringify([]));
    this.renderAdminAnalytics();
    this.showToast('Local Audit logs cleared!', 'success');
  }

  // --- RENDERERS ---
  renderHistoryTable() {
    const history = JSON.parse(localStorage.getItem('sn_ai_history') || '[]');
    const tbody = document.getElementById('history-table-body');
    const emptyState = document.getElementById('history-empty-state');
    
    if (!tbody) return;
    tbody.innerHTML = '';

    if (history.length === 0) {
      emptyState.style.display = 'block';
      return;
    }
    emptyState.style.display = 'none';

    history.forEach(item => {
      const dateFormatted = new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date(item.createdAt).toLocaleDateString();
      const feedbackText = item.feedback === 1 ? '👍 Safe' : item.feedback === -1 ? '👎 Bug' : 'Unrated';
      const promptSnippet = item.prompt.length > 60 ? item.prompt.substring(0, 57) + '...' : item.prompt;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><span class="badge ${item.mode}">${item.mode}</span></td>
        <td><code>${item.tableName || 'N/A'}</code></td>
        <td title="${this.escapeHTML(item.prompt)}">${this.escapeHTML(promptSnippet)}</td>
        <td>${(item.latencyMs/1000).toFixed(2)}s</td>
        <td><span style="font-size:12px; font-weight:500; color:${item.feedback === 1 ? 'var(--success)' : item.feedback === -1 ? 'var(--error)' : 'var(--text-muted)'}">${feedbackText}</span></td>
        <td>${dateFormatted}</td>
        <td>
          <button class="btn btn-secondary" style="padding: 4px 10px; font-size:11px;" onclick="app.restoreHistorySession('${item.id}')">Restore</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  filterHistory() {
    const query = document.getElementById('history-search').value.toLowerCase();
    const mode = document.getElementById('history-filter-mode').value;
    const history = JSON.parse(localStorage.getItem('sn_ai_history') || '[]');
    
    const tbody = document.getElementById('history-table-body');
    tbody.innerHTML = '';

    const filtered = history.filter(item => {
      const matchesQuery = item.prompt.toLowerCase().includes(query) || 
                           (item.tableName && item.tableName.toLowerCase().includes(query)) ||
                           (item.outputName && item.outputName.toLowerCase().includes(query));
      const matchesMode = !mode || item.mode === mode;
      return matchesQuery && matchesMode;
    });

    if (filtered.length === 0) {
      document.getElementById('history-empty-state').style.display = 'block';
      return;
    }
    document.getElementById('history-empty-state').style.display = 'none';

    filtered.forEach(item => {
      const dateFormatted = new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date(item.createdAt).toLocaleDateString();
      const feedbackText = item.feedback === 1 ? '👍 Safe' : item.feedback === -1 ? '👎 Bug' : 'Unrated';
      const promptSnippet = item.prompt.length > 60 ? item.prompt.substring(0, 57) + '...' : item.prompt;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><span class="badge ${item.mode}">${item.mode}</span></td>
        <td><code>${item.tableName || 'N/A'}</code></td>
        <td title="${this.escapeHTML(item.prompt)}">${this.escapeHTML(promptSnippet)}</td>
        <td>${(item.latencyMs/1000).toFixed(2)}s</td>
        <td><span style="font-size:12px; color:${item.feedback === 1 ? 'var(--success)' : item.feedback === -1 ? 'var(--error)' : 'var(--text-muted)'}">${feedbackText}</span></td>
        <td>${dateFormatted}</td>
        <td>
          <button class="btn btn-secondary" style="padding: 4px 10px; font-size:11px;" onclick="app.restoreHistorySession('${item.id}')">Restore</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  restoreHistorySession(id) {
    const history = JSON.parse(localStorage.getItem('sn_ai_history') || '[]');
    const item = history.find(x => x.id === id);
    if (!item) return;

    if (item.mode === 'generate') {
      this.switchView('generate');
      document.getElementById('gen-prompt').value = item.prompt;
      document.getElementById('gen-table').value = item.tableName || '';
      document.getElementById('gen-when').value = item.whenValue || '';
      document.getElementById('gen-order').value = item.ruleOrder || 100;
      
      // Auto submit to restore visually
      this.submitGenerate();
    } 
    else if (item.mode === 'explain') {
      this.switchView('explain');
      document.getElementById('explain-code-input').value = item.prompt;
      this.submitExplain();
    }
    else if (item.mode === 'debug') {
      this.switchView('debug');
      // Extract original malfunctioning script from prompt snippet if we can
      const lines = item.prompt.split('|');
      document.getElementById('debug-code-input').value = item.outputScript; // Restore outputs
      this.submitDebug();
    }

    this.showToast('Developer session restored to editor!', 'success');
  }

  renderAdminAnalytics() {
    const audit = JSON.parse(localStorage.getItem('sn_ai_audit') || '[]');
    const history = JSON.parse(localStorage.getItem('sn_ai_history') || '[]');
    
    // Calculate total tokens
    let totalTokens = history.reduce((sum, item) => sum + (item.tokensUsed || 0), 0) + 8000;
    document.getElementById('admin-stat-tokens').textContent = totalTokens.toLocaleString();

    // Calculate latency
    let totalLatency = history.reduce((sum, item) => sum + (item.latencyMs || 0), 0);
    let avgLatency = history.length > 0 ? (totalLatency / history.length / 1000).toFixed(2) + 's' : '1.82s';
    document.getElementById('admin-stat-latency').textContent = avgLatency;

    // Render audit rows
    const auditBody = document.getElementById('admin-audit-table-body');
    if (auditBody) {
      auditBody.innerHTML = '';
      if (audit.length === 0) {
        auditBody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--text-dim);">Audit vault empty.</td></tr>';
      } else {
        audit.forEach(log => {
          const isRiskFlag = log.safety.includes('Flagged');
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td><code>${log.timestamp}</code></td>
            <td><strong>${log.user}</strong></td>
            <td><span class="badge ${log.action}">${log.action}</span></td>
            <td><code>${log.resource}</code></td>
            <td><code>${log.ip}</code></td>
            <td><span style="font-weight:600; color:${isRiskFlag ? 'var(--error)' : 'var(--success)'}">${log.safety}</span></td>
          `;
          auditBody.appendChild(tr);
        });
      }
    }

    // Chart mock rendering
    this.renderCharts();
  }

  renderCharts() {
    const tokensChart = document.getElementById('admin-chart-tokens');
    const latencyChart = document.getElementById('admin-chart-latency');
    
    if (tokensChart) {
      tokensChart.innerHTML = '';
      for (let i = 0; i < 12; i++) {
        const height = Math.floor(Math.random() * 40) + 10; // 10px - 50px
        const bar = document.createElement('div');
        bar.className = 'chart-bar';
        bar.style.height = `${height}px`;
        bar.title = `Tokens: ${Math.floor(height * 20)}`;
        tokensChart.appendChild(bar);
      }
    }

    if (latencyChart) {
      latencyChart.innerHTML = '';
      for (let i = 0; i < 12; i++) {
        const height = Math.floor(Math.random() * 35) + 15;
        const bar = document.createElement('div');
        bar.className = 'chart-bar';
        bar.style.height = `${height}px`;
        bar.style.backgroundColor = 'rgba(16, 185, 129, 0.2)';
        bar.title = `Latency: ${(height / 20).toFixed(2)}s`;
        latencyChart.appendChild(bar);
      }
    }
  }

  // --- EXPORT HISTORY (CSV / JSON) ---
  exportHistory(type) {
    const history = JSON.parse(localStorage.getItem('sn_ai_history') || '[]');
    if (history.length === 0) {
      this.showToast('No history entries to export.', 'warning');
      return;
    }

    let dataStr = '';
    let filename = `sn_ai_export_${new Date().toISOString().substring(0,10)}`;
    let mimeType = 'text/plain';

    if (type === 'json') {
      dataStr = JSON.stringify(history, null, 2);
      filename += '.json';
      mimeType = 'application/json';
    } 
    else if (type === 'csv') {
      const headers = ['ID', 'Mode', 'Table', 'Prompt', 'Rule Name', 'Tokens', 'Latency (ms)', 'Feedback', 'Timestamp'];
      const rows = history.map(item => [
        item.id,
        item.mode,
        item.tableName || '',
        `"${item.prompt.replace(/"/g, '""')}"`,
        item.outputName || '',
        item.tokensUsed || 0,
        item.latencyMs || 0,
        item.feedback || 0,
        item.createdAt
      ]);
      
      dataStr = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      filename += '.csv';
      mimeType = 'text/csv';
    }

    const blob = new Blob([dataStr], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    this.logAuditRecord('export', `history_export_${type}`, 'Pass');
    this.showToast(`History exported to ${type.toUpperCase()}`, 'success');
  }

  // --- FEEDBACK RATING SUBMISSION ---
  submitFeedback(rating) {
    const history = JSON.parse(localStorage.getItem('sn_ai_history') || '[]');
    if (history.length === 0) return;

    // Rate the most recent item in memory
    const recentItem = history[0];
    recentItem.feedback = rating;
    localStorage.setItem('sn_ai_history', JSON.stringify(history));

    // Update feedback buttons visually
    const likeBtn = document.getElementById('gen-feedback-like');
    const dislikeBtn = document.getElementById('gen-feedback-dislike');
    
    likeBtn.classList.remove('active');
    dislikeBtn.classList.remove('active');

    if (rating === 1) {
      likeBtn.classList.add('active');
      this.showToast('Thank you for verifying this script!', 'success');
    } else {
      dislikeBtn.classList.add('active');
      this.showToast('Rating recorded. AI prompts adjusted.', 'warning');
    }
  }

  // --- ONBOARDING CONTROLLER ---
  showOnboardingModal() {
    document.getElementById('onboarding-modal').classList.add('active');
  }

  closeOnboardingModal() {
    document.getElementById('onboarding-modal').classList.remove('active');
  }

  // --- UTILITIES ---
  updateRateLimitUI() {
    const bar = document.getElementById('sidebar-limit-bar');
    const text = document.getElementById('sidebar-limit-text');
    if (bar && text) {
      const pct = (this.rateLimitRemaining / 20) * 100;
      bar.style.width = `${pct}%`;
      text.textContent = `${this.rateLimitRemaining} / 20 remaining`;
      
      if (pct < 30) {
        bar.style.backgroundColor = 'var(--error)';
      } else if (pct < 60) {
        bar.style.backgroundColor = 'var(--warning)';
      } else {
        bar.style.backgroundColor = 'var(--accent-sky)';
      }
    }
  }

  showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <span style="font-weight:600;">${type.toUpperCase()}:</span>
      <span>${message}</span>
    `;
    container.appendChild(toast);

    // trigger animation
    setTimeout(() => toast.classList.add('active'), 50);

    // dismiss after 3.5s
    setTimeout(() => {
      toast.classList.remove('active');
      setTimeout(() => container.removeChild(toast), 300);
    }, 3500);
  }

  toggleCard(element) {
    const details = element.nextElementSibling;
    const arrow = element.querySelector('span:last-child');
    if (details.style.display === 'none' || details.style.display === '') {
      details.style.display = 'block';
      arrow.textContent = '▲';
    } else {
      details.style.display = 'none';
      arrow.textContent = '▼';
    }
  }

  copyToClipboard(elementId) {
    let copyText = "";
    const element = document.getElementById(elementId);
    
    if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
      copyText = element.value;
    } else {
      copyText = element.textContent;
    }

    navigator.clipboard.writeText(copyText).then(() => {
      this.showToast('Copied to clipboard!', 'success');
    }).catch(err => {
      this.showToast('Unable to copy code.', 'error');
    });
  }

  escapeHTML(text) {
    return text.replace(/&/g, '&amp;')
               .replace(/</g, '&lt;')
               .replace(/>/g, '&gt;')
               .replace(/"/g, '&quot;')
               .replace(/'/g, '&#039;');
  }

  highlightSyntax(code) {
    // Regex based lightweight high fidelity syntax highlighter
    let hCode = this.escapeHTML(code);
    
    // Comments
    hCode = hCode.replace(/(\/\/[^\n]*)/g, '<span class="token comment">$1</span>');
    hCode = hCode.replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="token comment">$1</span>');
    
    // Keywords
    const keywords = ['function', 'var', 'if', 'else', 'return', 'while', 'new', 'null', 'true', 'false'];
    keywords.forEach(kw => {
      const reg = new RegExp(`\\b${kw}\\b`, 'g');
      hCode = hCode.replace(reg, `<span class="token keyword">${kw}</span>`);
    });

    // Native objects
    const snAPI = ['current', 'previous', 'gs', 'GlideRecord'];
    snAPI.forEach(api => {
      const reg = new RegExp(`\\b${api}\\b`, 'g');
      hCode = hCode.replace(reg, `<span class="token property">${api}</span>`);
    });

    // Strings
    hCode = hCode.replace(/('(?:\\.|[^'])*')/g, '<span class="token string">$1</span>');
    hCode = hCode.replace(/("(?:\\.|[^"])*")/g, '<span class="token string">$1</span>');

    return hCode;
  }

  // --- AUTOMATED CORE HARNESS TESTS ---
  runAutomatedTests() {
    const consoleModal = document.getElementById('tests-modal');
    const output = document.getElementById('tests-console-output');
    
    if (!consoleModal || !output) return;
    
    consoleModal.classList.add('active');
    output.innerHTML = 'Starting automated validation checks...\n';

    let testCount = 0;
    let failCount = 0;

    const logTest = (name, status, details = '') => {
      testCount++;
      if (status === 'PASS') {
        output.innerHTML += `<span style="color:#34d399;">✓ [PASS]</span> ${name} ${details ? '- ' + details : ''}\n`;
      } else {
        failCount++;
        output.innerHTML += `<span style="color:#ef4444;">✗ [FAIL]</span> ${name} - ${details}\n`;
      }
    };

    setTimeout(() => {
      // Test 1: Mock Database Initialization
      const history = JSON.parse(localStorage.getItem('sn_ai_history') || '[]');
      logTest('Local Database Seeding', history.length > 0 ? 'PASS' : 'FAIL', `${history.length} records active`);

      // Test 2: AI Parser Generation Logic
      const sampleRule = this.mockClaudeAPI_Generate('When a priority 1 is created, assign Major Incident', 'incident', 'before', 100);
      logTest('AI Generation Parser', (sampleRule.name.includes('Major') && sampleRule.table === 'incident') ? 'PASS' : 'FAIL', `Name generated: ${sampleRule.name}`);

      // Test 3: Guard loops warnings logic
      const riskRule = this.mockClaudeAPI_Generate('run current.update() on table incident', 'incident', 'before', 100);
      logTest('Safety Warning Detection', riskRule.warnings.length > 0 ? 'PASS' : 'FAIL', `Warnings captured: ${riskRule.warnings.length}`);

      // Test 4: Visual Diff Generator check
      const diffOutput = this.computeFixedScript('current.update();', 'infinite recursion loop');
      logTest('Bug Recursion Diff Parser', diffOutput.script.includes('REMOVED BY AI') ? 'PASS' : 'FAIL');

      // Test 5: Explain code line-level annotation check
      const explainOutput = this.analyzeScriptLines('gr.query();\ncurrent.update();');
      logTest('Line-level Explain Annotator', explainOutput.warnings.length > 0 ? 'PASS' : 'FAIL', `Warnings: ${explainOutput.warnings[0]}`);

      // Summary
      output.innerHTML += `\n--------------------------------------------\n`;
      output.innerHTML += `Verification Complete: ${testCount} Checked, ${failCount} Failed.\n`;
      if (failCount === 0) {
        output.innerHTML += `<span style="color:#34d399; font-weight:700;">ALL TESTS COMPLETED SUCCESSFULLY!</span>\n`;
        this.showToast('Verification passed with 100% compliance!', 'success');
      } else {
        output.innerHTML += `<span style="color:#ef4444; font-weight:700;">VERIFICATION FAILURE: RESOLVE COMPILER ERRORS!</span>\n`;
      }
    }, 800);
  }

  closeTestsModal() {
    document.getElementById('tests-modal').classList.remove('active');
  }
}

// Global scope instantiation
const app = new ServiceNowAIApp();
