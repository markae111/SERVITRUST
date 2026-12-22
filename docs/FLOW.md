# ServiTrust flows

## Customer
Sign up, then log in. Search by category, open a vendor profile and tap Book.
Describe the problem, set date and address, list what the job includes (the agreed scope), offer a price and send.
Wait in Messages. Vendor accepts, counters once, or declines.
Accept the price, pay (price + 10%), chat freely, vendor does the job.
Confirm the job within 24 hours. If the customer does not respond, the payment is released to the vendor automatically after 24 hours. Leave a review. Or report a problem.

## Vendor
Sign up as vendor, complete the profile, submit for verification.
While pending the menu is locked. When approved the full menu opens.
Receive requests in Messages, accept, counter once or decline.
After payment, add before photos, do the job, add after photos, tap **Mark job complete** (the after photo is compulsory when the setting is on). The vendor taps **I have arrived** when they reach the customer, which records punctuality. The vendor can also cancel a paid job with a reason; the customer is refunded and the cancellation lowers the vendor's Trust Score. The vendor profile shows a Trust Score built from five measures (customer satisfaction, booking completion, on-time arrivals, response rate, jobs not cancelled) Customers see the score and reviews. The job-by-job Work history is private: only the vendor and admins can see it. Earnings show after confirmation or auto-release.

## Admin
Verification queue: approve or reject vendors with a reason.
Vendors: view, suspend, reinstate. Bookings: monitor. Disputes: see the agreed scope and the before and after photos, then resolve (refund customer or release to vendor).
Audit log records every admin action. Settings holds the fee percentage and categories.

## Notifications
Customer and vendor each get one for: request sent, vendor replied, counter received, price agreed,
payment received, job marked complete, payout released, dispute opened or resolved, withdrawal.

## Edge cases to handle
- Customer withdraws after vendor replies: not allowed.
- Vendor does not reply within 24 hours: request expires, customer is told.
- Payment fails or is abandoned: booking stays `agreed`, customer can retry.
- Duplicate webhook: ignore if already processed.
- Vendor suspended mid-job: the vendor cannot complete it. The customer can open a dispute and an admin decides on refund or release.
- Price agreed but customer never pays: the booking expires 24 hours after the price was agreed.
- Vendor replies late in the 24 hours: the customer still gets a fresh 24 hours to answer a counter, and 24 hours to pay after agreeing.
- Phone numbers are shared between customer and vendor only after the price is agreed.


## After the job: warranty
The vendor sets warranty days per service (0 = none). After the customer confirms, a warranty card shows the days left. If the problem comes back, the customer reports it; the vendor has 3 days to fix it and mark it fixed; the customer confirms or sends it to an admin. Claim outcomes are recorded in the warranty details; they do not change the Trust Score.

## Arriving and cancelling (vendor)
After the customer pays, the vendor taps **I have arrived** when they reach the customer (this feeds on-time arrivals). If they cannot do the job they tap **Cancel this job**, give a reason, and the customer is refunded in full. A cancellation after payment lowers the vendor's Trust Score.
