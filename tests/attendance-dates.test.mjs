import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const Q=createRequire(import.meta.url)('../intelligence.js');
test('first club shoot is positive attendance, with registrations retained separately',()=>{
 const rows=[{event_date:'2020-03-01',score:0},{event_date:'2020-02-29',score:12},{event_date:'2020-01-01',score:0},{event_date:'2020-02-29',score:0}];
 const original=structuredClone(rows);
 assert.deepEqual(Q.attendanceDates(rows),{firstSeen:'2020-02-29',lastSeen:'2020-02-29',firstRegistration:'2020-01-01',lastRegistration:'2020-03-01'});
 assert.deepEqual(rows,original);
});
test('no positive result has unknown attendance dates; invalid dates are excluded',()=>{
 assert.deepEqual(Q.attendanceDates([{event_date:'2020-02-30',score:10},{event_date:'2020-02-29',score:0}]),{firstSeen:null,lastSeen:null,firstRegistration:'2020-02-29',lastRegistration:'2020-02-29'});
});
