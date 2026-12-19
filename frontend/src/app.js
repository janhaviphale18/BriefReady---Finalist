import { extractClaims, evidenceCheck, markEvidence } from './engine/extract.js';
import { reconcileMessage, applyProposal, pendingProposals, makeMessageRecord } from './engine/reconcile.js';
import { createSimulation, proposePlan } from './engine/simulate.js';
import { baselineHasChanges } from './engine/baseline.js';
import { createChangeOrder } from './engine/change-order.js';
import { createProject, createSourceEdges, loadState, saveState, updateProject, exportProject, validateImport } from './state/store.js';
import { createDomainEdges, ensureDomainEdges, relationshipLabels } from './engine/relationships.js';
import { makeId, clone, formatDate, normalize } from './engine/utils.js';

const app = document.querySelector('#app');
const toast = document.querySelector('#toast');
let state = loadState();
let migratedRelationships = false;
for (const project of state.projects || []) if (ensureDomainEdges(project)) migratedRelationships = true;
if (migratedRelationships) saveState(state);
let page = 'home';
let currentStage = 1;
let selectedItemKey = null;
let graphQuery = '';
let graphFilter = 'all';
let labelQuery = '';
let activeScenarioId = null;
let undoStack = [];
let redoStack = [];
let toastTimer;

const SAMPLES = {
  bakery: {
    title: 'Bakery website scope',
    short: 'Cake collection orders, five pages, a staff dashboard and a March launch.',
    text: `We run a bakery in Pune and need a website launched before 15 March.\n\nThe website should have five pages: Home, Menu, About Us, Gallery and Contact. It must work properly on mobile and desktop.\n\nThe Menu should show products, prices, descriptions and allergen information. Customers should be able to place cake orders for collection at our shop by selecting a product, quantity and preferred pickup date.\n\nWe do not want home delivery, online payments or customer accounts in the first version. Customers will pay at the counter when collecting their orders.\n\nWe want an admin area where our staff can update product names, prices, availability and photographs without contacting a developer. We are not sure whether this should be a CMS or a separate dashboard.\n\nCustomers should be able to contact us through WhatsApp and a contact form. We already have a domain but will share its details later.\n\nWe will supply the product photographs and final menu. Use temporary placeholders until then.\n\nThe website should look modern and premium, but we have not finalised the colours or design references.\n\nPlease make the website SEO-friendly. We want to see the first version soon, preferably before our next seasonal promotion.\n\nWe have not decided who will provide hosting, website maintenance, privacy-policy content or the final written content for the pages.`
  },
  pottery: {
    title: 'Pottery studio website',
    short: 'Classes, live seat booking, studio payment, and a seasonal launch.',
    text: `Hi, we run a small pottery studio in Pune and need a new website soon. Visitors should see our classes and workshops, and book a seat. We'll send our own photos and class descriptions. Please make it look modern and simple. We don't want an online shop for now. It must be ready before our October batch starts. Maybe we'll add a blog later.`
  },
  restaurant: {
    title: 'Restaurant booking website',
    short: 'A restaurant site with an undecided booking approach.',
    text: `We run a neighbourhood restaurant and need a website before our winter menu launch. Visitors should see our menu, opening hours, location and photographs. Customers should be able to request a table online. We have not decided whether requests should be confirmed manually or whether customers should book live available slots. We do not want online food ordering or delivery in the first release. We will provide menu text and photographs. Please make the site work on mobile and desktop.`
  },
};

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function activeProject() { return state.projects.find((project) => project.id === state.activeProjectId) || null; }
function notify(message) {
  toast.textContent = message; toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}
function commit(project, message = '') {
  const before = activeProject();
  if (before) undoStack.push(clone(before));
  if (undoStack.length > 40) undoStack.shift();
  redoStack = [];
  state = updateProject(state, project);
  if (message) notify(message);
  render();
}
function saveGlobal() { saveState(state); }
function addEvent(project, type, summary, detail = '') {
  project.events.unshift({ id: makeId('event'), type, summary, detail, actor: 'This browser', at: new Date().toISOString() });
}
function deriveTitle(text) {
  const eventName = text.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,5})\s+([Ff]estival|[Cc]onference|[Ss]ummit|[Ww]orkshop)\b/);
  if (eventName) return `${eventName[1]} ${/\bfestival\b/i.test(eventName[0]) ? 'Festival' : /\bconference\b/i.test(eventName[0]) ? 'Conference' : /\bsummit\b/i.test(eventName[0]) ? 'Summit' : 'Workshop'}`;
  const line = text.split(/[.!?\n]/).map((part) => part.trim()).find(Boolean) || 'New project';
  const trimmed = line.replace(/^(hi|hello|we are|we run|i am|i'm)\s+/i, '').replace(/\b(and|need|want)\b.*$/i, '').trim();
  const context = text.match(/(?:website|portal|platform|app(?:lication)?)\s+(?:for|for the)\s+([^,.!?]+)/i);
  if (context) return `${context[1].trim().replace(/^(?:a|an|the|our|my)\s+/i, '')} ${text.match(/\b(website|portal|platform|app(?:lication)?)\b/i)?.[1] || 'project'}`.replace(/^./, (c) => c.toUpperCase());
  const business = text.match(/(?:we run|we operate|we own|i run|i own)\s+(?:a|an|the)\s+([^,.!?]+?)(?:\s+in\s+|\s+and\s+|$)/i);
  if (business) return `${business[1].trim()} website`.replace(/^./, (c) => c.toUpperCase());
  return `${trimmed || line}`.split(' ').slice(0, 7).join(' ').replace(/^./, (c) => c.toUpperCase());
}
function currentMetrics(project) {
  const items = project?.items || [];
  return {
    nodes: items.length,
    client: items.filter((item) => item.sourceMessageId && !item.provenance).length,
    approved: items.filter((item) => item.approval === 'approved' && item.status === 'stated' && item.type !== 'context').length,
    open: items.filter((item) => item.status === 'open').length,
    excluded: items.filter((item) => item.status === 'excluded').length,
    deferred: items.filter((item) => item.status === 'deferred').length,
    suggestions: 0,
    edges: project?.edges?.length || 0,
    quotes: items.filter((item) => item.evidence?.quoteFound).length
  };
}
function brand() {
  return `<div class="brand"><span class="brand-mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 4v6M5 7h4M6 10l-2 9M9 10l2 9M17 4v6M15 7h4M16 10l-2 9M19 10l2 9"/></svg></span><span class="brand-word">Brief<span>Ready</span></span></div>`;
}
function landingPage() {
  return `<main class="home-page" aria-label="BriefReady homepage">
    <header class="home-header">
      <div class="home-header-inner">
        <button class="home-brand" type="button" data-action="open-workspace" aria-label="BriefReady home">
          <span class="home-brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="5" r="1.5"/><path d="M8 7v5M5.5 9.2h5M6.6 12l-1.8 7M9.4 12l1.8 7"/><circle cx="17" cy="5" r="1.5"/><path d="M17 7v5M14.5 9.2h5M15.6 12l-1.8 7M18.4 12l1.8 7"/></svg></span>
          <span class="home-brand-word">Brief<span>Ready</span></span>
        </button>
        <nav class="home-nav" aria-label="Primary navigation">
          <button type="button" class="home-nav-current" data-action="open-workspace">Workspace</button>
          <button type="button" data-action="projects">Projects</button>
        </nav>
        <div class="home-header-actions">
          
          <button type="button" class="home-open-button" data-action="open-workspace">Open workspace <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h12M10 4l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        </div>
      </div>
    </header>

    <section class="home-hero">
      <div class="home-copy">
        <div class="home-eyebrow"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 13.8 9l6.2 1.8-6.2 1.8L12 19l-1.8-6.4L4 10.8 10.2 9 12 2.8Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" fill="none" stroke="currentColor" stroke-width="1.3"/></svg><span>SCOPE BEFORE WORK</span></div>
        <h1>The client asked for<br>a website. <span>Half of it<br>is still undecided.</span></h1>
        <p><span>Paste their message. BriefReady builds an evidence-backed scope,</span><br class="home-desktop-break"> <span>compares two possible builds and reconciles client replies,</span><br class="home-desktop-break"> freezes an approved baseline and detects later scope changes.</p>
        <div class="home-cta-row">
          <button type="button" class="home-cta-primary" data-action="begin">Check a client request <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h12M10 4l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          <button type="button" class="home-cta-secondary" data-action="try-sample">Try the restaurant sample</button>
        </div>
        <div class="home-trust"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 19 5.5v5.8c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V5.5l7-2.7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m8.8 11.8 2.1 2.1 4.4-4.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>No account. Saved in this browser. Your requirements stay visible; you approve every change.</span></div>
        <div class="home-stats" aria-label="Product facts">
          <div class="home-stat"><strong>7</strong><span>STEPS</span></div>
          <div class="home-stat"><strong>3</strong><span>SAMPLES</span></div>
          <div class="home-stat"><strong>NO</strong><span>ACCOUNT REQUIRED</span></div>
        </div>
      </div>

      <div class="home-example-wrap">
        <div class="home-example-tag">EXAMPLE</div>
        <section class="home-example-card" aria-label="Booking approach comparison">
          <div class="home-example-heading">
            <span class="home-undecided"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="6" cy="6" r="2.2" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="14" cy="6" r="2.2" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="10" cy="14" r="2.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M7.8 7.7 8.8 11M12.2 7.7 11.2 11M8.2 6h3.6" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>ONE UNDECIDED THING</span>
            <span class="home-topic">Booking flow</span>
          </div>
          <div class="home-quote"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h7v7H6.5c0 2-1 3.5-2.5 4.5v-4c0-1 .2-1.8.7-2.5H4V5Zm10 0h6v7h-4.5c0 2-1 3.5-2.5 4.5v-4c0-1 .2-1.8.7-2.5H14V5Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg><span>“Customers should be able to book tables soon.”</span></div>
          <div class="home-preview-grid" aria-label="Two possible booking approaches">
            <article class="home-preview-panel">
              <h2>A. Enquiry first</h2>
              <p class="home-preview-sub">A preferred date, confirmed by hand.</p>
              <div class="home-mini-browser">
                <div class="home-mini-top"><span class="home-dots">•••</span><span>PREVIEW A</span></div>
                <div class="home-mini-body">
                  <div class="home-mini-label">Preferred date</div>
                  <div class="home-mini-input">Type here</div>
                  <div class="home-mini-label">Party size</div>
                  <div class="home-mini-input">Type here</div>
                  <div class="home-mini-button">Send enquiry</div>
                  <div class="home-mini-note"><i></i>You reply within one working day</div>
                </div>
              </div>
            </article>
            <article class="home-preview-panel">
              <h2>B. Live slots</h2>
              <p class="home-preview-sub">A real time, held and confirmed.</p>
              <div class="home-mini-browser">
                <div class="home-mini-top"><span class="home-dots">•••</span><span>PREVIEW B</span></div>
                <div class="home-mini-body">
                  <div class="home-mini-label">Available today</div>
                  <div class="home-mini-slots"><span>12:00</span><span class="selected">13:00</span><span>19:00</span></div>
                  <div class="home-mini-label">Party size</div>
                  <div class="home-mini-input">Type here</div>
                  <div class="home-mini-button">Book this slot</div>
                  <div class="home-mini-note"><i></i>Availability must be kept current</div>
                </div>
              </div>
            </article>
          </div>
          <div class="home-comparison-strip"><span>Same brief. Clearer scope. Fewer surprises.</span><strong>ASK BEFORE BUILDING</strong></div>
        </section>
      </div>
    </section>
  </main>`;
}
function stageHeader(project) {
  const metrics = currentMetrics(project);
  const tabs = ['Paste', 'Label', 'Graph', 'Simulate', 'Reply', 'Baseline', 'Drift'];
  return `<header class="appbar"><div class="shell appbar-inner">${brand()}<div class="appbar-nav"><button class="active" data-action="stage" data-stage="1">Workspace</button><button data-action="projects">Projects</button></div><div class="appbar-actions"><button class="icon-btn" data-action="projects">▤ Projects</button><button class="icon-btn" data-action="undo" ${undoStack.length ? '' : 'disabled'}>↶ Undo</button><button class="icon-btn" data-action="redo" ${redoStack.length ? '' : 'disabled'}>↷ Redo</button><button class="btn small secondary" data-action="new-project">＋ New</button></div></div></header><div class="shell"><div class="project-heading"><div class="section-kicker">Website scope workspace</div><h1 class="project-title">${escapeHTML(project.title)}</h1><div class="metric-row"><span class="metric">Rule extraction · Local</span><span class="metric"><strong>${metrics.nodes}</strong> nodes</span><span class="metric"><strong>${metrics.client}</strong> client-backed</span><span class="metric"><strong>${metrics.approved}</strong> approved</span><span class="metric"><strong>${metrics.open}</strong> open</span><span class="metric"><strong>${metrics.excluded}</strong> excluded</span><span class="metric"><strong>${metrics.deferred}</strong> deferred</span><span class="metric"><strong>${project.proposals.filter((p) => p.status === 'pending').length}</strong> pending proposals</span></div></div><nav class="stages">${tabs.map((tab, index) => `<button class="stage-tab ${currentStage === index + 1 ? 'active' : ''} ${index === 6 && !project.baselines.length ? 'locked' : ''}" data-action="stage" data-stage="${index + 1}"><span class="num">${index + 1}${index === 6 && !project.baselines.length ? ' · LOCKED' : ''}</span><strong>${tab}</strong></button>`).join('')}</nav></div>`;
}
function pageProjects() {
  const list = state.projects.map((project) => `<div class="project-row"><div><strong>${escapeHTML(project.title)}</strong><small>Updated ${formatDate(project.updatedAt)} · ${project.items.length} scope items · ${project.baselines.length} baselines</small></div><div class="inline"><button class="btn-xs primary" data-action="open-project" data-id="${project.id}">Open</button><button class="btn-xs" data-action="rename-project" data-id="${project.id}">Rename</button><button class="btn-xs danger" data-action="delete-project" data-id="${project.id}">Delete</button></div></div>`).join('');
  return `<div class="workspace">${stageHeader(activeProject() || createProject('Projects'))}<main class="shell"><section class="workspace-panel"><div class="panel-title">Your projects <button class="btn small" data-action="new-project">＋ New project</button></div><p class="panel-desc">Projects are stored in this browser. Export a project file to create a portable backup.</p><div class="projects-list">${list || '<div class="empty-state">No projects yet. Create a project or start with a sample.</div>'}</div><div class="divider"></div><div class="inline"><label class="btn small secondary" for="project-import">Import .briefready.json</label><input id="project-import" type="file" accept=".json,application/json" hidden><span class="muted">Import validates the file before adding it. Your current project is not replaced.</span></div></section></main></div>`;
}
function stagePaste(project) {
  const sampleCards = Object.entries(SAMPLES).map(([key, sample]) => `<button class="sample-card" data-action="fill-sample" data-sample="${key}"><strong>${escapeHTML(sample.title)}</strong><span>${escapeHTML(sample.short)}</span></button>`).join('');
  return `<main class="shell"><div class="workspace-grid"><section class="workspace-panel"><div class="panel-title">▤ Paste the client request exactly as it arrived</div><p class="panel-desc">Keep the wording. Every evidence quote is linked to the stored message. Long messages are supported.</p><label class="field-label" for="original-request">Original client message</label><textarea id="original-request" placeholder="Paste the complete client request here...">${escapeHTML(project.draft || project.messages.find((message) => message.type === 'original_request')?.content || '')}</textarea><div class="form-row"><span class="muted" id="char-count">0 / 20,000 characters</span><button class="btn" data-action="analyse">Analyse the request →</button></div><p class="muted">Local rule-based extraction is active. No client message is sent to an external provider.</p></section><aside class="workspace-panel"><div class="panel-title">Try a sample</div><p class="panel-desc">Use a realistic brief to inspect the complete workflow. Samples are editable.</p><div class="sample-list">${sampleCards}</div><div class="divider"></div><label class="field-label" for="project-name">Project name</label><input class="field" id="project-name" value="${escapeHTML(project.title)}"></aside></div></main>`;
}
function itemActions(item) {
  const buttons = [];
  if (item.status === 'stated' && item.approval !== 'approved') buttons.push(`<button class="btn-xs primary" data-action="approve-item" data-key="${escapeHTML(item.key)}">✓ Confirm</button>`);
  if (item.status === 'open') buttons.push(`<button class="btn-xs primary" data-action="edit-item" data-key="${escapeHTML(item.key)}">Resolve / edit</button>`);
  if (item.status !== 'excluded') buttons.push(`<button class="btn-xs danger" data-action="exclude-item" data-key="${escapeHTML(item.key)}">Exclude</button>`);
  if (item.status !== 'deferred') buttons.push(`<button class="btn-xs warn" data-action="defer-item" data-key="${escapeHTML(item.key)}">Defer</button>`);
  if (item.status !== 'open') buttons.push(`<button class="btn-xs" data-action="recheck-item" data-key="${escapeHTML(item.key)}">Check evidence</button>`);
  return buttons.join('');
}
function renderLabel(project) {
  const filtered = project.items.filter((item) => !labelQuery || `${item.title} ${item.detail}`.toLowerCase().includes(labelQuery.toLowerCase()));
  return `<main class="shell"><section class="workspace-panel"><div class="panel-title">Scope decisions and requirements <span class="tagline">Confirm only what you have reviewed</span></div><p class="panel-desc">Each item carries its exact client sentence. Quote found is not the same as semantic support, and neither is the same as your approval.</p><div class="form-row"><input class="field" id="label-search" placeholder="Search scope items..." value="${escapeHTML(labelQuery)}"><span class="muted">${filtered.length} of ${project.items.length} items</span></div><div class="divider"></div><div class="claim-list">${filtered.map((item) => `<article class="claim-card"><div class="claim-top"><strong>${escapeHTML(item.title)}</strong><span class="badge ${item.status}">${escapeHTML(item.status.toUpperCase())}</span><span class="badge">${escapeHTML(item.type.replaceAll('_', ' '))}</span>${item.approval === 'approved' ? '<span class="badge approved">CONFIRMED BY YOU</span>' : ''}${item.tags?.includes('human-review-required') ? '<span class="badge open">HUMAN REVIEW REQUIRED</span>' : ''}<span class="badge">${item.evidence?.quoteFound ? 'QUOTE FOUND' : 'NO QUOTE'}</span><span class="badge ${item.evidence?.semantic === 'rule_supported' ? 'approved' : item.evidence?.semantic === 'unsupported' ? 'excluded' : ''}">${escapeHTML((item.evidence?.semantic || 'not checked').replaceAll('_', ' ').toUpperCase())}</span></div><p class="claim-detail">${escapeHTML(item.detail)}</p><div class="quote">“${escapeHTML(item.quote)}”</div>${item.supportingSources?.length ? `<div class="history-item"><strong>Later client statements</strong><span>${item.supportingSources.map((source) => `“${escapeHTML(source.quote)}”`).join('<br><br>')}</span></div>` : ''}<div class="claim-actions">${itemActions(item)}<button class="btn-xs" data-action="select-item" data-key="${escapeHTML(item.key)}">Inspect in graph ↗</button></div></article>`).join('') || '<div class="empty-state">No matching scope items.</div>'}</div></section></main>`;
}
function graphInspector(item) {
  if (!item) return '<div class="inspector"><div class="empty-state">Select a node to inspect it.</div></div>';
  const project = activeProject();
  const linked = relationshipLabels(project).filter((edge) => edge.from === item.id || edge.to === item.id);
  const messages = new Map(project.messages.map((message) => [message.id, message]));
  const sourceMessage = messages.get(item.sourceMessageId);
  const relationshipText = (edge) => {
    if (edge.type === 'supported_by') return `${edge.fromLabel} is supported by ${edge.toLabel}`;
    if (edge.type === 'depends_on') return `${edge.fromLabel} depends on ${edge.toLabel}`;
    if (edge.type === 'produces') return `${edge.fromLabel} produces ${edge.toLabel}`;
    if (edge.type === 'requires_test') return `${edge.fromLabel} requires test ${edge.toLabel}`;
    if (edge.type === 'blocks') return `${edge.fromLabel} blocks ${edge.toLabel}`;
    return `${edge.fromLabel} → ${edge.toLabel}`;
  };
  const semanticLabel = (value) => ({ not_checked: 'Not checked', rule_supported: 'Rule-supported · review recommended', unsupported: 'Unsupported by source', needs_review: 'Needs review' }[value] || value || 'Not checked');
  return `<aside class="inspector"><h3>Scope item inspector</h3><div class="claim-top"><span class="badge ${item.status}">${item.status.toUpperCase()}</span><span class="badge">${escapeHTML(item.type.replaceAll('_', ' '))}</span>${item.approval === 'approved' ? '<span class="badge approved">APPROVED BY YOU</span>' : '<span class="badge">NOT APPROVED</span>'}</div><label class="field-label">Title</label><input class="field" value="${escapeHTML(item.title)}" id="inspect-title"><label class="field-label">Detail</label><textarea id="inspect-detail">${escapeHTML(item.detail)}</textarea><button class="btn small" data-action="save-inspector" data-key="${escapeHTML(item.key)}">Save wording</button><div class="divider"></div><label class="field-label">Source quotation</label>${item.quote ? `<div class="quote">“${escapeHTML(item.quote)}”</div><div class="muted">Original source: ${escapeHTML(sourceMessage?.type?.replaceAll('_', ' ') || 'client message')} · characters ${Number.isInteger(item.quoteStart) ? item.quoteStart + 1 : '—'}–${Number.isInteger(item.quoteEnd) ? item.quoteEnd : '—'}</div>${item.supportingSources?.length ? `<div class="history-item"><strong>Later client statements (${item.supportingSources.length})</strong><span>${item.supportingSources.map((source) => `${escapeHTML(source.messageType?.replaceAll('_', ' ') || 'client message')}: “${escapeHTML(source.quote)}”`).join('<br><br>')}</span></div>` : ''}` : '<p class="muted">No client quotation. This item was created from a selected simulation hypothesis.</p>'}<div class="divider"></div><div class="field-label">Evidence</div><span class="badge">${item.evidence?.quoteFound ? 'QUOTE FOUND' : 'NO QUOTE'}</span><span class="badge">${escapeHTML(semanticLabel(item.evidence?.semantic))}</span><p class="muted">${escapeHTML(item.evidence?.note || '')}</p>${item.quote ? `<button class="btn-xs" data-action="recheck-item" data-key="${escapeHTML(item.key)}">Re-check evidence</button>` : ''}<div class="divider"></div><div class="field-label">Relationships (${linked.length})</div>${linked.map((edge) => `<div class="history-item"><strong>${escapeHTML(edge.type.replaceAll('_', ' '))}</strong><span>${escapeHTML(relationshipText(edge))}</span></div>`).join('') || '<span class="muted">No relationships recorded.</span>'}</aside>`;
}
function renderGraph(project) {
  const matches = project.items.filter((item) => {
    const queryMatch = !graphQuery || `${item.title} ${item.detail} ${item.key}`.toLowerCase().includes(graphQuery.toLowerCase());
    const filterMatch = graphFilter === 'all' || (graphFilter === 'open' ? item.status === 'open' : graphFilter === 'confirmed' ? item.approval === 'approved' : graphFilter === 'excluded' ? item.status === 'excluded' : item.status === 'deferred');
    return queryMatch && filterMatch;
  });
  const matchKeys = new Set(matches.map((item) => item.key));
  const selected = matches.find((item) => item.key === selectedItemKey) || (matches.length === 1 ? matches[0] : null);
  const metrics = currentMetrics(project);
  const visualEdges = project.edges.filter((edge) => edge.type !== 'supported_by' && project.items.some((item) => item.id === edge.from) && project.items.some((item) => item.id === edge.to));
  const mapCards = project.items.map((item) => `<button class="canvas-card ${matchKeys.has(item.key) ? '' : 'dimmed'} ${selected?.key === item.key ? 'selected' : ''}" data-graph-id="${escapeHTML(item.id)}" data-status="${item.status}" data-action="select-item" data-key="${escapeHTML(item.key)}"><strong>${escapeHTML(item.title)}</strong><span>${escapeHTML(item.type.replaceAll('_', ' '))} · ${escapeHTML(item.status)}</span></button>`).join('');
  return `<main class="shell"><div class="split-layout"><section class="workspace-panel"><div class="panel-title">Graph health <span class="tagline">${visualEdges.length} scope dependencies · ${project.edges.filter((edge) => edge.type === 'supported_by').length} source links</span></div><div class="counter-grid"><div class="counter"><strong>${metrics.nodes}</strong><span>Nodes</span></div><div class="counter"><strong>${metrics.open}</strong><span>Open</span></div><div class="counter"><strong>${metrics.approved}</strong><span>Approved</span></div><div class="counter"><strong>${metrics.quotes}/${metrics.nodes}</strong><span>Quotes found</span></div></div><div class="divider"></div><div class="form-row"><input class="field" id="graph-search" placeholder="Find a node by name" value="${escapeHTML(graphQuery)}"><select class="field" id="graph-filter" style="max-width:160px"><option value="all" ${graphFilter === 'all' ? 'selected' : ''}>All</option><option value="open" ${graphFilter === 'open' ? 'selected' : ''}>Open</option><option value="confirmed" ${graphFilter === 'confirmed' ? 'selected' : ''}>Confirmed</option><option value="excluded" ${graphFilter === 'excluded' ? 'selected' : ''}>Excluded</option><option value="deferred" ${graphFilter === 'deferred' ? 'selected' : ''}>Deferred</option></select></div><p class="muted">${matches.length} matching nodes · Selecting a result synchronises the map and inspector.</p><div class="graph-list">${matches.map((item) => `<button class="graph-node ${selected?.key === item.key ? 'selected' : ''}" data-status="${item.status}" data-action="select-item" data-key="${escapeHTML(item.key)}"><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.type.replaceAll('_', ' '))} · ${escapeHTML(item.status)} · ${item.approval === 'approved' ? 'approved' : 'not approved'}</small></button>`).join('') || '<div class="empty-state">No node matches this search and filter. Clear the search or change the filter.</div>'}</div></section>${graphInspector(selected)}</div><section class="workspace-panel graph-map-panel"><div class="panel-title">Scope relationship map <span class="tagline">${visualEdges.length} visible scope connections</span></div><div class="graph-legend"><span class="legend-dependency">Depends on</span><span class="legend-produces">Produces</span><span class="legend-test">Requires test</span><span class="legend-source">Source quotations appear in the inspector</span></div><div class="graph-canvas" id="graph-canvas"><svg class="graph-edges" id="graph-edges" aria-hidden="true"><defs><marker id="graph-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#6677d9"></path></marker></defs></svg>${mapCards || '<div class="empty-state">No scope nodes yet.</div>'}</div><p class="muted">Connections represent explicit scope dependencies and accepted simulation relationships. Source quotations remain attached to their originating messages.</p></section></main>`;
}
function drawGraphEdges() {
  const canvas = document.querySelector('#graph-canvas');
  const svg = document.querySelector('#graph-edges');
  const project = activeProject();
  if (!canvas || !svg || !project) return;
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  svg.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
  svg.setAttribute('width', String(bounds.width));
  svg.setAttribute('height', String(bounds.height));
  const edges = project.edges.filter((edge) => edge.type !== 'supported_by');
  const paths = [];
  for (const edge of edges) {
    const cards = canvas.querySelectorAll('[data-graph-id]');
    const from = [...cards].find((card) => card.dataset.graphId === edge.from);
    const to = [...cards].find((card) => card.dataset.graphId === edge.to);
    if (!from || !to) continue;
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const x1 = a.left + a.width / 2 - bounds.left;
    const y1 = a.top + a.height / 2 - bounds.top;
    const x2 = b.left + b.width / 2 - bounds.left;
    const y2 = b.top + b.height / 2 - bounds.top;
    const bend = Math.max(22, Math.min(80, Math.abs(y2 - y1) * 0.28));
    const direction = y2 >= y1 ? 1 : -1;
    const middleX = (x1 + x2) / 2;
    const middleY = (y1 + y2) / 2;
    const color = edge.type === 'produces' ? '#16805d' : edge.type === 'requires_test' ? '#a47722' : '#6677d9';
    const label = edge.type.replaceAll('_', ' ');
    paths.push(`<path d="M ${x1} ${y1} C ${x1} ${y1 + bend * direction}, ${x2} ${y2 - bend * direction}, ${x2} ${y2}" stroke="${color}" stroke-width="2.2" fill="none" marker-end="url(#graph-arrow)" opacity=".9"><title>${escapeHTML(edge.type)}: ${escapeHTML(edge.rule || '')}</title></path><text x="${middleX}" y="${middleY - 5}" class="graph-edge-label">${escapeHTML(label)}</text>`);
  }
  svg.innerHTML = `<defs><marker id="graph-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#6677d9"></path></marker></defs>${paths.join('')}`;
}
function renderSimulate(project) {
  const openItems = project.items.filter((item) => item.status === 'open' && item.type === 'decision');
  const selected = activeScenarioId ? project.scenarios.find((scenario) => scenario.id === activeScenarioId) : project.scenarios.at(-1);
  const openProposals = pendingProposals(project).filter((proposal) => proposal.kind === 'simulation_selection');
  return `<main class="shell"><section class="workspace-panel"><div class="panel-title">One open decision, two plan hypotheses</div><p class="panel-desc">Simulation is restricted to genuinely unresolved decisions. Stated requirements and exclusions cannot be selected.</p><div class="form-row"><div style="flex:1"><label class="field-label" for="simulation-select">Open decision</label><select class="field" id="simulation-select">${openItems.map((item) => `<option value="${escapeHTML(item.key)}">${escapeHTML(item.title)}</option>`).join('')}</select></div><button class="btn" data-action="simulate" ${openItems.length ? '' : 'disabled'}>Generate two plans</button></div>${!openItems.length ? '<div class="empty-state" style="margin-top:14px">No genuinely open decisions are available. Stated requirements, exclusions and deferred items are not eligible for simulation.</div>' : ''}</section>${selected ? `<section style="margin-top:15px"><div class="workspace-panel"><div class="panel-title">${escapeHTML(selected.prompt)}</div><p class="panel-desc">Two hypotheses for <strong>${escapeHTML(project.items.find((item) => item.key === selected.itemKey)?.title || 'the selected decision')}</strong>. These plans are not agreed scope.</p><div class="two-col"><article class="plan-card"><span class="badge">PLAN A · HYPOTHESIS</span><h3>${escapeHTML(selected.planA.title)}</h3><p>${escapeHTML(selected.planA.decision)}</p><h4>Deliverables</h4><ul>${selected.planA.deliverables.map((entry) => `<li>${escapeHTML(entry)}</li>`).join('')}</ul><h4>Dependencies</h4><ul>${selected.planA.dependencies.map((entry) => `<li>${escapeHTML(entry)}</li>`).join('')}</ul><h4>Acceptance</h4><ul>${selected.planA.acceptance.map((entry) => `<li>${escapeHTML(entry)}</li>`).join('')}</ul><h4>Risks</h4><ul>${selected.planA.risks.map((entry) => `<li>${escapeHTML(entry)}</li>`).join('')}</ul><button class="btn small" data-action="propose-plan" data-plan="A" data-id="${selected.id}" ${selected.status === 'pending' && selected.pendingPlan === 'A' ? 'disabled' : ''}>Propose Plan A →</button></article><article class="plan-card b"><span class="badge">PLAN B · HYPOTHESIS</span><h3>${escapeHTML(selected.planB.title)}</h3><p>${escapeHTML(selected.planB.decision)}</p><h4>Deliverables</h4><ul>${selected.planB.deliverables.map((entry) => `<li>${escapeHTML(entry)}</li>`).join('')}</ul><h4>Dependencies</h4><ul>${selected.planB.dependencies.map((entry) => `<li>${escapeHTML(entry)}</li>`).join('')}</ul><h4>Acceptance</h4><ul>${selected.planB.acceptance.map((entry) => `<li>${escapeHTML(entry)}</li>`).join('')}</ul><h4>Risks</h4><ul>${selected.planB.risks.map((entry) => `<li>${escapeHTML(entry)}</li>`).join('')}</ul><button class="btn small secondary" data-action="propose-plan" data-plan="B" data-id="${selected.id}" ${selected.status === 'pending' && selected.pendingPlan === 'B' ? 'disabled' : ''}>Propose Plan B →</button></article></div><div class="divider"></div><div class="panel-title">Fork in words</div><div class="two-col"><div class="history-item"><strong>ONLY PLAN A</strong><span>${escapeHTML(selected.planA.deliverables.filter((entry) => !selected.planB.deliverables.some((other) => normalize(other) === normalize(entry))).join(' · ') || 'No unique deliverable listed.')}</span></div><div class="history-item"><strong>ONLY PLAN B</strong><span>${escapeHTML(selected.planB.deliverables.filter((entry) => !selected.planA.deliverables.some((other) => normalize(other) === normalize(entry))).join(' · ') || 'No unique deliverable listed.')}</span></div></div><div class="history-item"><strong>SHARED WORK</strong><span>${escapeHTML([...(selected.sharedWork || []), ...selected.planA.deliverables.filter((entry) => selected.planB.deliverables.some((other) => normalize(other) === normalize(entry)))].join(' · ') || 'No shared deliverables identified.')}</span></div><p class="muted">Previously approved work: ${selected.sharedConfirmedWork.length ? escapeHTML(selected.sharedConfirmedWork.join(', ')) : 'No items have been explicitly approved yet.'}</p></div></section>` : ''}<section class="workspace-panel" style="margin-top:15px"><div class="panel-title">Pending simulation proposals</div>${openProposals.map((proposal) => `<div class="proposal-card"><h3>${escapeHTML(proposal.planName ? `Plan ${proposal.planName}: ${proposal.plan.title}` : 'Simulation proposal')}</h3><p class="claim-detail">Waiting for a human decision in Reply. No scope has changed.</p></div>`).join('') || '<div class="empty-state">No simulation proposal is pending.</div>'}</section></main>`;
}
function renderProposal(proposal) {
  const simulation = proposal.planName && proposal.plan ? `<section class="history-item"><strong>SIMULATION PLAN ${escapeHTML(proposal.planName)} · ${escapeHTML(proposal.plan.title)}</strong><span>${escapeHTML(proposal.plan.decision)}<br><br><b>Deliverables:</b> ${escapeHTML(proposal.plan.deliverables.join(' · '))}<br><b>Dependencies:</b> ${escapeHTML(proposal.plan.dependencies.join(' · '))}<br><b>Acceptance:</b> ${escapeHTML(proposal.plan.acceptance.join(' · '))}<br><b>Risks:</b> ${escapeHTML(proposal.plan.risks.join(' · '))}</span></section>` : '';
  return `<article class="proposal-card ${['exclusion_reversal', 'partial_exclusion_reversal'].includes(proposal.kind) ? 'conflict' : ''}"><div class="claim-top"><span class="badge">${escapeHTML(proposal.kind.replaceAll('_', ' ').toUpperCase())}</span>${proposal.planName ? `<span class="badge">SIMULATION PLAN ${escapeHTML(proposal.planName)}</span>` : ''}<span class="badge open">PENDING</span></div><h3>${escapeHTML(proposal.after.title)} — ${escapeHTML(proposal.after.status)}</h3><p class="claim-detail">${escapeHTML(proposal.after.detail)}</p>${simulation}<div class="before-after"><div><strong>Before</strong><br>${escapeHTML(proposal.before ? `${proposal.before.status}: ${proposal.before.detail}` : 'Not in scope')}</div><div><strong>After</strong><br>${escapeHTML(`${proposal.after.status}: ${proposal.after.detail}`)}</div></div><div class="quote">“${escapeHTML(proposal.after.quote || '')}”</div>${proposal.impact?.risks?.length ? `<div class="impact-list">${proposal.impact.risks.map((risk) => `<div class="impact-item">Risk: ${escapeHTML(risk)}</div>`).join('')}</div>` : ''}<div class="claim-actions"><button class="btn-xs primary" data-action="proposal-accept" data-id="${proposal.id}">✓ Accept change</button><button class="btn-xs danger" data-action="proposal-reject" data-id="${proposal.id}">Reject</button><button class="btn-xs warn" data-action="proposal-defer" data-id="${proposal.id}">Defer</button><button class="btn-xs" data-action="edit-proposal" data-id="${proposal.id}">Edit</button><button class="btn-xs" data-action="ask-clarify" data-id="${proposal.id}">Copy clarification</button></div></article>`;
}
function renderReply(project) {
  const proposals = pendingProposals(project);
  const messages = project.messages.slice().reverse();
  return `<main class="shell"><section class="workspace-panel"><div class="panel-title">Paste the client reply</div><p class="panel-desc">The reply is compared with the current graph. The engine creates proposals only for meaningful changes. No change is applied automatically.</p><textarea id="reply-text" placeholder="Paste the complete client reply. Example: We have decided to use a separate dashboard..."></textarea><div class="form-row"><span class="muted">Drafts stay in this browser until submitted.</span><button class="btn" data-action="read-reply">Read the reply →</button></div></section><div class="form-row"><span class="metric">${proposals.length} pending proposals</span><span class="metric">${messages.length} stored messages</span></div><section class="workspace-panel" style="margin-top:12px"><div class="panel-title">Pending proposals</div>${proposals.map(renderProposal).join('') || '<div class="empty-state">No change is waiting. Reconfirmations and harmless acknowledgements create no proposal.</div>'}</section><div class="workspace-grid" style="margin-top:14px"><section class="workspace-panel"><div class="panel-title">Open issues after this reply</div>${project.items.filter((item) => item.status === 'open').map((item) => `<div class="history-item"><strong>${escapeHTML(item.title)}</strong><span>${escapeHTML(item.detail)}</span></div>`).join('') || '<div class="empty-state">No open decisions are currently recorded.</div>'}</section><section class="workspace-panel"><div class="panel-title">Stored client messages</div><div class="history-list">${messages.map((message) => `<div class="history-item"><strong>${escapeHTML(message.type.replaceAll('_', ' '))} · ${formatDate(message.createdAt)}</strong><span>${escapeHTML(message.content.slice(0, 500))}${message.content.length > 500 ? '… (excerpt)' : ''}</span></div>`).join('') || '<div class="empty-state">No client messages stored.</div>'}</div></section></div></main>`;
}
function receiptText(project) {
  const approved = project.items.filter((item) => item.approval === 'approved' && item.status === 'stated' && item.type !== 'context' && !item.provenance);
  const planOutcomes = project.items.filter((item) => item.approval === 'approved' && item.status === 'stated' && item.provenance);
  const stated = project.items.filter((item) => item.status === 'stated' && item.approval !== 'approved');
  const open = project.items.filter((item) => item.status === 'open');
  const excluded = project.items.filter((item) => item.status === 'excluded');
  const deferred = project.items.filter((item) => item.status === 'deferred');
  const groups = [
    ['AGREED CLIENT SCOPE · CONFIRMED BY YOU', approved], ['USER-SELECTED SIMULATION OUTCOMES · NOT CLIENT QUOTES', planOutcomes], ['STATED BY CLIENT · NOT YET APPROVED', stated],
    ['OPEN DECISIONS', open], ['EXCLUDED FROM THE CURRENT RELEASE', excluded], ['DEFERRED TO A LATER RELEASE', deferred]
  ];
  const messages = new Map(project.messages.map((message) => [message.id, message]));
  const labels = relationshipLabels(project);
  let output = `# Scope receipt: ${project.title}\nGenerated ${formatDate(new Date().toISOString())}\n\n`;
  output += `SUMMARY\n${project.items.length} items · ${approved.length + planOutcomes.length} approved · ${open.length} open · ${excluded.length} excluded · ${deferred.length} deferred\n`;
  for (const [heading, rows] of groups) {
    output += `\n${heading}\n${'='.repeat(heading.length)}\n`;
    output += rows.length ? rows.map((item) => {
      const message = messages.get(item.sourceMessageId);
      const provenance = item.provenance ? `\n  Provenance: ${item.provenance}` : '';
      const supporting = (item.supportingSources || []).map((source) => `\n  Additional source (${source.messageType?.replaceAll('_', ' ') || 'client message'}): ${source.quote}`).join('');
      return `- ${item.title}: ${item.detail}\n  Source: ${item.quote || 'No client quotation; generated by a selected simulation hypothesis.'}\n  Message: ${message?.type?.replaceAll('_', ' ') || 'simulation'} · Evidence: ${item.evidence?.semantic || 'not_checked'} · Approval: ${item.approval || 'unapproved'} · Type: ${item.type}${supporting}${provenance}`;
    }).join('\n') : '- None.\n';
    output += '\n';
  }
  output += `\nRELATIONSHIPS\n${labels.length ? labels.map((edge) => `- ${edge.fromLabel} --${edge.type.replaceAll('_', ' ')}--> ${edge.toLabel}`).join('\n') : '- None recorded.'}`;
  return output;
}
function renderBaseline(project) {
  const latest = project.baselines.at(-1);
  const pending = pendingProposals(project).length;
  const openCritical = project.items.filter((item) => item.status === 'open');
  const approvedCount = project.items.filter((item) => item.approval === 'approved' && item.status === 'stated' && item.type !== 'context').length;
  const unapprovedCount = project.items.filter((item) => item.status === 'stated' && item.approval !== 'approved' && item.type !== 'context').length;
  const hasChanges = baselineHasChanges(project);
  const canFreeze = approvedCount > 0 && pending === 0 && hasChanges;
  const receipt = latest ? latest.receipt : receiptText(project);
  return `<main class="shell"><div class="workspace-grid"><section><div class="workspace-panel"><div class="panel-title">Freeze the version</div><p class="panel-desc">A baseline is an immutable snapshot. Later changes update the live graph only after explicit acceptance.</p><label class="field-label" for="baseline-reason">Why this version?</label><input class="field" id="baseline-reason" value="Agreed scope snapshot"><div class="divider"></div><div class="counter-grid baseline-counters"><div class="counter"><strong>${approvedCount}</strong><span>Approved</span></div><div class="counter"><strong>${openCritical.length}</strong><span>Open</span></div><div class="counter"><strong>${project.items.filter((item) => item.status === 'excluded').length}</strong><span>Excluded</span></div><div class="counter"><strong>${pending}</strong><span>Pending</span></div><div class="counter"><strong>${unapprovedCount}</strong><span>Stated · not approved</span></div></div>${openCritical.length || unapprovedCount ? `<div class="notice warn"><strong>Approval gap before freezing</strong><br>${openCritical.length} unresolved decisions · ${unapprovedCount} stated requirements not approved.<br>${[...openCritical, ...project.items.filter((item) => item.status === 'stated' && item.approval !== 'approved' && item.type !== 'context')].map((item) => escapeHTML(item.title)).join(' · ')}<p><label class="checkbox-line"><input id="freeze-warning-ack" type="checkbox"> I reviewed the unresolved and unapproved items and want to freeze this version anyway.</label></p></div>` : ''}${approvedCount === 0 ? '<div class="notice warn">Confirm at least one item before freezing a baseline. A receipt with no approved scope is not an agreement.</div>' : ''}<button class="btn" data-action="freeze-baseline" ${canFreeze ? '' : 'disabled'}>Freeze v${project.baselines.length + 1}</button>${pending ? '<p class="muted">Resolve pending proposals before freezing a new baseline.</p>' : !hasChanges ? '<p class="muted">The live scope and relationships match the latest frozen baseline. No new version is needed.</p>' : ''}</div><div class="workspace-panel" style="margin-top:12px"><div class="panel-title">Baseline history</div>${project.baselines.map((base) => `<div class="history-item"><strong>V${base.version} · ${formatDate(base.frozenAt)}</strong><span>${base.snapshot.items.length} items · ${base.summary.approved} approved · ${base.reason}</span></div>`).join('') || '<div class="empty-state">No baseline frozen yet.</div>'}</div></section><section class="workspace-panel"><div class="panel-title">Scope receipt <div class="inline"><button class="btn-xs" data-action="copy-receipt">Copy</button><button class="btn-xs" data-action="download-receipt">Download</button><button class="btn-xs" data-action="print-receipt">Print</button></div></div><p class="panel-desc">Human-readable items, full source quotations and explicit approval states.</p><div class="receipt" id="receipt-content">${escapeHTML(receipt)}</div></section></div><section class="workspace-panel" style="margin-top:14px"><div class="panel-title">Audit history</div><div class="history-list">${project.events.map((event) => `<div class="history-item"><strong>${escapeHTML(event.type)} · ${formatDate(event.at)}</strong><span>${escapeHTML(event.summary)} ${escapeHTML(event.detail || '')}</span></div>`).join('') || '<div class="empty-state">No audit events yet.</div>'}</div></section></main>`;
}
function driftSummary(project) {
  const base = project.baselines.at(-1);
  if (!base) return { added: [], modified: [], status: [], removed: [], label: 'No baseline' };
  const before = new Map(base.snapshot.items.map((item) => [item.key, item]));
  const after = new Map(project.items.map((item) => [item.key, item]));
  const added = [], deferred = [], modified = [], status = [], removed = [];
  for (const [key, item] of after) {
    const old = before.get(key);
    if (!old) { if (item.status === 'deferred') deferred.push(item); else added.push(item); }
    else {
      if (normalize(old.detail) !== normalize(item.detail)) modified.push({ before: old, after: item });
      if (old.status !== item.status) status.push({ before: old, after: item });
    }
  }
  for (const [key, item] of before) if (!after.has(key)) removed.push(item);
  return { added, deferred, modified, status, removed, label: `V${base.version}` };
}
function renderDrift(project) {
  if (!project.baselines.length) return `<main class="shell"><section class="workspace-panel"><div class="notice warn">Freeze a baseline before watching for drift.</div><p class="panel-desc">A baseline gives every later client message a fixed reference. No changes can be evaluated until a baseline exists.</p><button class="btn" data-action="stage" data-stage="6">Go to Baseline →</button></section></main>`;
  const summary = driftSummary(project);
  const statusKeys = new Set(summary.status.map((item) => item.after.key));
  const modifiedOnly = summary.modified.filter((item) => !statusKeys.has(item.after.key));
  const pending = pendingProposals(project);
  const baselineAt = new Date(project.baselines.at(-1).frozenAt || 0).getTime();
  const deferredProposals = project.proposals.filter((proposal) => proposal.status === 'deferred' && project.messages.some((message) => message.id === proposal.sourceMessageId && new Date(message.createdAt).getTime() >= baselineAt));
  const changes = new Set([...summary.added, ...summary.modified.map((item) => item.after), ...summary.status.map((item) => item.after), ...summary.deferred, ...deferredProposals.map((proposal) => proposal.after), ...summary.removed].map((item) => item.key)).size;
  const clientMessages = project.messages.slice().reverse();
  const changeOrder = createChangeOrder(project, summary, formatDate(new Date().toISOString()));
  return `<main class="shell"><div class="workspace-grid"><section><div class="workspace-panel"><div class="panel-title">Paste the new client message</div><p class="panel-desc">This is a change request, not a reply. It is compared against the frozen baseline and current live graph. Nothing changes automatically.</p><textarea id="drift-text" placeholder="Paste the new client change request..."></textarea><div class="form-row"><span class="muted">Full source message is stored with date and type.</span><button class="btn" data-action="read-drift">Read change request →</button></div></div><div class="workspace-panel" style="margin-top:12px"><div class="panel-title">Stored client messages</div><div class="history-list">${clientMessages.map((message) => `<div class="history-item"><strong>${escapeHTML(message.type.replaceAll('_', ' '))} · ${formatDate(message.createdAt)}</strong><span>${escapeHTML(message.content.slice(0, 520))}${message.content.length > 520 ? '… (excerpt)' : ''}</span></div>`).join('')}</div></div></section><section><div class="workspace-panel"><div class="panel-title">Drift since baseline ${summary.label}<span class="badge ${changes ? 'open' : 'approved'}">${changes} changes</span></div><p class="panel-desc">Computed against the frozen baseline, not against a mutable previous screen.</p><div class="counter-grid baseline-counters"><div class="counter"><strong>${summary.added.length}</strong><span>Added</span></div><div class="counter"><strong>${modifiedOnly.length}</strong><span>Wording</span></div><div class="counter"><strong>${summary.status.length}</strong><span>Status</span></div><div class="counter"><strong>${summary.deferred.length + deferredProposals.length}</strong><span>Deferred</span></div><div class="counter"><strong>${pending.length}</strong><span>Pending</span></div></div><div class="divider"></div>${summary.added.map((item) => `<div class="history-item"><strong>ADDED · ${escapeHTML(item.title)}</strong><span>${escapeHTML(item.detail)}</span></div>`).join('')}${modifiedOnly.map((item) => `<div class="history-item"><strong>${item.after.partialReversal ? 'PARTIAL EXCLUSION REVERSAL' : 'WORDING CHANGED'} · ${escapeHTML(item.after.title)}</strong><span>Before: ${escapeHTML(item.before.detail)}<br>After: ${escapeHTML(item.after.detail)}</span></div>`).join('')}${summary.status.map((item) => `<div class="history-item"><strong>${item.before.status === 'excluded' && item.after.status !== 'excluded' ? 'PARTIAL EXCLUSION REVERSAL' : 'STATUS CHANGED'} · ${escapeHTML(item.after.title)}</strong><span>${escapeHTML(item.before.status)} → ${escapeHTML(item.after.status)}${normalize(item.before.detail) !== normalize(item.after.detail) ? `<br>Before: ${escapeHTML(item.before.detail)}<br>After: ${escapeHTML(item.after.detail)}` : ''}</span></div>`).join('')}${summary.deferred.map((item) => `<div class="history-item"><strong>DEFERRED · ${escapeHTML(item.title)}</strong><span>${escapeHTML(item.detail)}</span></div>`).join('')}${deferredProposals.map((proposal) => `<div class="history-item"><strong>DEFERRED · ${escapeHTML(proposal.after.title)}</strong><span>${escapeHTML(proposal.after.detail)}</span></div>`).join('')}${changes ? '' : '<div class="empty-state">No accepted scope changes since this baseline. Pending proposals, if any, are shown separately.</div>'}</div><div class="workspace-panel" style="margin-top:12px"><div class="panel-title">Version timeline</div>${project.baselines.map((base) => `<div class="history-item"><strong>V${base.version} · ${formatDate(base.frozenAt)}</strong><span>${base.snapshot.items.length} nodes · ${base.summary.approved} approved</span></div>`).join('')}</div><div class="workspace-panel" style="margin-top:12px"><div class="panel-title">Client-ready change order <div class="inline"><button class="btn-xs" data-action="copy-change-order">Copy</button><button class="btn-xs" data-action="download-change-order">Download</button><button class="btn-xs" data-action="print-change-order">Print</button></div></div><div class="receipt" id="change-order">${escapeHTML(changeOrder)}</div></div></section></div><section class="workspace-panel" style="margin-top:14px"><div class="panel-title">Pending-risk preview <span class="badge open">${pending.length} pending</span></div>${pending.map((proposal) => `<div class="proposal-card ${['exclusion_reversal', 'partial_exclusion_reversal'].includes(proposal.kind) ? 'conflict' : ''}"><h3>${escapeHTML(proposal.kind.replaceAll('_', ' '))}: ${escapeHTML(proposal.after.title)}</h3><p class="claim-detail">${escapeHTML(proposal.after.detail)}</p><div class="before-after"><div><strong>Before</strong><br>${escapeHTML(proposal.before ? `${proposal.before.status}: ${proposal.before.detail}` : 'Not in baseline')}</div><div><strong>After</strong><br>${escapeHTML(`${proposal.after.status}: ${proposal.after.detail}`)}</div></div><p class="muted">Impact preview: ${escapeHTML(proposal.impact?.note || 'Direct item only; downstream dependencies require a real graph edge.')}</p><div class="claim-actions"><button class="btn-xs primary" data-action="proposal-accept" data-id="${proposal.id}">Accept</button><button class="btn-xs danger" data-action="proposal-reject" data-id="${proposal.id}">Reject</button><button class="btn-xs warn" data-action="proposal-defer" data-id="${proposal.id}">Defer</button><button class="btn-xs" data-action="edit-proposal" data-id="${proposal.id}">Edit</button><button class="btn-xs" data-action="ask-clarify" data-id="${proposal.id}">Copy clarification</button></div></div>`).join('') || '<div class="empty-state">No proposal is waiting. Pending risks appear here before anything changes.</div>'}</section></main>`;
}
function render() {
  if (page === 'home') { app.innerHTML = landingPage(); return; }
  if (page === 'projects') { app.innerHTML = pageProjects(); return; }
  const project = activeProject();
  if (!project) { app.innerHTML = landingPage(); return; }
  currentStage = project.activeStage || currentStage;
  const body = currentStage === 1 ? stagePaste(project)
    : currentStage === 2 ? renderLabel(project)
      : currentStage === 3 ? renderGraph(project)
        : currentStage === 4 ? renderSimulate(project)
          : currentStage === 5 ? renderReply(project)
            : currentStage === 6 ? renderBaseline(project)
              : renderDrift(project);
  app.innerHTML = `<div class="workspace">${stageHeader(project)}${body}</div>`;
  updateCharCount();
  if (currentStage === 3) window.requestAnimationFrame(drawGraphEdges);
}
function updateCharCount() {
  const field = document.querySelector('#original-request');
  const count = document.querySelector('#char-count');
  if (field && count) count.textContent = `${field.value.length.toLocaleString()} / 20,000 characters`;
}
function beginProject(sampleKey = null) {
  const project = createProject(sampleKey ? SAMPLES[sampleKey].title : 'Untitled project');
  if (sampleKey) project.draft = SAMPLES[sampleKey].text;
  state.projects.unshift(project); state.activeProjectId = project.id;
  saveGlobal(); page = 'workspace'; currentStage = 1; render();
}
function getItem(project, key) { return project.items.find((item) => item.key === key); }
function performItemAction(key, action) {
  const project = clone(activeProject());
  const item = getItem(project, key);
  if (!item) return notify('This scope item no longer exists.');
  if (action === 'approve-item') {
    if (item.status === 'open') return notify('Resolve the open decision before confirming it.');
    item.approval = 'approved'; item.updatedAt = new Date().toISOString();
    addEvent(project, 'item_confirmed', `${item.title} confirmed by you.`);
  } else if (action === 'exclude-item') {
    item.status = 'excluded'; item.approval = 'approved'; item.updatedAt = new Date().toISOString();
    addEvent(project, 'item_excluded', `${item.title} explicitly excluded by you.`);
  } else if (action === 'defer-item') {
    item.status = 'deferred'; item.approval = 'approved'; item.type = 'deferred'; item.updatedAt = new Date().toISOString();
    addEvent(project, 'item_deferred', `${item.title} deferred by you.`);
  } else if (action === 'recheck-item') {
    const result = evidenceCheck(item);
    project.items = project.items.map((entry) => entry.key === key ? markEvidence(entry, result.semantic, result.note) : entry);
    addEvent(project, 'evidence_rechecked', `${item.title}: ${result.semantic}.`, result.note);
  }
  commit(project, action === 'recheck-item' ? 'Evidence check completed.' : 'Scope item updated.');
}
function resolveItem(key) {
  const project = clone(activeProject()); const item = getItem(project, key);
  if (!item) return;
  const detail = window.prompt(`Enter the agreed wording for “${item.title}”. The source quote will remain separate.`, item.detail);
  if (detail === null) return;
  if (!detail.trim()) return notify('Wording cannot be empty.');
  item.detail = detail.trim(); item.status = 'stated'; item.approval = 'unapproved'; item.userEdited = true;
  item.evidence = { quoteFound: true, semantic: 'not_checked', note: 'User-edited wording is not automatically supported by the original quote.' };
  item.updatedAt = new Date().toISOString();
  addEvent(project, 'wording_edited', `${item.title} wording edited by you.`, detail.trim());
  commit(project, 'Decision wording saved. Review and confirm it explicitly.');
}
function analyseOriginal() {
  const project = clone(activeProject());
  const field = document.querySelector('#original-request');
  const titleField = document.querySelector('#project-name');
  const content = field?.value || '';
  if (content.trim().length < 20) return notify('Paste a client request with at least 20 meaningful characters.');
  if (content.length > 20000) return notify('The request exceeds the 20,000 character limit.');
  const existing = project.messages.find((message) => message.type === 'original_request');
  if (existing && project.items.length && existing.content !== content) {
    const ok = window.confirm('Re-analyse this project? Existing approved items and baselines will be retained. New extraction will not overwrite them.');
    if (!ok) return;
    const newMessage = { id: makeId('message'), type: 'client_change_request', content, createdAt: new Date().toISOString() };
    const extracted = extractClaims(content, newMessage);
    const existingKeys = new Set(project.items.map((item) => item.key));
    const fresh = extracted.filter((item) => !existingKeys.has(item.key));
    project.messages.push(newMessage); project.items.push(...fresh); project.edges.push(...createSourceEdges(project, newMessage.id, fresh));
    project.edges.push(...createDomainEdges(project));
    addEvent(project, 'reanalysis', 'A new analysis message was added without overwriting existing scope.');
  } else if (!existing) {
    const message = { id: makeId('message'), type: 'original_request', content, createdAt: new Date().toISOString() };
    const items = extractClaims(content, message);
    project.messages.push(message); project.items.push(...items); project.edges = createSourceEdges(project, message.id, items);
    project.edges.push(...createDomainEdges(project));
    const enteredTitle = titleField?.value.trim();
    project.title = enteredTitle && enteredTitle !== 'Untitled project' ? enteredTitle : deriveTitle(content);
    project.draft = '';
    addEvent(project, 'analysis', `${items.length} scope items extracted in transparent local rules mode.`);
  } else {
    return notify('This original request has already been analysed. Use Reply or Drift to process new client messages.');
  }
  project.activeStage = 2; currentStage = 2; selectedItemKey = null; labelQuery = '';
  commit(project, 'Request analysed. Nothing was approved automatically.');
}
function processClientMessage(type) {
  const project = clone(activeProject());
  const field = document.querySelector(type === 'client_reply' ? '#reply-text' : '#drift-text');
  const content = field?.value.trim() || '';
  if (content.length < 5) return notify('Paste a specific client message first.');
  if (type === 'client_change_request' && !project.baselines.length) return notify('Freeze a baseline before processing a scope change.');
  const result = reconcileMessage(content, project, type);
  // A direct client answer supersedes any still-pending simulation hypothesis for the same decision.
  const resolvedKeys = new Set(result.proposals.filter((entry) => entry.kind === 'resolution').map((entry) => entry.itemKey));
  if (resolvedKeys.size) {
    for (const proposal of project.proposals) {
      if (proposal.kind === 'simulation_selection' && proposal.status === 'pending' && resolvedKeys.has(proposal.itemKey)) {
        proposal.status = 'superseded';
        proposal.decidedAt = new Date().toISOString();
        const scenario = project.scenarios.find((entry) => entry.id === proposal.scenarioId);
        if (scenario && scenario.status === 'pending') { scenario.status = 'superseded'; scenario.pendingPlan = null; scenario.resolvedAt = new Date().toISOString(); }
        addEvent(project, 'simulation_superseded', `Pending Plan ${proposal.planName} superseded by an explicit client decision.`, content);
      }
    }
  }
  project.messages.push(makeMessageRecord(result));
  project.proposals.push(...result.proposals);
  addEvent(project, type, `${result.proposals.length} proposal(s), ${result.noops.length} no-op(s).`, result.noops.map((entry) => entry.title).join(', '));
  project.activeStage = type === 'client_reply' ? 5 : 7;
  const proposalCount = result.proposals.length;
  commit(project, proposalCount ? `${proposalCount} proposal(s) created. Nothing changed until you accept.` : 'No usable scope change was found. Existing scope is unchanged.');
}
function decideProposal(id, decision) {
  const source = activeProject(); const proposal = source?.proposals.find((entry) => entry.id === id);
  if (!proposal || proposal.status !== 'pending') return notify('This proposal has already been decided or is no longer available.');
  const updated = applyProposal(source, proposal, decision);
  if (decision === 'accepted') {
    const newItems = updated.items.filter((item) => !source.items.some((old) => old.id === item.id));
    const changedClientItem = updated.items.filter((item) => item.key === proposal.itemKey && item.evidence?.quoteFound && !item.provenance);
    if (changedClientItem.length && !updated.edges.some((edge) => edge.to === proposal.sourceMessageId && edge.from === changedClientItem[0].id)) updated.edges.push(...createSourceEdges(updated, proposal.sourceMessageId, changedClientItem));
    for (const message of updated.messages) {
      const linked = newItems.filter((item) => item.sourceMessageId === message.id && item.evidence?.quoteFound && !item.provenance);
      const missing = linked.filter((item) => !updated.edges.some((edge) => edge.to === message.id && edge.from === item.id));
      if (missing.length) updated.edges.push(...createSourceEdges(updated, message.id, missing));
    }
    updated.edges.push(...createDomainEdges(updated));
  }
  commit(updated, decision === 'accepted' ? 'Change accepted and applied to the live scope. Baselines remain immutable.' : `Proposal ${decision}. Live scope was not changed.`);
}
function makeBaseline() {
  const project = clone(activeProject());
  const approved = project.items.filter((item) => item.approval === 'approved' && item.status === 'stated' && item.type !== 'context');
  const pending = pendingProposals(project);
  if (project.baselines.length && !baselineHasChanges(project)) return notify('The live scope matches the latest baseline. There is nothing new to freeze.');
  if (!approved.length) return notify('Confirm at least one scope item before freezing a baseline.');
  if (pending.length) return notify('Resolve pending proposals before freezing a baseline.');
  const open = project.items.filter((item) => item.status === 'open');
  const unapproved = project.items.filter((item) => item.status === 'stated' && item.approval !== 'approved' && item.type !== 'context');
  if ((open.length || unapproved.length) && !document.querySelector('#freeze-warning-ack')?.checked) return notify(`Review and acknowledge ${open.length} unresolved decisions and ${unapproved.length} unapproved stated requirements before freezing.`);
  const version = project.baselines.length + 1;
  const snapshot = clone({ items: project.items, edges: project.edges, messages: project.messages });
  const base = { id: makeId('baseline'), version, frozenAt: new Date().toISOString(), reason: document.querySelector('#baseline-reason')?.value || 'Scope snapshot', snapshot, summary: currentMetrics(project), receipt: receiptText(project), warnings: [...open.map((item) => ({ key: item.key, title: item.title, kind: 'open' })), ...unapproved.map((item) => ({ key: item.key, title: item.title, kind: 'unapproved' }))] };
  project.baselines.push(base);
  addEvent(project, 'baseline_frozen', `Baseline V${version} frozen.`, `${approved.length} approved items; ${open.length} open decisions and ${unapproved.length} unapproved stated items acknowledged.`);
  project.activeStage = 7; currentStage = 7;
  commit(project, `Baseline V${version} frozen. Historical snapshot is immutable.`);
}
function downloadFile(filename, content, type = 'application/json') {
  const blob = new Blob([content], { type }); const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); notify('Copied to clipboard.'); }
  catch { const area = document.createElement('textarea'); area.value = text; document.body.append(area); area.select(); const ok = document.execCommand('copy'); area.remove(); notify(ok ? 'Copied to clipboard.' : 'Clipboard access was blocked by the browser.'); }
}
function selectItem(key) { selectedItemKey = key; currentStage = 3; const project = clone(activeProject()); project.activeStage = 3; commit(project); }
function undo() {
  if (!undoStack.length) return;
  const now = clone(activeProject()); redoStack.push(now);
  const previous = undoStack.pop(); state = updateProject(state, previous); currentStage = previous.activeStage || 1; notify('Last local change undone.'); render();
}
function redo() {
  if (!redoStack.length) return;
  const now = clone(activeProject()); undoStack.push(now);
  const next = redoStack.pop(); state = updateProject(state, next); currentStage = next.activeStage || 1; notify('Change restored.'); render();
}
function renameProject(id) {
  const project = state.projects.find((entry) => entry.id === id); if (!project) return;
  const title = window.prompt('Project name', project.title);
  if (title?.trim()) { const next = { ...project, title: title.trim() }; state = updateProject(state, next); saveGlobal(); render(); }
}
function deleteProject(id) {
  const project = state.projects.find((entry) => entry.id === id); if (!project) return;
  if (!window.confirm(`Delete “${project.title}” from this browser? Export a backup first if you need it.`)) return;
  state.projects = state.projects.filter((entry) => entry.id !== id);
  if (state.activeProjectId === id) state.activeProjectId = state.projects[0]?.id || null;
  saveGlobal(); page = state.activeProjectId ? 'workspace' : 'home'; render();
}

app.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (action === 'begin' || action === 'new-project') return beginProject();
  if (action === 'open-workspace') {
    const existing = activeProject() || state.projects[0] || null;
    if (existing) { state.activeProjectId = existing.id; page = 'workspace'; currentStage = 1; selectedItemKey = null; saveGlobal(); render(); }
    else beginProject();
    return;
  }
  if (action === 'try-sample') return beginProject('restaurant');
  if (action === 'fill-sample') {
    const sample = SAMPLES[button.dataset.sample];
    const area = document.querySelector('#original-request');
    if (area) { area.value = sample.text; updateCharCount(); const title = document.querySelector('#project-name'); if (title) title.value = sample.title; }
    else beginProject(button.dataset.sample);
    return;
  }
  if (action === 'projects') { page = 'projects'; render(); return; }
  if (action === 'open-project') { state.activeProjectId = button.dataset.id; page = 'workspace'; currentStage = 1; selectedItemKey = null; saveGlobal(); render(); return; }
  if (action === 'rename-project') return renameProject(button.dataset.id);
  if (action === 'delete-project') return deleteProject(button.dataset.id);
  if (action === 'stage') {
    const stage = Number(button.dataset.stage);
    const project = clone(activeProject());
    if (!project) { beginProject(); return; }
    if (stage === 7 && !project.baselines.length) return notify('Freeze a baseline before watching for drift.');
    currentStage = stage; project.activeStage = stage; commit(project); return;
  }
  if (action === 'analyse') return analyseOriginal();
  if (action === 'approve-item' || action === 'exclude-item' || action === 'defer-item' || action === 'recheck-item') return performItemAction(button.dataset.key, action);
  if (action === 'edit-item') return resolveItem(button.dataset.key);
  if (action === 'select-item') return selectItem(button.dataset.key);
  if (action === 'save-inspector') {
    const project = clone(activeProject()); const item = getItem(project, button.dataset.key);
    const title = document.querySelector('#inspect-title')?.value.trim(); const detail = document.querySelector('#inspect-detail')?.value.trim();
    if (!item || !title || !detail) return notify('Title and detail are required.');
    item.title = title; item.detail = detail; item.userEdited = true; item.evidence = { quoteFound: true, semantic: 'not_checked', note: 'User-edited wording requires a fresh evidence review.' }; item.updatedAt = new Date().toISOString();
    addEvent(project, 'wording_edited', `${title} wording edited in Graph inspector.`); commit(project, 'Wording saved. Evidence must be checked again.'); return;
  }
  if (action === 'simulate') {
    const project = clone(activeProject()); const key = document.querySelector('#simulation-select')?.value;
    try { const scenario = createSimulation(project, key); project.scenarios.push(scenario); project.activeStage = 4; activeScenarioId = scenario.id; addEvent(project, 'simulation_created', `Two plan hypotheses generated for ${scenario.itemKey}.`); commit(project, 'Two plan hypotheses generated. No scope was changed.'); }
    catch (error) { notify(error.message); } return;
  }
  if (action === 'propose-plan') {
    const project = clone(activeProject()); const scenario = project.scenarios.find((entry) => entry.id === button.dataset.id);
    if (!scenario) return notify('The scenario was not found.');
    const older = project.proposals.filter((proposal) => proposal.kind === 'simulation_selection' && proposal.itemKey === scenario.itemKey && proposal.status === 'pending');
    for (const proposal of older) { proposal.status = 'superseded'; addEvent(project, 'scenario_superseded', `Plan ${proposal.planName} superseded by Plan ${button.dataset.plan}.`); }
    try {
      const proposal = proposePlan(project, scenario, button.dataset.plan);
      project.proposals.push(proposal); scenario.status = 'pending'; scenario.pendingPlan = button.dataset.plan;
      addEvent(project, 'simulation_proposed', `Plan ${button.dataset.plan}: ${proposal.plan.title} added as a pending proposal.`);
      commit(project, `Plan ${button.dataset.plan} added as a pending proposal. Nothing changed until acceptance.`);
    } catch (error) { notify(error.message); } return;
  }
  if (action === 'read-reply') return processClientMessage('client_reply');
  if (action === 'read-drift') return processClientMessage('client_change_request');
  if (action === 'proposal-accept') return decideProposal(button.dataset.id, 'accepted');
  if (action === 'proposal-reject') return decideProposal(button.dataset.id, 'rejected');
  if (action === 'proposal-defer') return decideProposal(button.dataset.id, 'deferred');
  if (action === 'edit-proposal') {
    const project = clone(activeProject()); const proposal = project.proposals.find((entry) => entry.id === button.dataset.id);
    if (!proposal || proposal.status !== 'pending') return notify('Only pending proposals can be edited.');
    const wording = window.prompt(`Edit the proposed wording for “${proposal.after.title}”.`, proposal.after.detail);
    if (wording === null) return;
    if (!wording.trim()) return notify('Proposed wording cannot be empty.');
    if (normalize(wording.trim()) === normalize(proposal.after.detail)) return notify('No wording change detected. The proposal was left unchanged.');
    proposal.after.detail = wording.trim(); proposal.after.userEdited = true;
    proposal.after.evidence = { ...(proposal.after.evidence || {}), semantic: 'not_checked', note: 'Proposal wording was edited by the user; original source evidence remains separate.' };
    addEvent(project, 'proposal_edited', `${proposal.after.title} proposal edited by you.`, wording.trim());
    commit(project, 'Proposal wording updated. Live scope is unchanged.'); return;
  }
  if (action === 'ask-clarify') {
    const proposal = activeProject().proposals.find((entry) => entry.id === button.dataset.id);
    if (!proposal) return;
    const message = `Could you clarify the intended scope for “${proposal.after.title}”? Current proposed interpretation: ${proposal.after.detail}. Please confirm what should be included in the current release and what should remain out of scope.`;
    return copyText(message);
  }
  if (action === 'freeze-baseline') return makeBaseline();
  if (action === 'copy-receipt') return copyText(document.querySelector('#receipt-content')?.textContent || receiptText(activeProject()));
  if (action === 'download-receipt') return downloadFile('briefready-scope-receipt.md', document.querySelector('#receipt-content')?.textContent || receiptText(activeProject()), 'text/markdown');
  if (action === 'print-receipt' || action === 'print-change-order') { window.print(); return; }
  if (action === 'copy-change-order') return copyText(document.querySelector('#change-order')?.textContent || '');
  if (action === 'download-change-order') return downloadFile('briefready-change-order.md', document.querySelector('#change-order')?.textContent || '', 'text/markdown');
  if (action === 'export-project') {
    const project = activeProject(); if (!project) return;
    downloadFile(`${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.briefready.json`, JSON.stringify(exportProject(project), null, 2)); return;
  }
  if (action === 'undo') return undo();
  if (action === 'redo') return redo();
});

app.addEventListener('input', (event) => {
  if (event.target.id === 'original-request') {
    updateCharCount();
    const project = activeProject();
    if (project) { project.draft = event.target.value; saveGlobal(); }
  }
  if (event.target.id === 'label-search') { labelQuery = event.target.value; const project = activeProject(); app.innerHTML = `${stageHeader(project)}${renderLabel(project)}`; const input = document.querySelector('#label-search'); input?.focus(); input?.setSelectionRange(labelQuery.length, labelQuery.length); }
  if (event.target.id === 'graph-search') { graphQuery = event.target.value; render(); const input = document.querySelector('#graph-search'); input?.focus(); input?.setSelectionRange(graphQuery.length, graphQuery.length); }
});
app.addEventListener('change', (event) => {
  if (event.target.id === 'graph-filter') { graphFilter = event.target.value; render(); }
  if (event.target.id === 'project-import' && event.target.files?.[0]) {
    const file = event.target.files[0];
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const project = validateImport(JSON.parse(String(reader.result)));
        ensureDomainEdges(project);
        if (!window.confirm(`Import “${project.title}” as a new project in this browser? Existing projects will not be replaced.`)) return;
        state.projects.unshift(project); state.activeProjectId = project.id; saveGlobal(); page = 'workspace'; currentStage = 1; render(); notify('Project imported and validated.');
      } catch (error) { notify(`Import rejected: ${error.message}`); }
    };
    reader.readAsText(file);
  }
});

const originalRender = render;
render = function renderWithExport() {
  originalRender();
  const actions = document.querySelector('.appbar-actions');
  if (actions && activeProject() && !actions.querySelector('[data-action="export-project"]')) {
    const button = document.createElement('button'); button.className = 'icon-btn'; button.dataset.action = 'export-project'; button.textContent = '⇩ Export';
    actions.insertBefore(button, actions.firstChild);
  }
};

if (state.recoveryWarning) notify(state.recoveryWarning);
if (!activeProject()) page = 'home';
render();

window.addEventListener('resize', () => { if (currentStage === 3) window.requestAnimationFrame(drawGraphEdges); });
