(() => {
    const byId = id => document.getElementById(id);
    const topic = byId('noticeTopic');
    const form = byId('noticeForm');
    const status = byId('noticeStatus');
    const history = byId('noticeHistory');
    let busy = false;
    window.loadAccountNotices = async (client, session) => {
        if (session?.developer_role !== 'super_developer') throw Error('Super developer access required.');
        const {data, error} = await client.rpc('gc_notice_console');
        if (error) throw error;
        const refresh = () => window.loadAccountNotices(client, session);
        const docs = data.policies || [];
        const selection = topic.value;
        topic.replaceChildren(new Option('Android app update', 'android'),
            ...docs.map(d => new Option(d.title + ' · ' + d.version, d.key)));
        if (docs.some(d => d.key === selection)) topic.value = selection;
        byId('noticeReach').textContent = data.devices + ' enabled device registrations. Push counts show Firebase acceptance, not confirmed reads.';
        topic.onchange = () => {
            const doc = docs.find(d => d.key === topic.value);
            byId('androidDetails').hidden = !!doc;
            byId('policyDetails').hidden = !doc;
            byId('releaseName').disabled = byId('releaseBuild').disabled = !!doc;
            byId('releaseName').required = byId('releaseBuild').required = !doc;
            if (doc) byId('noticePreview').href = 'https://graceconnect.love/' + doc.path;
        };
        topic.onchange();
        async function deliver(id) {
            for (let i = 0; i < 100; i++) {
                const result = await client.functions.invoke('deliver-account-notice', {body:{id}});
                if (result.error || result.data?.failed) throw Error('Delivery incomplete. Refresh and retry pending devices.');
                if (result.data.processed < 40) return;
            }
        }
        async function run(action) {
            if (busy) return;
            busy = true;
            status.textContent = 'Processing…';
            try {
                await action();
                status.textContent = 'Saved. Check delivery counts below.';
            } catch (e) {
                status.textContent = e.code === '23505' ? 'Already announced. Check the history below.' : e.message;
            } finally {
                busy = false;
                await refresh().catch(() => { status.textContent += ' Refresh to reload history.'; });
            }
        }
        form.onsubmit = event => {
            event.preventDefault();
            const doc = docs.find(d => d.key === topic.value);
            const version = doc?.version || byId('releaseName').value.trim();
            const build = doc ? null : Number(byId('releaseBuild').value);
            const summary = byId('noticeBody').value.trim();
            if (summary.length < 5) { status.textContent = 'Add a short summary.'; return; }
            if (!doc && !data.devices) { status.textContent = 'No registered devices yet.'; return; }
            const label = doc ? doc.title + ' ' + version + ' to all accounts' : version + ' (build ' + build + ') to older Android devices';
            if (!confirm('Send ' + label + '?\n\n' + summary + '\n\nConfirm this version is published and available.')) return;
            run(async () => {
                const saved = await client.rpc('gc_publish_notice', {p_doc:topic.value,p_version:version,p_summary:summary,p_build:build});
                if (saved.error) throw saved.error;
                byId('noticeBody').value = '';
                if (data.devices) await deliver(saved.data);
            });
        };
        const table = document.createElement('table');
        const header = table.createTHead().insertRow();
        for (const label of ['Notice','Version','Acknowledged','Push accepted','Pending','']) {
            const th = document.createElement('th');
            th.textContent = label;
            header.append(th);
        }
        const body = table.createTBody();
        for (const n of data.history || []) {
            const row = body.insertRow();
            for (const value of [n.title,n.version,n.build ? '—' : n.acknowledged+' / '+n.accounts,n.sent,n.pending]) row.insertCell().textContent = value;
            const cell = row.insertCell();
            if (n.pending) {
                const button = document.createElement('button');
                button.className = 'btn btn-secondary';
                button.textContent = 'Retry pending';
                button.onclick = () => { if (confirm('Retry pending devices for ' + n.title + ' ' + n.version + '?')) run(() => deliver(n.id)); };
                cell.append(button);
            }
        }
        history.replaceChildren(data.history?.length ? table : 'No notices sent yet.');
    };
})();
