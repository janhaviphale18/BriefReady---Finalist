import { extractClaims } from './extract.js';
import { makeId, normalize, clone } from './utils.js';

function tokenSimilarity(a, b) {
  const left = new Set(normalize(a).split(' ').filter((word) => word.length > 2));
  const right = new Set(normalize(b).split(' ').filter((word) => word.length > 2));
  if (!left.size || !right.size) return 0;
  const intersection = [...left].filter((word) => right.has(word)).length;
  return intersection / new Set([...left, ...right]).size;
}

const stableAtomicKeys = new Set([
  'delivery.home', 'payment.online', 'payment.counter', 'payment.deposit', 'accounts.customer',
  'booking.name', 'booking.party-size', 'booking.date', 'booking.time', 'booking.email', 'booking.method', 'payment.method', 'ordering.takeaway', 'platform.mobile-app', 'media.livestream', 'accounts.public-registration',
  'contact.whatsapp', 'contact.form', 'admin.area', 'admin.product-names', 'admin.create-items', 'admin.edit-items', 'admin.prices',
  'admin.availability', 'admin.photographs', 'admin.reservations', 'admin.opening-hours', 'admin.dietary-preferences', 'compatibility.responsive',
  'seo.requirement', 'content.placeholders', 'ordering.product-selection', 'ordering.quantity', 'ordering.pickup-date',
  'event.session-browse', 'event.session-registration', 'event.session-waitlist', 'booking.cancellation', 'notification.email-confirmation',
  'admin.sessions', 'admin.capacity', 'data.export', 'auth.sso', 'auth.mfa', 'accounts.invitation-only', 'event.date', 'platform.mobile-app', 'payment.online',
  'materials.class-descriptions', 'materials.speaker-photographs', 'hosting.provider', 'timeline.launch'
]);

function relevantDate(key, detail) {
  const text = normalize(detail);
  const month = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const date = String.raw`(?:\d{1,2}\s+${month}(?:\s+20\d{2})?|${month}\s+\d{1,2}(?:,?\s+20\d{2})?|20\d{2}-\d{2}-\d{2})`;
  const patterns = {
    'timeline.launch': new RegExp(String.raw`(?:launch|launched|go live|final launch).{0,70}?(?:before|by|no later than|deadline|due|on)\s+(?:is|of|by|on)?\s*(${date})`, 'i'),
    'timeline.review': new RegExp(String.raw`(?:first website version|first version|website version|review).{0,70}?(?:ready for review|review|by|before|deadline|due|on)\s+(?:is|of|by|before|on)?\s*(${date})`, 'i'),
    'timeline.promotion': new RegExp(String.raw`(?:seasonal promotion|promotion|campaign).{0,50}?(?:starts?|start|on|by)\s+(${date})`, 'i')
  };
  const match = patterns[key]?.exec(text);
  return match?.[1]?.replace(/\s+/g, ' ').trim() || null;
}

function meaningfulEqual(a, b) {
  if (/\b(?:remain|remains|stay|stays) unchanged\b/i.test(`${b.quote || ''} ${b.detail || ''}`)) return true;
  if (a.status !== b.status) return false;
  if (a.key === 'payment.online' && a.status === 'excluded' && b.partialReversal) return false;
  if (a.key === 'booking.method' && /\b(?:unchanged|remain(?:s)? as agreed|keep .* the same)\b/i.test(b.quote || b.detail)) return true;
  if (a.key === 'pages.required' && /\b(?:unchanged|remain unchanged|must remain the same)\b/i.test(b.quote || b.detail)) return true;
  if (a.key === 'payment.counter' && /\b(?:still|unchanged|as before|as agreed)\b/i.test(b.quote || b.detail) && /restaurant|venue|counter|collection/i.test(b.quote || b.detail)) return true;
  if (a.key === 'platform.wordpress' && /\bwordpress\b/i.test(a.detail) && /\bwordpress\b/i.test(b.detail)) return true;
  if (['timeline.launch', 'timeline.review', 'timeline.promotion'].includes(a.key)) {
    const leftDate = relevantDate(a.key, a.detail);
    const rightDate = relevantDate(b.key, b.detail);
    if (leftDate && rightDate) return normalize(leftDate) === normalize(rightDate);
  }
  if (stableAtomicKeys.has(a.key)) {
    const coreTerms = {
      'delivery.home': /home deliver|home delivery/,
      'payment.online': /online payment|pay online/,
      'payment.deposit': /reservation deposit|deposit/,
      'ordering.takeaway': /takeaway|take away|food ordering|online ordering/,
      'payment.counter': /counter|collection|collecting|pickup|restaurant|venue|remaining bill|remaining balance/,
    'booking.name': /\bname\b/,
    'booking.party-size': /party size|number of guests|guest count/,
    'booking.date': /reservation date|booking date|preferred date|\bdate\b/,
    'booking.time': /reservation time|booking time|preferred time|\btime\b/,
    'booking.email': /email/,
    'booking.method': /manual enquiry|manual confirmation|live availability|live slots|immediate confirmation/,
    'payment.method': /online payment|payment at the venue|payment at venue|pay online|collect(?:ed)? online|in person|at the counter/,
      'accounts.customer': /customer account|user account/,
      'contact.whatsapp': /whatsapp/,
      'contact.form': /contact form/,
      'admin.area': /wordpress admin area|admin area/,
      'admin.product-names': /product names?/,
      'admin.create-items': /add|create|creation of (?:new )?(?:menu[- ]?)?items?|menu[- ]item creation/,
      'admin.edit-items': /edit|editing of (?:existing )?(?:menu[- ]?)?items?|menu[- ]item editing|menu[- ]item creation and editing|creation and editing of (?:existing )?(?:menu[- ]?)?items?/,
      'admin.prices': /prices?/,
      'admin.reservations': /manage reservations?|reservation[- ]management|reservation management/,
      'admin.opening-hours': /opening[- ]hours?|business[- ]hours?/,
      'admin.dietary-preferences': /dietary preferences?/,
      'admin.availability': /availability/,
      'admin.photographs': /photographs?|photos?|images?/,
      'compatibility.responsive': /mobile|desktop|responsive/,
      'content.placeholders': /placeholder|temporary content|temporary images/,
      'seo.requirement': /seo|search engine/,
      'ordering.product-selection': /select(?:ing)? product|product selection/,
      'ordering.quantity': /quantit(?:y|ies)/,
      'ordering.pickup-date': /pickup date|pick up date/,
      'auth.sso': /single sign.on|sso/,
      'auth.mfa': /multi.factor|mfa|two.factor/,
      'platform.mobile-app': /native mobile app|native mobile application|mobile app/,
      'payment.online': /online payment gateway|online payment|pay online/,
      'event.session-browse': /browse|browsing|view|discover/,
      'event.session-registration': /register|registration|sign up|enrol|enroll|book/,
      'event.session-waitlist': /waitlist|waiting list|wait list/,
      'booking.cancellation': /cancel|cancellation/,
      'notification.email-confirmation': /email confirmation|confirmation email/,
      'admin.sessions': /create sessions?|session management/,
      'admin.capacity': /capacity|seat limit|maximum attendees/,
      'data.export': /export|csv|attendee data/,
      'auth.sso': /single sign[- ]on|sso/,
      'auth.mfa': /multi[- ]factor|mfa|two[- ]factor/,
      'accounts.invitation-only': /invitation only|invite only|invitation based/,
      'event.date': /festival|event date|takes place/,
      'materials.class-descriptions': /workshop descriptions|class descriptions/,
      'materials.speaker-photographs': /speaker photographs|speaker photos/,
      'hosting.provider': /hosting|hosted|it team/,
      'timeline.launch': /first release|release deadline|ready by/
    };
    const matcher = coreTerms[a.key];
    if (matcher && matcher.test(a.detail.toLowerCase()) && matcher.test(b.detail.toLowerCase())) return true;
    if (a.key === 'payment.counter' && /counter|collection|collecting|pickup/.test(normalize(a.detail)) && /counter|collection|collecting|pickup/.test(normalize(b.detail))) return true;
    return normalize(a.detail) === normalize(b.detail) || tokenSimilarity(a.detail, b.detail) >= 0.9;
  }
  if (a.status === 'open' && b.status === 'open' && /^(hosting\.|maintenance\.|legal\.|content\.page-copy)/.test(a.key)) return true;
  return normalize(a.detail) === normalize(b.detail) || tokenSimilarity(a.detail, b.detail) >= 0.82;
}

function proposalKind(before, after) {
  if (!before && after.status === 'deferred') return 'deferral';
  if (!before) return 'addition';
  if (before.status === 'excluded' && after.status === 'excluded' && after.partialReversal) return 'partial_exclusion_reversal';
  if (before.status === 'excluded' && after.status !== 'excluded') return 'exclusion_reversal';
  if (before.status === 'open' && after.status === 'stated') return 'resolution';
  if (before.status === 'stated' && after.status === 'stated') return 'refinement';
  if (after.status === 'deferred') return 'deferral';
  return 'modification';
}

export function reconcileMessage(content, project, messageType = 'client_reply') {
  const message = { id: makeId('message'), type: messageType, content, createdAt: new Date().toISOString() };
  const extracted = extractClaims(content, message);
  const proposals = [];
  const noops = [];
  const openQuestions = [];
  const existing = project.items;

  for (const extractedCandidate of extracted) {
    let candidate = clone(extractedCandidate);
    let before = existing.find((item) => item.key === candidate.key);
    // Resolve an unfamiliar open choice when a later client message explicitly selects one of its stored alternatives.
    if (!before) {
      const selectionIntent = /\b(?:we have decided|we decided|we will|we'll|we choose|we chose|we selected|we are going with|we're going with|we want to use|we will use|we will integrate|we will build|we will adopt|we will proceed with)\b/i.test(candidate.detail);
      if (selectionIntent) {
        const match = existing.find((item) => item.status === 'open' && item.alternatives?.length && item.alternatives.some((alternative) => tokenSimilarity(candidate.detail, alternative) >= 0.32));
        if (match) {
          before = match;
          candidate = { ...candidate, key: match.key, title: match.title, type: 'decision', status: 'stated', alternatives: match.alternatives };
        }
      }
    }
    if (before && meaningfulEqual(before, candidate)) {
      noops.push({ key: candidate.key, title: candidate.title, reason: 'The new message does not change the current scope meaning.' });
      continue;
    }
    if (candidate.status === 'open' && before?.status === 'open' && normalize(candidate.detail) === normalize(before.detail)) {
      noops.push({ key: candidate.key, title: candidate.title, reason: 'The unresolved decision remains unchanged.' });
      continue;
    }
    const kind = proposalKind(before, candidate);
    if (kind === 'exclusion_reversal' || kind === 'partial_exclusion_reversal') {
      openQuestions.push({ key: candidate.key, title: candidate.title, kind, message: 'This reverses an existing exclusion. Review the exact atomic requirement before accepting.' });
    }
    proposals.push({
      id: makeId('proposal'), kind, itemKey: candidate.key,
      before: before ? clone(before) : null,
      after: clone(candidate), sourceMessageId: message.id,
      status: 'pending', createdAt: new Date().toISOString(),
      impact: { direct: [candidate.key], downstream: [], note: 'Direct impact only. No unsupported dependency is inferred.' }
    });
  }
  return { message, extracted, proposals, noops, openQuestions };
}

export function applyProposal(project, proposal, decision, edited = null) {
  const next = clone(project);
  const index = next.items.findIndex((item) => item.key === proposal.itemKey);
  const prior = index >= 0 ? clone(next.items[index]) : null;
  const eventBase = {
    id: makeId('event'), at: new Date().toISOString(), actor: 'This browser',
    itemKey: proposal.itemKey, proposalId: proposal.id, sourceMessageId: proposal.sourceMessageId,
    sourceQuote: proposal.after.quote || '',
    before: prior ? { title: prior.title, detail: prior.detail, status: prior.status, type: prior.type, approval: prior.approval } : null,
    proposedAfter: { title: proposal.after.title, detail: proposal.after.detail, status: proposal.after.status, type: proposal.after.type },
    decision
  };

  if (decision === 'accepted') {
    const after = edited ? { ...proposal.after, ...edited, updatedAt: new Date().toISOString() } : clone(proposal.after);
    after.approval = 'approved';
    after.evidence = after.evidence || { quoteFound: true, semantic: 'not_checked', note: 'Source quote retained.' };
    if (prior) {
      const sourceMessage = next.messages.find((message) => message.id === proposal.sourceMessageId);
      const support = { messageId: proposal.sourceMessageId, messageType: sourceMessage?.type || 'client_message', quote: proposal.after.quote || '', quoteStart: proposal.after.quoteStart, quoteEnd: proposal.after.quoteEnd, relation: proposal.kind || 'client_update' };
      const priorSupport = prior.supportingSources || [];
      const alreadyLinked = priorSupport.some((entry) => entry.messageId === support.messageId && entry.quote === support.quote);
      after.quote = prior.quote;
      after.quoteStart = prior.quoteStart;
      after.quoteEnd = prior.quoteEnd;
      after.sourceMessageId = prior.sourceMessageId;
      after.supportingSources = alreadyLinked ? priorSupport : [...priorSupport, support];
    } else {
      after.sourceMessageId = proposal.sourceMessageId;
    }
    if (index >= 0) next.items[index] = { ...next.items[index], ...after, id: next.items[index].id };
    else next.items.push(after);
    if (proposal.generatedDeliverables?.length) {
      const deliverables = clone(proposal.generatedDeliverables).map((entry) => ({ ...entry, approval: 'approved', sourceMessageId: proposal.sourceMessageId, createdAt: new Date().toISOString() }));
      const tests = clone(proposal.generatedTests || []).map((entry) => ({ ...entry, approval: 'approved', sourceMessageId: proposal.sourceMessageId, createdAt: new Date().toISOString() }));
      next.items.push(...deliverables, ...tests);
      for (const deliverable of deliverables) {
        next.edges.push({ id: makeId('edge'), from: after.id, to: deliverable.id, type: 'produces', source: 'accepted_simulation' });
        const test = tests[0];
        if (test) next.edges.push({ id: makeId('edge'), from: deliverable.id, to: test.id, type: 'requires_test', source: 'accepted_simulation' });
      }
    }
    if (proposal.scenarioId) next.scenarios = next.scenarios.map((scenario) => scenario.id === proposal.scenarioId ? { ...scenario, status: 'accepted', chosenPlan: proposal.planName, resolvedAt: new Date().toISOString() } : scenario);
    next.events.unshift({ ...eventBase, type: 'change_accepted', summary: `${after.title} accepted`, after: { title: after.title, detail: after.detail, status: after.status, type: after.type, approval: after.approval } });
  } else {
    if (proposal.scenarioId) next.scenarios = next.scenarios.map((scenario) => scenario.id === proposal.scenarioId ? { ...scenario, status: decision, pendingPlan: null, resolvedAt: new Date().toISOString() } : scenario);
    next.events.unshift({ ...eventBase, type: `proposal_${decision}`, summary: `${proposal.after.title} ${decision}`, after: eventBase.before, reason: decision === 'rejected' ? 'Rejected by user; live scope and baseline remain unchanged.' : 'Deferred by user; live scope and baseline remain unchanged.' });
  }
  next.proposals = next.proposals.map((entry) => entry.id === proposal.id ? { ...entry, status: decision, decidedAt: new Date().toISOString() } : entry);
  next.updatedAt = new Date().toISOString();
  return next;
}

export function makeMessageRecord(result) {
  return { ...result.message, proposalIds: result.proposals.map((proposal) => proposal.id), noops: result.noops };
}

export function pendingProposals(project) {
  return project.proposals.filter((proposal) => proposal.status === 'pending');
}
