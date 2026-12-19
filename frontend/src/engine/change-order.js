export function createChangeOrder(project, summary, generatedAt = new Date().toISOString()) {
  const statusKeys = new Set((summary.status || []).map((entry) => entry.after.key));
  const modifiedOnly = (summary.modified || []).filter((entry) => !statusKeys.has(entry.after.key));
  const changedItems = new Map();
  for (const entry of modifiedOnly) changedItems.set(entry.after.key, { before: entry.before, after: entry.after, wordingChanged: true, statusChanged: false });
  for (const entry of summary.status || []) {
    const existing = changedItems.get(entry.after.key) || { before: entry.before, after: entry.after, wordingChanged: false, statusChanged: false };
    existing.statusChanged = true;
    existing.before = entry.before;
    existing.after = entry.after;
    changedItems.set(entry.after.key, existing);
  }
  const changeLines = [...changedItems.values()].map((entry) => `${entry.before.status === 'excluded' && (entry.after.status !== 'excluded' || entry.after.partialReversal) ? 'PARTIAL EXCLUSION REVERSAL' : 'CHANGED'}: ${entry.after.title}${entry.statusChanged ? ` (${entry.before.status} → ${entry.after.status})` : entry.after.partialReversal ? ' (exception added; remaining exclusion retained)' : ''}\nBefore: ${entry.before.detail}\nAfter: ${entry.after.detail}`);
  const deferredProposals = project.proposals.filter((proposal) => proposal.status === 'deferred');
  const pending = project.proposals.filter((proposal) => proposal.status === 'pending');
  const openQuestions = project.items.filter((item) => item.status === 'open');
  const label = summary.label || 'No baseline';
  return `CHANGE ORDER DRAFT\nBaseline: ${label}\nGenerated: ${generatedAt}\n\nACCEPTED CHANGES COMPARED WITH ${label}\n${(summary.added || []).map((item) => `ADDED: ${item.title} — ${item.detail}`).join('\n')}\n${(summary.deferred || []).map((item) => `DEFERRED TO FUTURE RELEASE: ${item.title} — ${item.detail}`).join('\n')}\n${changeLines.join('\n')}\n${(summary.removed || []).map((item) => `REMOVED: ${item.title} — ${item.detail}`).join('\n')}\n\nCLIENT-REQUESTED DEFERRALS (NOT IN CURRENT SCOPE)\n${deferredProposals.map((proposal) => `DEFERRED: ${proposal.after.title} — ${proposal.after.detail}`).join('\n') || '- None.'}\n\nOPEN DECISIONS NOT YET RESOLVED\n${openQuestions.map((item) => `- ${item.title}: ${item.detail}`).join('\n') || '- None.'}\n\nPENDING PROPOSALS (NOT ACCEPTED)\n${pending.map((proposal) => `- ${proposal.after.title}: ${proposal.after.detail}`).join('\n') || '- None.'}\n\nProposals not accepted by you are excluded. Client-requested future-release items are listed separately as deferrals. This is a scope-change record, not a legally binding contract.`;
}
