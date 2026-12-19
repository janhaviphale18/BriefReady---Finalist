import { cleanText, makeId, splitList, slug } from './utils.js';

function sentenceSpans(text) {
  const spans = [];
  const pattern = /[^.!?\n]+(?:[.!?]+|$)|[^\n]+/g;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const left = raw.indexOf(trimmed);
    const start = match.index + left;
    spans.push({ text: trimmed, start, end: start + trimmed.length });
  }
  return spans;
}

function detectTemporalStatus(sentence) {
  const text = sentence.toLowerCase();
  if (/\b(maybe|perhaps|might|could consider|possibly|may be considered)\b/.test(text) && /\b(later|future|next version|future version|future release)\b/.test(text)) return 'deferred';
  if (/\b(not decided|haven't decided|have not decided|unsure|not sure|not finali[sz]ed|not chosen|yet to decide|undecided)\b/.test(text)) return 'open';
  if (/\b(maybe|might|could consider)\b/.test(text)) return 'open';
  return 'stated';
}

function baseItem({ key, title, detail, type = 'requirement', status = 'stated', message, span, tags = [], alternatives = [], partialReversal = false }) {
  return {
    id: makeId('item'), key, title, detail: cleanText(detail), type, status,
    approval: 'unapproved', sourceMessageId: message.id,
    quote: span.text, quoteStart: span.start, quoteEnd: span.end,
    evidence: { quoteFound: true, semantic: 'not_checked', note: 'Exact source sentence stored; semantic support has not been independently verified.' },
    tags, alternatives, ...(partialReversal ? { partialReversal: true } : {}), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
}

function pushUnique(items, item) {
  const existing = items.find((entry) => entry.key === item.key);
  if (!existing) { items.push(item); return; }
  const isSameMessage = existing.sourceMessageId === item.sourceMessageId;
  const moreSpecific = item.quote.length > existing.quote.length || (existing.status === 'open' && item.status === 'stated');
  if (isSameMessage && moreSpecific) {
    Object.assign(existing, {
      title: item.title || existing.title,
      detail: item.detail || existing.detail,
      type: item.type || existing.type,
      status: item.status || existing.status,
      quote: item.quote || existing.quote,
      quoteStart: item.quoteStart,
      quoteEnd: item.quoteEnd,
      tags: [...new Set([...(existing.tags || []), ...(item.tags || [])])],
      alternatives: item.alternatives?.length ? item.alternatives : existing.alternatives,
      evidence: item.evidence || existing.evidence
    });
  }
}

function add(items, message, span, values) {
  pushUnique(items, baseItem({ ...values, message, span }));
}

function extractExclusions(sentence, items, message, span) {
  const explicit = sentence.match(/\b(?:we|i|customers?)\s+(?:still\s+)?(?:do not want|don't want|dont want|do not need|don't need|dont need|will not|won't|do not|don't|dont)\s+(.+?)(?:\s+in the (?:first|initial) (?:version|release))?[.!?]*$/i) || sentence.match(/^(.+?)\s+(?:is|are) not (?:required|needed)\s+(?:for|in) (?:the )?(?:first|initial) (?:release|version)[.!?]*$/i);
  const reaffirmed = sentence.match(/^(.+?)\s+(?:(?:must|should|will)\s+)?remain excluded(?: from (?:the )?(?:current|first|initial) (?:release|version))?[.!?]*$/i);
  const passive = sentence.match(/^(?:the )?(?:first|initial|current) (?:release|version)\s+(?:explicitly )?excludes?\s+(.+?)[.!?]*$/i) || sentence.match(/^(.+?)\s+(?:is|are) excluded from (?:the )?(?:first|initial|current) (?:release|version)[.!?]*$/i);
  const embeddedReaffirmation = sentence.match(/(?:earlier|remaining|original) exclusions?\s*:\s*(.+)$/i);
  if (embeddedReaffirmation) {
    const clause = embeddedReaffirmation[1].split(/[;.!?]/)[0].trim();
    const reaffirmedClause = clause.match(/^(.+?)\s+(?:(?:must|should|will)\s+)?remain excluded(?: from (?:the )?(?:current|first|initial) (?:release|version))?$/i);
    if (reaffirmedClause) {
      const raw = reaffirmedClause[1].replace(/\s+for now$/i, '').trim();
      for (const fragment of splitList(raw)) {
        const value = fragment.toLowerCase();
        let key = `exclusion.${value.replace(/[^a-z0-9]+/g, '.')}`;
        let title = fragment.charAt(0).toUpperCase() + fragment.slice(1);
        if (/home deliver|delivery/.test(value)) { key = 'delivery.home'; title = 'Home delivery'; }
        else if (/online payment|pay online|online checkout/.test(value)) { key = 'payment.online'; title = 'Online payments'; }
        else if (/takeaway|take away|food ordering|online ordering/.test(value)) { key = 'ordering.takeaway'; title = 'Takeaway ordering'; }
        else if (/customer account|user account|accounts/.test(value)) { key = 'accounts.customer'; title = 'Customer accounts'; }
        const depositException = /reservation deposits? (?:are )?now permitted only for table reservations|refundable reservation deposits? (?:are )?permitted only for table reservations/i.test(sentence);
        const detail = key === 'payment.online' && depositException
          ? 'Online payments remain excluded except for refundable reservation deposits for table reservations.'
          : `${title} remains excluded from the current release.`;
        add(items, message, span, { key, title, detail, type: 'exclusion', status: 'excluded', partialReversal: key === 'payment.online' && depositException, tags: ['client-exclusion', 'current-release-only'] });
      }
      return true;
    }
  }
  const noPublicRegistration = /\bno (?:public )?(?:user )?registration\b/i.test(sentence);
  const match = explicit || reaffirmed || passive;
  if (!match && !noPublicRegistration) return false;
  if (noPublicRegistration) {
    add(items, message, span, { key: 'accounts.public-registration', title: 'Public account registration', detail: 'Public user registration is excluded from the current release.', type: 'exclusion', status: 'excluded', tags: ['client-exclusion', 'access-control'] });
    if (!match) return false;
  }
  if (/^(?:them|it|this|that)\s+(?:included|in scope|in the release)/i.test(match[1].trim())) return false;
  const raw = match[1].replace(/\s+for now$/i, '').replace(/\s+at this stage$/i, '').replace(/\s+from (?:the )?(?:current|first|initial) (?:release|version)$/i, '').replace(/\s+in the (?:first|initial) (?:release|version)$/i, '');
  const fragments = splitList(raw);
  let extracted = false;
  for (const fragment of fragments) {
    const value = fragment.toLowerCase();
    let key = `exclusion.${value.replace(/[^a-z0-9]+/g, '.')}`;
    let title = fragment.charAt(0).toUpperCase() + fragment.slice(1);
    if (/home deliver|delivery/.test(value)) { key = 'delivery.home'; title = 'Home delivery'; }
    else if (/online payment|pay online|online checkout/.test(value)) { key = 'payment.online'; title = 'Online payments'; }
    else if (/deposit/.test(value)) { key = 'payment.deposit'; title = 'Reservation deposits'; }
    else if (/takeaway|take away|food ordering|online ordering/.test(value)) { key = 'ordering.takeaway'; title = 'Takeaway ordering'; }
    else if (/mobile app|native app/.test(value)) { key = 'platform.mobile-app'; title = 'Native mobile application'; }
    else if (/livestream|live stream/.test(value)) { key = 'media.livestream'; title = 'Livestreaming'; }
    else if (/public (?:user )?registration/.test(value)) { key = 'accounts.public-registration'; title = 'Public registration'; }
    else if (/customer account|user account|accounts/.test(value)) { key = 'accounts.customer'; title = 'Customer accounts'; }
    else if (/online shop|e.?commerce|shop/.test(value)) { key = 'commerce.online-shop'; title = 'Online shop'; }
    else if (/blog/.test(value)) { key = 'content.blog'; title = 'Blog'; }
    add(items, message, span, { key, title, detail: `${title} is excluded from the current release.`, type: 'exclusion', status: 'excluded', tags: ['client-exclusion', /for now|first version|initial version/.test(sentence.toLowerCase()) ? 'current-release-only' : ''] });
    extracted = true;
  }
  return extracted;
}

function extractUndecidedResponsibilities(sentence, items, message, span) {
  const match = sentence.match(/\b(?:we|i)\s+(?:(?:still|yet)\s+)?(?:have not decided|haven't decided|are not sure|aren't sure|need to decide|still need to decide)\s+who will\s+(?:provide|handle|manage|be responsible for|supply)\s+(.+?)[.!?]*$/i);
  const broadUndecided = !match && /\b(?:not decided|not yet decided|haven't decided|have not decided|not sure|unsure|undecided|not finali[sz]ed)\b/i.test(sentence);
  if (!match && !broadUndecided) return false;
  const responsibilities = match ? splitList(match[1]) : [
    ...( /\bhosting\b/i.test(sentence) ? ['hosting'] : [] ),
    ...( /\bmaintenance\b/i.test(sentence) ? ['website maintenance'] : [] ),
    ...( /privacy.?policy|legal content/i.test(sentence) ? ['privacy-policy content'] : [] ),
    ...( /written content|page copy|copy for the pages|final (?:website )?text/i.test(sentence) ? ['final written content for the pages'] : [] )
  ];
  if (!responsibilities.length) return false;
  const map = [
    [/hosting/, 'hosting.provider', 'Hosting provider'],
    [/maintenance/, 'maintenance.provider', 'Website maintenance responsibility'],
    [/privacy.?policy|legal content/, 'legal.privacy-content', 'Privacy-policy content provider'],
    [/written content|page copy|copy for the pages/, 'content.page-copy', 'Final written page content provider']
  ];
  for (const responsibility of responsibilities) {
    const found = map.find(([pattern]) => pattern.test(responsibility));
    if (found) add(items, message, span, { key: found[1], title: found[2], detail: `Responsibility for ${responsibility} has not been decided.`, type: 'decision', status: 'open', tags: ['responsibility', 'undecided'] });
    else add(items, message, span, { key: `responsibility.${responsibility.toLowerCase().replace(/[^a-z0-9]+/g, '.')}`, title: `${responsibility} responsibility`, detail: `Responsibility for ${responsibility} has not been decided.`, type: 'decision', status: 'open', tags: ['responsibility', 'undecided'] });
  }
  return responsibilities.length > 0;
}

function extractFestivalClaims(sentence, items, message, span) {
  const text = sentence.toLowerCase();
  const addClaim = (key, title, detail, type = 'requirement', status = 'stated', tags = []) =>
    add(items, message, span, { key, title, detail, type, status, tags: ['event-platform', ...tags] });
  let matched = false;

  if (/\b(?:organis(?:ing|e|es|ed)|organiz(?:ing|e|es|ed))\b/.test(text) && /\b(?:festival|conference|summit|community event)\b/.test(text)) {
    addClaim('project.context', 'Project and event context', sentence, 'context', 'stated', ['context']);
    if (/registration portal|registration platform|event portal/.test(text)) addClaim('platform.registration-portal', 'Event registration portal', 'A registration portal is required for the event.', 'requirement', 'stated', ['platform']);
    matched = true;
  }

  if (/\battendees?\b/.test(text) && /\b(?:workshops?|sessions?)\b/.test(text)) {
    if (/\b(?:browse|browsing|view|viewing|discover|see)\b/.test(text)) addClaim('event.session-browse', 'Attendee session browsing', 'Attendees can browse available workshops and sessions.', 'requirement', 'stated', ['attendee']);
    if (/\b(?:register|registration|registering|sign up|enrol|enroll)\b/.test(text)) addClaim('event.session-registration', 'Attendee session registration', 'Attendees can register for a session.', 'requirement', 'stated', ['attendee']);
    if (/\b(?:cancel|cancellation|cancelling)\b/.test(text)) addClaim('booking.cancellation', 'Booking cancellation', 'Attendees can cancel a session booking.', 'requirement', 'stated', ['attendee']);
    if (/\bemail\b/.test(text) && /\bconfirmation/.test(text)) addClaim('notification.email-confirmation', 'Email booking confirmation', 'The system sends an email confirmation for a session registration.', 'requirement', 'stated', ['notification']);
    matched = true;
  }

  if (/\borganis(?:er|ers|e|es)|organiz(?:er|ers|e|es)\b/.test(text)) {
    if (/\bcreate sessions?\b/.test(text)) addClaim('admin.sessions', 'Session creation', 'Organisers can create sessions.', 'requirement', 'stated', ['admin']);
    if (/\b(?:set|define|manage)\b/.test(text) && /\bcapacity\b/.test(text)) addClaim('admin.capacity', 'Session capacity management', 'Organisers can set a capacity for each session.', 'requirement', 'stated', ['admin']);
    if (/\bexport\b/.test(text) && /\b(?:attendee|participant|registration)\b/.test(text)) addClaim('data.export', 'Attendee data CSV export', 'Organisers can export attendee data as a CSV file.', 'requirement', 'stated', ['data', 'admin']);
    matched = true;
  }

  if (/\bstaff access\b/.test(text) || /\bstaff\b/.test(text) && /\bauthentication\b/.test(text)) {
    if (/single sign.on|\bsso\b/.test(text)) addClaim('auth.sso', 'Staff single sign-on', 'Staff access uses single sign-on.', 'constraint', 'stated', ['security']);
    if (/multi.factor|\bmfa\b|two.factor/.test(text)) addClaim('auth.mfa', 'Staff multi-factor authentication', 'Staff access uses multi-factor authentication.', 'constraint', 'stated', ['security']);
    matched = true;
  }

  if (/\borganis(?:er|ers|er accounts?)|\borganiz(?:er|ers|er accounts?)/.test(text) && /invitation.only|invite.only/.test(text)) {
    addClaim('accounts.invitation-only', 'Invitation-only organiser accounts', 'Organiser accounts are invitation-only.', 'constraint', 'stated', ['access-control']);
    matched = true;
  }

  if (/\b(?:not decided|haven.t decided|have not decided|undecided)\b/.test(text) && /\bparticipants?\b/.test(text) && /\bpay(?:ment|ments)?\b/.test(text) && /\bonline\b/.test(text) && /\b(?:venue|event day|in person)\b/.test(text)) {
    addClaim('payment.method', 'Payment collection method', 'It is undecided whether participants pay online during registration or at the venue on the event day.', 'decision', 'open', ['payment', 'needs-client-choice']);
    matched = true;
  } else if (/\bparticipants?\b/.test(text) && /\bpay\b/.test(text) && /\b(?:venue|event day)\b/.test(text) && /\b(?:decided|decide|will pay|have chosen|confirmed)\b/.test(text)) {
    addClaim('payment.method', 'Payment collection method', 'Participants pay at the venue on the event day.', 'decision', 'stated', ['payment']);
    matched = true;
  }
  if (/\bpayment\b/.test(text) && /\b(?:venue|event day)\b/.test(text) && /\b(?:remain|remains|stay|stays) unchanged\b/.test(text)) {
    addClaim('payment.method', 'Payment collection method', 'Participants pay at the venue on the event day.', 'decision', 'stated', ['payment', 'reaffirmed']);
    matched = true;
  }

  if (/\b(?:native )?mobile app\b/.test(text) && /\b(?:not required|not needed|excluded|out of scope|not in scope)\b/.test(text)) {
    addClaim('platform.mobile-app', 'Native mobile application', 'A native mobile app is excluded from the first release.', 'exclusion', 'excluded', ['client-exclusion']);
    matched = true;
  }
  if (/\blive.?streaming\b/.test(text) && /\b(?:not required|not needed|excluded|out of scope|not in scope)\b/.test(text)) {
    addClaim('media.livestream', 'Livestreaming', 'Livestreaming is excluded from the first release.', 'exclusion', 'excluded', ['client-exclusion']);
    matched = true;
  }

  if (/\bfirst release\b/.test(text) && /\b(?:ready|complete|delivered)\b/.test(text)) {
    const date = sentence.match(/\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+20\d{2}\b/i);
    if (date) addClaim('timeline.launch', 'First release deadline', `The first release must be ready by ${date[0]}.`, 'requirement', 'stated', ['timeline', 'milestone']);
    matched = true;
  }
  if (/\bfirst release deadline\b/.test(text) && /\b(?:remain|remains|stay|stays) unchanged\b/.test(text)) {
    addClaim('timeline.launch', 'First release deadline', 'The first release deadline remains unchanged.', 'requirement', 'stated', ['timeline', 'milestone', 'reaffirmed']);
    matched = true;
  }
  if (/\bfestival date\b/.test(text) && /\b(?:remain|remains|stay|stays) unchanged\b/.test(text)) {
    addClaim('event.date', 'Festival date', 'The festival date remains unchanged.', 'context', 'stated', ['timeline', 'reaffirmed']);
    matched = true;
  }
  if (/\b(?:festival|event)\b/.test(text) && /\b(?:takes place|will take place|scheduled|date is)\b/.test(text)) {
    const date = sentence.match(/\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+20\d{2}\b/i);
    if (date) addClaim('event.date', 'Festival date', `The festival takes place on ${date[0]}.`, 'context', 'stated', ['timeline']);
    matched = true;
  }

  if (/\bclient\b/.test(text) && /\b(?:supply|provide|will supply|will provide)\b/.test(text)) {
    if (/workshop descriptions?/.test(text)) addClaim('materials.class-descriptions', 'Client-supplied workshop descriptions', 'The client will supply workshop descriptions.', 'responsibility', 'stated', ['client-material']);
    if (/speaker photographs?|speaker photos?/.test(text)) addClaim('materials.speaker-photographs', 'Client-supplied speaker photographs', 'The client will supply speaker photographs.', 'responsibility', 'stated', ['client-material']);
    matched = true;
  }
  if (/\b(?:university it team|it team)\b/.test(text) && /\b(?:provide|supply|manage)\b/.test(text) && /\bhosting\b/.test(text)) {
    addClaim('hosting.provider', 'University IT provides hosting', 'The existing university IT team will provide hosting.', 'responsibility', 'stated', ['hosting']);
    matched = true;
  }
  return matched;
}


function extractLibraryClaims(sentence, items, message, span) {
  const t = sentence.toLowerCase();
  const claim = (key, title, detail, type = 'requirement', status = 'stated', tags = []) =>
    add(items, message, span, { key, title, detail, type, status, tags: ['library-management', ...tags] });
  let matched = false;
  const patterns = [
    [/\b(?:search (?:the )?(?:book )?catalogue|catalogue search)\b/, 'catalogue.search', 'Catalogue search', 'Members can search the library catalogue.'],
    [/\breserve books?\b|\bbook reservations?\b/, 'books.reservation', 'Book reservations', 'Members can reserve books.'],
    [/\bborrowing history\b|\bview (?:their )?(?:book )?borrowing\b/, 'members.borrowing-history', 'Borrowing history', 'Members can view their borrowing history.'],
    [/\bissue(?: and return)? books?\b|\bbook issue\b/, 'librarian.issue-books', 'Book issuing', 'Librarians can issue books.'],
    [/\breturn books?\b|\bbook returns?\b/, 'librarian.return-books', 'Book returns', 'Librarians can process returned books.'],
    [/\bregister members?\b|\bmember registration\b/, 'members.registration-staff', 'Member registration by librarians', 'Librarians can register members.'],
    [/\bmanage book records?\b|\bbook record management\b/, 'catalogue.manage-records', 'Book record management', 'Librarians can manage book records.']
  ];
  for (const [pattern,key,title,detail] of patterns) if (pattern.test(t)) { claim(key,title,detail,'requirement','stated',['functional']); matched=true; }
  if (/\bissue and return books?\b/.test(t)) { claim('librarian.issue-books','Book issuing','Librarians can issue books.','requirement','stated',['functional']); claim('librarian.return-books','Book returns','Librarians can process returned books.','requirement','stated',['functional']); matched=true; }
  if (/\bemail notifications?\b/.test(t)) {
    if (/reserved books?.{0,80}become available|books?.{0,80}available.{0,80}reserved|reservation.{0,80}available/.test(t)) { claim('notifications.reservation-available','Reserved-book availability notification','Members receive an email when a reserved book becomes available.','requirement','stated',['notification']); matched=true; }
    if (/borrowed books?.{0,80}approaching.{0,40}due dates?|due date.{0,80}approach|approaching.{0,40}due date/.test(t)) { claim('notifications.due-date-reminder','Borrowing due-date reminder','Members receive an email when a borrowed book is approaching its due date.','requirement','stated',['notification']); matched=true; }
  }
  if (/\bmonthly (?:circulation )?reports?\b/.test(t)) { claim('reports.monthly-circulation','Monthly circulation reports','Administrators can generate monthly circulation reports.','requirement','stated',['reporting']); matched=true; }
  if (/\bexport\b/.test(t) && /\bcsv\b/.test(t) && /\b(?:reports?|circulation|data)\b/.test(t)) { claim('reports.csv-export','CSV report export','Administrators can export reports or circulation data as CSV.','requirement','stated',['reporting','export']); matched=true; }
  if (/\bstaff\b/.test(t) && /\b(?:authenticate|authentication|sign in|login)\b/.test(t) && (/\bsso\b|single sign.on/.test(t))) { claim('auth.sso','Staff single sign-on','Staff authenticate using the council’s existing single sign-on system.','constraint','stated',['security']); matched=true; }
  if (/\bpublic members?\b/.test(t) && /\bregister\b/.test(t) && /\bemail addresses?\b/.test(t)) { claim('members.public-registration','Public member email registration','Public members can register using their email addresses.','requirement','stated',['accounts']); matched=true; }
  if (/\benglish and marathi\b/.test(t)) { claim('localization.english','English language support','The system supports English.','constraint','stated',['localization']); claim('localization.marathi','Marathi language support','The system supports Marathi.','constraint','stated',['localization']); matched=true; }
  if (/\bmanual overdue fine entry\b|\boverdue fines? (?:are )?entered manually\b/.test(t)) { claim('fines.calculation-method','Overdue fine calculation method','Librarians enter overdue fines manually.','decision','stated',['fines','client-confirmed']); matched=true; }
  if (/\bfirst release deadline\b/.test(t) && /\b(?:remain|stays?) unchanged\b/.test(t)) { const d=sentence.match(/\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+20\d{2}\b/i); if(d){ claim('timeline.launch','First release deadline',`The first release must be completed by ${d[0]}.`,'requirement','stated',['timeline']); matched=true; } }
  if (/\bemail notifications?\b/.test(t) && /\b(?:reserved books?|due dates?|borrowed books?)\b/.test(t)) { if(/reservation|reserved books?/.test(t)) claim('notifications.reservation-available','Reserved-book availability notification','Members receive an email when a reserved book becomes available.','requirement','stated',['notification']); if(/due dates?|borrowed books?/.test(t)) claim('notifications.due-date-reminder','Borrowing due-date reminder','Members receive an email when a borrowed book is approaching its due date.','requirement','stated',['notification']); matched=true; }
  const fineSelection = /overdue fines?/.test(t) && /\b(?:we have decided|we decided|we will|we'll|we choose|we chose|we selected|we are going with|we're going with)\b/.test(t);
  if (fineSelection && /\b(?:manual(?:ly)?|entered manually|enter manually|librarians? enter)\b/.test(t)) {
    claim('fines.calculation-method','Overdue fine calculation method','Librarians enter overdue fines manually.','decision','stated',['fines','client-confirmed']);
    const item=items.find(x=>x.key==='fines.calculation-method'); if(item) item.alternatives=[{id:'automatic',title:'Automatic calculation',detail:'The system calculates overdue fines automatically.'},{id:'manual',title:'Manual entry by librarians',detail:'Librarians enter overdue fines manually.'}]; matched=true;
  } else if (fineSelection && /\bautomatic(?:ally)?\b/.test(t)) {
    claim('fines.calculation-method','Overdue fine calculation method','The system calculates overdue fines automatically.','decision','stated',['fines','client-confirmed']);
    const item=items.find(x=>x.key==='fines.calculation-method'); if(item) item.alternatives=[{id:'automatic',title:'Automatic calculation',detail:'The system calculates overdue fines automatically.'},{id:'manual',title:'Manual entry by librarians',detail:'Librarians enter overdue fines manually.'}]; matched=true;
  }
  if (/\b(?:waitlist|waiting list|wait list)\b/.test(t) && /\b(?:books?|reservations?|checked out|on hold)\b/.test(t)) { claim('books.waitlist','Waitlist for unavailable books','Members can join a waitlist for books that are currently checked out or unavailable.','requirement','stated',['functional','addition']); matched=true; }
  if (/\b(?:sms|text message) notifications?\b/.test(t) && /\b(?:future|later|next release)\b/.test(t)) { claim('notifications.sms','SMS notifications','SMS notifications may be considered for a future release.','deferred','deferred',['future-feature']); matched=true; }
  if (/overdue fines?/.test(t) && /\b(?:not decided|haven.t decided|have not decided|undecided|whether)\b/.test(t)) {
    claim('fines.calculation-method','Overdue fine calculation method','It is undecided whether overdue fines are calculated automatically or entered manually by librarians.','decision','open',['fines','needs-client-choice']);
    const item=items.find(x=>x.key==='fines.calculation-method'); if(item) item.alternatives=[{id:'automatic',title:'Automatic calculation',detail:'The system calculates overdue fines automatically.'},{id:'manual',title:'Manual entry by librarians',detail:'Librarians enter overdue fines manually.'}]; matched=true;
  }
  if (/\bnative mobile application\b|\bnative mobile app\b/.test(t) && /\bnot required\b|\bnot needed\b|\bexcluded\b|\bout of scope\b/.test(t)) { claim('platform.mobile-app','Native mobile application','A native mobile application is excluded from the first release.','exclusion','excluded',['client-exclusion']); matched=true; }
  if (/\bonline payment gateway\b/.test(t) && /\bnot required\b|\bnot needed\b|\bexcluded\b|\bout of scope\b/.test(t)) { claim('payment.online','Online payment gateway','An online payment gateway is excluded from the first release.','exclusion','excluded',['client-exclusion']); matched=true; }
  if (/\bfirst release\b/.test(t) && /\b(?:completed|ready|delivered)\b/.test(t)) { const d=sentence.match(/\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+20\d{2}\b/i); if(d){claim('timeline.launch','First release deadline',`The first release must be completed by ${d[0]}.`,'requirement','stated',['timeline']);matched=true;} }
  if (/\bcouncil\b/.test(t) && /\bprovide\b/.test(t) && /\bbook catalogue\b/.test(t)) { claim('materials.book-catalogue','Council-provided book catalogue','The council will provide the existing book catalogue.','responsibility','stated',['client-material']); matched=true; }
  if (/\bcouncil\b/.test(t) && /\bprovide\b/.test(t) && /\bhosting infrastructure\b/.test(t)) { claim('hosting.council-infrastructure','Council-provided hosting infrastructure','The council will provide the hosting infrastructure.','responsibility','stated',['hosting']); matched=true; }
  return matched;
}

function extractFromSentence(sentence, items, message, span) {
  const text = sentence.toLowerCase();
  // A sentence can contain several independent requirements. Run every
  // applicable extractor instead of returning after the first domain match.
  // This is essential for compound replies and drift messages where a new
  // request can appear beside reaffirmed, unchanged scope.
  let matched = false;
  if (extractFestivalClaims(sentence, items, message, span)) matched = true;
  if (extractLibraryClaims(sentence, items, message, span)) matched = true;
  if (extractExclusions(sentence, items, message, span)) matched = true;
  const responsibilityMatched = extractUndecidedResponsibilities(sentence, items, message, span);
  if (responsibilityMatched) matched = true;

  const addIf = (pattern, values) => {
    const matches = typeof pattern === 'boolean' ? pattern : pattern.test(text);
    if (matches) { add(items, message, span, values); matched = true; }
  };
  if (/\b(?:we run|we operate|we own|we manage|i run|i own)\s+(?:a|an|the)\s+([^,.]+)/i.test(sentence)) {
    add(items, message, span, { key: 'project.context', title: 'Project and business context', detail: sentence, type: 'context', status: 'stated', tags: ['context'] }); matched = true;
  } else addIf(/\bi am a photographer\b/, { key: 'project.context', title: 'Project and business context', detail: sentence, type: 'context', status: 'stated', tags: ['context'] });
  if (/\bwebsite soon|new website soon|need a website soon|site soon\b/.test(text)) add(items, message, span, { key: 'timeline.launch', title: 'Website launch timing', detail: sentence, type: 'decision', status: 'open', tags: ['timeline', 'unspecified-date'] });
  if (/\bclasses and workshops|classes, workshops|workshops and classes\b/.test(text) && /see|show|display|visitors/.test(text)) add(items, message, span, { key: 'offerings.classes', title: 'Classes and workshops display', detail: sentence, type: 'requirement', status: 'stated', tags: ['content', 'offerings'] });
  if (/class descriptions|workshop descriptions/.test(text) && /send|supply|provide|our own|we will|client will/.test(text)) add(items, message, span, { key: 'materials.class-descriptions', title: 'Client-supplied workshop descriptions', detail: sentence, type: 'responsibility', status: 'stated', tags: ['client-material'] });
  if (/speaker photographs|speaker photos/.test(text) && /send|supply|provide|our own|we will|client will/.test(text)) add(items, message, span, { key: 'materials.speaker-photographs', title: 'Client-supplied speaker photographs', detail: sentence, type: 'responsibility', status: 'stated', tags: ['client-material'] });

  if (/\b(?:five|5) pages?\b/.test(text) || /\bpages?\s*:?\s*(?:home|landing)\b/.test(text) || /\b(?:must have|should have|include|including)\s+(?:the )?(?:home|homepage)\b/.test(text) || /\b(?:must have|should have|include)\b.*\b(?:home|homepage)\b.*\b(?:menu|contact|about|gallery|pricing|services)\b/.test(text)) {
    const listMatch = sentence.match(/(?:pages?\s*:\s*)(.+?)(?:[.!?]|$)/i) || sentence.match(/(?:must have|should have|include|including)\s+(?:the )?(.+?)\s+pages?\b/i) || sentence.match(/(?:pages?\s*:?\s*)(.+?)(?:[.!?]|$)/i);
    add(items, message, span, { key: 'pages.required', title: 'Website pages', detail: listMatch ? `Required pages: ${listMatch[1].trim()}` : sentence, type: 'requirement', status: 'stated', tags: ['pages'] });
    matched = true;
  }
  addIf(/\b(mobile and desktop|desktop and mobile|responsive|phone and desktop)\b/, { key: 'compatibility.responsive', title: 'Mobile and desktop compatibility', detail: sentence, type: 'requirement', status: 'stated', tags: ['responsive'] });
  if (/\bmenu\b/.test(text) && /\b(products?|dishes|prices?|descriptions?|allergens?)\b/.test(text) && !/staff|admin|dashboard|manage|update|edit|add menu items/.test(text)) {
    const menuClaims = [
      [/\b(dish|product) names?\b|\bmenu items?\b/, 'menu.names', 'Public menu item names', 'The public menu must show dish names.'],
      [/\bdescriptions?\b/, 'menu.descriptions', 'Public menu descriptions', 'The public menu must show descriptions for each dish.'],
      [/\bprices?\b/, 'menu.prices', 'Public menu prices', 'The public menu must show prices for each dish.'],
      [/\ballergens?\b|allergy information/, 'menu.allergens', 'Public allergen information', 'The public menu must show allergen information.']
    ];
    add(items, message, span, { key: 'content.menu', title: 'Public menu content', detail: sentence, type: 'requirement', status: 'stated', tags: ['public-menu', 'content', 'parent-scope'] });
    let foundMenu = false;
    for (const [pattern, key, title, detail] of menuClaims) if (pattern.test(text)) { add(items, message, span, { key, title, detail, type: 'requirement', status: 'stated', tags: ['public-menu', 'content'] }); foundMenu = true; }
    if (!foundMenu) add(items, message, span, { key: 'content.menu', title: 'Public menu content', detail: sentence, type: 'requirement', status: 'stated', tags: ['public-menu', 'content'] });
    matched = true;
  }

  if (!/\b(?:session|workshop)\b/.test(text) && ((/\b(place|take|accept|receive)\b/.test(text) && /\b(order|orders|booking)\b/.test(text)) || /\bbook (?:a )?(?:seat|table|slot)|request a table|reserve (?:a |the )?(?:table|seat|spot)|reserve tables? online|make a reservation|schedule an appointment|reserve seats?\b/.test(text))) {
    const collection = /collection|pickup|pick.?up|at (?:our|the) (?:shop|studio|bakery)/.test(text);
    const tableReservation = /reserve tables?|reserve (?:a |the )?table|request a table|make a reservation/.test(text);
    add(items, message, span, { key: collection ? 'ordering.collection' : 'booking.capability', title: collection ? 'Orders for collection' : tableReservation ? 'Online table reservations' : 'Booking capability', detail: sentence, type: 'requirement', status: 'stated', tags: [collection ? 'collection' : tableReservation ? 'table-reservation' : 'booking'] });
    matched = true;
  }
  if (/\b(?:reservation|table)\b/.test(text) && !/\b(?:session|workshop)\b/.test(text)) {
    const fields = [
      [/\b(?:full )?name\b/, 'booking.name', 'Reservation contact name', 'The reservation form must collect the customer’s name.'],
      [/\bparty size|number of guests|guest count\b/, 'booking.party-size', 'Reservation party size', 'The reservation form must collect the party size.'],
      [/\b(?:reservation date|booking date|preferred date|date)\b/, 'booking.date', 'Reservation date', 'The reservation form must collect the preferred reservation date.'],
      [/\b(?:reservation time|booking time|preferred time|time)\b/, 'booking.time', 'Reservation time', 'The reservation form must collect the preferred reservation time.'],
      [/\bemail(?: address)?\b/, 'booking.email', 'Reservation email address', 'The reservation form must collect the customer’s email address.']
    ];
    for (const [pattern, key, title, detail] of fields) if (pattern.test(text)) add(items, message, span, { key, title, detail, type: 'requirement', status: 'stated', tags: ['reservation', 'form-field'] });
  }
  if (/\bbook (?:a )?(?:seat|table|slot|class|workshop)|request a table|reserve (?:a |the )?(?:table|seat|spot)|reserve tables? online|make a reservation|schedule an appointment|attendees? (?:can|should) reserve|reserve seats?\b/.test(text) && !/live|real.?time|manual|confirmed immediately|available slots/.test(text)) {
    add(items, message, span, { key: 'booking.method', title: 'Booking confirmation method', detail: 'The booking capability is requested, but the confirmation/availability method is not specified.', type: 'decision', status: 'open', tags: ['booking', 'undecided-method'] });
    matched = true;
  }
  if ((/\b(bookable live|live booking|live slots|live availability slots?|real.?time booking|immediate confirmation)\b/.test(text) || (/\b(reservation|booking|table)\b/.test(text) && /\bselected\b/.test(text) && /\blive\b/.test(text))) && !/not decided|not sure|whether|undecided|unsure/.test(text)) { add(items, message, span, { key: 'booking.method', title: 'Booking confirmation method', detail: sentence, type: 'decision', status: 'stated', tags: ['booking'] }); matched = true; }
  if (/\bmanual(?:ly)? confirmation|confirmed by hand|enquiry first\b/.test(text) && !/not decided|not sure|whether|undecided|unsure/.test(text)) { add(items, message, span, { key: 'booking.method', title: 'Booking confirmation method', detail: sentence, type: 'decision', status: 'stated', tags: ['booking'] }); matched = true; }
  if (/\bselect(?:ing)?\s+(?:a\s+)?product\b/.test(text)) add(items, message, span, { key: 'ordering.product-selection', title: 'Product selection', detail: sentence, type: 'requirement', status: 'stated', tags: ['ordering'] });
  if (/\bquantit(?:y|ies)\b/.test(text) && /order|select/.test(text)) add(items, message, span, { key: 'ordering.quantity', title: 'Order quantity selection', detail: sentence, type: 'requirement', status: 'stated', tags: ['ordering'] });
  if (/\bpreferred pickup date|pickup date|pick.?up date\b/.test(text)) add(items, message, span, { key: 'ordering.pickup-date', title: 'Preferred pickup date', detail: sentence, type: 'requirement', status: 'stated', tags: ['ordering', 'date'] });
  addIf(/\bpay at (?:the )?(?:counter|studio|restaurant)|payment at (?:the )?(?:counter|studio|restaurant)|pay when collecting|pay on collection|(?:customers?|clients?) (?:will )?pay (?:the )?(?:remaining )?(?:bill|balance) at (?:the )?(?:restaurant|venue)|remaining (?:bill|balance) (?:is|will(?: still)? be) paid at (?:the )?(?:restaurant|venue)\b/, { key: 'payment.counter', title: 'Payment at collection', detail: sentence, type: 'requirement', status: 'stated', tags: ['payment', 'offline'] });

  if (/\badmin area|admin panel|admin dashboard\b/.test(text) && /want|need|require|should|must|include/.test(text) && /staff|update|edit|manage|product|price|availability|photograph/.test(text) && !/dietary preferences?/.test(text)) {
    add(items, message, span, { key: 'admin.area', title: 'Admin area', detail: sentence, type: 'requirement', status: 'stated', tags: ['admin'] });
    matched = true;
  }
  const adminFunctions = [
    [/add(?:ing)?(?:\s+and\s+edit(?:ing)?)?\s+(?:new )?(?:menu )?items?|create (?:new )?(?:menu )?items?|menu[- ]item creation|creation of (?:new )?(?:menu[- ]?)?items?/, 'admin.create-items', 'Staff can add menu items', 'Staff must be able to add menu items.'],
    [/edit (?:existing )?(?:menu )?items?|update (?:existing )?items?|menu[- ]item editing|menu[- ]item creation and editing|creation and editing of (?:existing )?(?:menu[- ]?)?items?|editing of (?:existing )?(?:menu[- ]?)?items?/, 'admin.edit-items', 'Staff can edit menu items', 'Staff must be able to edit existing menu items.'],
    [/product names?/, 'admin.product-names', 'Staff can update product names', 'Staff must be able to update menu item names.'],
    [/prices?/, 'admin.prices', 'Staff can update prices', 'Staff must be able to update menu item prices.'],
    [/availability/, 'admin.availability', 'Staff can update availability', 'Staff must be able to update menu item availability.'],
    [/photographs?|photos?|images?/, 'admin.photographs', 'Staff can update photographs', 'Staff must be able to update menu photographs.'],
    [/manage reservations?|manage bookings?|reservation[- ]management|reservation management/, 'admin.reservations', 'Staff can manage reservations', 'Staff must be able to manage reservations.'],
    [/opening[- ]hours?|business[- ]hours?/, 'admin.opening-hours', 'Staff can change opening hours', 'Staff must be able to change opening hours.'],
    [/shipment status|order status|booking status|reservation status/, 'admin.status-updates', 'Staff can update operational status', 'Staff must be able to update operational status.'],
    [/assign drivers?|assign (?:team )?members?/, 'admin.assignments', 'Staff can assign work', 'Staff must be able to assign work.']
  ];
  if (/admin|staff|dashboard|operations/.test(text)) {
    for (const [pattern, key, title, detail] of adminFunctions) if (pattern.test(text)) add(items, message, span, { key, title, detail, type: 'requirement', status: 'stated', tags: ['admin-capability'] });
  }
  if (/\bbooking method|booking approach|confirmed manually|live available slots|manual confirmation|live slots\b/.test(text) && /not decided|not sure|whether|undecided/.test(text)) {
    add(items, message, span, { key: 'booking.method', title: 'Booking confirmation method', detail: sentence, type: 'decision', status: 'open', tags: ['booking', 'architecture'] });
    matched = true;
  }
  if (/(?:\bpayments?\b|\bpay\b)/.test(text) && /\bonline\b/.test(text) && /\b(?:venue|counter|on site|onsite|in person)\b/.test(text) && /\b(?:not sure|unsure|not decided|haven't decided|have not decided|undecided|whether|or)\b/.test(text)) {
    add(items, message, span, { key: 'payment.method', title: 'Payment collection method', detail: sentence, type: 'decision', status: 'open', alternatives: ['Pay online during registration', 'Pay at the venue on the event day'], tags: ['payment', 'decision'] });
    matched = true;
  } else if (/\bpayments?\b/.test(text) && /\b(?:decided|selected|choose|chose|will use|will collect|going with|opt for)\b/.test(text) && (/\bonline\b/.test(text) || /\b(?:venue|counter|on site|onsite|in person)\b/.test(text))) {
    add(items, message, span, { key: 'payment.method', title: 'Payment collection method', detail: /\bonline\b/.test(text) ? 'Participants pay online during registration.' : 'Participants pay at the venue on the event day.', type: 'decision', status: 'stated', alternatives: ['Pay online during registration', 'Pay at the venue on the event day'], tags: ['payment', 'decision'] });
    matched = true;
  }
  if (!responsibilityMatched && (/\b(?:not sure|unsure|not decided|haven't decided|have not decided|undecided|whether)\b/.test(text)) && /\bor\b|\bversus\b|\bvs\.?\b/.test(text) && !/\b(?:only major implementation decision|only decision left|only outstanding decision|bookings?|reservations?|tables?|payments?|payment|pay|participants?|cms|dashboard)\b/.test(text)) {
    const subject = sentence.replace(/^(?:we|i)\s+(?:are |am )?(?:not sure|unsure|have not decided|haven't decided)\s+(?:whether\s+)?/i, '').replace(/[.!?]+$/, '').trim();
    if (!/\bcms\b/.test(text) || !/dashboard/.test(text)) {
      const key = `decision.${subject.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 64)}`;
      const choice = sentence.match(/(?:whether\s+)?(.{8,100}?)\s+(?:or|versus|vs\.?)\s+(.{8,100}?)(?:[,.!?;]|$)/i);
      add(items, message, span, { key, title: `Decision: ${subject.slice(0, 72)}`, detail: sentence, type: 'decision', status: 'open', alternatives: choice ? [choice[1].trim(), choice[2].trim()] : [], tags: ['decision', 'needs-client-choice'] });
      matched = true;
    }
  }

  if (/\bcms\b/.test(text) && /dashboard/.test(text)) {
    const uncertain = /not sure|unsure|whether|undecided|not decided/.test(text);
    const dashboardChosen = /(?:decided|confirm(?:ed)?|chosen|choose|going) to use .*dashboard|separate .*dashboard|dashboard rather than (?:a )?cms/.test(text) && !uncertain;
    const cmsChosen = /(?:decided|confirm(?:ed)?|chosen|choose|going) to use .*cms|cms rather than .*dashboard/.test(text) && !uncertain;
    add(items, message, span, { key: 'admin.architecture', title: 'Admin system architecture', detail: dashboardChosen ? 'Separate custom dashboard' : cmsChosen ? 'CMS' : 'CMS versus separate dashboard is unresolved.', type: 'decision', status: dashboardChosen || cmsChosen ? 'stated' : 'open', tags: ['admin', 'architecture'] });
    matched = true;
  }
  if (/\b(?:sso|single sign.on)\b/.test(text)) add(items, message, span, { key: 'auth.sso', title: 'Single sign-on authentication', detail: sentence, type: 'requirement', status: 'stated', tags: ['authentication', 'security'] });
  if (/\b(?:multi.factor|mfa|two.factor) authentication\b/.test(text)) add(items, message, span, { key: 'auth.mfa', title: 'Multi-factor authentication', detail: sentence, type: 'requirement', status: 'stated', tags: ['authentication', 'security'] });
  if (/\btrack (?:shipments?|deliveries|orders)|shipment tracking\b/.test(text)) add(items, message, span, { key: 'shipment.tracking', title: 'Shipment tracking', detail: sentence, type: 'requirement', status: 'stated', tags: ['logistics', 'customer-portal'] });
  if (/\bdownload (?:their |customer )?invoices?|invoice downloads?\b/.test(text)) add(items, message, span, { key: 'billing.invoice-download', title: 'Invoice download', detail: sentence, type: 'requirement', status: 'stated', tags: ['billing', 'customer-portal'] });
  if (/\b(?:open|create|raise|submit) support tickets?|support ticketing\b/.test(text)) add(items, message, span, { key: 'support.ticketing', title: 'Customer support tickets', detail: sentence, type: 'requirement', status: 'stated', tags: ['support', 'customer-portal'] });
  if (/\baudit log|audit trail\b/.test(text) && /retain|retention|keep|record|log/.test(text)) add(items, message, span, { key: 'audit.retention', title: 'Audit log retention', detail: sentence, type: 'requirement', status: 'stated', tags: ['audit', 'compliance'] });
  if (/\binvitation.only|invite.only|invitation based|invite based\b/.test(text)) add(items, message, span, { key: 'accounts.invitation-only', title: 'Invitation-only account access', detail: sentence, type: 'constraint', status: 'stated', tags: ['access-control'] });
  if (/\b(?:university it team|it team|hosting provider|client)\b/.test(text) && /\bhosting\b/.test(text) && /\b(?:provide|manage|host|supply)\b/.test(text)) add(items, message, span, { key: 'hosting.provider', title: 'Hosting provided by university IT', detail: sentence, type: 'responsibility', status: 'stated', tags: ['hosting', 'responsibility'] });
  if (/\battendees?\b/.test(text) && /\b(?:browse|view|discover)\b/.test(text) && /\bsessions?\b/.test(text)) add(items, message, span, { key: 'event.session-browse', title: 'Attendee session browsing', detail: sentence, type: 'requirement', status: 'stated', tags: ['event-platform'] });
  if (/\battendees?\b/.test(text) && /\b(?:register|sign up|enrol|enroll|book)\b/.test(text) && /\bsessions?\b/.test(text)) add(items, message, span, { key: 'event.session-registration', title: 'Attendee session registration', detail: sentence, type: 'requirement', status: 'stated', tags: ['event-platform', 'registration'] });
  if (/\bwaitlist|waiting list|wait list\b/.test(text) && /\b(?:workshop|session|capacity|full|reaches? capacity)\b/.test(text)) add(items, message, span, { key: 'event.session-waitlist', title: 'Waitlist for full sessions', detail: sentence, type: 'requirement', status: 'stated', tags: ['event-platform', 'capacity', 'addition'] });
  if (/\b(?:festival|event)\b/.test(text) && /\b(?:takes place|will take place|is scheduled|event date|festival date)\b/.test(text)) {
    const date = sentence.match(/\b(?:\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+20\d{2})?|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:,?\s+20\d{2})?)\b/i);
    add(items, message, span, { key: 'event.date', title: 'Festival date', detail: date ? `Festival takes place on ${date[0]}` : sentence, type: 'context', status: 'stated', tags: ['event-platform', 'timeline', 'event-date'] });
  }

  if (/\b(?:cancel|cancellation)\b/.test(text) && /\b(?:bookings?|reservations?|attendees?|sessions?)\b/.test(text)) add(items, message, span, { key: 'booking.cancellation', title: 'Booking cancellation', detail: sentence, type: 'requirement', status: 'stated', tags: ['booking'] });
  if (/\bconfirmation emails?\b/.test(text) || /\bemail confirmations?\b/.test(text)) add(items, message, span, { key: 'notification.email-confirmation', title: 'Email confirmations', detail: sentence, type: 'requirement', status: 'stated', tags: ['notification'] });
  if (/\borganis(?:er|ers|e|es)|organiz(?:er|ers|e|es)\b/.test(text) && /\bcreate sessions?\b/.test(text)) add(items, message, span, { key: 'admin.sessions', title: 'Session management', detail: sentence, type: 'requirement', status: 'stated', tags: ['admin', 'event-platform'] });
  if (/\bcapacity|seat limit|maximum attendees\b/.test(text) && /\bset|manage|limit|capacity\b/.test(text)) add(items, message, span, { key: 'admin.capacity', title: 'Event capacity management', detail: sentence, type: 'requirement', status: 'stated', tags: ['admin', 'event-platform'] });
  if (/\bexport\b/.test(text) && /\b(?:attendee|customer|user|order|invoice|report|data)\b/.test(text)) add(items, message, span, { key: 'data.export', title: 'Data export', detail: sentence, type: 'requirement', status: 'stated', tags: ['data'] });
  if (/\b(beta|first release|initial release)\b/.test(text) && /\b(?:by|due|before|on)\b/.test(text)) {
    const hasExactDate = /\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}\b|\b20\d{2}-\d{2}-\d{2}\b/i.test(sentence);
    add(items, message, span, { key: /beta/.test(text) ? 'timeline.beta' : 'timeline.launch', title: /beta/.test(text) ? 'Beta delivery deadline' : 'First release deadline', detail: sentence, type: hasExactDate ? 'requirement' : 'decision', status: hasExactDate ? 'stated' : 'open', tags: ['timeline', 'milestone'] });
  }
  if (/\bprivate dining\b/.test(text) && /\bpage\b/.test(text)) add(items, message, span, { key: 'page.private-dining', title: 'Private Dining page', detail: sentence, type: 'requirement', status: 'stated', tags: ['page', 'content'] });
  if (/\bdietary preference field|dietary requirements? field|(?:add|include|collect)\b.{0,45}\bdietary preferences?\b/.test(text)) {
    add(items, message, span, { key: 'reservation.dietary-preference', title: 'Reservation dietary preference field', detail: 'The reservation form must collect the customer’s dietary preferences.', type: 'requirement', status: 'stated', tags: ['reservation', 'form-field'] });
    matched = true;
  }
  if (/\bdietary preference|dietary requirements?\b/.test(text) && /staff|admin|manage|view/.test(text) && /reservation|booking/.test(text)) {
    add(items, message, span, { key: 'admin.dietary-preferences', title: 'Staff can manage reservation dietary preferences', detail: 'Staff must be able to view and manage dietary preferences for each reservation.', type: 'requirement', status: 'stated', tags: ['admin-capability', 'reservation'] });
    matched = true;
  }
  if (/\b(?:refundable|introduce|add|include|take|collect|charge|require|accept|reverse|reversal)\b/.test(text) && /\b(?:reservation )?deposit\b/.test(text)) {
    const amount = sentence.match(/₹\s?[\d,]+|Rs\.?\s?[\d,]+/i)?.[0]?.replace(/\s+/g, ' ') || '';
    const reservationOnly = /only for table reservations|for table reservations only|table reservations only/.test(text);
    const depositDetail = `A refundable ${amount ? `${amount} ` : ''}reservation deposit may be collected${reservationOnly ? ' for table reservations only' : ''}.`;
    add(items, message, span, { key: 'payment.deposit', title: 'Reservation deposit', detail: depositDetail, type: 'requirement', status: 'stated', tags: ['payment', 'reservation'] });
  }
  if (/\b(?:customer )?accounts?\b/.test(text) && /must be able|create|participat|register|sign up/.test(text) && !/do not want|don't want|not in scope/.test(text)) add(items, message, span, { key: 'accounts.customer', title: 'Customer accounts', detail: sentence, type: 'requirement', status: 'stated', tags: ['accounts'] });
  if (/whatsapp/.test(text)) add(items, message, span, { key: 'contact.whatsapp', title: 'WhatsApp contact', detail: sentence, type: 'requirement', status: 'stated', tags: ['contact'] });
  if (/contact form/.test(text)) add(items, message, span, { key: 'contact.form', title: 'Contact form', detail: sentence, type: 'requirement', status: 'stated', tags: ['contact'] });
  if (/\b(?:client|we|i)\b/.test(text) && /\b(?:provide|supply|send|deliver)\b/.test(text) && /\b(?:final (?:website )?text|page copy|menu data|menu information|photographs?|domain access|hosting access|content|copy)\b/.test(text) && !/\b(?:not decided|haven't decided|have not decided|unsure|not sure)\b/.test(text)) {
    const materials = [
      [/final (?:website )?text|page copy|\bcontent\b|\bcopy\b/, 'materials.final-copy', 'Client supplies final website text'],
      [/menu data|menu information/, 'materials.menu-data', 'Client supplies menu data'],
      [/photographs?/, 'materials.photos', 'Client supplies photographs'],
      [/domain access/, 'materials.domain-access', 'Client supplies domain access'],
      [/hosting access/, 'materials.hosting-access', 'Client supplies hosting access']
    ];
    for (const [pattern, key, title] of materials) if (pattern.test(text) && !(key === 'materials.photos' && /speaker photographs?|speaker photos?/.test(text))) add(items, message, span, { key, title, detail: sentence, type: 'responsibility', status: 'stated', tags: ['client-material', 'responsibility'] });
    matched = true;
  }
  if (/\bwordpress\b/.test(text)) add(items, message, span, { key: 'platform.wordpress', title: 'Existing WordPress platform', detail: 'The website must remain on the existing WordPress platform.', type: 'constraint', status: 'stated', tags: ['platform', 'existing-system'] });
  if (/\bwordpress\b/.test(text) && /(?:existing|keep|retain|including).{0,50}admin area|admin area.{0,40}(?:remain|stay) unchanged/.test(text)) add(items, message, span, { key: 'admin.area', title: 'Existing WordPress admin area', detail: 'The existing WordPress admin area must be retained.', type: 'constraint', status: 'stated', tags: ['admin', 'platform-constraint'] });
  if (/\b(domain)\b/.test(text) && /already have|existing|share its details/.test(text)) add(items, message, span, { key: 'domain.existing', title: 'Existing domain', detail: sentence, type: 'requirement', status: 'stated', tags: ['domain', 'ownership-not-inferred'] });
  if (/\b(product )?photographs?|\bphotos?\b/.test(text) && /supply|provide|send|our own|we will/.test(text) && !/speaker photographs?|speaker photos?/.test(text)) add(items, message, span, { key: 'materials.photos', title: 'Client-supplied photographs', detail: sentence, type: 'requirement', status: 'stated', tags: ['client-material'] });
  if (/\bfinal menu\b/.test(text) && /supply|provide|send|we will/.test(text)) add(items, message, span, { key: 'materials.menu', title: 'Client-supplied final menu', detail: sentence, type: 'requirement', status: 'stated', tags: ['client-material'] });
  if (/placeholder/.test(text) && /use|temporary|until/.test(text)) add(items, message, span, { key: 'content.placeholders', title: 'Temporary placeholders', detail: sentence, type: 'requirement', status: 'stated', tags: ['content'] });

  if (/\bmodern\b|\bpremium\b|\bminimal\b|\bsimple\b/.test(text)) {
    add(items, message, span, { key: 'design.direction', title: 'Visual direction', detail: sentence, type: 'requirement', status: 'stated', tags: ['design', 'vague-language'] });
    matched = true;
  }
  if (/colours?|colors?|design references?|reference images?/.test(text) && /not final|not decided|not chosen|haven't|have not/.test(text)) {
    add(items, message, span, { key: 'design.specifics', title: 'Colours and design references', detail: sentence, type: 'decision', status: 'open', tags: ['design', 'undecided'] });
    matched = true;
  }
  else if (/(?:brand )?(?:colours?|colors?)|colou?r palette|brand palette/.test(text) && /use|brand|must|should|prefer|palette/.test(text)) {
    add(items, message, span, { key: 'design.brand-colours', title: 'Brand colour palette', detail: sentence, type: 'constraint', status: 'stated', tags: ['design', 'brand-guideline'] });
    matched = true;
  }
  addIf(/\bseo[- ]friendly|search engine optim|seo\b/.test(text), { key: 'seo.requirement', title: 'SEO requirement', detail: sentence, type: 'requirement', status: 'stated', tags: ['seo'] });

  const datePhrases = [
    [/\b(?:launch|launched|final launch|go live|live)\b/.test(text) && /\b(?:before|by|on|date|deadline|due|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/.test(text), 'timeline.launch', 'Website launch deadline'],
    [/\b(?:review|first version|first build|prototype)\b/.test(text) && /\b(?:before|by|on|date|deadline|due|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/.test(text), 'timeline.review', 'First-version review deadline'],
    [/\b(?:promotion|campaign)\b/.test(text) && /\b(?:before|by|on|starts|start|deadline|due|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/.test(text), 'timeline.promotion', 'Seasonal promotion date'],
    [/\b(?:batch starts|batch start|october batch|season starts)\b/.test(text) && /\b(?:before|by|on|starts|start|october)\b/.test(text), 'timeline.batch', 'Batch start deadline']
  ];
  const hasExactDate = /\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}\b|\b20\d{2}-\d{2}-\d{2}\b/i.test(sentence);
  const undatedDeadlineReaffirmation = /\b(?:review|launch|public launch) deadlines?\b.*\b(?:remain|stay) unchanged\b/i.test(text) && !hasExactDate;
  for (const [test, key, title] of datePhrases) if (test && !undatedDeadlineReaffirmation) {
    const datePattern = String.raw`(?:\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+20\d{2})?|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:,?\s+20\d{2})?|20\d{2}-\d{2}-\d{2})`;
    const dateMatch = key === 'timeline.review' ? sentence.match(new RegExp(String.raw`review.{0,30}?(${datePattern})`, 'i')) : key === 'timeline.launch' ? sentence.match(new RegExp(String.raw`launch.{0,30}?(${datePattern})`, 'i')) : null;
    const detail = dateMatch ? (key === 'timeline.review' ? `First version ready for review by ${dateMatch[1]}` : key === 'timeline.launch' ? `Website launch by ${dateMatch[1]}` : `${title}: ${dateMatch[1]}`) : sentence;
    add(items, message, span, { key, title, detail, type: hasExactDate ? 'requirement' : 'decision', status: hasExactDate ? 'stated' : 'open', tags: ['timeline', key.split('.')[1]] });
    matched = true;
  }

  if (/\bnot (?:decided|sure)|haven't decided|have not decided/.test(text) && /hosting|maintenance|privacy|written content/.test(text) && !matched) {
    add(items, message, span, { key: 'responsibility.general', title: 'Unresolved project responsibilities', detail: sentence, type: 'decision', status: 'open', tags: ['responsibility'] });
    matched = true;
  }
  if (/\b(?:introduce|add|launch|start|implement)\b.*\b(loyalty programme|loyalty program)\b/.test(text)) add(items, message, span, { key: 'loyalty.program', title: 'Customer loyalty programme', detail: sentence, type: 'requirement', status: 'stated', tags: ['loyalty'] });
  if (/reward points/.test(text) && /earn|redeem|points/.test(text)) add(items, message, span, { key: 'loyalty.reward-points', title: 'Reward points earning and redemption', detail: sentence, type: 'requirement', status: 'stated', tags: ['loyalty'] });
  if (/staff/.test(text) && /reward balances|adjust points|reward points/.test(text)) add(items, message, span, { key: 'loyalty.staff-management', title: 'Staff reward management', detail: sentence, type: 'requirement', status: 'stated', tags: ['loyalty', 'admin'] });
  if (/confirmation email|confirmation message/.test(text) && /order/.test(text)) add(items, message, span, { key: 'notification.order-confirmation', title: 'Automatic order confirmation', detail: sentence, type: 'requirement', status: 'stated', tags: ['notification', 'ordering'] });
  if (/customer/.test(text) && /bakery/.test(text) && /receive a copy|both .* should receive|sent to both/.test(text)) add(items, message, span, { key: 'notification.recipients', title: 'Order notification recipients', detail: sentence, type: 'requirement', status: 'stated', tags: ['notification', 'recipients'] });
  if (/\bgift vouchers?\b/.test(text) && /future|later|not .*current release|after .*launch/.test(text)) add(items, message, span, { key: 'feature.gift-vouchers', title: 'Gift vouchers', detail: sentence, type: 'deferred', status: 'deferred', tags: ['future-feature'] });
  if (/\bblog\b/.test(text) && /maybe|later|future/.test(text)) add(items, message, span, { key: 'content.blog', title: 'Blog', detail: sentence, type: 'deferred', status: 'deferred', tags: ['future-feature'] });
  if (/\bloyalty accounts?\b/.test(text) && /future|later|next release|may be considered/.test(text)) add(items, message, span, { key: 'loyalty.accounts', title: 'Customer loyalty accounts', detail: sentence, type: 'deferred', status: 'deferred', tags: ['loyalty', 'future-feature'] });

}

function fallbackTitle(sentence) {
  const text = sentence.toLowerCase();
  const deliverable = sentence.match(/\b(?:need|build|create|develop|launch)\s+(?:a|an|the)\s+(.+?\b(?:portal|platform|website|application|dashboard))\b/i);
  if (deliverable) return deliverable[1].trim().replace(/^./, (c) => c.toUpperCase());
  const rules = [
    [/\b(?:multi.factor|mfa|two.factor)\b/, 'Multi-factor authentication'],
    [/\bsso|single sign.on\b/, 'Single sign-on'],
    [/\baudit log|audit trail\b/, 'Audit log and traceability'],
    [/\bretain|retention\b.*\b(?:year|month|day|\d)/, 'Data retention period'],
    [/\b(?:shipment|order|booking|reservation) status\b/, 'Operational status updates'],
    [/\bassign (?:drivers|members|staff|agents)\b/, 'Work assignment'],
    [/\b(?:browse|view|search)\b.*\b(?:sessions|products|services|catalog|inventory)\b/, 'Browse and discover offerings'],
    [/\b(?:cancel|cancellation)\b/, 'Cancellation capability'],
    [/\bconfirmation (?:email|message|notification)\b/, 'Confirmation notifications'],
    [/\bexport\b.*\b(?:attendee|customer|user|order|report|data)/, 'Data export'],
    [/\b(?:capacity|seat limit|maximum attendees)\b/, 'Capacity management'],
    [/\b(?:integrat|connect)\w*\b.*\b(?:erp|crm|api|system|platform)\b/, 'System integration'],
    [/\b(?:account|sign in|login|authentication|access)\b/, 'User access and authentication'],
    [/\b(?:launch|deadline|due|ready by)\b/, 'Project milestone'],
    [/\b(?:website|portal|platform|application|app|dashboard)\b/, 'Project deliverable']
  ];
  const found = rules.find(([pattern]) => pattern.test(text));
  if (found) return found[1];
  const cleaned = sentence.replace(/^(?:we|i|the client|customers?|users?|staff|attendees?|organisers?|organizers?)\s+/i, '').replace(/^(?:need|want|would like|should|must|can|will|require)\s+/i, '').replace(/[.!?]+$/, '').trim();
  const words = cleaned.split(/\s+/).slice(0, 7).join(' ');
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Unclassified client statement';
}

export function extractClaims(content, message = {}) {
  const text = String(content ?? '');
  if (!text.trim()) return [];
  const source = { id: message.id || makeId('message'), type: message.type || 'original_request' };
  const spans = sentenceSpans(text);
  const items = [];
  for (const span of spans) {
    const courtesy = /^(?:thanks|thank you|thanks,? that looks good|that looks good|looks good|okay|ok)[.! ]*$/i.test(span.text);
    const acknowledgement = /^(?:we will review|we'll review|we will get back|we'll get back|we will let you know|we'll let you know)\b/i.test(span.text) && /current scope|anything else|if anything|review/i.test(span.text);
    const noChangeStatement = /^(?:all other (?:existing )?requirements? remain unchanged|all (?:existing|current) (?:requirements|scope|requirements, exclusions)(?:,? and the? .+?)? remain unchanged|everything else remains unchanged|no other changes? (?:are )?needed|no other scope changes? (?:are )?requested|no other scope changes? (?:are )?needed|keep everything else unchanged|(?:the )?(?:existing|current)\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+pages? must remain unchanged|(?:the )?(?:review|launch|public launch)(?: deadline)?(?: and (?:the )?(?:review|launch|public launch)(?: deadline)?)? deadlines? (?:remain|stay) unchanged)[.! ]*$/i.test(span.text);
    const explanatoryMeta = /^(?:this is the only (?:major )?implementation decision (?:we )?(?:have not|haven't) (?:finali[sz]ed|decided)|we have a few updates to (?:the )?(?:website|project|scope)(?: scope)?|there are a few updates to (?:the )?(?:website|project|scope)(?: scope)?)[.! ]*$/i.test(span.text);
    if (courtesy || acknowledgement || noChangeStatement || explanatoryMeta) continue;
    const before = items.length;
    extractFromSentence(span.text, items, source, span);
    const hasClaimForSpan = items.some((item) => item.sourceMessageId === source.id && item.quoteStart === span.start && item.quoteEnd === span.end && !item.key.startsWith('general.'));
    if (hasClaimForSpan) { for (let i = items.length - 1; i >= 0; i--) if (items[i].sourceMessageId === source.id && items[i].quoteStart === span.start && items[i].quoteEnd === span.end && items[i].key.startsWith('general.')) items.splice(i, 1); }
    if (!hasClaimForSpan) {
      const status = detectTemporalStatus(span.text);
      const type = status === 'open' ? 'decision' : status === 'deferred' ? 'deferred' : 'requirement';
      const title = fallbackTitle(span.text);
      add(items, source, span, { key: `general.${slug(span.text).slice(0, 72) || 'unclassified'}`, title, detail: span.text, type, status, tags: ['general', 'needs-review', 'human-review-required'] });
    }
  }
  // Collapse duplicate classifications produced by overlapping general/domain rules.
  const canonicalAliases = new Set([]);
  const seen = new Set();
  const typedDecisionKeys = new Set(items.filter(item => item.type === 'decision' && !item.key.startsWith('decision.')).map(item => item.quoteStart));
  const normalized = items.filter(item => {
    if (canonicalAliases.has(item.key)) return false;
    if (item.key.startsWith('decision.') && typedDecisionKeys.has(item.quoteStart)) return false;
    const identity = `${item.quoteStart}:${item.key}`;
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
  return normalized;
}

export function markEvidence(item, semantic, note = '') {
  return { ...item, evidence: { ...item.evidence, semantic, note: note || item.evidence.note }, updatedAt: new Date().toISOString() };
}

export function evidenceCheck(item) {
  const quote = cleanText([item.quote, ...(item.supportingSources || []).map((source) => source.quote)].filter(Boolean).join(' '));
  const detail = cleanText(item.detail);
  if (!quote || !detail) return { semantic: 'not_checked', note: 'A complete source quote and claim detail are required.' };
  const quoteTokens = new Set(quote.toLowerCase().match(/[a-z0-9]+/g) || []);
  const detailTokens = (detail.toLowerCase().match(/[a-z0-9]+/g) || []).filter((word) => word.length > 3);
  const overlap = detailTokens.filter((word) => quoteTokens.has(word)).length;
  const ratio = detailTokens.length ? overlap / detailTokens.length : 0;
  const hasSettlingSupport = (item.supportingSources || []).some((source) => /will provide|client provides|client owns|will supply|we have decided|we decided|we confirm|we have confirmed|now accept|now permitted/i.test(source.quote || ''));
  if (!hasSettlingSupport && /not decided|not sure|undecided|not finali[sz]ed/i.test(item.quote || '') && /will provide|client provides|client owns|will supply/i.test(detail)) {
    return { semantic: 'unsupported', note: 'The full quotation expresses uncertainty; the claim states a responsibility as settled.' };
  }
  if (ratio >= 0.45) return { semantic: 'rule_supported', note: 'Key terms overlap with the source. This is a transparent rule check, not an AI semantic guarantee.' };
  return { semantic: 'needs_review', note: 'The wording may not fully support the claim. Human review is required.' };
}
