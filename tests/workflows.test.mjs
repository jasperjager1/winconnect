import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { serve } from '../lib/api.mjs';
const today = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
function setup() {
    const sqlite = new DatabaseSync(':memory:');
    sqlite.exec('CREATE TABLE state (id integer primary key, revision integer not null, data text not null)');
    const env={ADMIN_USER_IDS:'coordinator', DB:{
        async read(){const r=sqlite.prepare('SELECT revision,data FROM state WHERE id=1').get();return r?{revision:r.revision,data:JSON.parse(r.data)}:null},
        async save(rev,state){const data=JSON.stringify(state);return !!(rev?sqlite.prepare('UPDATE state SET revision=revision+1,data=? WHERE id=1 AND revision=?').run(data,rev):sqlite.prepare('INSERT OR IGNORE INTO state VALUES(1,1,?)').run(data)).changes}
    }};
    async function req(user, type, params = {}, extra = {}) { const origin = 'https://win.test', req = new Request(origin + '/api/exchange?' + (extra.query || ''), type ? { method: 'POST', headers: { origin: extra.origin || origin }, body: JSON.stringify({ type, ...params }) } : {}); const r = await serve(req, !!type, env, user ? { userId: user, email: user + '@example.test' } : null, extra.provider); return { status: r.status, ...await r.json() }; }
    const ok = async (...args) => { const r = await req(...args); assert.equal(r.status, 200, r.error); return r; };
    return { sqlite, env, req, ok };
}
const listing = { title: 'Design placement', org: 'Test studio', field: 'Design', summary: 'Learn supervised prototyping', requirements: 'Interest in design', schedule: 'Weekdays', location: 'Winchester', mode: 'Hybrid', track: 'Open Selection', pay: 'Paid', comp: '$20/hr', supervisor: 'Mentor', deadline: today(1), start: today(3), end: today(8), seats: 1, authorized: true, supervised: true };
async function verified(t, user, role, extra = {}) { await t.ok(user, 'join', { name: user, role, affiliation: 'Winchester', ...extra }); await t.ok('coordinator', 'verify', { user }); }
async function makeFamily(t, student, parent) { await verified(t, student, 'Student'); const v = await t.ok(parent, 'invite'); await t.ok(student, 'link', { code: v.me.invite }); await t.ok(parent, 'consent', { user: student, allow: true }); }
async function publish(t, extra = {}) { const v = await t.ok('host', 'post', { ...listing, ...extra }); const p = v.posts[0]; await t.ok('coordinator', 'review', { post: p.id, status: 'Published' }); return p.id; }
const apply = (t, u, post, bid = 0) => t.ok(u, 'apply', { post, bid, note: 'I want to learn', available: true, qualified: true });
test('Live onboarding, verification, family invitations/consent, posting, saved listings, offers, completion, referral, siblings and pool', async () => {
    const t = setup();
    await verified(t, 'parent', 'Host');
    await verified(t, 'host', 'Host', { referral: 'parent' });
    await makeFamily(t, 'student', 'parent');
    assert.equal((await t.req('student', 'link', {})).status, 400);
    await makeFamily(t, 'sibling', 'parent');
    const post = await publish(t);
    await t.ok('student', 'profile', { name: 'Student', skills: 'CAD', interest: 'Design' });
    assert.deepEqual((await t.ok('student', 'save', { post })).me.saved, [post]);
    await apply(t, 'student', post);
    assert.equal((await t.req('student', 'apply', { post })).status, 400);
    const app = (await t.ok('host')).apps[0];
    assert.equal(app.skills, 'CAD');
    await t.ok('host', 'offer', { post, app: app.id });
    await t.ok('student', 'respond', { app: app.id, answer: 'Accept' });
    await t.ok('coordinator', 'complete', { app: app.id });
    assert.equal((await t.req('coordinator', 'complete', { app: app.id })).status, 400);
    assert.equal((await t.ok('host')).balance, 3);
    assert.equal((await t.ok('sibling')).balance, 2);
    await t.ok('host', 'donate', { user: 'student', amount: 1 });
    await t.ok('parent', 'donate', { user: 'pool', amount: 2 });
    await t.ok('coordinator', 'grant', { user: 'sibling', amount: 1 });
    assert.equal((await t.ok('student')).balance, 2);
    assert.equal((await t.ok('host')).pool, 1);
    assert.equal((await t.req('sibling', 'donate', { user: 'pool', amount: 99 })).status, 400);
    assert.equal((await t.ok('sibling')).balance, 2);
    assert.deepEqual((await t.ok('unrelated')).apps, []);
    assert.equal((await t.req('student', 'verify', { user: 'unrelated' })).status, 400);
});
test('Community Match enforces deadline, fit, reserved credits, zero-credit access and host independence', async () => {
    const t = setup();
    await verified(t, 'host', 'Host');
    await verified(t, 'parent', 'Host');
    await makeFamily(t, 'first', 'parent');
    await makeFamily(t, 'second', 'parent');
    const open = await publish(t);
    await apply(t, 'first', open);
    const a = (await t.ok('host')).apps[0];
    await t.ok('host', 'offer', { post: open, app: a.id });
    await t.ok('first', 'respond', { app: a.id, answer: 'Accept' });
    await t.ok('coordinator', 'complete', { app: a.id });
    await t.ok('host', 'donate', { user: 'second', amount: 1 });
    const post = await publish(t, { track: 'Community Match' });
    await apply(t, 'first', post);
    await apply(t, 'second', post, 1);
    assert.equal((await t.ok('second')).available, 0);
    assert.equal((await t.ok('host')).apps.filter(a => a.post === post).length, 0);
    const app = (await t.ok('second')).apps.find(a => a.post === post);
    assert.equal((await t.req('host', 'offer', { post, app: app.id })).status, 400);
    assert.equal((await t.req('coordinator', 'run', { post })).status, 400);
    await t.ok('coordinator', 'deadline', { post, deadline: today(-1) });
    await t.ok('coordinator', 'run', { post });
    assert.equal((await t.ok('second')).apps.find(a => a.id === app.id).status, 'Offered');
    assert.equal((await t.ok('second')).balance, 1);
    await t.ok('second', 'respond', { app: app.id, answer: 'Accept' });
    assert.equal((await t.ok('first')).balance, 0);
    await t.ok('coordinator', 'complete', { app: app.id });
    assert.equal((await t.ok('host')).balance, 7);
});
test('Eligibility, revocation, withdrawals, declined/expired offers, moderation, events, disputes and role isolation', async () => {
    const t = setup();
    await verified(t, 'host', 'Host');
    await verified(t, 'parent', 'Host');
    await makeFamily(t, 'student', 'parent');
    const p = await publish(t);
    await t.ok('parent', 'consent', { user: 'student', allow: false });
    assert.equal((await t.req('student', 'apply', { post: p, available: true, qualified: true, note: 'Hi' })).status, 400);
    await t.ok('parent', 'consent', { user: 'student', allow: true });
    await apply(t, 'student', p);
    const a = (await t.ok('student')).apps[0];
    await t.ok('host', 'offer', { post: p, app: a.id });
    await t.ok('student', 'respond', { app: a.id, answer: 'Decline' });
    assert.equal((await t.ok('host')).posts[0].remaining, 1);
    const p2 = await publish(t);
    await apply(t, 'student', p2);
    const a2 = (await t.ok('student')).apps.find(a => a.post === p2);
    await t.ok('student', 'respond', { app: a2.id, answer: 'Withdraw' });
    const p3 = await publish(t);
    await apply(t, 'student', p3);
    const a3 = (await t.ok('student')).apps.find(a => a.post === p3);
    await t.ok('host', 'offer', { post: p3, app: a3.id });
    const actual = Date.now;
    try {
        Date.now = () => actual() + 8 * 86400000;
        assert.equal((await t.ok('student')).apps.find(a => a.id === a3.id).status, 'Expired');
    }
    finally {
        Date.now = actual;
    }
    const event = (await t.ok('coordinator', 'event', { title: 'Meet mentors', date: today(2), details: 'Saturday at noon' })).events[0];
    assert.equal((await t.ok('student', 'rsvp', { event: event.id })).events[0].attending, true);
    assert.equal((await t.ok('student', 'rsvp', { event: event.id })).events[0].count, 0);
    const c = (await t.ok('student', 'report', { text: 'Help with an offer' })).cases[0];
    await t.ok('coordinator', 'resolve', { case: c.id, resolution: 'Resolved with host' });
    assert.equal((await t.ok('student')).cases[0].status, 'Resolved');
    await t.ok('coordinator', 'suspend', { user: 'student' });
    assert.equal((await t.req('student', 'save', { post: p })).status, 403);
    await t.ok('coordinator', 'suspend', { user: 'student' });
    await t.ok('coordinator', 'review', { post: p, status: 'Closed' });
    assert.equal((await t.req(null, 'save', { post: p })).status, 401);
    assert.equal((await t.req('student', 'save', { post: p }, { origin: 'https://foreign.test' })).status, 403);
});
test('Concurrent writes preserve saves, prevent overbooking, and isolate applications',async()=>{
 const t=setup();await verified(t,'host','Host');await verified(t,'parent','Host');await makeFamily(t,'first','parent');await makeFamily(t,'second','parent');
 const p=await publish(t),q=await publish(t);
 await Promise.all([t.ok('first','save',{post:p}),t.ok('first','save',{post:q})]);
 assert.equal((await t.ok('first')).me.saved.length,2);assert.equal((await t.ok('second')).me.saved.length,0);
 await Promise.all([apply(t,'first',p),apply(t,'second',p)]);
 const apps=(await t.ok('host')).apps.filter(a=>a.post===p);
 const results=await Promise.all(apps.map(a=>t.req('host','offer',{post:p,app:a.id})));
 assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);assert.equal((await t.ok('host')).posts.find(x=>x.id===p).remaining,0);
 assert.equal((await t.ok('first')).apps.length,1);assert.equal((await t.req('first',null,{}, {query:'space=sample&as=admin'})).status,400);
 assert.equal((await t.req('first','coach',{prompt:'Practice'})).status,503);
 t.env.OPENAI_API_KEY='test';assert.equal((await t.ok('first','coach',{prompt:'Practice'},{provider:async()=>Response.json({choices:[{message:{content:'Example'}}]})})).reply,'Example');
});
test('Branded offer email respects opt-in, uses idempotency and retries provider errors',async()=>{
 const {deliverOffers}=await import('../lib/mail.mjs');
 const state={users:{student:{email:'student@example.test',emailOffers:false}},posts:[{id:'post',org:'Studio',title:'Design intern'}],apps:[{id:'one',student:'student',post:'post',status:'Offered',until:today(3)}]};
 const env={RESEND_API_KEY:'test',WINCONNECT_FROM_EMAIL:'sender@example.test'};let calls=0;
 const send=async(url,opts)=>{calls++;assert.equal(opts.headers['Idempotency-Key'],'winconnect-offer-one');assert.match(JSON.parse(opts.body).text,/Local connections. Limitless opportunities/);return new Response('',{status:calls===1?503:200})};
 assert.equal(await deliverOffers(state,env,'https://win.test',send),false);assert.equal(calls,0);
 state.users.student.emailOffers=true;assert.equal(await deliverOffers(state,env,'https://win.test',send),false);assert.equal(await deliverOffers(state,env,'https://win.test',send),true);assert.equal(await deliverOffers(state,env,'https://win.test',send),false);assert.equal(calls,2);
});
