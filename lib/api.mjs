import { act, view, expire, initial } from './exchange.mjs';
import {deliverOffers} from './mail.mjs';
const json = (v, status = 200) => Response.json(v, { status, headers: { 'Cache-Control': 'private, no-store' } });
export async function serve(req, write, env, identity, providerFetch = fetch) {
    try {
        const url = new URL(req.url), db = env.DB;
        if (write && req.headers.get('origin') !== url.origin)
            return json({ error: 'Open the marketplace to make changes.' }, 403);
        if (!identity)
            return json({ error: 'Sign in to save changes.' }, 401);
        if (url.searchParams.has('as') || url.searchParams.has('space')) return json({error:'This deployment supports live accounts only.'},400);
        const who=identity.userId;
        const admin=(env.ADMIN_USER_IDS||'').split(',').map(id=>id.trim()).includes(who);
        const b = write ? await req.json() : {};
        for (let attempt = 0; attempt < 5; attempt++) {
            const row=await db.read();
            const s=row?row.data:initial();
            if(s.users[who]?.blocked)return json({error:'Account suspended.'},403);
            expire(s);
            if (b.type === 'coach') {
                const prompt = String(b.prompt || '').trim().slice(0, 3500);
                if (!prompt)
                    return json({ error: 'Add a draft or a question.' }, 400);
                if (!env.OPENAI_API_KEY)
                    return json({ error: 'AI chat requires an OpenAI API key. The draft review below works now.' }, 503);
                const v = s.users[who];
                if (v?.blocked || !v?.verified)
                    return json({ error: 'Verify your account to use AI chat.' }, 403);
                const date = new Date().toISOString().slice(0, 10);
                s.coachUsage ||= {};
                const used = s.coachUsage[who];
                if (used?.date === date && used.count >= 15)
                    return json({ error: 'Daily coaching limit reached.' }, 429);
                s.coachUsage[who] = { date, count: (used?.date === date ? used.count : 0) + 1 };
            }
            if (write && b.type !== 'coach')
                act(s, who, admin, b);
            if (write) {
                if(s.users[who]) s.users[who].email=identity.email;
                const revision=row?.revision||0;
                if(!await db.save(revision,s))continue;
                if(await deliverOffers(s,env,url.origin,providerFetch))await db.save(revision+1,s);
            }
            if (b.type === 'coach') {
                const r = await providerFetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + env.OPENAI_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: env.COACH_MODEL || 'gpt-4o-mini', messages: [{ role: 'system', content: 'You are an internship coach for Winchester high-school students and parent hosts. Give concise, practical, age-appropriate advice on career exploration, applications, resumes, interviews, and writing learning-focused listings. Do not invent experience or request identifying details.' }, { role: 'user', content: String(b.prompt).slice(0, 3500) }], max_tokens: 500 }) });
                if (!r.ok)
                    return json({ error: 'The coaching provider is unavailable. Try the draft review.' }, 502);
                return json({ reply: (await r.json()).choices[0].message.content });
            }
            return json({ ...view(!admin && !s.users[who]?.verified ? {...initial(),users:s.users[who]?{[who]:s.users[who]}:{},families:s.users[who]?{[s.users[who].family]:s.families[s.users[who].family]}:{},cases:s.cases.filter(c=>c.user===who)} : s, who, admin), signedIn:true,accessRequests:admin?s.accessRequests||[]:undefined, coachReady: !!env.OPENAI_API_KEY });
        }
        return json({ error: 'The workspace changed. Please try again.' }, 409);
    }
    catch (e) {
        if(e.message==='database'||e.message==='configuration'||e.name==='TypeError'||e.name==='TimeoutError')return json({error:'The service is temporarily unavailable.'},503);
        return json({error:e.message},400);
    }
}
