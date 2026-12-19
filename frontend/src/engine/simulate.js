import { makeId, clone } from './utils.js';

const PLANS = {
  'payment.method': {
    prompt: 'Where should customers complete payment?',
    sharedWork: ['Show the total amount due clearly.', 'Record payment status and provide a receipt.'],
    a: { title: 'Online payment during checkout', decision: 'Customers pay securely online as part of the booking or order flow.', deliverables: ['Payment gateway integration', 'Checkout and payment status workflow', 'Payment confirmation and receipt', 'Failed-payment and retry handling'], dependencies: ['Select a payment provider and supported payment methods.', 'Confirm refund, cancellation and reconciliation rules.'], acceptance: ['A customer can complete payment through the selected provider.', 'A successful payment is recorded once and linked to the booking or order.', 'Failed or cancelled payments do not mark an order as paid.'], risks: ['Gateway outages can block checkout.', 'Refunds, disputes and payment reconciliation require operational ownership.'] },
    b: { title: 'Payment at the venue', decision: 'Customers reserve or place the order online and pay staff in person at the venue.', deliverables: ['Payment-due status on each booking or order', 'Staff payment recording workflow', 'Receipt generation', 'End-of-day payment reconciliation'], dependencies: ['Define accepted in-person payment methods.', 'Define who records and reconciles payments.'], acceptance: ['Customers can complete the booking or order without online payment.', 'Staff can record the amount and payment method when collected.', 'The booking or order status changes to paid only after staff records payment.'], risks: ['Uncollected balances require follow-up.', 'Manual payment recording can be delayed or inaccurate.'] }
  },
  'booking.method': {
    prompt: 'How should customers receive a reservation confirmation?',
    sharedWork: ['Collect the reservation details required by the original brief.', 'Provide staff with a clear reservation record and status.'],
    a: { title: 'Manual enquiry with staff confirmation', decision: 'Customers submit a reservation enquiry; staff review availability and confirm or decline it manually.', deliverables: ['Reservation enquiry form', 'Staff reservation inbox', 'Manual confirm / decline workflow', 'Customer confirmation message after staff action'], dependencies: ['Define staff response ownership and service hours.', 'Agree the reservation details collected from customers.'], acceptance: ['A customer can submit a reservation request without being told it is confirmed.', 'Staff can review the request and explicitly confirm or decline it.', 'The customer receives the staff decision.'], risks: ['Confirmation may be delayed outside staffed hours.', 'Staff workload and response times affect customer experience.'] },
    b: { title: 'Live availability with immediate confirmation', decision: 'Customers select an available reservation slot and receive immediate confirmation after the slot is successfully reserved.', deliverables: ['Live availability calendar', 'Slot capacity and reservation locking', 'Immediate confirmation workflow', 'Staff availability and reservation management'], dependencies: ['Define slot duration, capacity, opening hours and blackout rules.', 'Choose the source of truth for availability and prevent concurrent double bookings.'], acceptance: ['Only currently available slots can be selected.', 'A successfully reserved slot becomes unavailable to concurrent customers.', 'The customer receives confirmation immediately after a successful reservation.', 'Staff can view and manage confirmed reservations.'], risks: ['Incorrect availability data can cause double bookings.', 'Concurrency, cancellations and staff overrides require careful handling.'] }
  },
  'admin.architecture': {
    prompt: 'How should the staff admin area be implemented?',
    sharedWork: ['Staff can update product names, prices, availability and photographs.'],
    a: { title: 'CMS-managed admin', decision: 'Use a CMS with role-based staff editing.', deliverables: ['CMS workspace', 'Staff editing roles', 'Product name, price, availability and photograph editing'], dependencies: ['Confirm content fields and staff roles'], acceptance: ['A staff user can edit a product name, price, availability and photograph without developer assistance.'], risks: ['CMS configuration and permissions need validation.'] },
    b: { title: 'Separate custom dashboard', decision: 'Build a separate custom dashboard for staff.', deliverables: ['Separate custom dashboard', 'Authentication and role controls', 'Product name, price, availability and photograph editing'], dependencies: ['Confirm staff roles and access policy'], acceptance: ['An authorised staff user can edit all four specified product fields and changes are reflected on the public menu.'], risks: ['Custom dashboard increases bespoke implementation and maintenance responsibility.'] }
  },
  'content.page-copy': {
    prompt: 'Who will prepare the final written content for the pages?',
    a: { title: 'Client-provided copy', decision: 'The client supplies final copy for each agreed page.', deliverables: ['Five-page content checklist', 'Client copy submission and review workflow'], dependencies: ['Client supplies factual business information and final page copy.'], acceptance: ['Final copy for Home, Menu, About Us, Gallery and Contact is received and approved before content freeze.'], risks: ['Build review depends on timely client content.'] },
    b: { title: 'Agency-prepared copy', decision: 'The project team drafts page copy for client review.', deliverables: ['Five-page copy draft', 'One documented client review cycle'], dependencies: ['Client supplies factual business information, final menu and allergen data.'], acceptance: ['Draft copy exists for all five pages and client approval or requested corrections are recorded.'], risks: ['Factual claims and menu/allergen details still require client verification.'] }
  },
  'hosting.provider': {
    prompt: 'Who will arrange and manage website hosting?',
    a: { title: 'Client-managed hosting', decision: 'The client arranges and manages hosting.', deliverables: ['Hosting handover checklist', 'Deployment access checklist'], dependencies: ['Client provides hosting details and deployment access.'], acceptance: ['The website is deployed to the client-approved hosting account and access ownership is documented.'], risks: ['Client response time may affect deployment.'] },
    b: { title: 'Project-team-managed hosting', decision: 'The project team arranges and manages hosting.', deliverables: ['Hosting setup plan', 'Environment and deployment configuration'], dependencies: ['Client approves provider, account ownership and recurring costs before setup.'], acceptance: ['Hosting provider, billing owner, access controls and deployment responsibilities are documented and approved.'], risks: ['Cost and ongoing responsibility must be agreed explicitly.'] }
  }
};

function genericPlans(item) {
  const label = item.title.replace(/[?]$/, '');
  const source = `${item.quote || ''} ${item.detail || ''}`.replace(/\s+/g, ' ').trim();
  const explicit = Array.isArray(item.alternatives) ? item.alternatives.map(value => typeof value === 'string' ? value : value?.title || value?.detail).filter(Boolean) : [];
  const choice = explicit.length >= 2 ? null : source.match(/(?:whether\s+)?(.{8,100}?)\s+(?:or|versus|vs\.?)\s+(.{8,100}?)(?:[,.!?;]|$)/i);
  if (explicit.length >= 2) {
    const [left,right] = explicit;
    return {
      prompt: `Which approach should be used for ${label.toLowerCase()}?`,
      a: { title: left, decision: left, deliverables: [`Implement ${left}`], dependencies: [`Confirm operational rules for ${left}.`], acceptance: [`Demonstrate ${left} against the agreed library requirements.`], risks: [`Validate that ${left} is accurate and auditable.`] },
      b: { title: right, decision: right, deliverables: [`Implement ${right}`], dependencies: [`Confirm operational rules for ${right}.`], acceptance: [`Demonstrate ${right} against the agreed library requirements.`], risks: [`Validate that ${right} is accurate and auditable.`] }
    };
  }
  if (choice) {
    const left = choice[1].replace(/^(?:whether\s+|we should |we will |to )/i, '').trim();
    const right = choice[2].replace(/^(?:whether\s+|we should |we will |to )/i, '').trim();
    return {
      prompt: `Which approach should be used for ${label.toLowerCase()}?`,
      a: { title: left.charAt(0).toUpperCase() + left.slice(1), decision: `Use ${left}.`, deliverables: [`Implementation of ${left}`, `Operational controls for ${left}`], dependencies: [`Confirm requirements and constraints for ${left}.`], acceptance: [`The ${left} approach can be demonstrated end-to-end against the agreed requirements.`, `The responsible user can operate and verify ${left}.`], risks: [`Validate that ${left} meets capacity, security and maintenance needs.`] },
      b: { title: right.charAt(0).toUpperCase() + right.slice(1), decision: `Use ${right}.`, deliverables: [`Implementation of ${right}`, `Operational controls for ${right}`], dependencies: [`Confirm requirements and constraints for ${right}.`], acceptance: [`The ${right} approach can be demonstrated end-to-end against the agreed requirements.`, `The responsible user can operate and verify ${right}.`], risks: [`Validate that ${right} meets capacity, security and maintenance needs.`] }
    };
  }
  // Never invent alternatives for an unresolved client decision. A generic
  // 'simple vs configurable' pair looks plausible but is not evidence-backed.
  // If the source does not contain two recoverable options, ask for a clearer
  // decision statement instead of manufacturing a simulation.
  throw new Error('This decision is open, but its alternatives are not explicit enough to simulate safely. Ask the client to name the options before creating a plan.');
}

export function createSimulation(project, itemKey) {
  const item = project.items.find((entry) => entry.key === itemKey);
  if (!item) throw new Error('The selected scope item no longer exists.');
  if (item.status !== 'open') throw new Error('Only genuinely open decisions can be simulated.');
  let plans = PLANS[item.key] || genericPlans(item);
  // Use vocabulary grounded in the client's domain rather than leaking the
  // restaurant-oriented wording of the shared payment template into events.
  if (item.key === 'payment.method' && /\bparticipants?\b|\battendees?\b|\bworkshops?\b|\bfestival\b/.test(`${item.quote || ''} ${item.detail || ''}`.toLowerCase())) {
    plans = clone(plans);
    plans.a.decision = 'Participants pay online during session registration.';
    plans.a.deliverables = ['Payment provider integration', 'Registration checkout and payment status workflow', 'Payment confirmation and receipt', 'Failed-payment and retry handling'];
    plans.a.acceptance = ['A participant can pay online while registering for a session.', 'A successful payment is recorded once and linked to the session registration.', 'Failed or cancelled payments do not mark a registration as paid.'];
    plans.b.decision = 'Participants register for a session online and pay staff in person at the venue on the event day.';
    plans.b.deliverables = ['Payment-due status on each session registration', 'Staff payment recording workflow', 'Receipt generation', 'End-of-day payment reconciliation'];
    plans.b.acceptance = ['Participants can complete session registration without online payment.', 'Staff can record the amount and payment method when collected.', 'A session registration changes to paid only after staff records payment.'];
  }
  const scenario = {
    id: makeId('scenario'), itemKey: item.key, sourceItemId: item.id,
    prompt: plans.prompt,
    planA: clone(plans.a), planB: clone(plans.b),
    sharedWork: clone(plans.sharedWork || []),
    sharedConfirmedWork: project.items.filter((entry) => entry.approval === 'approved').map((entry) => entry.title),
    status: 'draft', createdAt: new Date().toISOString()
  };
  return scenario;
}

export function proposePlan(project, scenario, planName) {
  if (!['A', 'B'].includes(planName)) throw new Error('Choose Plan A or Plan B.');
  const chosen = planName === 'A' ? scenario.planA : scenario.planB;
  const item = project.items.find((entry) => entry.key === scenario.itemKey);
  if (!item || item.status !== 'open') throw new Error('This decision is no longer open. Re-run the simulation against current scope.');
  const proposal = {
    id: makeId('proposal'), kind: 'simulation_selection', itemKey: item.key,
    before: clone(item), after: { ...clone(item), status: 'stated', detail: chosen.decision, approval: 'unapproved', quote: item.quote || '', quoteStart: item.quoteStart ?? null, quoteEnd: item.quoteEnd ?? null, evidence: { quoteFound: false, semantic: 'needs_review', note: `Original quotation for the unresolved decision is retained as context. Simulation Plan ${planName} is a user-selected hypothesis, not a client-confirmed statement.` }, provenance: `Simulation Plan ${planName}`, sourceItemId: item.id, scenarioId: scenario.id },
    plan: clone(chosen), planName, scenarioId: scenario.id, status: 'pending',
    sourceMessageId: item.sourceMessageId, createdAt: new Date().toISOString(),
    generatedDeliverables: chosen.deliverables.map((title) => ({ id: makeId('item'), key: `deliverable.${scenario.id}.${title.toLowerCase().replace(/[^a-z0-9]+/g, '.')}`, title, detail: title, type: 'deliverable', status: 'stated', approval: 'unapproved', sourceMessageId: item.sourceMessageId, quote: '', quoteStart: null, quoteEnd: null, evidence: { quoteFound: false, semantic: 'not_checked', note: 'Simulation-generated deliverable; this is not a direct client quotation.' }, sourceItemId: item.id, scenarioId: scenario.id, provenance: `Simulation Plan ${planName}` })),
    generatedTests: chosen.acceptance.map((detail) => ({ id: makeId('item'), key: `test.${scenario.id}.${detail.toLowerCase().replace(/[^a-z0-9]+/g, '.')}`, title: 'Acceptance test', detail, type: 'acceptance_criterion', status: 'stated', approval: 'unapproved', sourceMessageId: item.sourceMessageId, quote: '', quoteStart: null, quoteEnd: null, evidence: { quoteFound: false, semantic: 'not_checked', note: 'Simulation-generated acceptance test; not a direct client quotation.' }, sourceItemId: item.id, scenarioId: scenario.id, provenance: `Simulation Plan ${planName}` }))
  };
  return { ...proposal, impact: { direct: [item.key], deliverables: chosen.deliverables, acceptanceTests: chosen.acceptance, risks: chosen.risks, dependencies: chosen.dependencies } };
}
