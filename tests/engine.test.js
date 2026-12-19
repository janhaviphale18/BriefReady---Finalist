import test from 'node:test';
import assert from 'node:assert/strict';
import { extractClaims, evidenceCheck } from '../frontend/src/engine/extract.js';
import { reconcileMessage, applyProposal } from '../frontend/src/engine/reconcile.js';
import { createSimulation, proposePlan } from '../frontend/src/engine/simulate.js';
import { createProject, createSourceEdges, exportProject, validateImport } from '../frontend/src/state/store.js';
import { createDomainEdges, ensureDomainEdges, relationshipLabels } from '../frontend/src/engine/relationships.js';
import { baselineHasChanges } from '../frontend/src/engine/baseline.js';
import { createChangeOrder } from '../frontend/src/engine/change-order.js';

const bakery = `We run a bakery in Pune and need a website launched before 15 March.
The website should have five pages: Home, Menu, About Us, Gallery and Contact. It must work properly on mobile and desktop.
The Menu should show products, prices, descriptions and allergen information. Customers should be able to place cake orders for collection at our shop by selecting a product, quantity and preferred pickup date.
We do not want home delivery, online payments or customer accounts in the first version. Customers will pay at the counter when collecting their orders.
We want an admin area where our staff can update product names, prices, availability and photographs without contacting a developer. We are not sure whether this should be a CMS or a separate dashboard.
Customers should be able to contact us through WhatsApp and a contact form. We already have a domain but will share its details later.
We will supply the product photographs and final menu. Use temporary placeholders until then.
The website should look modern and premium, but we have not finalised the colours or design references.
Please make the website SEO-friendly. We want to see the first version soon, preferably before our next seasonal promotion.
We have not decided who will provide hosting, website maintenance, privacy-policy content or the final written content for the pages.`;

function buildProject(text = bakery) {
  const project = createProject('Bakery website scope');
  const message = { id: 'message_original', type: 'original_request', content: text, createdAt: new Date().toISOString() };
  const items = extractClaims(text, message);
  project.messages.push(message); project.items.push(...items); project.edges = createSourceEdges(project, message.id, items);
  return project;
}

test('extracts compound exclusions as independent atomic items', () => {
  const items = extractClaims(bakery, { id: 'm1', type: 'original_request' });
  const byKey = new Map(items.map((item) => [item.key, item]));
  assert.equal(byKey.get('delivery.home')?.status, 'excluded');
  assert.equal(byKey.get('payment.online')?.status, 'excluded');
  assert.equal(byKey.get('accounts.customer')?.status, 'excluded');
  assert.equal(byKey.get('payment.counter')?.status, 'stated');
  assert.equal(byKey.get('ordering.collection')?.status, 'stated');
  assert.notEqual(byKey.get('delivery.home')?.id, byKey.get('payment.online')?.id);
});

test('extracts pages, responsive support, menu and SEO as stated requirements', () => {
  const items = extractClaims(bakery, { id: 'm2' });
  const byKey = new Map(items.map((item) => [item.key, item]));
  assert.match(byKey.get('pages.required').detail, /Home, Menu, About Us, Gallery and Contact/);
  assert.equal(byKey.get('compatibility.responsive')?.status, 'stated');
  assert.equal(byKey.get('content.menu')?.status, 'stated');
  assert.equal(byKey.get('seo.requirement')?.status, 'stated');
});

test('separates admin area, capabilities and unresolved architecture', () => {
  const items = extractClaims(bakery, { id: 'm3' });
  const byKey = new Map(items.map((item) => [item.key, item]));
  assert.equal(byKey.get('admin.area')?.status, 'stated');
  for (const key of ['admin.product-names', 'admin.prices', 'admin.availability', 'admin.photographs']) assert.equal(byKey.get(key)?.status, 'stated', key);
  assert.equal(byKey.get('admin.architecture')?.status, 'open');
});

test('separates review, launch and promotion milestones and four responsibilities', () => {
  const items = extractClaims(bakery, { id: 'm4' });
  const byKey = new Map(items.map((item) => [item.key, item]));
  assert.equal(byKey.get('timeline.launch')?.status, 'stated');
  assert.equal(byKey.get('timeline.review')?.status, 'open');
  assert.equal(byKey.get('timeline.promotion')?.status, 'open');
  for (const key of ['hosting.provider', 'maintenance.provider', 'legal.privacy-content', 'content.page-copy']) assert.equal(byKey.get(key)?.status, 'open', key);
});

test('keeps booking capability stated while recording an unresolved confirmation method', () => {
  const restaurant = `Customers should be able to request a table online. We have not decided whether requests should be confirmed manually or whether customers should book live available slots.`;
  const items = extractClaims(restaurant, { id: 'restaurant1' });
  const byKey = new Map(items.map((item) => [item.key, item]));
  assert.equal(byKey.get('booking.capability')?.status, 'stated');
  assert.equal(byKey.get('booking.method')?.status, 'open');
  assert.match(byKey.get('booking.method')?.quote || '', /confirmed manually/);
});

test('does not semantically support a responsibility claim from an uncertainty quote', () => {
  const fakeItem = {
    quote: 'We have not decided who will provide the final written content for the pages.',
    detail: 'The client will provide final page copy.',
  };
  const result = evidenceCheck(fakeItem);
  assert.equal(result.semantic, 'unsupported');
});

test('partial customer-account exclusion reversal creates only one atomic proposal', () => {
  const project = buildProject();
  const result = reconcileMessage('Customers must be able to create accounts to participate in the loyalty programme.', project, 'client_change_request');
  assert.equal(result.proposals.length, 1);
  assert.equal(result.proposals[0].itemKey, 'accounts.customer');
  assert.equal(result.proposals[0].kind, 'exclusion_reversal');
  assert.equal(project.items.find((item) => item.key === 'delivery.home').status, 'excluded');
  assert.equal(project.items.find((item) => item.key === 'payment.online').status, 'excluded');
  assert.equal(project.items.find((item) => item.key === 'accounts.customer').status, 'excluded');
});

test('accepting a customer-account reversal preserves unrelated exclusions', () => {
  const project = buildProject();
  const result = reconcileMessage('Customers must be able to create accounts to participate in the loyalty programme.', project, 'client_change_request');
  project.messages.push(result.message);
  project.proposals.push(...result.proposals);
  const updated = applyProposal(project, result.proposals[0], 'accepted');
  assert.equal(updated.items.find((item) => item.key === 'accounts.customer').status, 'stated');
  assert.equal(updated.items.find((item) => item.key === 'delivery.home').status, 'excluded');
  assert.equal(updated.items.find((item) => item.key === 'payment.online').status, 'excluded');
  assert.equal(updated.items.find((item) => item.key === 'payment.counter').status, 'stated');
});

test('counter-payment and explicit exclusions reconfirm as no-ops', () => {
  const project = buildProject();
  const result = reconcileMessage('Customers will continue to pay at the counter when collecting orders. We do not want home delivery or online payments in the first version.', project, 'client_reply');
  const proposalKeys = result.proposals.map((proposal) => proposal.itemKey);
  assert.equal(proposalKeys.includes('payment.counter'), false);
  assert.equal(proposalKeys.includes('delivery.home'), false);
  assert.equal(proposalKeys.includes('payment.online'), false);
});

test('harmless acknowledgement produces no proposals', () => {
  const project = buildProject();
  const result = reconcileMessage('Thanks, that looks good. We will review the current scope and get back to you if anything else needs to change.', project, 'client_change_request');
  assert.equal(result.proposals.length, 0);
});

test('gift vouchers are deferred and not added to current agreed scope until accepted', () => {
  const project = buildProject();
  const result = reconcileMessage("Maybe we can introduce gift vouchers in a future version, but we do not want them included in the current release. Let's revisit this after the initial website launch.", project, 'client_change_request');
  const proposal = result.proposals.find((entry) => entry.itemKey === 'feature.gift-vouchers');
  assert.ok(proposal);
  assert.equal(proposal.after.type, 'deferred');
  assert.equal(proposal.after.status, 'deferred');
  assert.equal(project.items.some((item) => item.key === 'feature.gift-vouchers'), false);
});

test('simulator accepts only genuinely open decisions and preserves required admin capabilities', () => {
  const project = buildProject();
  assert.throws(() => createSimulation(project, 'ordering.collection'), /Only genuinely open decisions/);
  const scenario = createSimulation(project, 'admin.architecture');
  for (const plan of [scenario.planA, scenario.planB]) {
    const text = `${plan.deliverables.join(' ')} ${plan.acceptance.join(' ')}`.toLowerCase();
    assert.match(text, /product name/);
    assert.match(text, /price/);
    assert.match(text, /availability/);
    assert.match(text, /photograph/);
  }
  assert.doesNotMatch(scenario.planA.decision.toLowerCase(), /online checkout|home delivery/);
  assert.doesNotMatch(scenario.planB.decision.toLowerCase(), /online checkout|home delivery/);
});

test('simulation proposal does not mutate scope until explicit acceptance', () => {
  const project = buildProject();
  const scenario = createSimulation(project, 'admin.architecture');
  const proposal = proposePlan(project, scenario, 'B');
  assert.equal(project.items.find((item) => item.key === 'admin.architecture').status, 'open');
  project.proposals.push(proposal);
  const updated = applyProposal(project, proposal, 'accepted');
  assert.equal(updated.items.find((item) => item.key === 'admin.architecture').status, 'stated');
  assert.equal(updated.items.some((item) => item.type === 'deliverable' && item.scenarioId === scenario.id), true);
  assert.equal(updated.items.some((item) => item.type === 'acceptance_criterion' && item.scenarioId === scenario.id), true);
  const selectedDecision = updated.items.find((item) => item.key === 'admin.architecture');
  assert.equal(selectedDecision.evidence.quoteFound, false);
  assert.match(selectedDecision.provenance, /Simulation Plan B/);
  assert.equal(updated.items.filter((item) => item.scenarioId === scenario.id).every((item) => item.evidence.quoteFound === false), true);
  assert.ok(updated.edges.some((edge) => edge.type === 'requires_test'));
});

test('baseline snapshot remains immutable after accepted drift', () => {
  const project = buildProject();
  const approved = project.items.find((item) => item.key === 'pages.required');
  approved.approval = 'approved';
  const baseline = JSON.parse(JSON.stringify({ items: project.items, edges: project.edges }));
  project.baselines.push({ version: 1, snapshot: baseline, frozenAt: new Date().toISOString(), summary: { approved: 1 } });
  const proposalResult = reconcileMessage('We now want an automatic order confirmation email after a customer submits an order. Both customer and bakery should receive a copy.', project, 'client_change_request');
  project.proposals.push(...proposalResult.proposals);
  const proposal = proposalResult.proposals.find((entry) => entry.itemKey === 'notification.order-confirmation');
  const updated = applyProposal(project, proposal, 'accepted');
  assert.equal(updated.items.some((item) => item.key === 'notification.order-confirmation'), true);
  assert.equal(updated.baselines[0].snapshot.items.length, baseline.items.length);
  assert.equal(updated.baselines[0].snapshot.items.some((item) => item.key === 'notification.order-confirmation'), false);
});

test('pottery fixture detects live booking, online-shop exclusion and deferred blog', () => {
  const text = "Hi, we run a small pottery studio in Pune and need a new website soon. Visitors should see our classes and workshops, and book a seat. We'll send our own photos and class descriptions. Please make it look modern and simple. We don't want an online shop for now. It must be ready before our October batch starts. Maybe we'll add a blog later.";
  const items = extractClaims(text, { id: 'pottery1' });
  const byKey = new Map(items.map((item) => [item.key, item]));
  assert.equal(byKey.get('booking.capability')?.status, 'stated');
  assert.equal(byKey.get('commerce.online-shop')?.status, 'excluded');
  assert.equal(byKey.get('content.blog')?.status, 'deferred');
  assert.equal(byKey.get('design.direction')?.status, 'stated');
  assert.equal(byKey.get('project.context')?.status, 'stated');
  assert.equal(byKey.get('offerings.classes')?.status, 'stated');
  assert.equal(byKey.get('materials.class-descriptions')?.status, 'stated');
  assert.equal(byKey.get('timeline.batch')?.status, 'open');
  assert.equal(byKey.get('timeline.launch')?.status, 'open');
});

test('project export/import preserves semantic node types and stored relationship endpoints', () => {
  const project = buildProject();
  const json = exportProject(project);
  const restored = validateImport(json);
  assert.equal(restored.items.length, project.items.length);
  assert.ok(restored.items.some((item) => item.type === 'exclusion'));
  assert.ok(restored.items.some((item) => item.type === 'decision'));
  assert.ok(restored.edges.length > 0);
  const invalid = JSON.parse(JSON.stringify(json)); invalid.project.edges[0].to = 'missing-endpoint';
  assert.throws(() => validateImport(invalid), /unknown endpoint/);
});


test('admin dashboard reply resolves one architecture decision without duplicating the admin area', () => {
  const items = extractClaims('For the admin area, we confirm that we want a separate custom dashboard rather than a CMS.', { id: 'admin-reply' });
  assert.deepEqual(items.map((item) => item.key), ['admin.architecture']);
  assert.equal(items[0].status, 'stated');
  assert.equal(items[0].detail, 'Separate custom dashboard');
});

test('the complete bakery reply creates only three real changes and suppresses answered no-ops', () => {
  const project = buildProject();
  const reply = 'For the admin area, we confirm that we want a separate custom dashboard rather than a CMS. Staff must be able to update product names, prices, availability and photographs without contacting a developer. The first website version must be ready for review by 5 March. Our seasonal promotion starts on 10 March, and the final launch must remain before 15 March. We confirm that customers will pay at the counter when collecting orders. Home delivery, online payments and customer accounts remain excluded. We still have not decided who will provide hosting, website maintenance, privacy-policy content or the final written content for the pages. All other requirements remain unchanged.';
  const result = reconcileMessage(reply, project, 'client_reply');
  assert.deepEqual(result.proposals.map((proposal) => proposal.itemKey).sort(), ['admin.architecture', 'timeline.promotion', 'timeline.review']);
  assert.ok(result.noops.some((entry) => entry.key === 'timeline.launch'));
  for (const key of ['admin.product-names', 'admin.prices', 'admin.availability', 'admin.photographs', 'payment.counter', 'delivery.home', 'payment.online', 'accounts.customer', 'hosting.provider', 'maintenance.provider', 'legal.privacy-content', 'content.page-copy']) {
    assert.ok(result.noops.some((entry) => entry.key === key), key);
  }
  assert.equal(result.extracted.some((item) => item.title === 'Client statement'), false);
});

test('remain-excluded wording is split into atomic exclusions and stays unchanged in reconciliation', () => {
  const project = buildProject();
  const result = reconcileMessage('Home delivery, online payments and customer accounts remain excluded.', project, 'client_change_request');
  assert.equal(result.proposals.length, 0);
  for (const key of ['delivery.home', 'payment.online', 'accounts.customer']) assert.ok(result.noops.some((entry) => entry.key === key), key);
});

test('still-undecided project responsibilities remain four separate open no-ops', () => {
  const project = buildProject();
  const result = reconcileMessage('We still have not decided who will provide hosting, website maintenance, privacy-policy content or the final written content for the pages.', project, 'client_reply');
  assert.equal(result.proposals.length, 0);
  assert.deepEqual(result.noops.map((entry) => entry.key).sort(), ['content.page-copy', 'hosting.provider', 'legal.privacy-content', 'maintenance.provider']);
});

test('all-other-requirements-unchanged statement creates no generic client-statement node', () => {
  const items = extractClaims('All other requirements remain unchanged.', { id: 'unchanged' });
  assert.deepEqual(items, []);
});

test('domain relationship rules connect loyalty, ordering and notifications without duplicate edges or cycles', () => {
  const project = buildProject();
  const required = [
    ['accounts.customer', 'Customer accounts'],
    ['loyalty.program', 'Customer loyalty programme'],
    ['loyalty.reward-points', 'Reward points earning and redemption'],
    ['loyalty.staff-management', 'Staff reward management'],
    ['notification.order-confirmation', 'Automatic order confirmation'],
    ['notification.recipients', 'Order notification recipients']
  ];
  for (const [key, title] of required) project.items.push({ id: `test_${key.replaceAll('.', '_')}`, key, title, type: 'requirement', status: 'stated', approval: 'approved', detail: title, quote: title });
  const first = createDomainEdges(project);
  project.edges.push(...first);
  assert.ok(first.length > 0);
  assert.equal(createDomainEdges(project).length, 0);
  const byId = new Map(project.items.map((item) => [item.id, item.key]));
  const pairs = new Set(project.edges.filter((edge) => edge.type === 'depends_on').map((edge) => `${byId.get(edge.from)}>${byId.get(edge.to)}`));
  for (const pair of [
    'loyalty.program>accounts.customer',
    'loyalty.reward-points>loyalty.program',
    'loyalty.reward-points>accounts.customer',
    'loyalty.reward-points>ordering.collection',
    'loyalty.staff-management>loyalty.program',
    'loyalty.staff-management>accounts.customer',
    'notification.order-confirmation>ordering.collection',
    'notification.recipients>notification.order-confirmation'
  ]) assert.ok(pairs.has(pair), pair);
  const adjacency = new Map();
  for (const edge of project.edges.filter((entry) => entry.type === 'depends_on')) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!adjacency.has(from)) adjacency.set(from, []);
    adjacency.get(from).push(to);
  }
  const visiting = new Set();
  const visited = new Set();
  const walk = (key) => {
    if (visiting.has(key)) return false;
    if (visited.has(key)) return true;
    visiting.add(key);
    for (const target of adjacency.get(key) || []) if (!walk(target)) return false;
    visiting.delete(key);
    visited.add(key);
    return true;
  };
  for (const key of adjacency.keys()) assert.equal(walk(key), true, `cycle detected at ${key}`);
  const labels = relationshipLabels(project);
  assert.ok(labels.some((edge) => edge.fromLabel === 'Order notification recipients' && edge.toLabel === 'Automatic order confirmation'));
});

test('baseline comparison disables unchanged versions and detects accepted changes', () => {
  const project = buildProject();
  const snapshot = JSON.parse(JSON.stringify({ items: project.items, edges: project.edges, messages: project.messages }));
  project.baselines.push({ version: 1, snapshot, summary: { approved: 0 } });
  assert.equal(baselineHasChanges(project), false);
  project.items.find((item) => item.key === 'accounts.customer').status = 'stated';
  assert.equal(baselineHasChanges(project), true);
  assert.equal(project.baselines[0].snapshot.items.find((item) => item.key === 'accounts.customer').status, 'excluded');
});

test('rejecting a simulated plan records evidence and resolves its scenario without changing scope', () => {
  const project = buildProject();
  const scenario = createSimulation(project, 'admin.architecture');
  const proposal = proposePlan(project, scenario, 'B');
  project.scenarios.push(scenario);
  project.proposals.push(proposal);
  const updated = applyProposal(project, proposal, 'rejected');
  assert.equal(updated.items.find((item) => item.key === 'admin.architecture').status, 'open');
  assert.equal(updated.scenarios[0].status, 'rejected');
  const event = updated.events[0];
  assert.equal(event.type, 'proposal_rejected');
  assert.ok(event.sourceQuote !== undefined);
  assert.equal(event.decision, 'rejected');
});


test('existing imported projects gain missing domain edges without changing their baseline snapshots', () => {
  const project = buildProject();
  const message = { id: 'migration-message', type: 'client_change_request' };
  const additions = extractClaims('We want to introduce a customer loyalty programme. Customers must be able to register an account, earn reward points for completed collection orders and redeem points for discounts on future orders. Staff should be able to view customer reward balances and manually adjust points when necessary. We also want an automatic order confirmation email after a customer submits a collection order. Both the customer and the bakery should receive a copy.', message);
  project.messages.push(message);
  project.items.push(...additions);
  const baselineSnapshot = JSON.parse(JSON.stringify({ items: project.items, edges: project.edges, messages: project.messages }));
  project.baselines.push({ version: 1, snapshot: baselineSnapshot, summary: { approved: 0 } });
  const added = ensureDomainEdges(project);
  assert.ok(added > 0);
  assert.ok(ensureDomainEdges(project) === 0);
  assert.ok(project.edges.some((edge) => edge.type === 'depends_on' && project.items.find((item) => item.id === edge.from)?.key === 'notification.recipients' && project.items.find((item) => item.id === edge.to)?.key === 'notification.order-confirmation'));
  assert.equal(project.baselines[0].snapshot.edges.length, baselineSnapshot.edges.length);
});

const restaurantAcceptanceBrief = `We run a restaurant in Pune and need a website. The website must have Home, Menu, About, Gallery and Contact pages. The menu must show dish names, descriptions, prices and allergen information. Staff must be able to add and edit menu items, update prices, update availability, manage reservations and change opening hours. Customers can reserve tables online. We have not decided whether reservations should be manual enquiries or live available slots with immediate confirmation. We do not want online payments, reservation deposits, takeaway ordering, home delivery or customer accounts in the first release. The reservation form must collect customer name, party size, date, time and email. The review deadline is 15 April 2027. The public launch deadline is 30 April 2027. The client will provide final website text, menu data, photographs and existing domain access. The site must support mobile and desktop.`;

test('restaurant evaluator brief extracts public menu separately from staff capabilities and dates', () => {
  const items = extractClaims(restaurantAcceptanceBrief, { id: 'restaurant-eval' });
  const byKey = new Map(items.map((item) => [item.key, item]));
  for (const key of ['menu.names', 'menu.descriptions', 'menu.prices', 'menu.allergens', 'admin.create-items', 'admin.edit-items', 'admin.prices', 'admin.availability', 'admin.reservations', 'admin.opening-hours', 'booking.capability', 'booking.method', 'timeline.review', 'timeline.launch', 'materials.final-copy', 'materials.menu-data', 'materials.photos', 'materials.domain-access']) {
    assert.ok(byKey.has(key), `missing ${key}`);
  }
  assert.equal(byKey.get('booking.method').status, 'open');
  assert.equal(items.filter((item) => item.status === 'open').length, 1);
  assert.equal(items.some((item) => item.tags?.includes('general')), false);
  assert.equal(byKey.get('timeline.review').detail.includes('15 April 2027'), true);
  assert.equal(byKey.get('timeline.launch').detail.includes('30 April 2027'), true);
});

test('client reply resolves the existing booking decision, preserves quote and suppresses existing exclusions and pages', () => {
  const project = buildProject(restaurantAcceptanceBrief);
  const decision = project.items.find((item) => item.key === 'booking.method');
  assert.equal(decision?.status, 'open');
  const reply = `We have decided to use live availability slots with immediate confirmation. The reservation form should collect the customer name, party size, date, time and email. The five pages must remain unchanged. We still do not want online payments, reservation deposits, takeaway ordering, home delivery or customer accounts.`;
  const result = reconcileMessage(reply, project, 'client_reply');
  assert.equal(result.proposals.filter((proposal) => proposal.itemKey === 'booking.method').length, 1);
  assert.equal(result.proposals.find((proposal) => proposal.itemKey === 'booking.method').kind, 'resolution');
  for (const key of ['pages.required', 'payment.online', 'payment.deposit', 'ordering.takeaway', 'delivery.home', 'accounts.customer']) {
    assert.ok(result.noops.some((entry) => entry.key === key), `expected no-op ${key}`);
  }
  for (const key of ['booking.name', 'booking.party-size', 'booking.date', 'booking.time', 'booking.email']) assert.ok(result.noops.some((entry) => entry.key === key), `expected field no-op ${key}`);
});

test('booking simulation presents the actual alternatives and retains the source quotation as context', () => {
  const project = buildProject(restaurantAcceptanceBrief);
  const scenario = createSimulation(project, 'booking.method');
  assert.match(scenario.planA.title, /Manual enquiry/i);
  assert.match(scenario.planB.title, /Live availability/i);
  const proposal = proposePlan(project, scenario, 'B');
  assert.ok(proposal.after.quote.length > 0);
  assert.equal(proposal.after.evidence.quoteFound, false);
  assert.match(proposal.after.evidence.note, /Original quotation/);
});

test('drift distinguishes a partial reservation-deposit reversal from unchanged scope and deferral', () => {
  const project = buildProject(restaurantAcceptanceBrief);
  const resolved = project.items.find((item) => item.key === 'booking.method');
  resolved.status = 'stated'; resolved.detail = 'Customers book live available slots and receive immediate confirmation.';
  const message = { id: 'drift-eval', type: 'client_change_request' };
  const text = `We have a few updates to the website scope. The existing five pages must remain unchanged. We will now accept a refundable ₹500 reservation deposit online for table reservations only; the remaining bill will still be paid at the restaurant. Please add a Private Dining page and a dietary preference field to the reservation form. Keep live availability slots and immediate confirmation unchanged. The review deadline of 15 April 2027 and public launch deadline of 30 April 2027 remain unchanged. Loyalty accounts may be considered for a future release. All other requirements remain unchanged.`;
  const result = reconcileMessage(text, project, 'client_change_request');
  assert.equal(result.proposals.some((proposal) => proposal.kind === 'exclusion_reversal' && proposal.itemKey === 'payment.deposit'), true);
  assert.equal(result.proposals.some((proposal) => proposal.itemKey === 'page.private-dining'), true);
  assert.equal(result.proposals.some((proposal) => proposal.itemKey === 'reservation.dietary-preference'), true);
  assert.equal(result.proposals.some((proposal) => proposal.itemKey === 'payment.online'), false);
  assert.equal(result.proposals.some((proposal) => proposal.itemKey === 'delivery.home'), false);
  assert.equal(result.proposals.some((proposal) => proposal.itemKey === 'timeline.review' || proposal.itemKey === 'timeline.launch'), false);
  assert.equal(result.noops.some((entry) => entry.key === 'booking.method'), true);
  assert.equal(result.proposals.some((proposal) => proposal.kind === 'deferral' && proposal.itemKey === 'loyalty.accounts'), true);
  const accepted = result.proposals.find((proposal) => proposal.itemKey === 'payment.deposit');
  const updated = applyProposal(project, accepted, 'accepted');
  assert.equal(updated.items.find((item) => item.key === 'payment.deposit').status, 'stated');
  assert.equal(updated.items.find((item) => item.key === 'payment.online').status, 'excluded');
  assert.equal(updated.items.find((item) => item.key === 'delivery.home').status, 'excluded');
});

test('unrecognised domain claims receive stable, human-readable review items rather than silently disappearing', () => {
  const text = 'The audit log should retain all changes for two years.';
  const first = extractClaims(text, { id: 'custom-1' });
  const second = reconcileMessage(text, { items: first }, 'client_reply');
  assert.equal(first[0].title, 'Audit log retention');
  assert.equal(second.proposals.length, 0);
  assert.equal(second.noops.length, 1);
});

test('an unfamiliar integration decision creates two plans named after the client alternatives', () => {
  const text = 'We have not decided whether to integrate with our existing ERP or build a separate data service.';
  const items = extractClaims(text, { id: 'erp-1' });
  const decision = items.find((item) => item.status === 'open');
  assert.ok(decision);
  const project = { items, proposals: [], scenarios: [] };
  const scenario = createSimulation(project, decision.key);
  assert.match(scenario.planA.title, /existing ERP/i);
  assert.match(scenario.planB.title, /separate data service/i);
});

test('logistics portal brief recognises access controls, tracking, billing, support and an unfamiliar integration fork', () => {
  const text = `We need a customer portal for our logistics company. Customers should create accounts, sign in with SSO, track shipments, download invoices and open support tickets. Operations staff need to update shipment status and assign drivers. We have not decided whether to integrate with our existing ERP or build a separate data service. The first release must launch by 1 June 2027. Multi-factor authentication is required. No public user registration; accounts are invitation-only. The audit log should retain changes for 2 years.`;
  const items = extractClaims(text, { id: 'logistics-eval' });
  const byKey = new Map(items.map((item) => [item.key, item]));
  for (const key of ['auth.sso', 'auth.mfa', 'shipment.tracking', 'billing.invoice-download', 'support.ticketing', 'admin.status-updates', 'admin.assignments', 'accounts.public-registration', 'accounts.invitation-only', 'audit.retention', 'timeline.launch']) assert.ok(byKey.has(key), `missing ${key}`);
  assert.equal(byKey.get('accounts.public-registration').status, 'excluded');
  assert.equal(items.filter((item) => item.status === 'open').length, 1);
  const decision = items.find((item) => item.status === 'open');
  const scenario = createSimulation({ items, proposals: [], scenarios: [] }, decision.key);
  assert.match(scenario.planA.title, /existing ERP/i);
  assert.match(scenario.planB.title, /separate data service/i);
});

test('conference platform brief separates booking, cancellation, organiser controls, exclusions and beta milestones', () => {
  const text = `Build an event booking platform for a conference organiser. Attendees should browse sessions, reserve seats, cancel bookings and receive email confirmations. Organisers need to create sessions, set capacity, and export attendee lists. We are unsure whether payments will be collected online or at the venue. The first release excludes mobile apps and livestreaming. A beta is due 10 May 2027 and launch is 1 June 2027.`;
  const items = extractClaims(text, { id: 'conference-eval' });
  const byKey = new Map(items.map((item) => [item.key, item]));
  for (const key of ['event.session-browse', 'booking.capability', 'booking.cancellation', 'notification.email-confirmation', 'admin.sessions', 'admin.capacity', 'data.export', 'platform.mobile-app', 'media.livestream', 'timeline.beta', 'timeline.launch']) assert.ok(byKey.has(key), `missing ${key}`);
  assert.equal(byKey.get('platform.mobile-app').status, 'excluded');
  assert.equal(byKey.get('media.livestream').status, 'excluded');
  assert.equal(byKey.get('timeline.beta').status, 'stated');
  assert.equal(items.filter((item) => item.status === 'open').length, 2);
});

test('an unfamiliar open decision can be resolved by a later explicit selection of a stored alternative', () => {
  const original = 'We have not decided whether to integrate with our existing ERP or build a separate data service.';
  const items = extractClaims(original, { id: 'erp-original' });
  const decision = items.find((item) => item.status === 'open');
  assert.equal(decision.alternatives.length, 2);
  const result = reconcileMessage('We will integrate with our existing ERP.', { items }, 'client_reply');
  assert.equal(result.proposals.length, 1);
  assert.equal(result.proposals[0].itemKey, decision.key);
  assert.equal(result.proposals[0].kind, 'resolution');
  assert.equal(result.proposals[0].after.status, 'stated');
});

test('payment method alternatives produce grounded plans and a later venue decision resolves the same node', () => {
  const original = 'We are unsure whether payments will be collected online or at the venue.';
  const items = extractClaims(original, { id: 'payment-original' });
  const decision = items.find((item) => item.key === 'payment.method');
  assert.equal(decision?.status, 'open');
  const scenario = createSimulation({ items, proposals: [], scenarios: [] }, 'payment.method');
  assert.match(scenario.planA.title, /Online payment/i);
  assert.match(scenario.planB.title, /venue/i);
  const result = reconcileMessage('We have decided to collect payments at the venue.', { items }, 'client_reply');
  assert.equal(result.proposals.length, 1);
  assert.equal(result.proposals[0].itemKey, 'payment.method');
  assert.equal(result.proposals[0].kind, 'resolution');
});

const restaurantEvaluatorFixture = `We run a restaurant in Pune and need a website for our restaurant. The website must have six pages: Home, Menu, About Us, Gallery, Reservations and Contact. It must work on mobile and desktop. The public Menu must show dish names, descriptions, prices and allergen information. Customers must be able to request a table reservation online. The reservation form must collect the customer's name, party size, preferred date, preferred time and email address. We have not decided whether reservation requests should be confirmed manually by staff or whether customers should select live available slots and receive immediate confirmation. We do not want online payments, reservation deposits, takeaway ordering, home delivery or customer accounts in the first release. The remaining bill will be paid at the restaurant. We already use WordPress and want to keep the website on WordPress, including its existing admin area. Staff must be able to add and edit menu items, update prices, update availability, manage reservations and change opening hours. We will provide the final website text, menu data, photographs and existing domain access. The review deadline is 15 April 2027 and the public launch deadline is 30 April 2027. Hosting and maintenance responsibilities are not yet decided. The website should use the restaurant's existing brand colours. Use temporary placeholders until final content and photographs are supplied. This is the only major implementation decision we have not finalised.`;

function buildRestaurantEvaluatorProject() {
  const project = createProject('Restaurant website');
  const message = { id: 'restaurant-original', type: 'original_request', content: restaurantEvaluatorFixture, createdAt: new Date().toISOString() };
  const items = extractClaims(restaurantEvaluatorFixture, message);
  project.messages.push(message);
  project.items.push(...items);
  project.edges = createSourceEdges(project, message.id, items);
  project.edges.push(...createDomainEdges(project));
  return project;
}

test('reconstructed restaurant evaluator fixture extracts atomic pages, menu, staff, exclusions, WordPress, dates and responsibilities', () => {
  const project = buildRestaurantEvaluatorProject();
  const byKey = new Map(project.items.map((item) => [item.key, item]));
  assert.match(byKey.get('pages.required').detail, /Home, Menu, About Us, Gallery, Reservations and Contact/);
  for (const key of ['menu.names', 'menu.descriptions', 'menu.prices', 'menu.allergens']) assert.ok(byKey.has(key), key);
  assert.equal(new Set(['menu.names', 'menu.descriptions', 'menu.prices', 'menu.allergens'].map((key) => byKey.get(key).detail)).size, 4);
  for (const key of ['admin.create-items', 'admin.edit-items', 'admin.prices', 'admin.availability', 'admin.reservations', 'admin.opening-hours']) assert.equal(byKey.get(key)?.status, 'stated', key);
  assert.equal(byKey.get('admin.availability').quote, 'Staff must be able to add and edit menu items, update prices, update availability, manage reservations and change opening hours.');
  for (const key of ['payment.online', 'payment.deposit', 'ordering.takeaway', 'delivery.home', 'accounts.customer']) assert.equal(byKey.get(key)?.status, 'excluded', key);
  assert.equal(byKey.get('booking.capability')?.title, 'Online table reservations');
  assert.equal(byKey.get('booking.method')?.status, 'open');
  for (const key of ['booking.name', 'booking.party-size', 'booking.date', 'booking.time', 'booking.email']) assert.ok(byKey.has(key), key);
  assert.equal(byKey.get('platform.wordpress')?.status, 'stated');
  assert.equal(byKey.get('admin.area')?.type, 'constraint');
  assert.match(byKey.get('timeline.review')?.detail || '', /15 April 2027/);
  assert.match(byKey.get('timeline.launch')?.detail || '', /30 April 2027/);
  for (const key of ['materials.final-copy', 'materials.menu-data', 'materials.photos', 'materials.domain-access']) assert.ok(byKey.has(key), key);
  assert.equal(byKey.get('hosting.provider')?.status, 'open');
  assert.equal(byKey.get('maintenance.provider')?.status, 'open');
  assert.equal(byKey.get('design.brand-colours')?.status, 'stated');
  assert.equal(byKey.has('design.specifics'), false);
  assert.equal(byKey.get('content.placeholders')?.status, 'stated');
  assert.equal(byKey.has('admin.photographs'), false);
  assert.equal(byKey.has('materials.menu'), false);
  assert.equal(project.items.some((item) => item.key.startsWith('general.') && /only major implementation decision/i.test(item.quote)), false);
  assert.equal(project.items.some((item) => item.title === 'Client statement'), false);
  const booking = byKey.get('booking.method');
  const availability = byKey.get('admin.availability');
  assert.match(booking.quote, /manual.*live available slots/i);
  assert.match(availability.quote, /staff must be able/i);
  assert.ok(project.edges.some((edge) => edge.type === 'depends_on'));
});

test('restaurant Reply resolves the existing booking decision and treats repeated scope as no-ops', () => {
  const project = buildRestaurantEvaluatorProject();
  const scenario = createSimulation(project, 'booking.method');
  project.scenarios.push(scenario);
  const plan = proposePlan(project, scenario, 'A');
  project.proposals.push(plan);
  const reply = `We have decided to use live availability slots with immediate confirmation. The existing six pages must remain unchanged. The reservation form must collect the customer's name, party size, preferred date, preferred time and email address. The remaining bill will be paid at the restaurant. The existing WordPress platform and admin area remain unchanged. Staff must be able to add and edit menu items, update prices, update availability, manage reservations and change opening hours. Online payments, reservation deposits, takeaway ordering, home delivery and customer accounts remain excluded. We still have not decided who will provide hosting and website maintenance. Continue using temporary placeholders until final content and photographs are supplied. The review deadline and public launch deadline remain unchanged. No other scope changes requested.`;
  const result = reconcileMessage(reply, project, 'client_reply');
  assert.deepEqual(result.proposals.map((entry) => entry.itemKey), ['booking.method']);
  assert.equal(result.proposals[0].kind, 'resolution');
  assert.ok(result.noops.some((entry) => entry.key === 'payment.counter'));
  for (const key of ['payment.online', 'payment.deposit', 'ordering.takeaway', 'delivery.home', 'accounts.customer', 'booking.name', 'booking.party-size', 'booking.date', 'booking.time', 'booking.email', 'hosting.provider', 'maintenance.provider', 'content.placeholders', 'platform.wordpress', 'admin.area', 'admin.create-items', 'admin.edit-items', 'admin.prices', 'admin.availability', 'admin.reservations', 'admin.opening-hours']) assert.ok(result.noops.some((entry) => entry.key === key), key);
  assert.equal(result.extracted.some((item) => item.title === 'Client statement'), false);
  assert.equal(project.items.find((item) => item.key === 'booking.method').status, 'open');
  const accepted = applyProposal(project, result.proposals[0], 'accepted');
  const resolved = accepted.items.find((item) => item.key === 'booking.method');
  assert.match(resolved.quote, /We have not decided whether reservation requests should be confirmed manually/i);
  assert.ok(resolved.supportingSources.some((source) => /We have decided to use live availability slots/i.test(source.quote)));
  assert.equal(resolved.sourceMessageId, 'restaurant-original');
  assert.equal(plan.after.status, 'stated');
  assert.equal(plan.after.evidence.quoteFound, false);
  assert.match(plan.after.quote, /manual.*live available slots/i);
});

test('restaurant booking simulation retains Plan A and Plan B identity, evidence context and open scope until acceptance', () => {
  const project = buildRestaurantEvaluatorProject();
  const scenario = createSimulation(project, 'booking.method');
  assert.equal(scenario.planA.title, 'Manual enquiry with staff confirmation');
  assert.equal(scenario.planB.title, 'Live availability with immediate confirmation');
  assert.ok(scenario.planA.deliverables.some((entry) => /staff reservation inbox/i.test(entry)));
  assert.ok(scenario.planB.acceptance.some((entry) => /unavailable to concurrent customers/i.test(entry)));
  const proposal = proposePlan(project, scenario, 'A');
  assert.equal(proposal.planName, 'A');
  assert.equal(proposal.after.status, 'stated');
  assert.equal(proposal.after.evidence.quoteFound, false);
  assert.match(proposal.after.quote, /manual.*live available slots/i);
  assert.equal(project.items.find((item) => item.key === 'booking.method').status, 'open');
});

test('restaurant Drift separates deposit reversal, new scope, no-ops, admin refinement and future deferral', () => {
  const project = buildRestaurantEvaluatorProject();
  const bookingReply = reconcileMessage('We have decided to use live availability slots with immediate confirmation.', project, 'client_reply');
  project.messages.push(bookingReply.message);
  project.proposals.push(...bookingReply.proposals);
  Object.assign(project, applyProposal(project, bookingReply.proposals[0], 'accepted'));
  const baselineSnapshot = JSON.parse(JSON.stringify({ items: project.items, edges: project.edges, messages: project.messages }));
  project.baselines.push({ version: 1, snapshot: baselineSnapshot, summary: { approved: 1 } });
  const drift = `We have a few updates to the website scope. The existing six pages must remain unchanged. We will now accept a refundable ₹500 reservation deposit online for table reservations only; the remaining bill will still be paid at the restaurant. This is the only change to the earlier exclusions: online payments, takeaway ordering, home delivery and customer accounts remain excluded; reservation deposits are now permitted only for table reservations. Please add a Private Dining page and a dietary preference field to the reservation form. For the WordPress admin area, staff should be able to view and manage dietary preferences for each reservation while retaining all existing menu-item creation and editing, price, availability, reservation-management and opening-hours controls. Keep live availability slots and immediate confirmation unchanged. The review deadline of 15 April 2027 and public launch deadline of 30 April 2027 remain unchanged. Loyalty accounts may be considered for a future release, not the current release. All other existing requirements remain unchanged.`;
  const result = reconcileMessage(drift, project, 'client_change_request');
  const proposalKeys = result.proposals.map((entry) => entry.itemKey).sort();
  assert.deepEqual(proposalKeys, ['admin.dietary-preferences', 'loyalty.accounts', 'page.private-dining', 'payment.deposit', 'payment.online', 'reservation.dietary-preference'].sort());
  assert.equal(result.proposals.find((entry) => entry.itemKey === 'payment.deposit').kind, 'exclusion_reversal');
  assert.equal(result.proposals.find((entry) => entry.itemKey === 'payment.online').kind, 'partial_exclusion_reversal');
  assert.match(result.proposals.find((entry) => entry.itemKey === 'payment.online').after.detail, /remain excluded except for refundable reservation deposits/i);
  assert.equal(result.proposals.find((entry) => entry.itemKey === 'loyalty.accounts').kind, 'deferral');
  assert.ok(result.openQuestions.some((entry) => entry.key === 'payment.deposit'));
  assert.equal(result.extracted.some((item) => item.key.startsWith('general.')), false);
  for (const key of ['payment.counter', 'ordering.takeaway', 'delivery.home', 'accounts.customer', 'booking.method', 'timeline.review', 'timeline.launch', 'platform.wordpress', 'admin.create-items', 'admin.edit-items', 'admin.prices', 'admin.availability', 'admin.reservations', 'admin.opening-hours']) assert.ok(result.noops.some((entry) => entry.key === key), key);
  for (const proposal of result.proposals) {
    project.proposals.push(proposal);
    Object.assign(project, applyProposal(project, proposal, 'accepted'));
  }
  const live = new Map(project.items.map((item) => [item.key, item]));
  assert.equal(live.get('payment.deposit').status, 'stated');
  assert.match(live.get('payment.deposit').quote, /reservation deposits/i);
  assert.ok(live.get('payment.deposit').supportingSources.some((source) => /refundable ₹500 reservation deposit/i.test(source.quote)));
  assert.equal(live.get('payment.online').status, 'excluded');
  assert.match(live.get('payment.online').quote, /online payments/i);
  assert.ok(live.get('payment.online').supportingSources.some((source) => /remain excluded; reservation deposits/i.test(source.quote)));

  assert.match(live.get('payment.online').detail, /except for refundable reservation deposits/i);
  for (const key of ['ordering.takeaway', 'delivery.home', 'accounts.customer']) assert.equal(live.get(key).status, 'excluded', key);
  for (const key of ['admin.create-items', 'admin.edit-items', 'admin.prices', 'admin.availability', 'admin.reservations', 'admin.opening-hours']) assert.equal(live.get(key).status, 'stated', key);
  assert.equal(live.get('page.private-dining').status, 'stated');
  assert.equal(live.get('reservation.dietary-preference').status, 'stated');
  assert.equal(live.get('admin.dietary-preferences').status, 'stated');
  assert.equal(live.get('loyalty.accounts').status, 'deferred');
  assert.equal(project.baselines[0].snapshot.items.find((item) => item.key === 'payment.deposit').status, 'excluded');
  assert.equal(project.baselines[0].snapshot.items.some((item) => item.key === 'page.private-dining'), false);
});

test('restaurant remaining-bill payment is extracted as an existing requirement and reaffirmed without a duplicate', () => {
  const original = { id: 'counter-original', type: 'original_request', content: 'Customers pay the remaining bill at the restaurant.' };
  const project = createProject('Restaurant');
  project.messages.push(original);
  project.items.push(...extractClaims(original.content, original));
  const reply = reconcileMessage('The remaining bill will still be paid at the restaurant.', project, 'client_reply');
  assert.equal(project.items.find((item) => item.key === 'payment.counter')?.status, 'stated');
  assert.equal(reply.proposals.some((proposal) => proposal.itemKey === 'payment.counter'), false);
  assert.ok(reply.noops.some((item) => item.key === 'payment.counter'));
});

test('festival brief extracts atomic requirements and a typed payment decision without swallowing later clauses', () => {
  const brief = `We are organising the Northside Community Learning Festival and need a registration portal for the event. Attendees must be able to browse available workshops and sessions, register for a session, cancel a booking, and receive an email confirmation. Organisers must be able to create sessions, set a capacity for each session, and export attendee data as CSV. Staff access must use single sign-on and multi-factor authentication. Organiser accounts must be invitation-only. We have not decided whether participants should pay online during registration or pay at the venue on the event day. A native mobile app and livestreaming are not required for the first release. The first release must be ready by 20 May 2027. The festival takes place on 12 June 2027. The client will supply workshop descriptions and speaker photographs. The existing university IT team will provide hosting.`;
  const byKey = new Map(extractClaims(brief, { id: 'festival-original' }).map((item) => [item.key, item]));
  for (const key of ['event.session-browse', 'event.session-registration', 'booking.cancellation', 'notification.email-confirmation', 'admin.sessions', 'admin.capacity', 'data.export', 'auth.sso', 'auth.mfa', 'accounts.invitation-only', 'materials.class-descriptions', 'materials.speaker-photographs', 'hosting.provider']) assert.ok(byKey.has(key), key);
  assert.equal(byKey.get('payment.method')?.status, 'open');
  assert.equal(byKey.get('platform.mobile-app')?.status, 'excluded');
  assert.equal(byKey.get('media.livestream')?.status, 'excluded');
  assert.equal(byKey.get('timeline.launch')?.detail, 'The first release must be ready by 20 May 2027.');
  assert.equal(byKey.get('event.date')?.detail, 'The festival takes place on 12 June 2027.');
  assert.equal(byKey.has('booking.capability'), false);
  assert.equal(byKey.has('booking.email'), false);
});

test('festival reply resolves only payment and treats every reaffirmed requirement as a no-op', () => {
  const brief = `We are organising the Northside Community Learning Festival and need a registration portal for the event. Attendees must be able to browse available workshops and sessions, register for a session, cancel a booking, and receive an email confirmation. Organisers must be able to create sessions, set a capacity for each session, and export attendee data as CSV. Staff access must use single sign-on and multi-factor authentication. Organiser accounts must be invitation-only. We have not decided whether participants should pay online during registration or pay at the venue on the event day. A native mobile app and livestreaming are not required for the first release. The first release must be ready by 20 May 2027. The festival takes place on 12 June 2027. The client will supply workshop descriptions and speaker photographs. The existing university IT team will provide hosting.`;
  const project = buildProject(brief);
  const reply = `We have decided that participants will pay at the venue on the event day. Attendee session browsing, registration, cancellation and email confirmations remain unchanged. Organisers must still be able to create sessions, set session capacity and export attendee data as CSV. Single sign-on, multi-factor authentication and invitation-only organiser accounts remain required. A native mobile app and livestreaming remain excluded from the first release. The first release deadline remains 20 May 2027 and the festival date remains 12 June 2027. No other scope changes are requested.`;
  const result = reconcileMessage(reply, project, 'client_reply');
  assert.deepEqual(result.proposals.map((proposal) => proposal.itemKey), ['payment.method']);
  for (const key of ['event.session-browse', 'event.session-registration', 'booking.cancellation', 'notification.email-confirmation', 'admin.sessions', 'admin.capacity', 'data.export', 'auth.sso', 'auth.mfa', 'accounts.invitation-only', 'platform.mobile-app', 'media.livestream', 'event.date']) assert.ok(result.noops.some((entry) => entry.key === key), key);
  const scenario = createSimulation({ ...project, items: project.items.map((item) => item.key === 'payment.method' ? { ...item, status: 'open' } : item) }, 'payment.method');
  assert.match(scenario.planA.decision, /participants pay online during session registration/i);
  assert.match(scenario.planB.decision, /participants register for a session online and pay staff in person at the venue/i);
});

test('festival drift detects the waitlist and future deferral without proposing unchanged requirements', () => {
  const brief = `We are organising the Northside Community Learning Festival and need a registration portal for the event. Attendees must be able to browse available workshops and sessions, register for a session, cancel a booking, and receive an email confirmation. Organisers must be able to create sessions, set a capacity for each session, and export attendee data as CSV. Staff access must use single sign-on and multi-factor authentication. Organiser accounts must be invitation-only. We have not decided whether participants should pay online during registration or pay at the venue on the event day. A native mobile app and livestreaming are not required for the first release. The first release must be ready by 20 May 2027. The festival takes place on 12 June 2027. The client will supply workshop descriptions and speaker photographs. The existing university IT team will provide hosting.`;
  const project = buildProject(brief);
  const drift = `Please add a waitlist for workshops that reach capacity. Gift vouchers may be considered for a future release, not this release. All existing attendee session browsing, registration, cancellation and email confirmation behaviour remains unchanged. Organisers must retain session creation, capacity management and attendee CSV export. Payment at the venue remains unchanged. The native mobile app and livestreaming remain excluded. The first release deadline and festival date remain unchanged.`;
  const result = reconcileMessage(drift, project, 'client_change_request');
  assert.deepEqual(result.proposals.map((proposal) => proposal.itemKey).sort(), ['event.session-waitlist', 'feature.gift-vouchers']);
  assert.equal(result.proposals.find((proposal) => proposal.itemKey === 'feature.gift-vouchers')?.kind, 'deferral');
  for (const key of ['event.session-browse', 'event.session-registration', 'booking.cancellation', 'notification.email-confirmation', 'admin.capacity', 'data.export', 'payment.method', 'platform.mobile-app', 'media.livestream', 'event.date']) assert.ok(result.noops.some((entry) => entry.key === key), key);
});

test('simulator refuses to invent alternatives when an open decision does not state two options', () => {
  const project = buildProject('We have not decided how the system should handle data retention.');
  const decision = project.items.find((item) => item.status === 'open');
  assert.ok(decision);
  assert.throws(
    () => createSimulation(project, decision.key),
    /alternatives are not explicit enough to simulate safely/i
  );
});

test('public library brief extracts atomic functional scope, bilingual constraints, typed fine decision, exclusions, deadline and client dependencies', () => {
  const brief = `A municipal council wants a web-based public library management system. Members must be able to search the catalogue, reserve books and view their borrowing history. Librarians must be able to issue and return books, register members and manage book records. Members should receive email notifications when reserved books become available and when borrowed books are approaching their due dates. Administrators must be able to generate monthly circulation reports and export them as CSV. Staff must authenticate using the council's existing SSO system. Public members must be able to register using their email addresses. The system must support English and Marathi. We have not decided whether overdue fines should be calculated automatically or entered manually by librarians. A native mobile application and online payment gateway are not required for the first release. The first release must be completed by 30 June 2027. The council will provide the existing book catalogue and hosting infrastructure.`;
  const items = extractClaims(brief, { id: 'library-original', type: 'original_request' });
  const byKey = new Map(items.map(item => [item.key, item]));
  for (const key of ['catalogue.search','books.reservation','members.borrowing-history','librarian.issue-books','librarian.return-books','members.registration-staff','catalogue.manage-records','notifications.reservation-available','notifications.due-date-reminder','reports.monthly-circulation','reports.csv-export','auth.sso','members.public-registration','localization.english','localization.marathi','materials.book-catalogue','hosting.council-infrastructure']) assert.ok(byKey.has(key), key);
  assert.equal(byKey.get('fines.calculation-method')?.status, 'open');
  assert.equal(byKey.get('fines.calculation-method')?.alternatives?.length, 2);
  assert.equal(byKey.get('platform.mobile-app')?.status, 'excluded');
  assert.equal(byKey.get('payment.online')?.status, 'excluded');
  assert.equal(byKey.get('timeline.launch')?.status, 'stated');
  const project = { items };
  const scenario = createSimulation(project, 'fines.calculation-method');
  assert.match(scenario.planA.title, /automatic/i);
  assert.match(scenario.planB.title, /manual/i);
});

test('public library seven-stage workflow: reply, simulation, baseline, drift and change-order inputs remain evidence-grounded', () => {
  const brief = `A municipal council wants a web-based public library management system. Members must be able to search the catalogue, reserve books and view their borrowing history. Librarians must be able to issue and return books, register members and manage book records. Members should receive email notifications when reserved books become available and when borrowed books are approaching their due dates. Administrators must be able to generate monthly circulation reports and export them as CSV. Staff must authenticate using the council's existing SSO system. Public members must be able to register using their email addresses. The system must support English and Marathi. We have not decided whether overdue fines should be calculated automatically or entered manually by librarians. A native mobile application and online payment gateway are not required for the first release. The first release must be completed by 30 June 2027. The council will provide the existing book catalogue and hosting infrastructure.`;
  const project = buildProject(brief);
  
  // Stage 1 — source intake: source is retained and every extracted node has traceable provenance.
  assert.equal(project.messages[0].type, 'original_request');
  assert.ok(project.items.length >= 20);
  assert.ok(project.items.every(item => item.quote && item.sourceMessageId === project.messages[0].id));

  // Stage 2 — Label: resolve the one explicit open decision; all reaffirmed scope is a no-op.
  const replyText = `We have decided that librarians will enter overdue fines manually. Members can search the catalogue; this remains unchanged. Members can reserve books; this remains unchanged. Members can view borrowing history; this remains unchanged. Librarians can issue books; this remains unchanged. Librarians can return books; this remains unchanged. Librarians can register members; this remains unchanged. Librarians can manage book records; this remains unchanged. Members receive email notifications when reserved books become available; this remains unchanged. Members receive email notifications when borrowed books are approaching their due dates; this remains unchanged. Administrators can generate monthly circulation reports; this remains unchanged. Administrators can export reports as CSV; this remains unchanged. Staff use council SSO; this remains unchanged. The system supports English and Marathi; this remains unchanged. The native mobile application and online payment gateway remain excluded. The first release must be completed by 30 June 2027.`;
  const reply = reconcileMessage(replyText, project, 'client_reply');
  assert.deepEqual(reply.proposals.map(item => item.itemKey), ['fines.calculation-method']);
  for (const key of ['catalogue.search','books.reservation','members.borrowing-history','librarian.issue-books','librarian.return-books','members.registration-staff','catalogue.manage-records','notifications.reservation-available','notifications.due-date-reminder','reports.monthly-circulation','reports.csv-export','auth.sso','localization.english','localization.marathi','timeline.launch','platform.mobile-app','payment.online']) assert.ok(reply.noops.some(item => item.key === key), `reply no-op: ${key}`);
  project.messages.push(reply.message); project.proposals.push(...reply.proposals);
  Object.assign(project, applyProposal(project, reply.proposals[0], 'accepted'));
  const resolvedFine = project.items.find(item => item.key === 'fines.calculation-method');
  assert.equal(resolvedFine.status, 'stated');
  assert.equal(resolvedFine.approval, 'approved');
  assert.match(resolvedFine.detail, /librarians enter overdue fines manually/i);
  assert.ok(resolvedFine.supportingSources.some(source => /librarians will enter overdue fines manually/i.test(source.quote)));

  // Stage 3 — Graph: every source edge resolves to a real item/message; no dangling IDs.
  const ids = new Set([...project.items.map(item => item.id), ...project.messages.map(message => message.id)]);
  project.edges.push(...createDomainEdges(project));
  assert.ok(project.edges.length >= project.items.length);
  assert.ok(project.edges.every(edge => ids.has(edge.from) && ids.has(edge.to)));
  const dependencyPairs = new Set(project.edges.filter(edge => edge.type === 'depends_on').map(edge => `${project.items.find(item => item.id === edge.from)?.key}->${project.items.find(item => item.id === edge.to)?.key}`));
  for (const pair of ['books.reservation->catalogue.search','notifications.reservation-available->books.reservation','notifications.due-date-reminder->members.borrowing-history','reports.csv-export->reports.monthly-circulation','fines.calculation-method->librarian.return-books']) assert.ok(dependencyPairs.has(pair), pair);

  // Stage 4 — Simulate: settled decisions cannot be simulated; selected plan is a proposal only.
  assert.throws(() => createSimulation(project, 'fines.calculation-method'), /only genuinely open decisions/i);
  const unresolvedProject = { ...project, items: project.items.map(item => item.key === 'fines.calculation-method' ? { ...item, status: 'open', approval: 'unapproved', detail: 'It is undecided whether overdue fines are calculated automatically or entered manually by librarians.' } : item) };
  const scenario = createSimulation(unresolvedProject, 'fines.calculation-method');
  assert.match(scenario.planA.title, /automatic/i);
  assert.match(scenario.planB.title, /manual/i);
  const simulationProposal = proposePlan(unresolvedProject, scenario, 'B');
  assert.equal(simulationProposal.after.status, 'stated');
  assert.equal(simulationProposal.after.evidence.quoteFound, false);
  assert.match(simulationProposal.after.provenance, /Plan B/);
  assert.equal(unresolvedProject.items.find(item => item.key === 'fines.calculation-method').status, 'open');

  // Stage 5 — Reply audit: original source remains intact; decision update is linked as supporting evidence.
  assert.equal(project.messages[0].content, brief);
  assert.equal(project.messages[1].content, replyText);
  assert.equal(resolvedFine.quote, project.items.find(item => item.key === 'fines.calculation-method').quote);
  assert.equal(resolvedFine.supportingSources.length, 1);

  // Stage 6 — Baseline: freeze a stable snapshot after approval and ensure later edits do not mutate it.
  for (const item of project.items) if (item.status === 'stated' && item.type !== 'context') item.approval = 'approved';
  const snapshot = JSON.parse(JSON.stringify({ items: project.items, edges: project.edges, messages: project.messages }));
  project.baselines.push({ id: 'baseline-library-v1', version: 1, frozenAt: new Date().toISOString(), snapshot, summary: { approved: project.items.filter(item => item.approval === 'approved').length } });
  assert.equal(baselineHasChanges(project), false);
  const frozenFine = project.baselines[0].snapshot.items.find(item => item.key === 'fines.calculation-method');
  const changedFine = project.items.find(item => item.key === 'fines.calculation-method');
  changedFine.detail = 'Changed after baseline for test only.';
  assert.equal(frozenFine.detail, 'Librarians enter overdue fines manually.');
  assert.equal(baselineHasChanges(project), true);
  changedFine.detail = frozenFine.detail;
  assert.equal(baselineHasChanges(project), false);

  // Stage 7 — Drift / Change Order: new scope + future deferral are proposed, unchanged scope is not.
  const driftText = `Please add a waitlist for books that are currently checked out. SMS notifications may be considered for a future release, not the first release. Catalogue search, book reservations, borrowing history, librarians issue and return books, register members, book record management, email notifications, monthly reports, CSV export, staff SSO, public email registration, English and Marathi support, and manual overdue fine entry remain unchanged. The native mobile app and online payment gateway remain excluded. The first release must be completed by 30 June 2027.`;
  const drift = reconcileMessage(driftText, project, 'client_change_request');
  assert.deepEqual(drift.proposals.map(item => item.itemKey).sort(), ['books.waitlist','notifications.sms']);
  assert.equal(drift.proposals.find(item => item.itemKey === 'notifications.sms').kind, 'deferral');
  for (const key of ['catalogue.search','books.reservation','members.borrowing-history','librarian.issue-books','librarian.return-books','reports.monthly-circulation','reports.csv-export','auth.sso','localization.english','localization.marathi','fines.calculation-method','platform.mobile-app','payment.online','timeline.launch']) assert.ok(drift.noops.some(item => item.key === key), `drift no-op: ${key}`);
  // Accept only the new waitlist; future SMS remains a deferral, not current scope.
  project.messages.push(drift.message);
  const waitlist = drift.proposals.find(item => item.itemKey === 'books.waitlist');
  project.proposals.push(...drift.proposals);
  Object.assign(project, applyProposal(project, waitlist, 'accepted'));
  const deferred = drift.proposals.find(item => item.itemKey === 'notifications.sms');
  Object.assign(project, applyProposal(project, deferred, 'deferred'));
  assert.equal(project.items.find(item => item.key === 'books.waitlist').approval, 'approved');
  assert.equal(project.items.find(item => item.key === 'notifications.sms'), undefined);
  assert.equal(project.baselines[0].snapshot.items.some(item => item.key === 'books.waitlist'), false);
  assert.equal(baselineHasChanges(project), true);
  const acceptedChanges = project.items.filter(item => !project.baselines[0].snapshot.items.some(base => base.key === item.key));
  assert.deepEqual(acceptedChanges.map(item => item.key), ['books.waitlist']);
  assert.ok(project.proposals.some(item => item.itemKey === 'books.waitlist' && item.status === 'accepted'));
  assert.ok(project.proposals.some(item => item.itemKey === 'notifications.sms' && item.status === 'deferred'));
  const order = createChangeOrder(project, { added: acceptedChanges, deferred: [], modified: [], status: [], removed: [], label: 'V1' }, '19 Dec 2026');
  assert.match(order, /ADDED: Waitlist for unavailable books/);
  assert.match(order, /CLIENT-REQUESTED DEFERRALS/);
  assert.match(order, /DEFERRED: SMS notifications/);
  assert.doesNotMatch(order, /PENDING PROPOSALS \(NOT ACCEPTED\)\n- SMS notifications/);
});

test('library drift ignores a compound unchanged-scope and deadline reaffirmation', () => {
  const project = buildProject();
  const source = 'A municipal council wants a web-based public library management system. The first release must be completed by 30 June 2027.';
  const original = { id: 'library-original', type: 'original_request', content: source, createdAt: new Date().toISOString() };
  project.messages.push(original);
  const baselineItems = extractClaims(source, original);
  project.items.push(...baselineItems);
  project.baselines.push({ id: 'library-baseline', version: 1, snapshot: { items: structuredClone(project.items), edges: [], messages: [original] }, summary: { approved: 1 } });
  const drift = reconcileMessage('Please add a waitlist for books that are currently checked out. SMS notifications may be considered for a future release. All existing requirements, exclusions and the 30 June 2027 deadline remain unchanged.', project, 'client_change_request');
  assert.deepEqual(drift.proposals.map(item => item.itemKey).sort(), ['books.waitlist', 'notifications.sms']);
  assert.ok(!drift.proposals.some(item => item.after.title === 'Project milestone'));
});
