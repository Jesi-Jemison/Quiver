import test from 'node:test';import assert from 'node:assert/strict';
import{reviewDigest,privateReviewSummary}from'../scripts/source/calculation-review.mjs';
test('review fingerprint detects changed private evidence and is independent of row/key ordering',()=>{
 const r={run_id:'fixture',source_version:1,summary_changes:[{member_number:'000002',stored_attended:2,calculated_attended:3},{member_number:'000001',stored_attended:0,calculated_attended:1}]};
 assert.equal(reviewDigest(r),reviewDigest({...r,summary_changes:[...r.summary_changes].reverse()}));
 assert.notEqual(reviewDigest(r),reviewDigest({...r,source_version:2}));
 assert.notEqual(reviewDigest(r),reviewDigest({...r,summary_changes:[{...r.summary_changes[0],calculated_attended:5}]}));
 const safe=JSON.stringify(privateReviewSummary(r));assert.ok(!safe.includes('000001'));assert.ok(!safe.includes('000002'));
});
