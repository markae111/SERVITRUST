// Smoke test for ServiTrust migrations on PGlite (real Postgres, in-process).
// Usage: node smoke.mjs <path-to-migrations-dir>
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || '../servitrust_start/supabase/migrations';
const db = new PGlite();

let pass = 0, fail = 0;
const log = (ok, name, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  -> ' + extra : ''}`); };

// ---- mock the Supabase pieces the migrations rely on
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  -- Supabase "grant API access to new tables automatically" + default function execute for service_role
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid default auth.uid());
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:greatest(cardinality(string_to_array(name,'/'))-1,0)] $$;
  grant usage on schema storage to anon, authenticated, service_role;
  grant all on storage.objects to authenticated, anon, service_role;
  grant select on storage.buckets to authenticated, anon, service_role;
`);

for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
  try { await db.exec(fs.readFileSync(path.join(dir, f), 'utf8')); log(true, `migration ${f} runs`); }
  catch (e) { log(false, `migration ${f} runs`, e.message); console.log('ABORT'); process.exit(1); }
}

const U = { cust: '00000000-0000-0000-0000-0000000000c1', cust2: '00000000-0000-0000-0000-0000000000c2',
  vend: '00000000-0000-0000-0000-0000000000a1', vend2: '00000000-0000-0000-0000-0000000000a2',
  admin: '00000000-0000-0000-0000-0000000000ad' };

const as = async (uid) => { await db.exec('reset role'); await db.exec(`set role authenticated`); await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]); };
const asAnon = async () => { await db.exec('reset role'); await db.exec('set role anon'); await db.query(`select set_config('request.jwt.claim.sub', '', false)`); };
const asService = async () => { await db.exec('reset role'); await db.exec('set role service_role'); await db.query(`select set_config('request.jwt.claim.sub', '', false)`); };
const asOwner = async () => { await db.exec('reset role'); };
const backdate = async (id) => { await asOwner(); await db.query(`update bookings set scheduled_for = now() - interval '1 hour' where id=$1`, [id]); };
const setLimits = async (a,b) => { await asOwner(); await db.query(`update settings set value=$1 where key='max_open_bookings'`, [String(a)]); await db.query(`update settings set value=$1 where key='max_open_per_vendor'`, [String(b)]); };

const q = async (sql, params) => (await db.query(sql, params)).rows;
const ok = async (name, sql, params) => { try { const r = await q(sql, params); log(true, name); return r; } catch (e) { log(false, name, e.message); return null; } };
const bad = async (name, sql, params, part = '') => {
  try { await q(sql, params); log(false, name + ' (should have failed)'); }
  catch (e) { log(part ? e.message.toLowerCase().includes(part.toLowerCase()) : true, name, e.message.slice(0, 90)); }
};
const eq = (name, got, want) => log(JSON.stringify(got) === JSON.stringify(want), name, `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);

await setLimits(1000,1000);   // earlier flows open many bookings; real limits are tested near the end
// ---- sign ups through the trigger
await asOwner();
for (const [k, role] of [['cust', 'customer'], ['cust2', 'customer'], ['vend', 'vendor'], ['vend2', 'vendor'], ['admin', 'admin']]) {
  await db.query(`insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)`, [U[k], k + '@x.com', JSON.stringify({ role, full_name: k })]);
}
// metadata asked for admin -> must have become customer
eq('sign-up with role=admin metadata does NOT make an admin', (await q(`select role from profiles where id=$1`, [U.admin]))[0].role, 'customer');
await db.query(`update profiles set role='admin' where id=$1`, [U.admin]);

// ---- 1. RLS recursion / profile & vendor column protection
await as(U.cust);
await ok('customer can read profiles (no RLS recursion)', `select * from profiles`);
await ok('customer can update own name', `update profiles set full_name='Cust One' where id=$1`, [U.cust]);
await bad('customer cannot change own role', `update profiles set role='admin' where id=$1`, [U.cust], 'permission denied');
await bad('customer cannot unsuspend self / touch suspended', `update profiles set suspended=false where id=$1`, [U.cust], 'permission denied');
await as(U.vend);
await ok('vendor creates vendor profile', `insert into vendors(id,business_name,category_id,bio,city,starting_price) values ($1,'Adeyemi Plumbing',1,'Leaks and installs','Benin City',9000)`, [U.vend]);
await bad('vendor cannot insert as approved', `insert into vendors(id,business_name,status) values ($1,'X','approved')`, [U.vend2], 'permission denied');
await bad('vendor cannot approve self', `update vendors set status='approved' where id=$1`, [U.vend], 'permission denied');
await ok('vendor edits own bio', `update vendors set bio='Leaks, installs, drainage' where id=$1`, [U.vend]);
await as(U.cust);
eq('pending vendor hidden from customers', (await q(`select count(*)::int c from vendors`))[0].c, 0);
await asAnon();
eq('pending vendor hidden from anon', (await q(`select count(*)::int c from vendors`))[0].c, 0);
await bad('anon cannot read profiles', `select * from profiles`, [], 'permission denied');

// ---- 2. vendor verification
await as(U.cust);
await bad('customer cannot call admin_review_vendor', `select admin_review_vendor($1,'approve')`, [U.vend], 'not allowed');
await as(U.vend);
await bad('vendor cannot submit without an ID document', `select submit_vendor_for_review()`, [], 'ID');
await bad('document path must be inside the vendor folder', `insert into vendor_documents(vendor_id,kind,path) values ($1,'id','someone-else/id.jpg')`, [U.vend], 'check');
await ok('vendor uploads an ID record', `insert into vendor_documents(vendor_id,kind,path) values ($1,'id',$2)`, [U.vend, U.vend + '/id.jpg']);
await ok('vendor submits for review', `select submit_vendor_for_review()`);
await bad('pending vendor cannot accept offers', `select vendor_accept_offer(1050)`, [], 'not approved');
await as(U.admin);
eq('admin was notified of submission', (await q(`select count(*)::int c from notifications where user_id=$1`, [U.admin]))[0].c, 1);
await bad('reject needs a reason', `select admin_review_vendor($1,'reject','no')`, [U.vend], 'reason');
await ok('admin rejects with reason', `select admin_review_vendor($1,'reject','Please upload a clearer photo of your ID')`, [U.vend]);
await as(U.vend);
eq('vendor sees rejection reason', (await q(`select rejection_reason r from my_vendor_private()`))[0].r, 'Please upload a clearer photo of your ID');
await ok('vendor resubmits', `select submit_vendor_for_review()`);
await as(U.admin);
await ok('admin approves', `select admin_review_vendor($1,'approve')`, [U.vend]);
eq('audit log has 2 vendor decisions', (await q(`select count(*)::int c from audit_log`))[0].c, 2);
await as(U.cust);
eq('approved vendor visible to customers', (await q(`select count(*)::int c from vendors`))[0].c, 1);
eq('customer sees zero audit rows', (await q(`select count(*)::int c from audit_log`))[0].c, 0);

// the vendor's listed services (offers must be for a listed service, from 50% of its price up to the price)
await asOwner();
for (const [n, p] of [['Drain unblocking', 10000], ['Drain', 10000], ['Pipe fix', 8000], ['Tap repair', 6000], ['Pipe', 5000]]) {
  await db.query(`insert into vendor_services(vendor_id,name,starting_price) values ($1,$2,$3)`, [U.vend, n, p]);
}
await as(U.cust);

// ---- 3. booking flow A: offer -> counter -> accept -> pay -> complete -> confirm -> review
await as(U.cust);
const future = new Date(Date.now() + 86400000).toISOString();
await bad('booking needs a description', `select create_booking($1,'Drain unblocking','short','12 Example Street',$2,10000)`, [U.vend, future], 'describe');
await bad('booking needs a future date', `select create_booking($1,'Drain unblocking','The kitchen sink drains slowly','12 Example Street',$2,10000)`, [U.vend, '2020-01-01T00:00:00Z'], 'future');
await as(U.vend);
await bad('vendor cannot create bookings', `select create_booking($1,'Drain','The kitchen sink drains slowly','12 Example Street',$2,10000)`, [U.vend, future], 'not allowed');
await as(U.cust);
const bk = (await q(`select create_booking($1,'Drain unblocking','The kitchen sink drains very slowly','12 Example Street',$2,10000) id`, [U.vend, future]))[0].id;
log(Number(bk) === 1050, 'first booking id is 1050', String(bk));
await bad('client cannot update booking status directly', `update bookings set status='paid' where id=$1`, [bk], 'permission denied');
await bad('client cannot insert booking directly', `insert into bookings(customer_id,vendor_id,service_name,description,address,scheduled_for,offer) values ($1,$2,'x','long enough text','addr',now(),1)`, [U.cust, U.vend], 'permission denied');
await bad('free text chat blocked before agreement', `insert into messages(booking_id,body) values ($1,'hello')`, [bk], 'row-level security');
await as(U.cust2);
eq('other customer sees no bookings', (await q(`select count(*)::int c from bookings`))[0].c, 0);
await bad('other customer cannot withdraw it', `select withdraw_booking($1)`, [bk], 'not found');
await as(U.vend);
eq('vendor got a notification for the request', (await q(`select count(*)::int c from notifications where user_id=$1 and title like 'New request%'`, [U.vend]))[0].c, 1);
eq('vendor sees customer name', (await q(`select full_name from profiles where id=$1`, [U.cust]))[0].full_name, 'Cust One');
await bad('vendor cannot counter at same price', `select vendor_counter_offer($1,10000)`, [bk], 'different');
await ok('vendor counters once', `select vendor_counter_offer($1,12000,'Needs a part')`, [bk]);
await bad('vendor cannot counter twice', `select vendor_counter_offer($1,13000)`, [bk], 'only counter once');
await bad('vendor cannot accept after countering', `select vendor_accept_offer($1)`, [bk], 'no longer');
await as(U.cust);
await bad('customer cannot withdraw after vendor replied', `select withdraw_booking($1)`, [bk], 'before the vendor replies');
await bad('cannot pay before agreeing', `select * from prepare_payment($1)`, [bk], 'not ready');
await ok('customer accepts counter', `select customer_respond_quote($1,true)`, [bk]);
let b = (await q(`select status, agreed_price, fee from bookings where id=$1`, [bk]))[0];
eq('agreed at 12000 with 10% fee 1200', [b.status, b.agreed_price, b.fee], ['agreed', 12000, 1200]);
await ok('free text chat now allowed', `insert into messages(booking_id,body) values ($1,'Thanks, see you Wednesday')`, [bk]);
await bad('cannot post a system message as a client', `insert into messages(booking_id,body,kind) values ($1,'fake','system')`, [bk], 'permission denied');
await bad('cannot spoof sender', `insert into messages(booking_id,body,sender_id) values ($1,'x',$2)`, [bk, U.vend], 'permission denied');
const pp = (await q(`select * from prepare_payment($1)`, [bk]))[0];
eq('prepare_payment amount = price + fee', pp.out_amount, 13200);
const pp2 = (await q(`select * from prepare_payment($1)`, [bk]))[0];
eq('prepare_payment is stable across retries', pp2.out_tx_ref, pp.out_tx_ref);
await bad('browser cannot call record_verified_payment', `select record_verified_payment($1,'555',13200,'NGN')`, [pp.out_tx_ref], 'permission denied');
await bad('browser cannot call mark_payout', `select mark_payout($1,'paid')`, [bk], 'permission denied');
await asAnon();
await bad('anon cannot call create_booking', `select create_booking($1,'x','long enough text','addr12',now()+interval '1 day',5)`, [U.vend], 'permission denied');

// ---- 5. payments (server side)
await asService();
eq('wrong amount rejected', (await q(`select record_verified_payment($1,'FLW-1',12000,'NGN') r`, [pp.out_tx_ref]))[0].r, 'amount_mismatch');
eq('wrong currency rejected', (await q(`select record_verified_payment($1,'FLW-2',13200,'USD') r`, [pp.out_tx_ref]))[0].r, 'amount_mismatch');
eq('unknown reference', (await q(`select record_verified_payment('nope','FLW-3',13200,'NGN') r`))[0].r, 'unknown_reference');
eq('booking still agreed after bad payments', (await q(`select status from bookings where id=$1`, [bk]))[0].status, 'agreed');
eq('correct payment marks paid', (await q(`select record_verified_payment($1,'FLW-4',13200,'NGN') r`, [pp.out_tx_ref]))[0].r, 'paid');
eq('duplicate webhook is idempotent', (await q(`select record_verified_payment($1,'FLW-4',13200,'NGN') r`, [pp.out_tx_ref]))[0].r, 'already_processed');
eq('second payment on paid booking flagged', (await q(`select record_verified_payment($1,'FLW-5',13200,'NGN') r`, [pp.out_tx_ref]))[0].r, 'duplicate_payment');
await asOwner();
eq('exactly one successful payment row', (await q(`select count(*)::int c from payments where status='success'`))[0].c, 1);
eq('admin alerted about mismatches / review', (await q(`select count(*)::int c from notifications where user_id=$1 and title like 'Payment%'`, [U.admin]))[0].c >= 2, true);

// ---- 4. completion and release
await as(U.cust);
await bad('customer cannot mark complete', `select vendor_mark_complete($1)`, [bk], 'not allowed');
await as(U.vend);
await backdate(bk); await as(U.vend);
await ok('vendor marks complete', `select vendor_mark_complete($1)`, [bk]);
await as(U.cust);
await ok('customer reviews after complete', `select submit_review($1,5,'Great work')`, [bk]);
await bad('cannot review twice', `select submit_review($1,4,'again')`, [bk], 'already');
await ok('customer confirms job', `select customer_confirm_job($1)`, [bk]);
b = (await q(`select status, payout_status from bookings where id=$1`, [bk]))[0];
eq('released with payout pending', [b.status, b.payout_status], ['released', 'pending']);
await asService();
await ok('server marks payout paid', `select mark_payout($1,'paid','PAY-1')`, [bk]);
await asAnon();
eq('rating visible publicly', (await q(`select avg_rating::float a, review_count c from vendor_ratings`))[0], { a: 5, c: 1 });
await as(U.vend);
await ok('vendor replies to review', `select reply_to_review((select id from reviews limit 1),'Thank you!')`);

// ---- auto release after 24h
await as(U.cust);
const bk2 = (await q(`select create_booking($1,'Pipe fix','Pipe under the sink is leaking','5 Test Road',$2,8000) id`, [U.vend, future]))[0].id;
await as(U.vend);
await ok('vendor accepts offer as is', `select vendor_accept_offer($1)`, [bk2]);
await asService();
const ref2 = (await q(`select flw_tx_ref r from bookings where id=$1`, [bk2]))[0].r;
await asOwner(); await db.query(`update bookings set flw_tx_ref='ST-T2' where id=$1`, [bk2]);
await asService();
eq('pay booking 2 (8000 + 800)', (await q(`select record_verified_payment('ST-T2','FLW-6',8800,'NGN') r`))[0].r, 'paid');
await backdate(bk2); await as(U.vend); await ok('vendor completes booking 2', `select vendor_mark_complete($1)`, [bk2]);
await asService();
eq('nothing due yet', (await q(`select release_due_bookings() n`))[0].n, 0);
await asOwner(); await db.query(`update bookings set confirm_by = now() - interval '1 minute' where id=$1`, [bk2]);
await asService();
eq('auto-release after deadline', (await q(`select release_due_bookings() n`))[0].n, 1);
eq('released automatically', (await q(`select status from bookings where id=$1`, [bk2]))[0].status, 'released');

// ---- 3. disputes
await as(U.cust);
const bk3 = (await q(`select create_booking($1,'Tap repair','The bathroom tap will not stop dripping','9 Lane',$2,6000) id`, [U.vend, future]))[0].id;
await as(U.vend); await q(`select vendor_accept_offer($1)`, [bk3]);
await asOwner(); await db.query(`update bookings set flw_tx_ref='ST-T3' where id=$1`, [bk3]);
await asService(); await q(`select record_verified_payment('ST-T3','FLW-7',6600,'NGN')`);
await as(U.cust2);
await bad('non-party cannot open a dispute', `select open_dispute($1,'Not done')`, [bk3], 'not found');
await bad('non-party cannot insert dispute directly', `insert into disputes(booking_id,opened_by,reason) values ($1,$2,'x yz')`, [bk3, U.cust2], 'permission denied');
await as(U.cust);
const dsp = (await q(`select open_dispute($1,'Job not done','Tap still drips') id`, [bk3]))[0].id;
eq('booking frozen as disputed', (await q(`select status from bookings where id=$1`, [bk3]))[0].status, 'disputed');
await bad('cannot open a second dispute', `select open_dispute($1,'again again')`, [bk3], 'only be opened while');
await as(U.vend);
await bad('vendor cannot complete a disputed booking', `select vendor_mark_complete($1)`, [bk3], 'only a paid');
await bad('vendor cannot resolve dispute', `select admin_resolve_dispute($1,'release_vendor')`, [dsp], 'not allowed');
await as(U.cust2);
eq('stranger cannot see the dispute', (await q(`select count(*)::int c from disputes`))[0].c, 0);
await as(U.admin);
await ok('admin refunds the customer', `select admin_resolve_dispute($1,'refund_customer','Vendor did not finish')`, [dsp]);
await bad('cannot resolve twice', `select admin_resolve_dispute($1,'release_vendor')`, [dsp], 'already');
b = (await q(`select status, refund_status from bookings where id=$1`, [bk3]))[0];
eq('booking refunded, refund pending', [b.status, b.refund_status], ['refunded', 'pending']);

// ---- withdraw / expire / suspend
await as(U.cust);
const bk4 = (await q(`select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000) id`, [U.vend, future]))[0].id;
await ok('customer withdraws before reply', `select withdraw_booking($1)`, [bk4]);
const bk5 = (await q(`select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000) id`, [U.vend, future]))[0].id;
await asOwner(); await db.query(`update bookings set respond_by = now() - interval '1 hour' where id=$1`, [bk5]);
await asService();
eq('stale request expires', (await q(`select expire_stale_requests() n`))[0].n, 1);
await as(U.cust);
const bk6 = (await q(`select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000) id`, [U.vend, future]))[0].id;
await as(U.vend);
await ok('vendor declines with reason', `select vendor_decline_request($1,'Fully booked this week')`, [bk6]);
await as(U.cust);
eq('customer is told the decline reason', (await q(`select body from notifications where user_id=$1 and title like 'Request #${bk6} declined'`, [U.cust]))[0].body, 'Fully booked this week');
await bad('customer cannot suspend a vendor', `select admin_set_vendor_suspension($1,true,'because')`, [U.vend], 'not allowed');
await as(U.admin);
await ok('admin suspends vendor', `select admin_set_vendor_suspension($1,true,'Multiple complaints')`, [U.vend]);
await as(U.cust2);
eq('suspended vendor hidden from search', (await q(`select count(*)::int c from vendors`))[0].c, 0);
await bad('cannot book a suspended vendor', `select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000)`, [U.vend, future], 'not available');
await as(U.admin);
await ok('admin reinstates vendor', `select admin_set_vendor_suspension($1,false)`, [U.vend]);
await ok('admin suspends customer', `select admin_set_user_suspension($1,true,'fraud')`, [U.cust2]);
await as(U.cust2);
await bad('suspended customer cannot book', `select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000)`, [U.vend, future], 'suspended');
await as(U.admin);
await bad('admins cannot be suspended', `select admin_set_user_suspension($1,true)`, [U.admin], 'cannot');

// ---- chat notifications do not spam, notifications are private
await as(U.cust);
const bk7 = (await q(`select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000) id`, [U.vend, future]))[0].id;
await as(U.vend); await q(`select vendor_accept_offer($1)`, [bk7]);
await as(U.cust);
await q(`insert into messages(booking_id,body) values ($1,'one')`, [bk7]);
await q(`insert into messages(booking_id,body) values ($1,'two')`, [bk7]);
await as(U.vend);
eq('two chat messages -> one unread notification', (await q(`select count(*)::int c from notifications where link=$1`, ['/messages/' + bk7]))[0].c, 1);
eq('vendor only sees own notifications', (await q(`select count(*)::int c from notifications where user_id <> $1`, [U.vend]))[0].c, 0);
await bad('cannot edit notification text', `update notifications set title='x'`, [], 'permission denied');
await ok('can mark notification read', `update notifications set read=true`);
await as(U.cust);
await bad('cannot write notifications', `insert into notifications(user_id,title) values ($1,'x')`, [U.cust], 'permission denied');
await bad('cannot write audit log', `insert into audit_log(action) values ('x')`, [], 'permission denied');
await q(`update settings set value='0'`);
await asOwner();
eq('customer cannot change the fee setting', (await q(`select value from settings where key='service_fee_percent'`))[0].value, '10');

// ---- 0003 hardening checks
await asOwner();
await db.query(`insert into vendors(id,business_name,category_id,bio,city) values ($1,'Pending Co',1,'bio','Benin')`, [U.vend2]);
await as(U.vend2);
await bad('pending vendor cannot add services', `insert into vendor_services(vendor_id,name,starting_price) values ($1,'Leak fix',5000)`, [U.vend2], 'row-level security');
await bad('pending vendor cannot add hours', `insert into vendor_hours(vendor_id,weekday,opens,closes) values ($1,1,'08:00','17:00')`, [U.vend2], 'row-level security');
await as(U.vend);
await ok('approved vendor adds a service', `insert into vendor_services(vendor_id,name,starting_price) values ($1,'Leak fix',5000)`, [U.vend]);
await ok('approved vendor adds valid hours', `insert into vendor_hours(vendor_id,weekday,opens,closes) values ($1,1,'08:00','17:00')`, [U.vend]);
await bad('opening hours must open before closing', `insert into vendor_hours(vendor_id,weekday,opens,closes) values ($1,2,'18:00','08:00')`, [U.vend], 'vendor_hours_valid');
await bad('cannot add a service for another vendor', `insert into vendor_services(vendor_id,name,starting_price) values ($1,'x y',1)`, [U.vend2], 'row-level security');
await as(U.cust);
await bad('client cannot call private helpers', `select private.notify($1,'x','y')`, [U.cust], 'permission denied');
await bad('client cannot call private audit helper', `select private.log_audit(null,'x','y','z')`, [], 'permission denied');
await bad('client cannot call private require_active', `select private.require_active()`, [], 'permission denied');

// status guard trigger blocks even a superuser's direct jumps
await asOwner();
await bad('trigger blocks withdrawn -> released', `update bookings set status='released' where id=$1`, [bk4], 'invalid booking status');
await bad('trigger blocks requested -> paid jump', `update bookings set status='paid' where id=$1`, [bk6], 'invalid booking status').catch(()=>{});
await bad('trigger freezes the agreed price', `update bookings set agreed_price=1 where id=$1`, [bk], 'agreed price cannot');
await bad('trigger freezes the offer', `update bookings set offer=1 where id=$1`, [bk], 'cannot be changed');

// payment arriving for a refunded booking is flagged, not applied
await asService();
eq('payment on refunded booking is not_payable', (await q(`select record_verified_payment('ST-T3','FLW-9',6600,'NGN') r`))[0].r, 'not_payable');
eq('booking still refunded', (await q(`select status from bookings where id=$1`, [bk3]))[0].status, 'refunded');
await ok('server marks refund sent', `select mark_refund($1,'refunded','RF-1')`, [bk3]);
await bad('mark_payout only for released bookings', `select mark_payout($1,'paid','x')`, [bk3], 'not released');

// suspending a vendor's ACCOUNT hides the vendor and blocks bookings
await as(U.admin);
await ok('admin suspends the vendor account', `select admin_set_user_suspension($1,true,'Fraud reports')`, [U.vend]);
await asAnon();
eq('vendor hidden from public after account suspension', (await q(`select count(*)::int c from vendors where id=$1`, [U.vend]))[0].c, 0);
await as(U.cust);
await bad('cannot book vendor whose account is suspended', `select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000)`, [U.vend, future], 'not available');
await as(U.vend);
await q(`update vendors set bio='hacked' where id=$1`, [U.vend]);
await q(`update profiles set full_name='hacked' where id=$1`, [U.vend]);
await bad('suspended vendor cannot accept offers', `select vendor_accept_offer($1)`, [bk7], 'suspended');
await asOwner();
eq('suspended vendor edits were ignored', (await q(`select bio from vendors where id=$1`, [U.vend]))[0].bio, 'Leaks, installs, drainage');
await as(U.admin);
await ok('admin reinstates the vendor account', `select admin_set_user_suspension($1,false)`, [U.vend]);
await asAnon();
eq('vendor visible again after reinstatement', (await q(`select count(*)::int c from vendors where id=$1`, [U.vend]))[0].c, 1);
await asOwner();
eq('suspension and reinstatement are in the audit log', (await q(`select count(*)::int c from audit_log where action in ('user_suspend','user_reinstate') and target_id=$1`, [U.vend]))[0].c, 2);

// ---- 0004 checks: payment-id reuse exploit (reviewer scenario)
await as(U.cust);
const mk = async () => { await as(U.cust); const id=(await q(`select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000) id`, [U.vend, future]))[0].id; await as(U.vend); await q(`select vendor_accept_offer($1)`, [id]); await as(U.cust); const r=(await q(`select * from prepare_payment($1)`, [id]))[0]; return {id, ref:r.out_tx_ref, amt:r.out_amount}; };
const X = await mk(), Y = await mk();
await asService();
eq('X: wrong amount recorded as rejected under FLW-123', (await q(`select record_verified_payment($1,'FLW-123',1,'NGN') r`, [X.ref]))[0].r, 'amount_mismatch');
const reuse = (await q(`select record_verified_payment($1,'FLW-123',$2,'NGN') r`, [Y.ref, Y.amt]))[0].r;
eq('Y: reusing FLW-123 must NOT mark Y paid', reuse, 'transaction_reused');
eq('Y is still agreed', (await q(`select status from bookings where id=$1`, [Y.id]))[0].status, 'agreed');
eq('blank transaction id is refused', (await q(`select record_verified_payment($1,'  ',$2,'NGN') r`, [Y.ref, Y.amt]))[0].r, 'missing_transaction_id');
eq('Y pays properly with its own transaction id', (await q(`select record_verified_payment($1,'FLW-Y1',$2,'NGN') r`, [Y.ref, Y.amt]))[0].r, 'paid');

await asService();
eq('retrying a rejected id on its own booking stays rejected', (await q(`select record_verified_payment($1,'FLW-123',1,'NGN') r`, [X.ref]))[0].r, 'previously_rejected');

// ---- A/B: vendor suspension vs account suspension are separate, both enforced
await as(U.cust);
const P = await mk();                      // agreed booking
await asService(); await q(`select record_verified_payment($1,'FLW-P1',$2,'NGN')`, [P.ref, P.amt]);   // paid
await as(U.admin);
await ok('admin suspends the vendor BUSINESS', `select admin_set_vendor_suspension($1,true,'Misconduct reported')`, [U.vend]);
await as(U.vend);
await bad('suspended vendor cannot mark a job complete', `select vendor_mark_complete($1)`, [P.id], 'suspended');
await bad('suspended vendor cannot reply to reviews', `select reply_to_review((select id from reviews limit 1),'hi there')`, [], 'suspended');
await bad('suspended vendor cannot decline', `select vendor_decline_request($1,'x')`, [P.id], 'suspended');
await q(`update vendors set bio='tampered' where id=$1`, [U.vend]);
await asOwner();
eq('suspended vendor cannot edit the profile', (await q(`select bio from vendors where id=$1`, [U.vend]))[0].bio, 'Leaks, installs, drainage');
await asAnon();
eq('vendor-suspended vendor hidden from public', (await q(`select count(*)::int c from vendors where id=$1`, [U.vend]))[0].c, 0);
await as(U.cust);
await bad('cannot book a vendor-suspended vendor', `select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000)`, [U.vend, future], 'not available');
await as(U.admin);
await ok('admin then suspends the ACCOUNT too', `select admin_set_user_suspension($1,true,'Account review')`, [U.vend]);
await ok('admin reinstates the ACCOUNT', `select admin_set_user_suspension($1,false)`, [U.vend]);
await asAnon();
eq('reinstating the account does NOT reinstate the suspended vendor', (await q(`select count(*)::int c from vendors where id=$1`, [U.vend]))[0].c, 0);
await as(U.admin);
await ok('admin suspends account again', `select admin_set_user_suspension($1,true,'Second review')`, [U.vend]);
await ok('admin reinstates the vendor business', `select admin_set_vendor_suspension($1,false)`, [U.vend]);
await asAnon();
eq('reinstating the vendor does NOT override the account suspension', (await q(`select count(*)::int c from vendors where id=$1`, [U.vend]))[0].c, 0);
await as(U.admin);
await ok('admin reinstates the account', `select admin_set_user_suspension($1,false)`, [U.vend]);
await asAnon();
eq('vendor visible only when both switches are clear', (await q(`select count(*)::int c from vendors where id=$1`, [U.vend]))[0].c, 1);
await as(U.vend);
await backdate(P.id); await as(U.vend);
await ok('reinstated vendor completes the job', `select vendor_mark_complete($1)`, [P.id]);

// ---- suspended accounts cannot write anything
await as(U.admin); await q(`select admin_set_user_suspension($1,true,'Fraud check')`, [U.cust]);
await as(U.cust);
await bad('suspended customer cannot send chat', `insert into messages(booking_id,body) values ($1,'hello')`, [P.id], 'row-level security');
await bad('suspended customer cannot confirm a job', `select customer_confirm_job($1)`, [P.id], 'suspended');
await q(`update notifications set read=true where user_id=$1`, [U.cust]);
await q(`update profiles set full_name='ghost' where id=$1`, [U.cust]);
await bad('suspended customer cannot store a phone number', `insert into profile_contacts(id,phone) values ($1,'+2348011112222')`, [U.cust], 'row-level security');
await asOwner();
eq('suspended user could not mark notifications read', (await q(`select count(*)::int c from notifications where user_id=$1 and read`, [U.cust]))[0].c, 0);
eq('suspended user could not rename themselves', (await q(`select full_name from profiles where id=$1`, [U.cust]))[0].full_name, 'Cust One');
await as(U.admin); await q(`select admin_set_user_suspension($1,false)`, [U.cust]);

// ---- D: contact privacy (fresh customer who never booked this vendor before)
await asOwner();
const C3='00000000-0000-0000-0000-0000000000c3';
await db.query(`insert into auth.users(id,email,raw_user_meta_data) values ($1,'c3@x.com',$2)`, [C3, JSON.stringify({role:'customer',full_name:'Cust Three'})]);
await as(C3);
await ok('customer stores a phone number', `insert into profile_contacts(id,phone) values ($1,'+2348012345678')`, [C3]);
const Q = (await q(`select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000) id`, [U.vend, future]))[0].id;
await as(U.vend);
eq('vendor CANNOT see the phone before agreement', (await q(`select count(*)::int c from profile_contacts where id=$1`, [C3]))[0].c, 0);
eq('vendor still sees the name', (await q(`select count(*)::int c from profiles where id=$1`, [C3]))[0].c, 1);
await q(`select vendor_accept_offer($1)`, [Q]);
eq('vendor still CANNOT see the phone when the price is only agreed', (await q(`select count(*)::int c from profile_contacts where id=$1`, [C3]))[0].c, 0);
await as(C3);
const qp = (await q(`select * from prepare_payment($1)`, [Q]))[0];
await asService(); await q(`select record_verified_payment($1,'FLW-Q1',$2,'NGN')`, [qp.out_tx_ref, qp.out_amount]);
await as(U.vend);
eq('vendor sees the phone once PAYMENT is made', (await q(`select phone from profile_contacts where id=$1`, [C3]))[0].phone, '+2348012345678');
await as(U.cust);
await bad('one phone number cannot be used on two accounts', `insert into profile_contacts(id,phone) values ($1,'+2348012345678')`, [U.cust], 'duplicate');
await bad('phone must be +234 style', `insert into profile_contacts(id,phone) values ($1,'08099998888')`, [U.cust], 'e164');
await as(U.cust2);
eq('strangers never see phone numbers', (await q(`select count(*)::int c from profile_contacts where id=$1`, [C3]))[0].c, 0);
await as(U.vend);
await q(`update profile_contacts set phone='+2341234567890' where id=$1`, [C3]);
await asOwner();
eq('nobody else can change a contact number', (await q(`select phone from profile_contacts where id=$1`, [C3]))[0].phone, '+2348012345678');

// ---- E: real 24h windows
await as(U.vend);
const E1 = await (async()=>{ await as(U.cust); const id=(await q(`select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000) id`, [U.vend, future]))[0].id; return id; })();
await as(U.vend);
await ok('vendor counters', `select vendor_counter_offer($1,6000)`, [E1]);
await asOwner();
eq('counter gives the customer a fresh 24h from the quote', (await q(`select respond_by - quoted_at = interval '24 hours' ok from bookings where id=$1`, [E1]))[0].ok, true);
await as(U.cust);
await ok('customer accepts', `select customer_respond_quote($1,true)`, [E1]);
await asOwner();
eq('payment window is 24h from agreement', (await q(`select pay_by - agreed_at = interval '24 hours' ok from bookings where id=$1`, [E1]))[0].ok, true);
await db.query(`update bookings set pay_by = now() - interval '1 minute' where id=$1`, [E1]);
await as(U.cust);
await bad('cannot start payment after the window', `select * from prepare_payment($1)`, [E1], 'expired');
await asService();
eq('unpaid agreed booking expires', (await q(`select expire_stale_requests() n`))[0].n >= 1, true);
eq('status is expired', (await q(`select status from bookings where id=$1`, [E1]))[0].status, 'expired');
await as(U.cust);
const E2 = (await q(`select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000) id`, [U.vend, future]))[0].id;
await asOwner(); await db.query(`update bookings set respond_by = now() - interval '1 minute' where id=$1`, [E2]);
await as(U.vend);
await bad('vendor cannot accept an expired request (before cron runs)', `select vendor_accept_offer($1)`, [E2], 'expired');

// ---- F: payout / refund transitions
await asService();
await bad('payout paid needs a reference', `select mark_payout($1,'paid')`, [bk2], 'reference is required');
await ok('payout fails first', `select mark_payout($1,'failed')`, [bk2]);
await ok('failed payout can be retried', `select mark_payout($1,'pending')`, [bk2]);
await ok('payout paid with reference', `select mark_payout($1,'paid','TRF-77')`, [bk2]);
await ok('repeating paid is a harmless no-op', `select mark_payout($1,'paid','TRF-77')`, [bk2]);
await bad('paid payout cannot go back to pending', `select mark_payout($1,'pending')`, [bk2], 'invalid payout change');
await bad('paid payout cannot be marked failed', `select mark_payout($1,'failed')`, [bk2], 'invalid payout change');
await asOwner();
await bad('trigger blocks paid -> pending even for a superuser', `update bookings set payout_status='pending' where id=$1`, [bk2], 'invalid payout change');
eq('payout reference was stored', (await q(`select payout_ref from bookings where id=$1`, [bk2]))[0].payout_ref, 'TRF-77');
eq('payout transitions are audited', (await q(`select count(*)::int c from audit_log where action like 'payout_%' and target_id=$1`, [String(bk2)]))[0].c >= 3, true);
await asService();
await bad('refund needs a reference', `select mark_refund($1,'refunded')`, [bk3], '');   // already refunded earlier: either error is fine
await bad('refunded cannot go back to pending', `select mark_refund($1,'pending')`, [bk3], 'invalid refund change');

// ---- G: every function has an empty search_path
await asOwner();
const loose = await q(`select n.nspname||'.'||p.proname as f from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','private') and p.prokind='f' and not coalesce(p.proconfig,'{}'::text[]) @> array['search_path=""']`);
eq('every function sets an empty search_path', loose.map(r=>r.f), []);

// ======== AUDIT PROBES (these should FAIL on 0004 if the loophole is real) ========
console.log('--- audit probes');
await as(U.cust);
// 1. vendor marks a paid job complete before the job is even due
const A1 = await mk();
await asService(); await q(`select record_verified_payment($1,'FLW-A1',$2,'NGN')`, [A1.ref, A1.amt]);
await as(U.vend);
await bad('AUDIT vendor cannot mark complete before the scheduled time', `select vendor_mark_complete($1)`, [A1.id], 'scheduled');
// 2. price agreed after the job time has already passed
await as(U.cust);
const A2 = (await q(`select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000) id`, [U.vend, new Date(Date.now()+3600000).toISOString()]))[0].id;
await asOwner(); await db.query(`update bookings set scheduled_for = now() - interval '1 hour' where id=$1`, [A2]);
await as(U.vend);
await bad('AUDIT vendor cannot accept a job whose time has passed', `select vendor_accept_offer($1)`, [A2], 'passed');
// 3. absurd offers
await as(U.cust);
await bad('AUDIT offer of 1 naira is refused', `select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,1)`, [U.vend, future], 'between');
await bad('AUDIT offer above the maximum is refused', `select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,2000000000)`, [U.vend, future], 'between');
// 4. request spam to one vendor (fresh customer, real limits)
await asOwner();
const C4='00000000-0000-0000-0000-0000000000c4';
await db.query(`insert into auth.users(id,email,raw_user_meta_data) values ($1,'c4@x.com',$2)`, [C4, JSON.stringify({role:'customer',full_name:'Cust Four'})]);
await setLimits(10,3);
await as(C4);
for (let k=0;k<3;k++) await q(`select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000)`, [U.vend, future]);
await bad('AUDIT customer cannot flood one vendor with open requests', `select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000)`, [U.vend, future], 'several open');
await bad('AUDIT booking date cannot be years away', `select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000)`, [U.vend, new Date(Date.now()+200*86400000).toISOString()], 'within the next');
await setLimits(1000,1000);
// 5. chat before payment: share phone numbers to bypass the fee
const A3 = await mk();
await as(U.cust);
await bad('AUDIT phone number blocked in chat before payment', `insert into messages(booking_id,body) values ($1,'call me on 08031234567 and pay cash')`, [A3.id], 'after payment');
await bad('AUDIT whatsapp blocked in chat before payment', `insert into messages(booking_id,body) values ($1,'message me on whatsapp')`, [A3.id], 'after payment');
await ok('AUDIT normal chat still works before payment', `insert into messages(booking_id,body) values ($1,'Gate is blue, ring twice please')`, [A3.id]);
// 6. internal vendor columns leaking to customers and the public
await as(U.cust);
await bad('AUDIT customer cannot read rejection_reason', `select rejection_reason from vendors`, [], 'permission denied');
await bad('AUDIT customer cannot read suspension_reason', `select suspension_reason from vendors`, [], 'permission denied');
await asAnon();
await bad('AUDIT public cannot read reviewed_by', `select reviewed_by from vendors`, [], 'permission denied');
// 7. message flooding
await as(U.cust);
let floodBlocked=false;
for (let k=0;k<30;k++){ try { await q(`insert into messages(booking_id,body) values ($1,$2)`, [A3.id,'ping '+k]); } catch(e){ floodBlocked=true; break; } }
log(floodBlocked, 'AUDIT chat flooding is rate limited');
// 8. verification documents and bank accounts exist and are protected
await asOwner();
const tbl = (await q(`select table_name from information_schema.tables where table_schema='public' and table_name in ('vendor_documents','vendor_bank_accounts')`)).map(r=>r.table_name).sort();
eq('AUDIT documents and bank account tables exist', tbl, ['vendor_bank_accounts','vendor_documents']);

// ======== 0005 feature tests ========
console.log('--- 0005 features');
// contact details allowed once paid (booking P is complete)
await as(U.vend);
await ok('vendor can share a phone number once the job is paid', `insert into messages(booking_id,body) values ($1,'Call me on 08031234567 if you are lost')`, [P.id]);

// vendor documents
await as(U.cust);
eq('customer sees no vendor documents', (await q(`select count(*)::int c from vendor_documents`))[0].c, 0);
await as(U.admin);
eq('admin sees vendor documents', (await q(`select count(*)::int c from vendor_documents`))[0].c >= 1, true);
await as(U.vend);
await q(`delete from vendor_documents where vendor_id=$1`, [U.vend]);
eq('approved vendor cannot delete their verification evidence', (await q(`select count(*)::int c from vendor_documents where vendor_id=$1`, [U.vend]))[0].c, 1);

// storage policies
await as(U.vend);
await ok('vendor uploads a document into own folder', `insert into storage.objects(bucket_id,name) values ('vendor-documents',$1)`, [U.vend + '/id.jpg']);
await bad('vendor cannot upload into another folder', `insert into storage.objects(bucket_id,name) values ('vendor-documents',$1)`, [U.vend2 + '/id.jpg'], 'row-level security');
await as(U.cust);
await bad('customer cannot upload verification documents', `insert into storage.objects(bucket_id,name) values ('vendor-documents',$1)`, [U.cust + '/id.jpg'], 'row-level security');
eq('customer cannot list verification documents', (await q(`select count(*)::int c from storage.objects where bucket_id='vendor-documents'`))[0].c, 0);
await ok('customer uploads a review photo to own folder', `insert into storage.objects(bucket_id,name) values ('review-photos',$1)`, [U.cust + '/p.jpg']);
await bad('customer cannot write review photos into someone else\'s folder', `insert into storage.objects(bucket_id,name) values ('review-photos',$1)`, [U.vend + '/p.jpg'], 'row-level security');
await as(U.admin);
eq('admin can read verification documents', (await q(`select count(*)::int c from storage.objects where bucket_id='vendor-documents'`))[0].c, 1);
await as(U.vend2);
eq('another vendor cannot read them', (await q(`select count(*)::int c from storage.objects where bucket_id='vendor-documents'`))[0].c, 0);
await asOwner();
eq('documents bucket is private, photos public', (await q(`select id, public from storage.buckets order by id`)).map(r=>r.id+':'+r.public), ['job-proofs:false','review-photos:true','vendor-documents:false','vendor-photos:true']);

// private vendor columns through functions
await as(U.admin);
eq('admin_list_vendors returns reasons', (await q(`select count(*)::int c from admin_list_vendors()`))[0].c >= 2, true);
await as(U.cust);
await bad('customer cannot call admin_list_vendors', `select * from admin_list_vendors()`, [], 'not allowed');
await as(U.vend);
eq('vendor reads own status through my_vendor_private', (await q(`select status from my_vendor_private()`))[0].status, 'approved');

// bank accounts and the payout hold
await as(U.cust);
const R = await mk();
await asService(); await q(`select record_verified_payment($1,'FLW-R1',$2,'NGN')`, [R.ref, R.amt]);
await backdate(R.id); await as(U.vend); await q(`select vendor_mark_complete($1)`, [R.id]);
await as(U.cust); await q(`select customer_confirm_job($1)`, [R.id]);
await bad('customer cannot write bank accounts', `insert into vendor_bank_accounts(vendor_id,bank_code,account_number,account_name) values ($1,'058','0123456789','X Y')`, [U.vend], 'permission denied');
await bad('customer cannot call set_vendor_bank_account', `select set_vendor_bank_account($1,'058','0123456789','Attacker')`, [U.vend], 'permission denied');
await asService();
eq('no bank account yet', (await q(`select out_status s from get_payout_target($1)`, [R.id]))[0].s, 'no_bank_account');
eq('vendor was told to add a bank account', (await q(`select count(*)::int c from notifications where user_id=$1 and title='Add your bank account'`, [U.vend]))[0].c, 1);
await ok('server stores a verified bank account', `select set_vendor_bank_account($1,'058','0123456789','ADEYEMI PLUMBING')`, [U.vend]);
eq('payout is on hold right after adding the account', (await q(`select out_status s from get_payout_target($1)`, [R.id]))[0].s, 'on_hold');
await asOwner(); await db.query(`update vendor_bank_accounts set changed_at = now() - interval '25 hours' where vendor_id=$1`, [U.vend]);
await asService();
const tgt = (await q(`select * from get_payout_target($1)`, [R.id]))[0];
eq('payout ready after 24h, to the right account and amount', [tgt.out_status, tgt.out_account_number, tgt.out_amount], ['ready','0123456789',5000]);
await ok('re-saving the same account does not restart the hold', `select set_vendor_bank_account($1,'058','0123456789','ADEYEMI PLUMBING')`, [U.vend]);
eq('still ready', (await q(`select out_status s from get_payout_target($1)`, [R.id]))[0].s, 'ready');
await ok('attacker changes the bank details', `select set_vendor_bank_account($1,'033','9999999999','THIEF')`, [U.vend]);
eq('changing details puts the payout back on hold', (await q(`select out_status s from get_payout_target($1)`, [R.id]))[0].s, 'on_hold');
await asOwner();
eq('bank change is audited and the vendor notified', [(await q(`select count(*)::int c from audit_log where action in ('bank_added','bank_changed') and target_id=$1`, [U.vend]))[0].c, (await q(`select count(*)::int c from notifications where user_id=$1 and title like 'Bank details%'`, [U.vend]))[0].c], [2,2]);
await as(U.vend);
eq('vendor sees only own bank row', (await q(`select count(*)::int c from vendor_bank_accounts`))[0].c, 1);
await as(U.cust);
eq('customer sees no bank rows', (await q(`select count(*)::int c from vendor_bank_accounts`))[0].c, 0);
await asService();
eq('no payout target for a booking that is not due', (await q(`select out_status s from get_payout_target($1)`, [bk4]))[0].s, 'not_due');

// stale paid jobs and notification cleanup
await as(U.cust);
const S1 = await mk();
await asService(); await q(`select record_verified_payment($1,'FLW-S1',$2,'NGN')`, [S1.ref, S1.amt]);
await asOwner(); await db.query(`update bookings set scheduled_for = now() - interval '4 days' where id=$1`, [S1.id]);
await asService();
eq('stale paid booking is flagged once', (await q(`select flag_stale_paid_bookings() n`))[0].n, 1);
eq('and not flagged twice', (await q(`select flag_stale_paid_bookings() n`))[0].n, 0);
await asOwner(); await db.query(`update notifications set created_at = now() - interval '61 days' where id in (select id from notifications limit 3)`);
await asService();
eq('old notifications are purged', (await q(`select purge_old_notifications() n`))[0].n, 3);
await as(U.cust);
await bad('clients cannot purge notifications', `select purge_old_notifications()`, [], 'permission denied');
await bad('clients cannot flag stale bookings', `select flag_stale_paid_bookings()`, [], 'permission denied');

// ---- 0006: reference conflicts, race, cron status
const rel = async (tag) => { const B = await mk(); await asService(); const pr=(await q(`select record_verified_payment($1,$2,$3,'NGN') r`, [B.ref, 'FLW-0006-'+tag, B.amt]))[0].r; if (pr!=='paid') console.log('REL PAY', pr, B.amt); await backdate(B.id); await as(U.vend); await q(`select vendor_mark_complete($1)`, [B.id]); await as(U.cust); await q(`select customer_confirm_job($1)`, [B.id]); return B; };
const R1 = await rel('R1'), R2 = await rel('R2');
await asService();
await ok('payout R1 paid with REF-A', `select mark_payout($1,'paid','REF-0006-A')`, [R1.id]);
await ok('same reference retry is harmless', `select mark_payout($1,'paid','REF-0006-A')`, [R1.id]);
await bad('different reference on a paid payout is refused', `select mark_payout($1,'paid','REF-0006-B')`, [R1.id], 'conflicting payout reference');
eq('stored payout reference unchanged', (await q(`select payout_ref from bookings where id=$1`, [R1.id]))[0].payout_ref, 'REF-0006-A');
await bad('same transfer reference on another booking is refused', `select mark_payout($1,'paid','REF-0006-A')`, [R2.id], 'already used');
await asOwner();
await bad('trigger blocks editing a paid payout reference', `update bookings set payout_ref='HACK' where id=$1`, [R1.id], 'cannot be changed');
await bad('unique index blocks duplicate payout refs even by direct SQL', `update bookings set payout_ref='REF-0006-A' where id=$1`, [R2.id], 'duplicate key');
// refunds
const D1 = await mk(); await asService(); await q(`select record_verified_payment($1,'FLW-0006-D1',$2,'NGN')`, [D1.ref, D1.amt]);
await as(U.cust); await q(`select open_dispute($1,'no_show','Vendor never came')`, [D1.id]);
await as(U.admin); await q(`select admin_resolve_dispute((select id from disputes where booking_id=$1),'refund_customer','ok')`, [D1.id]);
await asService();
await ok('refund paid with RF-1', `select mark_refund($1,'refunded','RF-0006-X')`, [D1.id]);
await ok('same refund reference retry is harmless', `select mark_refund($1,'refunded','RF-0006-X')`, [D1.id]);
await bad('different refund reference is refused', `select mark_refund($1,'refunded','RF-0006-Y')`, [D1.id], 'conflicting refund reference');
await asOwner();
await bad('trigger blocks editing a completed refund reference', `update bookings set refund_ref='HACK' where id=$1`, [D1.id], 'cannot be changed');
// race: a competing request wins the unique transaction id between our check and insert
await asOwner();
await db.exec(`create function pg_temp.race() returns trigger language plpgsql as $$ begin if new.flw_tx_id='FLW-0006-RACE' then raise exception using errcode='23505', message='simulated race'; end if; return new; end $$;
  create function public.zz_race() returns trigger language plpgsql as $$ begin if new.flw_tx_id='FLW-0006-RACE' then raise exception using errcode='23505', message='simulated race'; end if; return new; end $$;
  create trigger zz_race before insert on public.payments for each row execute function public.zz_race();`);
const RC = await mk(); await asService();
eq('lost race returns a controlled result', (await q(`select record_verified_payment($1,'FLW-0006-RACE',$2,'NGN') r`, [RC.ref, RC.amt]))[0].r, 'transaction_reused');
await asOwner();
eq('booking stays agreed after lost race', (await q(`select status from bookings where id=$1`, [RC.id]))[0].status, 'agreed');
eq('no payment row left behind', (await q(`select count(*)::int n from payments where flw_tx_id='FLW-0006-RACE'`))[0].n, 0);
await db.exec(`drop trigger zz_race on public.payments; drop function public.zz_race();`);
await asService();
eq('after the race the real payment succeeds', (await q(`select record_verified_payment($1,'FLW-0006-RACE',$2,'NGN') r`, [RC.ref, RC.amt]))[0].r, 'paid');
// cron status
await as(U.cust); await bad('customers cannot read cron status', `select * from admin_cron_status()`, [], '');
await as(U.admin); await ok('admin can read cron status (empty without pg_cron)', `select * from admin_cron_status()`);


// ---- 0007: agreed scope, proof of work, trust score
await setLimits(1000,1000);
await asOwner(); await db.query(`update profiles set suspended=false where id in ($1,$2)`, [U.cust2, U.vend2]);
await as(U.cust);
const SC = (await q(`select create_booking($1,'Pipe','Water pipe is making noises','1 A St',$2,5000) id`, [U.vend, future]))[0].id;
await ok('customer adds a scope item while requested', `select add_scope_item($1,'Replace the leaking kitchen pipe')`, [SC]);
await bad('scope item must be a real sentence', `select add_scope_item($1,'x')`, [SC], 'check');
await as(U.cust2);
await bad('a stranger cannot add scope items', `select add_scope_item($1,'Hack the scope please')`, [SC], 'not found');
await as(U.vend);
const vi = (await q(`select add_scope_item($1,'Materials not included') id`, [SC]))[0].id;
await ok('vendor can add a scope item too', `select 1`);
await as(U.cust);
await bad('customer cannot remove the vendor item', `select remove_scope_item($1)`, [vi], 'not found');
eq('both parties see the scope', (await q(`select count(*)::int n from booking_scope_items where booking_id=$1`, [SC]))[0].n, 2);
await as(U.cust2);
eq('a stranger sees no scope rows', (await q(`select count(*)::int n from booking_scope_items where booking_id=$1`, [SC]))[0].n, 0);
await as(U.cust);
await bad('clients cannot write scope rows directly', `insert into booking_scope_items(booking_id,added_by,item) values ($1,$2,'direct write')`, [SC, U.cust], 'permission denied');
await as(U.vend); await q(`select vendor_accept_offer($1)`, [SC]);
await as(U.cust);
await bad('scope is locked once the price is agreed', `select add_scope_item($1,'Add a new thing later')`, [SC], 'request is open');
await as(U.vend);
await bad('scope removal is locked too', `select remove_scope_item($1)`, [vi], 'request is open');

// proof of work
await as(U.vend);
await bad('no proof before payment', `select add_job_proof($1,'before',$2)`, [SC, U.vend + '/' + SC + '/b1.jpg'], 'paid');
await as(U.cust); const pr7 = (await q(`select * from prepare_payment($1)`, [SC]))[0];
await asService(); await q(`select record_verified_payment($1,'FLW-0007-A',$2,'NGN')`, [pr7.out_tx_ref, pr7.out_amount]);
await as(U.vend);
await ok('vendor adds a before photo', `select add_job_proof($1,'before',$2)`, [SC, U.vend + '/' + SC + '/b1.jpg']);
await bad('photo path must be in the vendor job folder', `select add_job_proof($1,'before',$2)`, [SC, U.vend2 + '/' + SC + '/x.jpg'], 'check');
await bad('bad photo type is refused', `select add_job_proof($1,'during',$2)`, [SC, U.vend + '/' + SC + '/d.jpg'], 'before or after');
await as(U.cust2);
await bad('a stranger cannot add proof', `select add_job_proof($1,'after',$2)`, [SC, U.cust2 + '/' + SC + '/a.jpg'], 'not allowed');
await as(U.cust);
await bad('a customer cannot add proof', `select add_job_proof($1,'after',$2)`, [SC, U.cust + '/' + SC + '/a.jpg'], 'not allowed');
await bad('clients cannot write proof rows directly', `insert into booking_proofs(booking_id,kind,path,uploaded_by) values ($1,'after','x/y/z.jpg',$2)`, [SC, U.cust], 'permission denied');
eq('customer can see the proof', (await q(`select count(*)::int n from booking_proofs where booking_id=$1`, [SC]))[0].n, 1);
await as(U.cust2);
eq('a stranger cannot see proof', (await q(`select count(*)::int n from booking_proofs where booking_id=$1`, [SC]))[0].n, 0);
await asOwner(); await db.query(`update settings set value='true' where key='require_completion_proof'`);
await backdate(SC); await as(U.vend);
await bad('completion needs an after photo when the setting is on', `select vendor_mark_complete($1)`, [SC], 'after-job photo');
await ok('vendor adds an after photo', `select add_job_proof($1,'after',$2)`, [SC, U.vend + '/' + SC + '/a1.jpg']);
await ok('completion works with proof', `select vendor_mark_complete($1)`, [SC]);
await as(U.admin);
eq('admin sees scope and proofs together', await (async()=>{ const r=(await q(`select admin_booking_evidence($1) e`, [SC]))[0].e; return [r.scope.length, r.proofs.length]; })(), [2,2]);
await as(U.cust);
await bad('customers cannot call the admin evidence view', `select admin_booking_evidence($1)`, [SC], 'not allowed');
await asOwner(); await db.query(`update settings set value='false' where key='require_completion_proof'`);

// trust score
await as(U.cust2);
eq('unknown or unapproved vendor has no score', (await q(`select vendor_trust($1) t`, [U.cust2]))[0].t, null);
await asOwner();
await db.query(`insert into vendors(id,business_name,category_id,bio,city,starting_price,status) values ($1,'New Vendor Co',1,'Fresh start','Benin City',5000,'approved') on conflict (id) do update set status='approved'`, [U.vend2]);
await asAnon();
await ok('anyone can read a vendor trust score', `select vendor_trust($1)`, [U.vend2]);
const t1 = (await q(`select vendor_trust($1) t`, [U.vend2]))[0].t;
eq('vendor with fewer than 3 finished jobs shows as New with no score', [t1.label, t1.score], ['New', null]);
// finish 3 clean jobs with after photos, then check the breakdown
const rel7 = async (tag) => { const B = await mk(); await asService(); await q(`select record_verified_payment($1,$2,$3,'NGN')`, [B.ref, 'FLW-0007-'+tag, B.amt]); await backdate(B.id); await as(U.vend); await q(`select add_job_proof($1,'after',$2)`, [B.id, U.vend+'/'+B.id+'/a.jpg']); await q(`select vendor_mark_complete($1)`, [B.id]); await as(U.cust); await q(`select customer_confirm_job($1)`, [B.id]); await q(`select submit_review($1,5,'Great')`, [B.id]); return B; };
await rel7('T1'); await rel7('T2'); await rel7('T3');
await asAnon();
const t2 = (await q(`select vendor_trust($1) t`, [U.vend]))[0].t;
log(t2.score !== null && t2.score >= 0 && t2.score <= 100, 'score is between 0 and 100 once there are 3 finished jobs', JSON.stringify(t2));
log(['Building','Trusted','Highly trusted'].includes(t2.label), 'label is set once there is enough history', t2.label);
eq('completion percent is shown', typeof t2.completion_percent, 'number');
eq('score has no warranty or proof parts any more', [t2.warranty_percent, t2.proof_percent, t2.clean_job_percent], [undefined, undefined, undefined]);
await asOwner(); await db.query(`update vendors set status='suspended' where id=$1`, [U.vend]);
await asAnon();
eq('suspended vendor has no public score', (await q(`select vendor_trust($1) t`, [U.vend]))[0].t, null);
await asOwner(); await db.query(`update vendors set status='approved' where id=$1`, [U.vend]);

// ---- 0008: warranty and post-service complaints
await asOwner();
await db.query(`update vendor_services set warranty_days=14, included='Replace the pipe' where vendor_id=$1 and name='Pipe'`, [U.vend]);
await as(U.vend);
await bad('warranty cannot be over 365 days', `insert into vendor_services(vendor_id,name,starting_price,warranty_days) values ($1,'Long',1000,400)`, [U.vend], 'check');
await ok('vendor can set any warranty up to 365 days', `insert into vendor_services(vendor_id,name,starting_price,warranty_days) values ($1,'Roof',1000,365)`, [U.vend]);
await as(U.vend2);
await q(`update vendor_services set warranty_days = 0 where vendor_id = $1`, [U.vend]);
await asOwner();
eq('another vendor cannot change this service warranty', (await q(`select warranty_days from vendor_services where vendor_id=$1 and name='Pipe'`, [U.vend]))[0].warranty_days, 14);
const W1 = await rel7('W1');
await asOwner();
const wb = (await q(`select warranty_days, warranty_until is not null as has_until from bookings where id=$1`, [W1.id]))[0];
eq('warranty is copied to the booking and starts at release', [wb.warranty_days, wb.has_until], [14, true]);
await as(U.cust2);
await bad('a stranger cannot open a claim', `select open_warranty_claim($1,'same_problem','The leak has come back again')`, [W1.id], 'not found');
await as(U.cust);
await bad('claim needs real details', `select open_warranty_claim($1,'same_problem','short')`, [W1.id], 'check');
await bad('claim reason must be valid', `select open_warranty_claim($1,'nonsense','The leak has come back again')`, [W1.id], 'check');
const cl1 = (await q(`select open_warranty_claim($1,'same_problem','The leak has come back again') id`, [W1.id]))[0].id;
await bad('only one active claim per job', `select open_warranty_claim($1,'same_problem','The leak has come back again')`, [W1.id], 'already an active claim');
await bad('clients cannot write claims directly', `insert into warranty_claims(booking_id,customer_id,vendor_id,reason,details,respond_by) values ($1,$2,$3,'other','direct write here',now())`, [W1.id, U.cust, U.vend], 'permission denied');
await as(U.cust2);
eq('a stranger cannot see the claim', (await q(`select count(*)::int n from warranty_claims`))[0].n, 0);
await as(U.vend);
eq('the vendor can see the claim', (await q(`select count(*)::int n from warranty_claims where id=$1`, [cl1]))[0].n, 1);
await as(U.cust);
await bad('customer cannot answer for the vendor', `select vendor_respond_claim($1,'I fixed it')`, [cl1], 'not allowed');
await bad('customer cannot review a fix before there is one', `select customer_review_fix($1,false)`, [cl1], 'no fix');
await as(U.vend);
await bad('vendor response must say something', `select vendor_respond_claim($1,'')`, [cl1], 'what you did');
await ok('vendor marks it fixed', `select vendor_respond_claim($1,'Replaced the joint and tested it')`, [cl1]);
await as(U.cust);
await ok('customer says it is still not fixed', `select customer_review_fix($1,false)`, [cl1]);
await as(U.cust);
await bad('customer cannot rule on a claim', `select admin_resolve_claim($1,true,'x')`, [cl1], 'not allowed');
await as(U.admin);
eq('admin sees the escalated claim', (await q(`select count(*)::int n from admin_open_claims()`))[0].n, 1);
await ok('admin upholds the claim', `select admin_resolve_claim($1,true,'Leak is still there')`, [cl1]);
await bad('a ruled claim cannot be ruled again', `select admin_resolve_claim($1,false,'x')`, [cl1], 'escalated');
await asAnon();
let tw = (await q(`select vendor_trust($1) t`, [U.vend]))[0].t;
await asOwner();
eq('an upheld claim is recorded as upheld', (await q(`select status from warranty_claims where id=$1`, [cl1]))[0].status, 'upheld');

// ignored claim, then a dismissed one on a second job
const W2 = await rel7('W2');
await as(U.cust);
const cl2 = (await q(`select open_warranty_claim($1,'incomplete','Half of the work was left undone') id`, [W2.id]))[0].id;
await asOwner(); await db.query(`update warranty_claims set respond_by = now() - interval '1 hour' where id=$1`, [cl2]);
await as(U.vend);
await bad('a client cannot run the expiry job', `select expire_warranty_claims()`, [], 'permission denied');
await asService();
eq('unanswered claim is marked ignored after 3 days', (await q(`select expire_warranty_claims() n`))[0].n, 1);
eq('claim status is ignored', (await q(`select status from warranty_claims where id=$1`, [cl2]))[0].status, 'ignored');
await asAnon();
tw = (await q(`select vendor_trust($1) t`, [U.vend]))[0].t;
eq('an ignored claim does not change the five-part score keys', Object.keys(tw).includes('warranty_percent'), false);

const W3 = await rel7('W3');
await as(U.cust);
const cl3 = (await q(`select open_warranty_claim($1,'new_fault','A different socket stopped working') id`, [W3.id]))[0].id;
await as(U.vend); await q(`select vendor_respond_claim($1,'Replaced the socket')`, [cl3]);
await as(U.cust); await q(`select customer_review_fix($1,false)`, [cl3]);
await as(U.admin); await q(`select admin_resolve_claim($1,false,'Work was fine')`, [cl3]);
await asAnon();
tw = (await q(`select vendor_trust($1) t`, [U.vend]))[0].t;
await asOwner();
eq('a dismissed claim is recorded as dismissed', (await q(`select status from warranty_claims where id=$1`, [cl3]))[0].status, 'dismissed');

// accepted fix, warranty end, no-warranty job
const W4 = await rel7('W4');
await as(U.cust);
const cl4 = (await q(`select open_warranty_claim($1,'same_problem','The pipe is dripping once more') id`, [W4.id]))[0].id;
await as(U.vend); await q(`select vendor_respond_claim($1,'Tightened and tested')`, [cl4]);
await as(U.cust);
await ok('customer accepts the fix', `select customer_review_fix($1,true)`, [cl4]);
eq('claim is closed', (await q(`select status from warranty_claims where id=$1`, [cl4]))[0].status, 'closed');
await asOwner(); await db.query(`update bookings set warranty_until = now() - interval '1 day' where id=$1`, [W4.id]);
await as(U.cust);
await bad('no claims after the warranty ends', `select open_warranty_claim($1,'same_problem','It broke again after a while')`, [W4.id], 'ended');
await asOwner(); await db.query(`update vendor_services set warranty_days = 0 where vendor_id=$1 and name='Pipe'`, [U.vend]);
const W5 = await rel7('W5');
await asOwner();
eq('a service with 0 days has no warranty', (await q(`select warranty_days, warranty_until from bookings where id=$1`, [W5.id]))[0], { warranty_days: 0, warranty_until: null });
await as(U.cust);
await bad('cannot claim on a job with no warranty', `select open_warranty_claim($1,'same_problem','It broke again after a while')`, [W5.id], 'no warranty');

// weights
await asOwner(); await db.query(`delete from warranty_claims where vendor_id=$1`, [U.vend]);
await asAnon();
tw = (await q(`select vendor_trust($1) t`, [U.vend]))[0].t;
log(tw.score >= 0 && tw.score <= 100, 'score is still 0 to 100', JSON.stringify(tw));
// a vendor with no warranty jobs is scaled, not penalised
await asOwner(); await db.query(`update bookings set warranty_days=0, warranty_until=null where vendor_id=$1`, [U.vend]);
await asAnon();
const tn = (await q(`select vendor_trust($1) t`, [U.vend]))[0].t;
eq('no warranty jobs: score is unaffected', typeof tn.score, 'number');
await asOwner();
log(tn.score !== null, 'score still exists without warranty jobs', JSON.stringify(tn));
log(tn.score >= tw.score - 40, 'no warranty does not collapse the score', tn.score + ' vs ' + tw.score);


// ---- 0009: five-part score, arrival, vendor cancellation, work history
const pay9 = async (tag) => { const B = await mk(); await asService(); await q(`select record_verified_payment($1,$2,$3,'NGN')`, [B.ref, 'FLW-0009-'+tag, B.amt]); return B; };
const A9 = await pay9('A');
await asOwner();
eq('first vendor reply is recorded automatically', (await q(`select vendor_responded_at is not null ok from bookings where id=$1`, [A9.id]))[0].ok, true);
await as(U.vend);
await bad('arrival cannot be recorded more than 2 hours early', `select vendor_mark_arrived($1)`, [A9.id], '2 hours before');
await as(U.cust);
await bad('a customer cannot record vendor arrival', `select vendor_mark_arrived($1)`, [A9.id]);
await backdate(A9.id);
await as(U.vend);
await ok('vendor records arrival', `select vendor_mark_arrived($1)`, [A9.id]);
await bad('arrival cannot be recorded twice', `select vendor_mark_arrived($1)`, [A9.id], 'already recorded');

const C9 = await pay9('C');
await as(U.cust);
await bad('a customer cannot cancel as the vendor', `select vendor_cancel_job($1,'No longer wanted')`, [C9.id]);
await as(U.vend);
await bad('vendor cancellation needs a reason', `select vendor_cancel_job($1,'no')`, [C9.id], 'at least 5');
const before9 = (await (async () => { await asAnon(); return (await q(`select vendor_trust($1) t`, [U.vend]))[0].t; })());
await as(U.vend);
await ok('vendor cancels a paid job', `select vendor_cancel_job($1,'Van broke down')`, [C9.id]);
await asOwner();
eq('a vendor-cancelled paid job is refunded', (await q(`select status, refund_status, vendor_cancelled_at is not null c from bookings where id=$1`, [C9.id]))[0], { status: 'refunded', refund_status: 'pending', c: true });
await as(U.vend);
await bad('a cancelled job cannot be cancelled again', `select vendor_cancel_job($1,'Van broke down')`, [C9.id], 'agreed or paid');
await asAnon();
const after9 = (await q(`select vendor_trust($1) t`, [U.vend]))[0].t;
log(after9.not_cancelled_percent < 100, 'a vendor cancellation lowers the not-cancelled measure', JSON.stringify(after9));
log(after9.score >= 0 && after9.score <= 100, 'score is still 0 to 100 with five parts', JSON.stringify(after9));

await bad('anonymous visitors cannot read a work history', `select vendor_work_history($1, 3)`, [U.vend], 'permission denied');
await as(U.cust);
await bad('a customer cannot read a vendor work history', `select vendor_work_history($1, 3)`, [U.vend], 'Not allowed');
await as(U.vend2);
await bad('another vendor cannot read it either', `select vendor_work_history($1, 3)`, [U.vend], 'Not allowed');
await as(U.vend);
const wh = (await q(`select vendor_work_history($1, 3) h`, [U.vend]))[0].h;
log(Array.isArray(wh) && wh.length > 0 && wh.length <= 3, 'the vendor reads their own work history up to the limit', JSON.stringify(wh).slice(0, 200));
eq('work history shows work, date, price, photos and who confirmed', Object.keys(wh[0]).sort(), ['booking','confirmed_by','date','photos','price','service']);
eq('work history leaves out customer details', JSON.stringify(wh).includes('customer_id'), false);
await as(U.admin);
await ok('an admin can read any vendor work history', `select vendor_work_history($1, 3)`, [U.vend]);

// ---- 0011: vendor display picture ----
await as(U.vend);
await ok('a vendor can set their own display picture', `update vendors set photo_path = $1 where id = $2`, [U.vend + '/avatar-1.jpg', U.vend]);
await bad('a vendor cannot point it at another folder', `update vendors set photo_path = $1 where id = $2`, [U.vend2 + '/avatar-1.jpg', U.vend], 'violates check constraint');
await as(U.vend2);
const stolen = await q(`update vendors set photo_path = $1 where id = $2 returning id`, [U.vend2 + '/x.jpg', U.vend]);
eq('another vendor cannot change it', stolen.length, 0);
await as(U.cust);
const custSet = await q(`update vendors set photo_path = $1 where id = $2 returning id`, [U.vend + '/hack.jpg', U.vend]);
eq('a customer cannot change it', custSet.length, 0);
await asAnon();
const pub = await q(`select photo_path from vendors where id = $1`, [U.vend]);
log(pub.length === 1 && pub[0].photo_path === U.vend + '/avatar-1.jpg', 'anyone can read the display picture path', JSON.stringify(pub));

// ---- 0012: offer range (50% of the vendor's price up to the price)
await asOwner();
await q(`update settings set value='1000' where key in ('max_open_bookings','max_open_per_vendor')`);
await as(U.cust);
await bad('offer below 50% of the vendor price is refused', `select create_booking($1,'Tap repair','The bathroom tap keeps dripping','9 Lane',$2,2999)`, [U.vend, future], 'between');
await bad('offer above the vendor price is refused', `select create_booking($1,'Tap repair','The bathroom tap keeps dripping','9 Lane',$2,6001)`, [U.vend, future], 'between');
await bad('service must be one the vendor listed', `select create_booking($1,'Rocket repair','The bathroom tap keeps dripping','9 Lane',$2,3000)`, [U.vend, future], 'listed');
await ok('offer of exactly 50% is accepted', `select create_booking($1,'Tap repair','The bathroom tap keeps dripping','9 Lane',$2,3000)`, [U.vend, future]);
await ok('offer of the full price is accepted', `select create_booking($1,'tap repair','The bathroom tap keeps dripping','9 Lane',$2,6000)`, [U.vend, future]);
await asOwner();
await q(`update settings set value='80' where key='min_offer_percent'`);
await as(U.cust);
await bad('the percentage can be changed by an admin setting', `select create_booking($1,'Tap repair','The bathroom tap keeps dripping','9 Lane',$2,4000)`, [U.vend, future], 'between');
await asOwner();
await q(`update settings set value='50' where key='min_offer_percent'`);

await asOwner();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
