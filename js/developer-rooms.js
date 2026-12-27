// All authority is evaluated by grace_participate for each request.
window.GraceRoomDesk = (() => {
    const root = document.getElementById('room-desk');
    const nav = document.querySelector('[data-view="rooms"]');
    let version = 0;
    let tab = 'queue';
    let listening = false;

    function node(tag, text) {
        const el = document.createElement(tag);
        if (text != null) el.textContent = text;
        return el;
    }
    function button(label, fn, danger = false) {
        const el = node('button', label);
        el.type = 'button';
        if (danger) el.className = 'danger';
        el.addEventListener('click', fn);
        return el;
    }
    async function ask(client, op, msg = null, content = null) {
        const { data, error } = await client.rpc('grace_participate', { op, msg, content });
        if (error || data == null) throw new Error('Access unavailable');
        return data;
    }
    function clear() {
        version++;
        root.replaceChildren();
    }
    async function mount(client) {
        clear();
        nav.hidden = true;
        const run = version;
        if (!listening) {
            listening = true;
            client.auth.onAuthStateChange(event => {
                if (event === 'SIGNED_OUT' || event === 'USER_DELETED') {
                    nav.hidden = true;
                    clear();
                }
            });
            window.addEventListener('pagehide', clear);
        }
        try {
            const ok = await ask(client, 'can_review');
            if (run === version) nav.hidden = ok !== true;
        } catch { /* Coordinated release has not cut over or access was revoked. */ }
    }
    async function load(client, filter = null) {
        const run = ++version;
        root.replaceChildren(node('p', 'Checking your access…'));
        function failure() {
            if (run !== version) return;
            root.replaceChildren(node('p', 'Could not confirm your access or the latest decision. Refresh before trying again.'),
                button('Refresh', () => load(client)));
        }
        async function decide(label, op, id, email) {
            if (run !== version || !window.confirm(label + '? This will be recorded in the moderation history.')) return;
            root.replaceChildren(node('p', 'Saving decision…'));
            try {
                await ask(client, op, id, email);
                if (run === version) await load(client);
            } catch { failure(); }
        }
        try {
            const desk = await ask(client, 'desk');
            if (run !== version) return;
            const tabs = { queue: 'Reports & pending', approved: 'Approved', history: 'Recent history' };
            if (desk.owner === true) Object.assign(tabs, { suspensions: 'Suspensions', roster: 'Moderators' });
            if (!Object.hasOwn(tabs, tab)) tab = 'queue';
            const rows = await ask(client, tab, filter);
            if (run !== version) return;
            const bar = node('nav');
            bar.setAttribute('aria-label', 'Moderation sections');
            for (const [id, name] of Object.entries(tabs)) {
                const btn = button(name, () => { tab = id; load(client); });
                btn.setAttribute('aria-pressed', String(tab === id));
                bar.append(btn);
            }
            bar.append(button('Refresh', () => load(client)));
            root.replaceChildren(bar);
            function form(type, label, action, submit) {
                const el = node('form'), input = node('input'), btn = node('button', action);
                input.type = type;
                input.required = true;
                input.placeholder = label;
                input.setAttribute('aria-label', label);
                input.autocomplete = 'off';
                el.onsubmit = e => { e.preventDefault(); submit(input.value.trim()); };
                el.append(input, btn);
                root.append(el);
            }
            if (tab === 'roster') {
                root.append(node('p', 'Appoint an existing verified content moderator, security administrator or support developer. This grants platform-wide room access.'));
                form('email', 'Developer email', 'Appoint moderator', email => decide('Appoint ' + email, 'appoint', null, email));
            }
            if (tab === 'approved') form('text', 'Full message ID', 'Find approved message', id => load(client, id));
            if (tab === 'history') root.append(node('small', 'Latest 200 decisions. All decisions are retained in the restricted audit log.'));
            if (rows.length === 100 && ['queue','approved'].includes(tab)) root.append(node('small', 'Showing the first 100 messages.'));
            if (!rows.length) root.append(node('p', 'No entries in this view.'));
            for (const row of rows) {
                const card = node('article');
                const action = (name, op, danger = false, prompt = name) =>
                    card.append(button(name, () => decide(prompt, op, row.id || row), danger));
                if (tab === 'roster') {
                    card.append(node('p', row.email + (row.owner ? ' · Platform owner' : row.active ? ' · Active' : ' · Disabled')));
                    if (!row.owner) action('Revoke access', 'revoke', true, 'Revoke access for ' + row.email);
                } else if (tab === 'suspensions') {
                    card.append(node('p', 'Suspended through message ' + row));
                    action('Reinstate participation', 'reinstate');
                } else {
                    card.append(node('small', new Date(row.created_at).toLocaleString()));
                    if (tab === 'history') {
                        card.append(node('p', [row.reviewer, row.action, row.post || row.staff].filter(Boolean).join(' · ')));
                    } else {
                        card.append(node('strong', row.reasons?.length ? 'Reported · ' + row.reasons.join(', ') : row.state),
                            node('small', 'Room ' + row.room.slice(-2) + ' · ' + row.id), node('blockquote', row.body));
                        if (row.state === 'pending') {
                            action('Approve', 'approve');
                            action('Reject', 'reject', true);
                        } else {
                            if (row.reasons?.length) action('Dismiss reports', 'approve');
                            action('Remove message', 'remove', true);
                        }
                        action('Suspend author', 'suspend', true, 'Suspend this participant across Grace Rooms and remove their room messages');
                    }
                }
                root.append(card);
            }
        } catch { failure(); }
    }
    return { mount, load, clear };
})();
