import test from 'node:test';import assert from 'node:assert/strict';import{parseAwardsPage}from'../scripts/source/awards.mjs';
test('award evidence keeps issuance separate from classification and record history',()=>{
 const html='<table id="ctl00_mainContent_gvAwards"><tr><th>Award</th><th>Event</th><th>Round</th><th>Score</th><th>Issued</th></tr><tr><td>White</td><td><a href="ViewResults.aspx?id=abc">Club shoot</a></td><td>Newcastle</td><td>500</td><td><input type="checkbox" disabled checked></td></tr></table><table id="ctl00_mainContent_gvClassifications"><tr><th>Award</th><th>Issued</th></tr><tr><td>Master Bowman</td><td>2023</td></tr></table>';
 const p=parseAwardsPage(html);assert.equal(p.rows.length,2);assert.equal(p.rows[0].issued_confirmed,true);assert.equal(p.rows[0].issued_date,null);assert.equal(p.rows[1].issued_year,2023);assert.equal(p.rows[1].category,'classification_history');assert.equal(p.rows[1].issued_confirmed,null);assert.equal(p.rows[0].source_links[0],'https://archersdiary.com/ViewResults.aspx?id=abc');
});
test('unknown award columns are held, not positionally guessed',()=>{assert.equal(parseAwardsPage('<table id="ctl00_mainContent_gvAwards"><tr><th>Award</th><th>Mystery</th></tr><tr><td>Gold</td><td>1</td></tr></table>').review.length,1);});

test('a published record with missing round retains missing metadata rather than inventing a label',()=>{const p=parseAwardsPage('<table id="ctl00_mainContent_gvRecords"><tr><th>Date</th><th>Class</th><th>Division</th><th>Level</th><th>Record</th><th>Score</th></tr><tr><td>27/11/2016</td><td>50+</td><td>Compound</td><td>Club</td><td></td><td>598</td></tr></table>');assert.equal(p.rows[0].label,null);assert.equal(p.rows[0].round_name,null);assert.equal(p.rows[0].score,598);assert.equal(p.rows[0].record_date,'2016-11-27');});

test('event claims retain award count, distance and claim history',async()=>{
 const {parseEventClaims}=await import('../scripts/source/awards.mjs');
 const rows=parseEventClaims('<table><tr><th colspan="3">Performance Awards</th></tr><tr><td>Archer, Test</td><td>Bronze All Gold 30m x 2</td><td>Previously claimed 4/09/2022</td></tr></table>');
 assert.deepEqual(rows,[{archer:'Archer, Test',label:'Bronze All Gold',distance:30,count:2,claimStatus:'Previously claimed 4/09/2022',category:'Performance Awards'}]);
});
