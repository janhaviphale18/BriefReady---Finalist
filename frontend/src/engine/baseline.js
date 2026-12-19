function snapshotShape(snapshot) {
  const items = new Map(snapshot.items.map((item) => [item.id, item.key]));
  const messages = new Map(snapshot.messages.map((message) => [message.id, message.type]));
  const itemShape = snapshot.items.map((item) => ({ key: item.key, title: item.title, detail: item.detail, type: item.type, status: item.status, approval: item.approval, provenance: item.provenance || '' })).sort((a, b) => a.key.localeCompare(b.key));
  const edgeShape = snapshot.edges.map((edge) => ({
    from: items.get(edge.from) || messages.get(edge.from) || 'unknown',
    to: items.get(edge.to) || messages.get(edge.to) || 'unknown',
    type: edge.type,
    source: edge.source || ''
  })).sort((a, b) => `${a.from}:${a.type}:${a.to}:${a.source}`.localeCompare(`${b.from}:${b.type}:${b.to}:${b.source}`));
  return JSON.stringify({ items: itemShape, edges: edgeShape });
}

export function baselineHasChanges(project) {
  const latest = project.baselines.at(-1);
  if (!latest) return true;
  return snapshotShape(latest.snapshot) !== snapshotShape({ items: project.items, edges: project.edges, messages: project.messages });
}
