const {test}=require('node:test');
const assert=require('node:assert/strict');
const read=name=>require('node:fs').readFileSync(require('node:path').join(__dirname,'..',name),'utf8');
test('Google Play billing disclosures distinguish manual plans, renewal and deletion',()=>{
 for(const page of ['pricing','index','faq','refund-policy','account-deletion','privacy']){
   const html=read(page+'.html');
   assert.match(html,/Google Play/);
   assert.doesNotMatch(html,/Under the current workflow, subscriptions do not renew automatically/);
 }
 assert.match(read('privacy.html'),/token hash/);
 assert.match(read('privacy.html'),/room alias/);
 assert.match(read('refund-policy.html'),/cancelled before the trial ends/);
});
test('Moderation stays hidden until authorised and renders messages as text',()=>{
 assert.match(read('developer/index.html'),/data-view="rooms" hidden/);
 assert.match(read('js/developer-rooms.js'),/can_review/);
 assert.doesNotMatch(read('js/developer-rooms.js'),/innerHTML|insertAdjacentHTML|service_role/);
});
