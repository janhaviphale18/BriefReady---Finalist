import { makeId, clone } from '../engine/utils.js';

const STORAGE_KEY = 'briefready-next-v1';

export function createProject(title = 'Untitled project', originalText = '') {
  const now = new Date().toISOString();
  const firstMessage = originalText ? [{ id: makeId('message'), type: 'original_request', content: originalText, createdAt: now, proposalIds: [] }] : [];
  return {
    id: makeId('project'), title, createdAt: now, updatedAt: now,
    messages: firstMessage, items: [], edges: [], proposals: [], scenarios: [], baselines: [], events: [],
    activeStage: 1, settings: { locale: 'en-IN' }
  };
}

export function createSourceEdges(_project, messageId, items) {
  return items.map((item) => ({ id: makeId('edge'), from: item.id, to: messageId, type: 'supported_by', source: 'stored_quote' }));
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { projects: [], activeProjectId: null };
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.projects)) throw new Error('Invalid local state');
    return parsed;
  } catch {
    return { projects: [], activeProjectId: null, recoveryWarning: 'Saved browser data could not be read. Import a previous .briefready.json backup if available.' };
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function updateProject(state, project) {
  const next = clone(state);
  const index = next.projects.findIndex((entry) => entry.id === project.id);
  const updated = { ...project, updatedAt: new Date().toISOString() };
  if (index < 0) next.projects.unshift(updated);
  else next.projects[index] = updated;
  next.activeProjectId = updated.id;
  saveState(next);
  return next;
}

export function exportProject(project) {
  return {
    schema: 'briefready.project', schemaVersion: 1, exportedAt: new Date().toISOString(),
    project: clone(project)
  };
}

export function validateImport(data) {
  if (!data || data.schema !== 'briefready.project' || data.schemaVersion !== 1 || !data.project) throw new Error('This is not a supported BriefReady project file.');
  const p = data.project;
  for (const field of ['id', 'title', 'messages', 'items', 'edges', 'proposals', 'scenarios', 'baselines', 'events']) {
    if (!(field in p)) throw new Error(`The project file is missing ${field}.`);
  }
  if (![p.messages, p.items, p.edges, p.proposals, p.scenarios, p.baselines, p.events].every(Array.isArray)) throw new Error('The project file contains invalid collection data.');
  if (p.items.some((item) => !item.id || !item.key || !item.type || !item.status)) throw new Error('The project contains an item with missing identity or status.');
  const ids = new Set(p.items.map((item) => item.id));
  const messageIds = new Set(p.messages.map((message) => message.id));
  if (p.edges.some((edge) => !edge.id || !edge.from || !edge.to || (!ids.has(edge.from) && !messageIds.has(edge.from)) || (!ids.has(edge.to) && !messageIds.has(edge.to)))) throw new Error('The project contains a relationship with an unknown endpoint.');
  return clone(p);
}
