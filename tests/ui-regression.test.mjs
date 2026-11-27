import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
const source=fs.readFileSync(new URL("../app.js",import.meta.url),"utf8");
function harness(){
  const elements=new Map();
  const make=()=>({innerHTML:"",textContent:"",isConnected:true,open:false,events:{},classList:{add(){},remove(){},toggle(){}},setAttribute(){},removeAttribute(){},addEventListener(name,fn){this.events[name]=fn;},querySelector(){return make();},querySelectorAll(){return [];},append(child){this.child=child;},focus(){this.focused=true;},remove(){this.isConnected=false;},showModal(){this.open=true;},close(){this.open=false;this.events.close?.();},getBoundingClientRect(){return {left:0,right:100,top:0,bottom:100};}});
  const doc={querySelector(s){if(!elements.has(s))elements.set(s,make());return elements.get(s);},querySelectorAll(){return [];},createElement:make,body:make(),activeElement:make()};
  const ctx=vm.createContext({document:doc,window:{matchMedia:()=>({matches:false})},localStorage:{getItem:()=>null},Intl,URL,URLSearchParams,console,setTimeout,clearTimeout,Option:class{},CSS:{escape:s=>s}});
  vm.runInContext(source.replace(/\nstart\(\);\s*$/,""),ctx);
  vm.runInContext(`state.view="member-detail";state.selectedMember="123456";state.data={localMode:true,meta:{snapshot_through:"2026-11-22"},members:[{member_number:"123456",name:"Test Archer",score_distribution:{},verified_arrows:3,lifetime_attended_events:1}],events:[{event_key:"test-event",event_name:"Test shoot",event_date:"2026-11-22",registered_count:1,attended_count:1}],results:[{member_number:"123456",member_name:"Test Archer",event_key:"test-event",event_name:"Test shoot",event_date:"2026-11-22",score:20,division:"Recurve",class_name:"Open",round_name:"Test round"}],milestones:[],milestone_catalogue:[],scorecards:[{card_id:"test-card",event_key:"test-event",event_name:"Test shoot",event_date:"2026-11-22",member_name:"Test Archer",member_number:"123456",expanded_end_count:1}],ends:[{card_id:"test-card",end_number:1,line_number:1,arrow_1:"X",arrow_2:"M",arrow_3:null,end_score:10}]};`,ctx);
  return {ctx,doc,elements,run:(code)=>vm.runInContext(code,ctx)};
}
test("member profile and approved Archer Profile render without collection selector failure",()=>{
 const h=harness();h.run('renderMemberProfile("123456")');
 assert.match(h.elements.get("#content").innerHTML,/Test Archer/);
 h.run('state.session={user:{id:"test-user"}};state.myArcher={claim_status:"approved",member_number:"123456"};state.view="my-archer";renderMyArcher()');
 assert.match(h.elements.get("#content").innerHTML,/Your account is linked/);
 assert.match(h.elements.get("#content").innerHTML,/Test Archer/);
});
test("Members badge shows the total club count",()=>{
 const h=harness();h.run('state.data.homeSummary={kpis:{member_count:216}};updateMemberCount()');
 assert.equal(h.elements.get("#nav-member-count").textContent,"216");
});
test("scorecard popup leaves the originating profile and selection unchanged",async()=>{
 const h=harness();await h.run('openStoredScorecard("test-event","123456","")');
 assert.equal(h.run('state.view'),"member-detail");
 assert.equal(h.run('state.selectedMember'),"123456");
 const dialog=h.doc.body.child;assert.equal(dialog.open,true);assert.match(dialog.innerHTML,/Close scorecard/);dialog.close();assert.equal(dialog.isConnected,false);assert.equal(h.doc.activeElement.focused,true);
 // The generated viewer has native modal semantics, Close, and accurate arrow marks.
 const body=h.run('scorecardModalContents(state.data.scorecards[0],state.data.ends)');
 assert.match(body,/Arrow score X/);assert.match(body,/Arrow score M/);
 assert.match(body,/data-modal-layout="target"/);
});
test("event detail separates filters, grouping, sorting and display; no inline selected scorecard",async()=>{
 const h=harness();h.run('state.selectedEvent="test-event";state.view="event-detail"');
 await h.run('renderEventDetail("test-event")');
 const html=h.elements.get("#content").innerHTML;
 assert.match(html,/Filter results/);assert.match(html,/<legend>Group by<\/legend>/);
 assert.match(html,/<legend>Sort by<\/legend>/);assert.match(html,/<legend>Display<\/legend>/);
 assert.doesNotMatch(html,/id="selected-scorecard"/);
});
test("calendar provides grid and responsive month agenda",()=>{
 const h=harness();h.run('state.calendarMonth="2026-11";state.calendarEvents=[];state.calendarResponses=[];renderCalendar()');
 const html=h.elements.get("#content").innerHTML;
 assert.match(html,/calendar-agenda/);assert.match(html,/Sunday, 22 Nov|Sunday 22 Nov/);assert.match(html,/Test shoot/);
});
test("no single-element forEach selectors remain",()=>assert.doesNotMatch(source,/(?<!\$)\$\([^()]*\)\.forEach/));
