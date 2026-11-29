// Offer emails are opt-in. The accepted offer and in-app notice remain durable
// independently of the delivery provider.
export async function deliverOffers(state, env, origin, send) {
    if (!env.RESEND_API_KEY || !env.WINCONNECT_FROM_EMAIL) return false;
    let changed = false;
    const outstanding = state.apps.filter(a => a.status === 'Offered' && !a.mailSent &&
        state.users[a.student]?.emailOffers && state.users[a.student]?.email);
    for (const a of outstanding.slice(0, 3)) {
        const student = state.users[a.student];
        const listing = state.posts.find(p => p.id === a.post);
        const text = ['WinConnect', 'Local connections. Limitless opportunities.', '',
            'You have an internship offer for ' + listing.title + ' at ' + listing.org + '.',
            'Open My Opportunities to review it and respond by ' + a.until.slice(0, 10) + '.',
            origin, '', 'You enabled offer emails in your WinConnect profile.'].join('\n');
        try {
            const result = await send('https://api.resend.com/emails', {
                method: 'POST', signal: AbortSignal.timeout(4500),
                headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': 'winconnect-offer-' + a.id },
                body: JSON.stringify({ from: env.WINCONNECT_FROM_EMAIL, to: [student.email], subject: 'Your WinConnect internship offer', text })
            });
            if (result.ok) { a.mailSent = true; changed = true; }
        } catch { /* The next authenticated mutation retries pending delivery. */ }
    }
    return changed;
}
