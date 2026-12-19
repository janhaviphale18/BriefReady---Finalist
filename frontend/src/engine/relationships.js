import { makeId } from './utils.js';

const dependencyRules = [
  ['books.reservation', 'catalogue.search'],
  ['members.borrowing-history', 'librarian.issue-books'],
  ['notifications.reservation-available', 'books.reservation'],
  ['notifications.due-date-reminder', 'members.borrowing-history'],
  ['reports.monthly-circulation', 'librarian.issue-books'],
  ['reports.monthly-circulation', 'librarian.return-books'],
  ['reports.csv-export', 'reports.monthly-circulation'],
  ['fines.calculation-method', 'librarian.return-books'],
  ['ordering.collection', 'ordering.product-selection'],
  ['ordering.collection', 'ordering.quantity'],
  ['ordering.collection', 'ordering.pickup-date'],
  ['ordering.collection', 'payment.counter'],
  ['loyalty.program', 'accounts.customer'],
  ['loyalty.reward-points', 'loyalty.program'],
  ['loyalty.reward-points', 'accounts.customer'],
  ['loyalty.reward-points', 'ordering.collection'],
  ['loyalty.staff-management', 'loyalty.program'],
  ['loyalty.staff-management', 'accounts.customer'],
  ['notification.order-confirmation', 'ordering.collection'],
  ['notification.recipients', 'notification.order-confirmation'],
  ['admin.area', 'platform.wordpress'],
  ['admin.area', 'admin.architecture'],
  ['booking.method', 'booking.capability'],
  ['payment.deposit', 'booking.capability'],
  ['payment.online', 'booking.capability'],
  ['reservation.dietary-preference', 'booking.capability'],
  ['admin.dietary-preferences', 'booking.capability'],
  ['admin.reservations', 'booking.capability'],
  ['admin.availability', 'admin.area'],
  ['admin.prices', 'admin.area'],
  ['admin.create-items', 'admin.area'],
  ['admin.edit-items', 'admin.area'],
  ['admin.opening-hours', 'admin.area'],
  ['admin.reservations', 'admin.area'],
  ['admin.dietary-preferences', 'admin.area'],
  ['menu.descriptions', 'menu.names'],
  ['menu.prices', 'menu.names'],
  ['menu.allergens', 'menu.names'],
  ['shipment.tracking', 'accounts.customer'],
  ['billing.invoice-download', 'accounts.customer'],
  ['support.ticketing', 'accounts.customer'],
  ['auth.mfa', 'accounts.customer'],
  ['accounts.invitation-only', 'accounts.customer'],
  ['booking.cancellation', 'booking.capability'],
  ['notification.email-confirmation', 'booking.capability'],
  ['admin.capacity', 'admin.sessions'],
  ['data.export', 'admin.sessions']
];

export function createDomainEdges(project) {
  const byKey = new Map(project.items.map((item) => [item.key, item]));
  const existing = new Set(project.edges.map((edge) => `${edge.type}:${edge.from}:${edge.to}`));
  const additions = [];
  for (const [dependentKey, prerequisiteKey] of dependencyRules) {
    const dependent = byKey.get(dependentKey);
    const prerequisite = byKey.get(prerequisiteKey);
    if (!dependent || !prerequisite || dependent.id === prerequisite.id) continue;
    const signature = `depends_on:${dependent.id}:${prerequisite.id}`;
    if (existing.has(signature)) continue;
    additions.push({
      id: makeId('edge'),
      from: dependent.id,
      to: prerequisite.id,
      type: 'depends_on',
      source: 'explicit-scope-dependency',
      rule: `${dependentKey} requires ${prerequisiteKey}`
    });
    existing.add(signature);
  }
  return additions;
}

export function relationshipLabels(project) {
  const items = new Map(project.items.map((item) => [item.id, item.title]));
  const messages = new Map(project.messages.map((message) => [message.id, message.type.replaceAll('_', ' ')]));
  return project.edges.map((edge) => ({
    ...edge,
    fromLabel: items.get(edge.from) || messages.get(edge.from) || 'Unknown source',
    toLabel: items.get(edge.to) || messages.get(edge.to) || 'Unknown target',
    fromIsItem: items.has(edge.from),
    toIsItem: items.has(edge.to)
  }));
}

export function ensureDomainEdges(project) {
  const additions = createDomainEdges(project);
  if (additions.length) project.edges.push(...additions);
  return additions.length;
}
