# GABZ portal — owner operations

The public homepage is hosted from `GAborone life/index.html`. The existing Gaborone Life Supabase project is used; no payment provider or automatic airtime transfer is configured.

## Daily P10 airtime prize draw

Each approved funded day has 1 prize of P10 airtime, no purchase or entry fee. The website accepts an eight-digit number with a fixed Botswana +267 prefix and explicit eligibility/consent. Visitors cannot read entry phone numbers, even if signed in. One entry per number per draw. A local number and self-attestation are not proof of residency or ownership. The owner must verify both before sending airtime. No SMS verification is configured.

The draw is initially disabled in `public.gabz_daily_draw_settings`. Obtain any required Botswana Gambling Authority promotional-competition authorization and publish the official draw rules before enabling. The approved rules must describe entry eligibility, prize, selection, timing, privacy, verification, disqualification and how the winner is contacted. Do not enter a fictitious approval reference or link. Confirm whether regulatory or other fees apply.

1. Open the project's Supabase Table Editor, table `gabz_daily_draw_settings`. Edit row 1.
2. Set `starts_on` and `ends_on` to the actual authorized and funded first and last Botswana calendar dates, `approval_reference` to the actual approval/clearance reference, `terms_url` to the published HTTPS draw rules, and `enabled` to true. The site does not create campaigns outside this funded date range.
3. To start today's draw after configuration, run `select gabz_internal.daily_airtime_cycle();` in SQL Editor. Otherwise the schedule runs at 22:00 UTC (00:00 Botswana). One daily campaign opens, and completed funded campaigns with pending entries select a winner at random. A repeat selection returns the same winner. No automatic payments are sent.
4. Open table/view `gabz_daily_winners` or run `select * from public.gabz_daily_winners where status = 'selected';` in SQL Editor to see the private selected number, prize and date. Verify that the selected recipient meets the draw rules, then send P10 airtime using your own airtime provider.
5. After successful manual top-up, find the exact entry in `gabz_draw_entries` (by its entry_id) and change status from selected to paid. Do not mark paid until airtime is actually sent. Do not publish the number.
6. If the selected entry fails the published rules or number ownership verification, mark it disqualified before selecting again. Use `select gabz_internal.daily_airtime_cycle();` to select a replacement for closed campaigns. Retain an audit record and never disqualify a valid winner simply to redraw. The unique winner constraint prevents multiple selected/paid recipients per campaign.
7. Pause future draws by setting settings.enabled=false. This prevents new campaigns, but an already-open funded draw is still honored. The owner can review entries and the Cron job in the Supabase Dashboard; if the free project pauses or misses a scheduled run, restart the cycle manually.

P10/day has a maximum prize cost of P300 for 30 daily awards, or P310 for 31, excluding any applicable charges. The app does not debit, top up, or charge anyone. Existing Supabase Free quotas still apply.

## Business advertisements and fundraisers

Signed-in visitors submit their details into `gabz_requests`. They can see only their own requests. Use the private Supabase Table Editor to review pending entries; verify Botswana residency or establishment, business identity, fundraising purpose, and any website/donation link.

To publish a vetted submission, create a row in `gabz_publications` with corresponding kind, title, town, public description, HTTPS website, goal_bwp for fundraisers only, and published=true. Do not put a requester's private number in published details. Update the private request status to approved only after review. Set published=false to unpublish. Fundraisers must have a verified official HTTPS donation page; GABZ does not accept payments or hold funds.

## Security

The browser uses the existing publishable key. RLS and least-privilege grants protect requests and draw entries; public readers see only published cards and current active campaigns. Only database administrators can select the winner and read entries. Do not expose service-role credentials. No prize funds are stored or automatic funds moved. Before taking live entries, confirm applicable privacy and promotional competition requirements; keep entries only as long as required for verification, payouts and lawful audit obligations. Monitor abuse; mobile ownership is verified manually, not by SMS.
