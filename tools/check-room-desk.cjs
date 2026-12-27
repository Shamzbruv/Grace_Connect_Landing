// Run manually with Node and Playwright Core. The fixture never loads the live portal.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
    const browser = await chromium.launch({ headless: true, timeout: 180000 });
    try {
        const page = await browser.newPage({ viewport: {width:390,height:740} });
        await page.route('**/*', route => route.abort());
        page.setDefaultTimeout(45000);
        await page.setContent('<button data-view="rooms" hidden>Grace Rooms</button><div id="room-desk"></div>');
        await page.addScriptTag({path:path.resolve(__dirname,'../js/developer-rooms.js')});
        await page.addStyleTag({path:path.resolve(__dirname,'../css/developer-rooms.css')});
        await page.evaluate(async () => {
            window.calls = [];
            window.allowed = false;
            window.owner = true;
            window.client = {
                auth:{ onAuthStateChange:fn => { window.notify=fn; } },
                rpc:async (fn,{op,msg,content})=>{
                    if (fn!=='grace_participate') throw Error();
                    window.calls.push({op,msg,content});
                    if (!window.allowed) return {error:true};
                    const record={id:'post',body:'<img src="x" onerror="alert(1)">',state:'pending',room:'room01',created_at:0};
                    return {data:({
                        desk:{owner:window.owner},queue:[record,{...record,state:'approved',reasons:['Spam']}],
                        roster:[{id:'owner',owner:true,email:'test@example.invalid'},{id:'staff',active:true,email:'staff@example.invalid'}],
                        history:[{action:'reject',reviewer:'You',post:'post',created_at:0}],suspensions:['post']
                    })[op] ?? true};
                }
            };
            window.confirm = () => true;
            await GraceRoomDesk.mount(client);
        });
        assert.equal(await page.locator('[data-view="rooms"]').isVisible(),false);
        await page.evaluate(async()=>{window.allowed=true;await GraceRoomDesk.mount(client);await GraceRoomDesk.load(client);});
        assert.equal(await page.locator('[data-view="rooms"]').isVisible(),true);
        assert.equal(await page.locator('img').count(),0);
        assert.equal(await page.locator('blockquote').count(),2);
        const click = name=>page.getByRole('button',{name,exact:true}).first().click();
        for(const name of ['Approve','Reject','Dismiss reports','Remove message','Suspend author','Suspensions','Reinstate participation','Moderators']) await click(name);
        assert.equal(await page.getByText('Revoke access').count(),1);
        await page.locator('input').fill('another@example.invalid');
        await click('Appoint moderator');
        await click('Revoke access');
        await click('Recent history');
        assert.match(await page.locator('article').innerText(),/reject/);
        const ops=await page.evaluate(()=>calls.map(c=>c.op));
        for(const op of ['appoint','revoke','approve','reject','remove','suspend','reinstate']) assert(ops.includes(op));
        await page.evaluate(async()=>{window.owner=false;await GraceRoomDesk.load(client);});
        assert.equal(await page.getByText('Moderators').count(),0);
        await page.evaluate(async()=>{window.allowed=false;await GraceRoomDesk.load(client);});
        assert.equal(await page.locator('article').count(),0);
        await page.evaluate(()=>notify('SIGNED_OUT'));
        assert.equal(await page.locator('#room-desk').innerText(),'');
        console.log('PASS: isolated dashboard, hostile text, review actions, owner controls and session denial');
    } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
