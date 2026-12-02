export const fields = ['Design', 'Technology', 'Environment', 'Business', 'Health', 'Community'];
export const initial = () => ({ users: {}, families: {}, posts: [], apps: [], ledger: [], cases: [], events: [], pool: 0 });
const id = () => crypto.randomUUID();
const day = () => new Date().toISOString().slice(0, 10);
const check = (ok, msg) => { if (!ok)
    throw new Error(msg); };
function str(x, n = 300) { check(typeof x === 'string' && x.trim().length > 0 && x.trim().length <= n, 'Please complete all required fields within the length limit.'); return x.trim(); }
function integer(x, min, max) { const n = Number(x); check(Number.isSafeInteger(n) && n >= min && n <= max, 'Enter a valid whole number.'); return n; }
function choice(x, values) { check(values.includes(x), 'Choose one of the available options.'); return x; }
function date(x) { check(/^\d{4}-\d{2}-\d{2}$/.test(x) && new Date(x).toISOString().slice(0, 10) === x, 'Choose a valid date.'); return x; }
function family(s) { const k = id(); s.families[k] = { balance: 0 }; return k; }
function account(s, key, name, role, verified = false) { return s.users[key] = { id: key, name, role, verified, family: family(s), skills: '', interest: '', consent: false, saved: [], blocked: false }; }
function eligible(s, a) { const u = s.users[a.student], p = s.posts.find(p => p.id === a.post); return u?.verified && !u.blocked && u.consent && u.family !== s.users[p.host].family && a.available && a.qualified; }
function held(s, f) { return s.apps.filter(a => ['Applied', 'Offered'].includes(a.status) && s.users[a.student].family === f).reduce((sum, a) => sum + a.bid, 0); }
function available(s, f) { return s.families[f].balance - held(s, f); }
function entry(s, f, n, why) { if (f === 'pool')
    s.pool += n;
else
    s.families[f].balance += n; s.ledger.unshift({ id: id(), f, n, why, date: day() }); }
function capacity(s, p) { return p.seats - s.apps.filter(a => a.post === p.id && ['Offered', 'Accepted', 'Completed'].includes(a.status)).length; }
function offer(a) { a.status = 'Offered'; a.until = new Date(Date.now() + 7 * 86400000).toISOString(); }
export function expire(s) { for (const a of s.apps)
    if (a.status === 'Offered' && Date.parse(a.until) <= Date.now())
        a.status = 'Expired'; }
export function act(s, who, admin, b) {
    expire(s);
    const u = s.users[who], p = s.posts.find(x => x.id === b.post), a = s.apps.find(x => x.id === b.app), f = u?.family;
    const adminOnly = () => check(admin, 'Administrator access required.');
    if (b.type === 'join') {
        check(!u, 'Account already exists.');
        const v = account(s, who, str(b.name, 70), choice(b.role, ['Student', 'Host']));
        v.affiliation = str(b.affiliation, 180);
        v.referral = b.referral && s.users[b.referral] ? b.referral : null;
        return;
    }
    check(!u?.blocked, 'Account suspended.');
    if (!admin || !['verify', 'suspend', 'review', 'complete', 'resolve', 'event', 'grant', 'deadline', 'run'].includes(b.type))
        check(u, 'Create your profile first.');
    const verified = () => check(u?.verified, 'Your account needs administrator verification.');
    switch (b.type) {
        case 'profile':
            for (const [key, limit] of [['headline',100],['about',800],['experience',800]]) {
                if (typeof b[key] === 'string') u[key] = b[key].trim().slice(0,limit);
            }
            u.name = str(b.name, 70);
            u.skills = String(b.skills || '').slice(0, 600);
            u.interest = choice(b.interest, fields);
            u.emailOffers = b.emailOffers === 'on';
            break;
        case 'save':
            check(p && p.status === 'Published', 'Listing unavailable.');
            u.saved = u.saved.includes(p.id) ? u.saved.filter(x => x !== p.id) : [...u.saved, p.id];
            break;
        case 'invite':
            verified();
            check(u.role === 'Host', 'A parent/host creates the invitation.');
            u.invite = id();
            u.inviteUntil = Date.now() + 86400000;
            break;
        case 'link': {
            verified();
            const code = str(b.code, 100);
            const parent = Object.values(s.users).find(v => v.invite === code && v.inviteUntil > Date.now() && v.verified && !v.blocked);
            check(u.role === 'Student' && parent && parent.family !== f, 'Invalid or expired family invitation.');
            check(!Object.values(s.users).some(v => v.family === f && v.id !== who) && !held(s, f), 'Family already linked or credits reserved.');
            const n = s.families[f].balance;
            if (n) {
                entry(s, f, -n, 'Linked family');
                entry(s, parent.family, n, 'Linked student balance');
            }
            u.family = parent.family;
            delete parent.invite;
            break;
        }
        case 'consent': {
            verified();
            const child = s.users[b.user];
            check(u.role === 'Host' && child?.role === 'Student' && child.family === f, 'Choose a linked student.');
            child.consent = b.allow === true;
            break;
        }
        case 'donate':
        case 'grant': {
            if (b.type === 'grant')
                adminOnly();
            else
                verified();
            const src = b.type === 'grant' ? 'pool' : f;
            const recipient = b.user === 'pool' ? null : s.users[b.user];
            check(b.user === 'pool' || (recipient?.verified && recipient.role === 'Student' && !recipient.blocked), 'Choose a verified student or the community pool.');
            const dest = recipient?.family || 'pool';
            check(src !== dest, 'Choose a different recipient.');
            const n = integer(b.amount, 1, 10000);
            check((src === 'pool' ? s.pool : available(s, src)) >= n, 'Insufficient available credits.');
            entry(s, src, -n, 'Community contribution');
            entry(s, dest, n, 'Community contribution');
            break;
        }
        case 'post': {
            verified();
            check(u.role === 'Host', 'Host profile required.');
            const start = date(b.start), end = date(b.end), deadline = date(b.deadline);
            check(deadline >= day() && start >= deadline && end >= start, 'Check the application deadline and placement dates.');
            check(b.authorized === true && b.supervised === true, 'Confirm authorization and supervision.');
            const pay = choice(b.pay, ['Paid', 'Unpaid']);
            s.posts.unshift({ id: id(), host: who, title: str(b.title, 100), org: str(b.org, 90), field: choice(b.field, fields), summary: str(b.summary, 1800), requirements: str(b.requirements, 500), schedule: str(b.schedule, 180), location: str(b.location, 120), mode: choice(b.mode, ['In person', 'Hybrid', 'Remote']), track: choice(b.track, ['Open Selection', 'Community Match']), pay, comp: str(b.comp, 300), supervisor: str(b.supervisor, 100), start, end, deadline, seats: integer(b.seats, 1, 100), authorized: true, supervised: true, status: 'Pending', created: Date.now() });
            break;
        }
        case 'apply': {
            verified();
            check(u.role === 'Student' && u.consent, 'A linked guardian must record consent before applying.');
            check(p?.status === 'Published' && p.deadline >= day() && capacity(s, p) > 0 && s.users[p.host].family !== f && !s.users[p.host].blocked, 'This listing is unavailable.');
            check(!s.apps.some(x => x.post === p.id && x.student === who), 'You already applied.');
            check(b.available === true && b.qualified === true, 'Confirm the schedule and requirements.');
            const bid = p.track === 'Community Match' ? integer(b.bid || 0, 0, 1) : 0;
            check(available(s, f) >= bid, 'No available family credit.');
            s.apps.push({ id: id(), post: p.id, student: who, note: str(b.note, 1500), skills: u.skills, interest: u.interest, bid, status: 'Applied', created: Date.now(), available: true, qualified: true });
            break;
        }
        case 'run':
        case 'offer': {
            check(p?.status === 'Published' && !s.users[p.host].blocked && capacity(s, p) > 0, 'No available places.');
            if (b.type === 'run') {
                adminOnly();
                check(p.track === 'Community Match' && day() > p.deadline, 'Matching opens after the community deadline.');
                const list = s.apps.filter(x => x.post === p.id && x.status === 'Applied' && eligible(s, x));
                const score = x => (x.interest === p.field ? 2 : 0) + x.bid;
                list.sort((x, y) => score(y) - score(x) || x.created - y.created || x.id.localeCompare(y.id));
                check(list.length, 'No eligible applications.');
                list.slice(0, capacity(s, p)).forEach(offer);
            }
            else {
                verified();
                check(p.host === who && p.track === 'Open Selection' && a?.post === p.id && a.status === 'Applied' && eligible(s, a), 'This offer is unavailable.');
                offer(a);
            }
            break;
        }
        case 'respond': {
            check(a?.student === who, 'Application unavailable.');
            if (b.answer === 'Withdraw') {
                check(a.status === 'Applied', 'Application already processed.');
                a.status = 'Withdrawn';
                break;
            }
            check(a.status === 'Offered', 'Offer already processed.');
            choice(b.answer, ['Accept', 'Decline']);
            if (b.answer === 'Accept') {
                check(eligible(s, a) && s.posts.find(p => p.id === a.post)?.status === 'Published', 'Placement unavailable.');
                if (a.bid)
                    entry(s, f, -a.bid, 'Accepted priority placement');
                a.status = 'Accepted';
            }
            else
                a.status = 'Declined';
            break;
        }
        case 'complete': {
            adminOnly();
            check(a?.status === 'Accepted', 'Accepted placement required.');
            const listing = s.posts.find(x => x.id === a.post), host = s.users[listing.host];
            check(who !== host.id && who !== a.student && (!u || ![host.family, s.users[a.student].family].includes(f)), 'Another administrator must verify this placement.');
            a.status = 'Completed';
            entry(s, host.family, listing.track === 'Community Match' ? 5 : 3, 'Completed ' + listing.title);
            const ref = s.users[host.referral];
            if (ref?.verified && !ref.blocked && ref.family !== host.family && !host.refPaid) {
                entry(s, ref.family, 2, 'Successful host referral');
                host.refPaid = true;
            }
            break;
        }
        case 'verify':
        case 'suspend': {
            adminOnly();
            const v = s.users[b.user];
            check(v, 'Unknown account.');
            if (b.type === 'verify') {
                check(v.id !== who, 'Another administrator must verify your account.');
                v.verified = true;
            }
            else {
                check(v.id !== who, 'Cannot suspend yourself.');
                v.blocked = !v.blocked;
            }
            break;
        }
        case 'review':
            adminOnly();
            check(p && p.host !== who && s.users[p.host].family !== f, 'Independent review required.');
            p.status = choice(b.status, ['Published', 'Rejected', 'Closed']);
            break;
        case 'deadline':
            adminOnly();
            check(p, 'Unknown listing.');
            p.deadline = date(b.deadline);
            check(p.deadline <= p.start, 'Deadline must precede the start.');
            break;
        case 'event':
            adminOnly();
            check(date(b.date) >= day(), 'Choose today or a future date.');
            s.events.unshift({ id: id(), title: str(b.title, 100), date: date(b.date), details: str(b.details, 500), members: [] });
            break;
        case 'rsvp': {
            verified();
            const e = s.events.find(x => x.id === b.event);
            check(e && e.date >= day(), 'Event closed.');
            e.members = e.members.includes(who) ? e.members.filter(x => x !== who) : [...e.members, who];
            break;
        }
        case 'report':
            s.cases.unshift({ id: id(), user: who, text: str(b.text, 1200), status: 'Open' });
            break;
        case 'resolve': {
            adminOnly();
            const c = s.cases.find(x => x.id === b.case);
            check(c, 'Unknown report.');
            c.status = 'Resolved';
            c.resolution = str(b.resolution, 500);
            break;
        }
        default: throw new Error('Unknown action.');
    }
}
export function view(s, who, admin) {
    const u = s.users[who], f = u?.family;
    const posts = s.posts.filter(p => admin || p.host === who || (p.status === 'Published' && !s.users[p.host].blocked) || s.apps.some(a => a.post === p.id && a.student === who));
    return { admin, me: u ? { ...u, invite: u.inviteUntil > Date.now() ? u.invite : null } : null, posts: posts.map(p => ({ ...p, remaining: capacity(s, p) })), apps: s.apps.filter(a => admin || a.student === who || s.posts.some(p => p.id === a.post && p.host === who && (p.track === 'Open Selection' || ['Accepted', 'Completed'].includes(a.status)))).map(a => ({ ...a, name: s.users[a.student].name })), family: Object.values(s.users).filter(v => v.family === f).map(v => ({ id: v.id, name: v.name, role: v.role, consent: v.consent })), balance: s.families[f]?.balance || 0, available: f ? available(s, f) : 0, pool: s.pool, ledger: s.ledger.filter(l => admin || l.f === f), users: admin ? Object.values(s.users).map(({ id, name, role, verified, blocked, affiliation }) => ({ id, name, role, verified, blocked, affiliation })) : [], cases: s.cases.filter(c => admin || c.user === who), events: s.events.map(({ members, ...e }) => ({ ...e, attending: members.includes(who), count: members.length })), today: day() };
}
