# Nailed by Niyah

Mobile booking site and private studio calendar for a single nail artist in Fort Mill, SC. The [client site](https://nailedbyniyahh.vercel.app/) displays the current menu. The [owner dashboard](https://nailedbyniyahh-admin.vercel.app/admin) shares the same private schedule. The root of the admin domain redirects to /admin. A direct booking link starts at /book.

## Running locally

Use Node.js 24 and npm. Install with `npm ci`, run `npm test`, and start the local server with `npm run dev`. Open http://127.0.0.1:4173/admin. The local-only setup code is `local-setup` unless SETUP is defined. Local records stay in the ignored .local directory. The development server generates temporary push keys at startup. Never expose that server to the public.

## Vercel

Use the Other preset, run `npm run build` and publish dist. Keep the api directory in the repository root. Connect a private Vercel Blob store to the project.

Configure the following values on the server only.

- BLOB_READ_WRITE_TOKEN comes from the private store.
- NAILED_SETUP_HASH is the lowercase SHA-256 hex digest of a random, privately delivered one-time setup code. This code only works before the owner creates a password. Changing it does not replace an existing password.
- NAILED_MFA_KEY holds 32 random bytes encoded in base64url. Store it as a sensitive production variable and retain it across deploys so enrolled authenticators can be verified. Pending sign-ins expire after ten minutes. MFA enrollment encrypts the shared seed, and only hashes of the single-use recovery codes are stored.
- NAILED_VAPID is the JSON string produced by web-push.generateVAPIDKeys(). Keep both keys stable. Signed-in members and the owner receive the public key.
- CRON_SECRET protects the daily reminder job. Set it to a random secret in the Vercel production environment.

Production uses studio/v1.json. Other Vercel environments use a separate preview path. The API reads private storage without CDN caching and uses conditional writes to prevent simultaneous updates from silently overwriting one another. The local tests exercise the shared scheduling rules and local write queue. The hosted storage behavior should also be checked after changes to the store or SDK.

## Studio workflow

1. In /admin, create the owner password using the private setup code. Existing owners use their current password. Pair Google Authenticator via the QR code or manual setup key, verify a six-digit code, and store the backup codes privately. A backup code plus the owner password allows a replacement phone to be paired. The old pairing remains valid until a new phone is verified.
   Under Hours, review the whole month. Select a day to see visits and edit hours, use × to close it or + to reopen, and add breaks under Block time. Review changes across dates before saving. Undo reverts one row and Reset discards all edits. Use weekly hours clears a one-day override. Existing visits remain booked. Use Prices and Settings to review services, policies, deposit and contact information.
2. Clients must accept the policies first. Each request reserves the full selected time until canceled. The client can text Aniyah for payment instructions and the exact address. Keep deposits and addresses out of the public menu. New private links also let clients confirm a change online. Older status links remain read-only.
3. On receipt of the deposit, mark the request confirmed. Review unpaid requests and cancel stale ones manually. Moving or canceling a visit automatically sends a push to the linked client’s subscribed devices. A text addressed to the booking number opens for review, even for guests. Choose Open Messages and tap Send to send it, or copy the text. Client status links reflect the change on reopening. This is a standalone calendar with no Acuity import, automated text messages or payment processing.
4. To receive new requests and appointment reminders on an iPhone running iOS 16.4 or newer, visit /admin in Safari, tap Share → View More → Add to Home Screen, then tap Add in the top right. Open Nailed Admin from its pink N and ADMIN icon and sign in. Under Settings, tap Allow notifications, then Allow on the system prompt. A test notification is sent to that device. Signing out removes its subscription.
5. In Settings, open About Aniyah to update the public heading, bio and text button. Preview bio shows the draft. Reset bio restores just that section. Select Save changes to publish. Under Prices, add services or edit their descriptions, categories, prices, time blocks and available upgrades. Hide seasonal services or remove them and save. The client page refreshes when reopened or when it returns to focus. Under Pop-ups, preview an optional welcome message, edit booking notes or turn off all pop-ups. With pop-ups off, the policy review and all booking steps open inline.
6. Review the client list and upcoming schedule in the dashboard. Client names, notes and phone numbers require an authenticated session. Session cookies expire after 30 days. Keep the private booking store and Vercel access limited to authorized people.

## Assets

The homepage shows seven pairs of photos. Selected work shows all 14 photos in a fixed order. The wordmark was traced from the supplied design. To change the portrait, open Settings, find About Aniyah, upload a photo and choose Save changes. Use original photo restores the supplied portrait. Photos are for this artist's website only. Font and Lucide licenses are bundled into dist/licenses.txt during build.


## Client accounts, payments and rewards

Clients may book as guests. My Nailed accepts a name, mobile number, password and optional invite code. A private recovery key is shown during setup. Client sessions and push registrations are separate from studio access. Signing up does not expose guest appointment history. Signed-in clients can see visits they book with their account. Guest loyalty stamps follow the mobile number when that client registers.

Signing up with a referral code credits the person who shared it. New clients pay the regular price. Unused first-visit coupons are retired. Existing booking prices stay as quoted. The account that shared the code earns a 25% coupon on every fifth distinct signup. Codes are applied on signup only. There is one account per mobile number, with no SMS ownership check. Check unexpected referral activity before accepting deposits.

On the admin schedule, use Client stars or the list under the schedule to add or undo stars. Each sixth stamp gives a 15% coupon and the next row starts empty. A used reward cannot be undone while its booking is active. A single coupon discounts the service and nail art, excluding the campus travel fee. The deposit stays the same. Canceling the appointment releases the coupon. Payments are arranged directly with Aniyah by Zelle or Apple Pay. Checking the deposit box confirms a pending visit and clearing it returns the visit to pending.

Admin can turn off the client signup prompt under Pop-ups. Clients can reopen Home Screen & alerts in the footer. On iPhone, tap Share → View More → Add to Home Screen in Safari, then tap Add in the top right. Open Nailed from the Home Screen, sign in and choose Allow notifications for promotions and updates on the home page or in My Nailed. Select Allow on the system prompt. Members can manage alerts on the home page. Texts and payments are handled directly by Aniyah.

## Managing clients and appointments

Use Clients → Create account, or open a guest in Clients. Verify their phone number and select only their own visits to link. Share the generated temporary password privately. The invitation expires after 24 hours. The client signs in and chooses a new password of at least eight characters. Under Studio-created, pending passwords can be replaced or revoked until activation. The directory shows contact details and setup status. It never displays saved passwords.

Schedule includes call and text links, booking notes and deposit status. For a new manual or guest visit with a matching member number, open the appointment and confirm the account link once you have verified the client. Only linked appointments are visible on that account. Removing a pending or confirmed visit cancels it, frees the time and retains the payment record in Clients. Restoring the record leaves it canceled until you reopen it. Removing a name from the schedule’s client list only hides the name. Restore it under Clients or book another visit.

## Client calendar

Availability at /#availability is public. Pick a service or leave All services selected to see every start time that can fit at least one service. A time selection carries through the policy review and is checked again with the complete service duration. Only submitting a valid request reserves the time.

My appointments at /#appointments requires a client account and shows the next active visit first, followed by later visits and history. Clients can text Aniyah about the deposit or request a change. Aniyah confirms any change on the schedule. Admin alerts for new client requests include the booking name, date, time and service.

## Login help

On Sign in, clients can choose Forgot password? and reset their password with the recovery key they saved. A successful reset signs them in and gives them a replacement key to keep. If the key is missing or the reset fails, Need extra help? Text Aniyah opens a message draft without including any credentials.

If someone has lost both their password and their recovery key, verify their identity first. In Clients, open the account and choose Create temporary password. Enter a fresh Google Authenticator code, then copy the sign-in instructions and share them privately with the number on file. A temporary password for an existing client expires after 15 minutes. For either kind of temporary password, the client’s profile offers View temporary password in the issuing tab for up to 15 minutes. Reloading, signing out or closing the tab clears the local copy. The studio checks the current account status before displaying it again. You can cancel it or replace it from the same profile. No messages are sent automatically.

The client uses the temporary password on the usual sign-in form, then chooses a new password before accessing their account. Completing the reset creates a new recovery key, ends other sessions and clears old device registrations. Signing in with the usual password or using the original recovery key cancels any pending temporary password. Existing clients’ personal passwords cannot be displayed.

## Notifications

Admin devices receive a reminder at the appointment’s Eastern start time the previous day and another one hour before the visit. Tapping an alert opens the visit after sign-in. Pending requests include a deposit reminder. Confirmed, guest and manually entered appointments are covered. Canceled, archived and completed visits are skipped. New bookings and moves qualify for reminder times that have not already passed.

The production schedule `plan-admin-alerts` checks the next two hours every 30 minutes. New bookings, reschedules and device registrations also queue nearby reminders. Only timestamps go to the private `nailed-admin-alerts` topic. The consumer rechecks the schedule and admin subscriptions before sending, and records a separate claim per visit, alert and device. Overlapping runs reuse the same timer. Delayed alerts expire after 45 minutes and display the remaining time. Check Vercel Schedules and the booking-alerts function logs if reminders stop.

The separate daily client job runs at 15:00 UTC. It uses Eastern dates and sends reminders for tomorrow’s confirmed appointments linked to an account. Sunday fill-in reminders are enabled by default for subscribed members. Members can turn them off in Manage notifications. Rescheduling or canceling a visit also sends a push, separately from promotions. Removing an upcoming active visit cancels it. Stars, rewards, deposit checks and edits to notes or prices generate no client alerts.

The client’s Allow notifications for promotions and updates button enables promotions and messages from Aniyah, appointment reminders and weekly fill-in reminders together after successful device registration. No second setup screen is required. Manage notifications shows whether promotions are on and lets clients change their settings. Promotions and messages start checked for subscribed clients, including older registrations without a saved preference. A saved opt-out remains in effect until the client enables that category or chooses the combined Allow action again. All push notifications use the title “Nailed !”. In Admin → Notifications, choose PRESENTS, GLOW, FILL or Custom, edit the message, check the preview and confirm to send. The presets are text offers. Aniyah checks replies and applies the discount manually. Switching presets keeps edits until leaving or refreshing the page.

In Clients, a green check marks a current push registration on at least one active session. It also appears on appointments linked to that account. Select Notifications on for the full list or Promotions for the custom message audience. A client’s profile shows device count and alert categories. Counts show devices accepted by the push service. They do not confirm that someone read the notification. Signing out removes alerts for that session.

## Private links and booking emails

Open [appointment email settings](https://nailedbyniyahh-admin.vercel.app/admin#email) and sign in as the owner. Choose **Connect Gmail**. Paste the generated script into a private standalone Apps Script project in the sending Google account. Use a new Web app deployment, execute as the owner, and allow access to Anyone so the server can contact it. The script verifies a signed, time-limited message before sending. Keep the generated script private. It carries a unique key and must never be committed to Git or sent in chat. Paste the deployment URL ending in /exec in Settings and click **Email my code**. Check the displayed Gmail address and enter the code from that inbox to enable delivery. To change senders, disconnect in Settings, archive the old deployment in Google and start again.

If setup is interrupted, choose **Continue Gmail setup**. **Copy current script** keeps the existing sender key. If Google asks visitors to sign in, check that the Web app runs as **Me** and is accessible to **Anyone**. If you edit the script, save and use **Deploy → Manage deployments → Edit → New version → Deploy**. Copy the web app URL again. New codes invalidate prior codes and expire in ten minutes. **Replace key and script** intentionally breaks the old pairing.

Online booking requires an email only after verification. Both the client and the verified inbox receive separate messages for a request, confirmation and subsequent schedule changes. The studio copy links to the authenticated schedule. The client gets an individual link to the public site and can text the studio for the address. Private booking links confer access to that appointment, so never forward them. Opening an email link does not make a change. The client has to confirm the action, and the server rechecks the current appointment, version, notice period and availability. The first cancellation policy sets the notice period when written as a number of hours. Otherwise it defaults to 48 hours. Editing a client's phone number in Admin revokes the previous link and clears the previous email.

Email jobs are saved with the booking. A mail failure leaves the booking intact. Check the waiting count and retry in Settings. The existing half-hour studio task also retries recent failures. Each newer booking event replaces any earlier unsent status for that booking. Unsent jobs expire after 24 hours. Each recipient counts separately toward the sending account's daily quota. After connecting, use inboxes you control for a trial booking before relying on delivery.
