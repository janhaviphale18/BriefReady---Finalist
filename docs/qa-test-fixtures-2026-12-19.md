# Restaurant regression fixture — 19 December 2026

**Important:** These are reconstructed regression inputs based on the user's Complete QA Issue Register. The exact original restaurant Paste, Reply and Drift messages were not present in the accessible project files or QA register, so these are not claimed to be verbatim reproductions. The six-page names below are test assumptions, not recovered original wording.

## Paste fixture

> We run a restaurant in Pune and need a website for our restaurant. The website must have six pages: Home, Menu, About Us, Gallery, Reservations and Contact. It must work on mobile and desktop. The public Menu must show dish names, descriptions, prices and allergen information. Customers must be able to request a table reservation online. The reservation form must collect the customer's name, party size, preferred date, preferred time and email address. We have not decided whether reservation requests should be confirmed manually by staff or whether customers should select live available slots and receive immediate confirmation. We do not want online payments, reservation deposits, takeaway ordering, home delivery or customer accounts in the first release. The remaining bill will be paid at the restaurant. We already use WordPress and want to keep the website on WordPress, including its existing admin area. Staff must be able to add and edit menu items, update prices, update availability, manage reservations and change opening hours. We will provide the final website text, menu data, photographs and existing domain access. The review deadline is 15 April 2027 and the public launch deadline is 30 April 2027. Hosting and maintenance responsibilities are not yet decided. The website should use the restaurant's existing brand colours. Use temporary placeholders until final content and photographs are supplied. This is the only major implementation decision we have not finalised.

## Reply fixture

> We have decided to use live availability slots with immediate confirmation. The existing six pages must remain unchanged. The reservation form must collect the customer's name, party size, preferred date, preferred time and email address. The remaining bill will be paid at the restaurant. The existing WordPress platform and admin area remain unchanged. Staff must be able to add and edit menu items, update prices, update availability, manage reservations and change opening hours. Online payments, reservation deposits, takeaway ordering, home delivery and customer accounts remain excluded. We still have not decided who will provide hosting and website maintenance. Continue using temporary placeholders until final content and photographs are supplied. The review deadline and public launch deadline remain unchanged. No other scope changes requested.

## Drift fixture

> We have a few updates to the website scope. The existing six pages must remain unchanged. We will now accept a refundable ₹500 reservation deposit online for table reservations only; the remaining bill will still be paid at the restaurant. This is the only change to the earlier exclusions: online payments, takeaway ordering, home delivery and customer accounts remain excluded; reservation deposits are now permitted only for table reservations. Please add a Private Dining page and a dietary preference field to the reservation form. For the WordPress admin area, staff should be able to view and manage dietary preferences for each reservation while retaining all existing menu-item creation and editing, price, availability, reservation-management and opening-hours controls. Keep live availability slots and immediate confirmation unchanged. The review deadline of 15 April 2027 and public launch deadline of 30 April 2027 remain unchanged. Loyalty accounts may be considered for a future release, not the current release. All other existing requirements remain unchanged.

## Expected Drift outcome

Six meaningful proposals, and no other proposal:

1. `payment.online` — partial exclusion reversal; online payments remain excluded except refundable reservation deposits for table reservations.
2. `payment.deposit` — exclusion reversal; refundable ₹500 deposit permitted for table reservations only.
3. `page.private-dining` — new page.
4. `reservation.dietary-preference` — new reservation form field.
5. `admin.dietary-preferences` — staff can view and manage reservation dietary preferences.
6. `loyalty.accounts` — deferred to a future release.

The existing pages, payment-at-restaurant arrangement, live-availability decision, deadlines, WordPress platform, existing admin capabilities and unrelated exclusions must not become new scope additions. The original source quotations must remain available alongside the later client messages that resolve or refine them.
