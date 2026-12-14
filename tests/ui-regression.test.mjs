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
  vm.runInContext(fs.readFileSync(new URL("../intelligence.js",import.meta.url),"utf8"),ctx);
  vm.runInContext(source.replace(/\nstart\(\);\s*$/,""),ctx);
  vm.runInContext(`state.view="member-detail";state.selectedMember="123456";state.data={localMode:true,meta:{snapshot_through:"2026-11-22"},members:[{member_number:"123456",name:"Test Archer",score_distribution:{},verified_arrows:3,lifetime_attended_events:1}],events:[{event_key:"test-event",event_name:"Test shoot",event_date:"2026-11-22",registered_count:1,attended_count:1}],results:[{member_number:"123456",member_name:"Test Archer",event_key:"test-event",event_name:"Test shoot",event_date:"2026-11-22",score:20,division:"Recurve",class_name:"Open",round_name:"Test round"}],milestones:[],milestone_catalogue:[],scorecards:[{card_id:"test-card",event_key:"test-event",event_name:"Test shoot",event_date:"2026-11-22",member_name:"Test Archer",member_number:"123456",expanded_end_count:1}],ends:[{card_id:"test-card",end_number:1,line_number:1,arrow_1:"X",arrow_2:"M",arrow_3:null,end_score:10}]};`,ctx);
  return {ctx,doc,elements,run:(code)=>vm.runInContext(code,ctx)};
}

test('source header division is a fallback beneath explicit reviewed overrides',()=>{
 const h=harness();h.run('state.data.results[0].result_id="r1";state.sourceFacts={rows:{r1:{competition_division:"DIV 3"}}};state.classificationProjection={competition:[]};');
 assert.equal(h.run('competitionDivisionFor(state.data.results[0])'),'DIV 3');
 h.run('state.classificationProjection.competition=[{event_key:"test-event",round_name:"Test round",competition_division:"DIV 2",effective_from:"2020-01-01"}];');
 assert.equal(h.run('competitionDivisionFor(state.data.results[0])'),'DIV 2');
 h.run('state.classificationProjection.competition.push({...state.classificationProjection.competition[0],competition_division:"DIV 1"});');
 assert.equal(h.run('competitionDivisionFor(state.data.results[0])'),'Conflicting assignments');
});
test('event target details preserve repeated-distance faces and restrict League editing',()=>{
 const h=harness();h.run('state.sourceFacts={events:{"test-event":{shoot_type:"non_league",source_shoot_type:"non_league"}},stages:{a:{event_key:"test-event",member_name:"Test Archer",card_id:"c",stage_index:1,distance_m:20,target_face_raw:"WA 122cm",end_count:5},b:{event_key:"test-event",member_name:"Test Archer",card_id:"c",stage_index:2,distance_m:20,target_face_raw:"WA 80cm",end_count:5}}};');
 const html=h.run('eventSourcePanel("test-event")');assert.match(html,/WA 122cm/);assert.match(html,/WA 80cm/);assert.doesNotMatch(html,/event-league-form/);
 h.run('state.isDataMage=true;state.session={user:{id:"fixture"}};state.data.localMode=false;');
 assert.match(h.run('eventSourcePanel("test-event")'),/Save event type/);
});
test('Data intelligence opens bounded independent sections without loading whole historical tables',async()=>{
 const h=harness();vm.runInContext(fs.readFileSync(new URL('../intelligence-workspace.js',import.meta.url),'utf8'),h.ctx);
 h.run('state.isDataMage=true;state.session={user:{id:"fixture"}};state.data.localMode=false;');
 const calls=[];h.ctx.testRpc=async(name,args)=>{calls.push([name,args.p_section]);if(args.p_section==='sources')throw Error('canceling statement due to statement timeout');return {jobs:[],classifications:[],bow_mappings:[],scoring:[],job_counts:{queued:615},published_versions:0};};
 h.ctx.testLoad=()=>{throw Error('Whole-table read during initial load');};
 await h.run('QuiverWorkspace.render({state,content,esc,number,dateLabel,rpc:testRpc,loadTable:testLoad,notify:()=>{}})');
 const html=h.elements.get('#content').innerHTML;assert.equal(calls.length,3);assert.match(html,/Narrow the filters/);assert.match(html,/615 queued jobs/);assert.doesNotMatch(html,/migrations must be applied/);
});

test("club lab rejects members and blocks preview writes before network access",async()=>{
 const h=harness();let calls=0;h.ctx.fetch=async()=>{calls++;return {ok:true,json:async()=>({rows:[],total:0,next_offset:null})};};
 await assert.rejects(h.run('labRpc("quiver_lab_read",{})'),/sign-in required/);
 h.run('state.session={access_token:"synthetic",user:{id:"test"}};state.currentRole="member";state.isAdmin=true;');
 await assert.rejects(h.run('labRpc("quiver_lab_read",{})'),/sign-in required/);assert.equal(calls,0);
 h.run('state.currentRole="organizer";state.config={supabaseUrl:"https://review.example.invalid",supabaseAnonKey:"synthetic",writeEnabled:false};');
 await h.run('labRpc("quiver_lab_read",{p_kind:"results"})');assert.equal(calls,1);
 await assert.rejects(h.run('labRpc("quiver_ingest_request",{p_scope:{mode:"latest-three"}},true)'),/read-only/);assert.equal(calls,1);
 await assert.rejects(h.run('labRpc("quiver_ingest_claim",{})'),/Unsupported/);
});
test("member profile and approved Archer Profile render without collection selector failure",()=>{
 const h=harness();h.run('renderMemberProfile("123456")');
 assert.match(h.elements.get("#content").innerHTML,/Test Archer/);
 h.run('state.session={user:{id:"test-user"}};state.myArcher={claim_status:"approved",member_number:"123456"};state.view="my-archer";renderMyArcher()');
 assert.match(h.elements.get("#content").innerHTML,/Your account is linked/);
 assert.match(h.elements.get("#content").innerHTML,/Test Archer/);
});
test("Members sidebar label has no count badge",()=>{
 const index=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
 assert.match(index,/id="members-nav"/);assert.doesNotMatch(index,/id="nav-member-count"/);
 assert.doesNotMatch(source,/function updateMemberCount/);
});
test("member directory combines Bow Type, club Division, Gender and Class without conflating fields",()=>{
 const h=harness();
 h.run('state.data.members[0].last_gender="Female";state.data.results[0].result_id="r1";state.sourceFacts={rows:{r1:{competition_division:"DIV 3"}}};');
 const groups=h.run('groupDirectoryMembers(state.data.members,new Map([["123456",{recentDivision:"Recurve",latestClass:"Open"}]]),state.data.results,["bow","division","gender","class_name"])');
 assert.equal(groups.length,1);
 assert.equal(groups[0].label,'Bow Type: Recurve / Club Division: DIV 3 / Gender: Female / Class: Open');
 h.run('state.classificationProjection={competition:[{event_key:"test-event",round_name:"Test round",competition_division:"DIV 2",effective_from:"2020-01-01"}]};');
 const reviewed=h.run('groupDirectoryMembers(state.data.members,new Map([["123456",{recentDivision:"Recurve",latestClass:"Open"}]]),state.data.results,["division"],new Map([["123456","DIV 3"]]))');
 assert.equal(reviewed[0].label,'Club Division: DIV 2');
 h.run('state.classificationProjection={competition:[]};');
 h.run('state.memberGroupFields=["bow","division","gender","class_name"];state.view="members";renderMembers()');
 assert.match(h.elements.get('#content').innerHTML,/Group members \(select more than one\)/);
 assert.match(h.elements.get('#content').innerHTML,/Club Division: DIV 3/);
});
test("member directory division projection follows every API page before grouping",async()=>{
 const h=harness();let calls=0;
 h.ctx.fetch=async(_url,options)=>{calls++;const offset=JSON.parse(options.body).p_offset;return {ok:true,json:async()=>offset===0?{rows:[{member_number:"other",competition_division:"DIV 1"}],next_offset:250}:{rows:[{member_number:"123456",competition_division:"DIV 3"}],next_offset:null}};};
 h.run('state.data.localMode=false;state.config={supabaseUrl:"https://example.invalid",supabaseAnonKey:"test"};state.view="members";');
 await h.run('loadMemberDirectoryDivisions()');
 assert.equal(calls,2);
 assert.equal(h.run('state.memberDirectoryDivisions.get("123456")'),'DIV 3');
 assert.match(h.elements.get('#content').innerHTML,/Source loading|Member directory/);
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
test("event results use source classifications and omit the individual results and stages column",async()=>{
 const h=harness();
 h.run('state.data.results[0].result_id="r1";state.data.results[0].classification="Black";state.sourceFacts={rows:{r1:{competition_division:"DIV 2"}}};');
 const table=h.run('renderResultMembers(summarizeResultRows(state.data.results))');
 assert.match(table,/<th>Classification<\/th>/);
 assert.match(table,/<td>Black<\/td>/);
 assert.doesNotMatch(table,/Individual results|Recorded result total/);
 h.run('state.data.results[0].classification="n/a";');
 assert.match(h.run('renderResultMembers(summarizeResultRows(state.data.results))'),/<td>\u2013<\/td>/);
 h.run('state.data.events[0].no_show_count=0;state.data.results.push({member_number:"567890",member_name:"Absent",event_key:"test-event",score:0},{member_number:"567890",member_name:"Absent",event_key:"test-event",score:0});');
 await h.run('renderEventDetail("test-event")');
 assert.match(h.elements.get('#content').innerHTML,/1 no-shows/);
 assert.doesNotMatch(h.elements.get('#content').innerHTML, /id="event-detail-round"/);
});

test("full-day target draws arrow shapes and stacks Xs within the ten bar",()=>{
 const h=harness();
 const html=h.run('fullDayScorecard([{end_id:"a",arrow_1:"X",arrow_2:"10",arrow_3:"6"}])');
 assert.match(html,/10s: 1 &middot; Xs: 1/);
 assert.match(html,/class="inner-ten"/);
 assert.match(html,/<path d="M0 0 7 -2/);
});

test("calendar provides grid and responsive month agenda",()=>{
 const h=harness();h.run('state.calendarMonth="2026-11";state.calendarEvents=[];state.calendarResponses=[];renderCalendar()');
 const html=h.elements.get("#content").innerHTML;
 assert.match(html,/calendar-agenda/);assert.match(html,/Sunday, 22 Nov|Sunday 22 Nov/);assert.match(html,/Test shoot/);
});
test("no single-element forEach selectors remain",()=>assert.doesNotMatch(source,/(?<!\$)\$\([^()]*\)\.forEach/));

test("global filters consistently change membership, active, events, arrows and accuracy",()=>{
 const h=harness();
 h.run(`state.data={localMode:true,meta:{snapshot_through:"2026-11-22"},members:[{member_number:"a"},{member_number:"b"},{member_number:"c"}],events:[{event_key:"e1",event_date:"2025-11-20"},{event_key:"e2",event_date:"2026-01-10"},{event_key:"e3",event_date:"2026-06-10"}],results:[
 {member_number:"a",event_key:"e1",event_date:"2025-11-20",division:"Recurve",class_name:"Open",gender:"Female",score:80,verified_arrows:10,verified_arrow_points:80,round_name:"R"},
 {member_number:"a",event_key:"e2",event_date:"2026-01-10",division:"Compound",class_name:"50+",gender:"Female",score:140,verified_arrows:20,verified_arrow_points:140,round_name:"R"},
 {member_number:"b",event_key:"e2",event_date:"2026-01-10",division:"Compound",class_name:"Open",gender:"Male",score:0,verified_arrows:0,verified_arrow_points:0,round_name:"R"}]};`);
 const all=h.run('dashboardModel(state.data,{from:"",to:"",division:"All",class_name:"All",gender:"All"})');
 assert.equal(all.totalMembers,3);assert.equal(all.active,1);assert.equal(all.events.length,3);assert.equal(all.arrows,30);assert.equal(all.accuracy,220/300);
 const compound=h.run('dashboardModel(state.data,{division:"Compound",class_name:"All",gender:"All"})');
 assert.equal(compound.totalMembers,2);assert.equal(compound.active,1);assert.equal(compound.events.length,1);assert.equal(compound.arrows,20);assert.equal(compound.accuracy,.7);
 const female=h.run('dashboardModel(state.data,{division:"All",class_name:"Open",gender:"Female",from:"2025-01-01",to:"2025-12-31"})');
 assert.equal(female.totalMembers,1);assert.equal(female.active,1);assert.equal(female.events.length,1);assert.equal(female.arrows,10);assert.equal(female.accuracy,.8);assert.equal(female.divisionRows[0].name,"Recurve");
 const empty=h.run('dashboardModel(state.data,{gender:"Other",class_name:"All",division:"All"})');
 assert.equal(empty.totalMembers,0);assert.equal(empty.active,0);assert.equal(empty.events.length,0);assert.equal(empty.arrows,0);assert.equal(empty.accuracy,null);
});
test("histogram counts M as zero, X as ten and ignores blanks and other rounds",()=>{
 const h=harness();h.run(`state.data.results[0].round_name="Test round";state.data.ends[0].round_name="Test round";state.data.ends[0].verification="Verified";state.data.ends.push({card_id:"test-card",round_name:"Other",verification:"Verified",arrow_1:"10"});`);
 const stats=h.run('localDashboardHistogram(state.data,{division:"All",class_name:"All",gender:"All"})');
 assert.equal(stats.misses,1);assert.equal(stats.bins[0].count,1);assert.equal(stats.xs,1);assert.equal(stats.bins[10].count,1);
 assert.equal(stats.bins.reduce((n,b)=>n+b.count,0),2);
});
test("overview contains five filtered metrics and one activity visualisation",()=>{
 const h=harness();h.run('state.view="overview";renderOverview()');
 const html=h.elements.get("#content").innerHTML;
 assert.match(html,/Filter the dashboard/);assert.match(html,/dashboard-gender/);assert.doesNotMatch(html,/id="dashboard-from"/);assert.doesNotMatch(html,/id="dashboard-to"/);
 h.run('state.dashboardFilters={...dashboardFilters(),year:"Custom"};renderOverview();');
 assert.match(h.elements.get('#content').innerHTML,/id="dashboard-from"/);assert.match(h.elements.get('#content').innerHTML,/id="dashboard-to"/);
 for(const label of ["Members attended","Memberships (Active)","Events","Accuracy","Arrows"])assert.ok(html.includes(label));
 assert.equal((html.match(/Active members over time/g)||[]).length,1);
 assert.doesNotMatch(html,/Active members per year/);assert.match(html,/bow-bar-chart/);
});

test("event cards and table hide the source ID while preserving the event key",()=>{
 const h=harness();h.run('state.data.events[0].event_id="hidden-source-id";');
 for(const call of ['eventListCard(state.data.events[0])','eventCard(state.data.events[0])','(state.eventLayout="table",renderEventCollection(state.data.events))']){
   const html=h.run(call);assert.doesNotMatch(html,/hidden-source-id/);assert.match(html,/data-event="test-event"/);
 }
});
test("event cards keep scorecards off the card and upcoming cards have no Results button",()=>{
 const h=harness();h.run('state.data.events[0].results_url="https://archersdiary.com/ViewResults.aspx?id=test";state.data.results[0].scorecard_url="https://archersdiary.com/ViewScorecard.aspx?id=test";');
 const recorded=h.run('eventListCard(state.data.events[0],false)');assert.match(recorded,/>Results<\/button>/);assert.doesNotMatch(recorded,/event-scorecards-button|Scorecards/);assert.match(recorded,/diary-icon-only/);
 const upcoming=h.run('eventListCard(state.data.events[0],true)');assert.doesNotMatch(upcoming,/>Results<\/button>/);assert.doesNotMatch(upcoming,/event-scorecards-button|Scorecards/);assert.match(upcoming,/Open event on Archer&#39;s Diary/);
 const resultLinks=h.run('resultScorecardLinks(state.data.results)');assert.match(resultLinks,/scorecard-icon-button/);assert.match(resultLinks,/archers-diary-mark/);assert.doesNotMatch(resultLinks,/<span>Scorecard<\/span>/);
});
test("result groups are collapsible and preserve collapsed state on rerender",async()=>{
 const h=harness();h.run('state.selectedEvent="test-event";state.view="event-detail";state.groupBy="division";state.collapsedResultGroups=new Set([JSON.stringify(["test-event","division","Recurve"])]);');
 await h.run('renderEventDetail("test-event")');
 const html=h.elements.get("#content").innerHTML;
 assert.match(html,/<details class="result-group"/);assert.match(html,/<summary><h2>Recurve/);
 assert.doesNotMatch(html.match(/<details class="result-group"[^>]*>/)[0],/\sopen(?:\s|>)/);
});
test("profile action links use proportionate icons and text in Register, Sign In, Upcoming order",()=>{
 const h=harness();const html=h.run('archerDiaryLinks()');
 assert.match(html,/Registration%20Clipboard/);assert.match(html,/Sign-In%20Badge/);
 for(const label of ["Register","Sign In","Upcoming Events"])assert.ok(html.includes('<span>'+label+'</span>'));
 assert.ok(html.indexOf("EventEnrol.aspx")<html.indexOf("docs.google.com/forms"));
 assert.ok(html.indexOf("docs.google.com/forms")<html.indexOf("UpcomingEvents.aspx"));
 assert.doesNotMatch(h.run('controlIcon("ticket")'),/m10 16 3 3 5-6/);
 assert.doesNotMatch(h.run('controlIcon("arrow")'),/M7 25 25 7/);
 assert.match(h.run('controlIcon("scorecard")'),/scorecards\.png/);
});

test("all historical members are visible by default and active-only uses positive in-window results",()=>{
 const h=harness();h.run(`state.memberFilters={};state.data.members.push({member_number:"654321",name:"Past Archer",last_attended:"2020-01-01",score_distribution:{}});state.data.results.push({member_number:"654321",event_key:"past",event_date:"2020-01-01",score:20});renderMembers()`);
 const html=h.elements.get("#content").innerHTML;assert.match(html,/Past Archer/);assert.match(html,/Test Archer/);assert.match(html,/Active members only/);assert.doesNotMatch(html,/member-round|member-activity/);
 assert.equal(h.run('activeMember(state.data.members[0])'),true);
 h.run('state.memberFilters={activeOnly:true};renderMembers()');assert.doesNotMatch(h.elements.get("#content").innerHTML,/Past Archer/);
 h.run('state.data.results[0].score=0');assert.equal(h.run('activeMember(state.data.members[0])'),false);
 h.run('state.data.results[0].score=10;state.data.results[0].event_date="2027-01-01"');assert.equal(h.run('activeMember(state.data.members[0])'),false);
});
test("full-day totals combine cards, deduplicate ends and preserve X, M and blank semantics",()=>{
 const h=harness();const s=h.run(`fullDayArrowSummary([{end_id:"a",card_id:"one",arrow_1:"X",arrow_2:"M",arrow_3:"9",arrow_4:null,arrow_5:"?"},{end_id:"a",card_id:"one",arrow_1:"X"},{end_id:"b",card_id:"two",arrow_1:"10",arrow_2:"8",arrow_3:"."}])`);
 assert.equal(s.arrows,5);assert.equal(s.total,37);assert.equal(s.average,7.4);assert.equal(s.xs,1);assert.equal(s.misses,1);assert.equal(s.unknown,1);assert.equal(s.bins[10].count,2);
 h.run('state.scorecardLayout="full-day"');const html=h.run('scorecardModalContents(state.data.scorecards[0],state.data.ends,state.data.ends)');assert.match(html,/Full day scorecard/);assert.match(html,/Daily score distribution/);assert.match(html,/missing scorecards and blank slots are excluded/);
});
test("scoring face has ten correctly coloured concentric rings with misses outside",()=>{
 const h=harness();const rings=h.run('targetRings()');assert.equal((rings.match(/<circle/g)||[]).length,11);assert.match(rings,/r="70" fill="#fff"/);assert.match(rings,/r="56" fill="#202124"/);assert.match(rings,/r="42" fill="#2d9cdc"/);assert.match(rings,/r="28" fill="#ed343d"/);assert.match(rings,/r="14" fill="#ffe13a"/);
 const target=h.run('scorecardTarget(state.data.ends)');assert.match(target,/M[^<>]{0,8}outside face/);
});
test("milestone counts deduplicate repeat achievements and include members without recorded division",()=>{
 const h=harness();h.run(`state.data.milestones=[{member_number:"123456",milestone_id:"test",occurrence_date:"2025-01-01"},{member_number:"123456",milestone_id:"test",occurrence_date:"2026-01-01"}]`);assert.equal(h.run('milestoneEarners("test").length'),1);
});
test("computed attendance milestones exclude zero scores and duplicate rounds and future events",()=>{
 const h=harness();h.run(`state.data.milestone_catalogue=[{milestone_id:"SWFA-001",threshold:"1"},{milestone_id:"SWFA-002",threshold:"5"}];state.data.results.push({...state.data.results[0],round_name:"Second round"},{member_number:"123456",event_key:"no-show",event_date:"2026-10-01",score:0},{member_number:"123456",event_key:"future",event_date:"2027-01-01",score:30})`);
 const earned=h.run('derivedMilestoneEvidence()');assert.equal(earned.length,1);assert.equal(earned[0].milestone_id,"SWFA-001");assert.equal(earned[0].occurrence_date,"2026-11-22");
});
test("members, results and profiles share the default avatar helper",()=>{
 const h=harness();assert.match(h.run('memberAvatar({last_gender:"Male"})'),/member-avatar-male/);assert.match(h.run('memberAvatar({last_gender:"Female"})'),/member-avatar-female/);assert.match(h.run('memberAvatar({})'),/member-avatar-neutral/);
 h.run('renderMembers()');assert.match(h.elements.get("#content").innerHTML,/member-avatar/);
});
test("coverage is sidebar-only and source links are icon-only with accessible names",()=>{
 const h=harness();assert.doesNotMatch(h.run('head("Test","Description")'),/snapshot-label/);const html=h.run('archersDiaryLink("https://archersdiary.com/ViewResults.aspx?id=test","Original results")');assert.match(html,/aria-label="results on Archer['\u2019]s Diary"/);assert.doesNotMatch(html,/<span>Original/);
 const index=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");assert.doesNotMatch(index,/id="snapshot-pill"/);assert.match(index,/sidebar-collapse/);
});
test("database changes go through the reviewed RPC flow and show dependencies",()=>{
 assert.match(source,/quiver_prepare_admin_change/);assert.match(source,/quiver_review_admin_change/);assert.match(source,/quiver_commit_admin_change/);assert.match(source,/Affected relationships/);assert.match(source,/data-db-null/);assert.doesNotMatch(source,/method:"DELETE"/);
 const h=harness();assert.equal(h.run('databaseFieldType("score",42)'),"number");assert.equal(h.run('databaseFieldType("event_date",null)'),"date");assert.equal(h.run('databaseFieldType("enabled",false)'),"boolean");
});

test("milestone uploads use the form identifier, immutable paths and confirmed persisted rows",async()=>{
 const h=harness();let serial=0;const calls=[];
 h.ctx.crypto={randomUUID:()=>"fixture-"+(++serial)};
 h.ctx.fetch=async(url,options)=>{calls.push({url,options});if(options.method==="PATCH")return {ok:true,json:async()=>[{milestone_id:"SWFA-001",...JSON.parse(options.body)}]};return {ok:true};};
 h.run('state.isDataMage=true;state.session={access_token:"fixture"};state.config={supabaseUrl:"https://fixture.invalid",supabaseAnonKey:"fixture"};state.data.milestone_catalogue=[{milestone_id:"SWFA-001",badge_url:null}];renderMilestones=()=>{};');
 h.ctx.input={dataset:{milestoneUpload:"SWFA-001"},files:[{name:"same.png",type:"image/png",size:100}],disabled:false};
 await h.run('uploadMilestoneArtwork(input)');await h.run('uploadMilestoneArtwork(input)');
 const uploads=calls.filter(c=>c.options.method==="POST");assert.equal(uploads.length,2);assert.notEqual(uploads[0].url,uploads[1].url);assert.ok(!uploads[0].options.headers['x-upsert']);
 assert.ok(h.run('state.data.milestone_catalogue[0].badge_url').includes('fixture-2'));
 for(const call of calls.filter(c=>c.options.method==="PATCH"))assert.equal(call.options.headers.prefer,'return=representation');
});

test("a zero-row artwork update is reported as a failed save",async()=>{
 const h=harness();h.ctx.crypto={randomUUID:()=>"fixture"};h.ctx.fetch=async(url,options)=>options.method==="PATCH"?{ok:true,json:async()=>[]}:{ok:true};
 h.run('state.isDataMage=true;state.session={access_token:"fixture"};state.config={supabaseUrl:"https://fixture.invalid",supabaseAnonKey:"fixture"};state.data.milestone_catalogue=[{milestone_id:"SWFA-001",badge_url:null}];renderMilestones=()=>{};');
 h.ctx.input={dataset:{milestoneUpload:"SWFA-001"},files:[{name:"icon.png",type:"image/png",size:100}],disabled:false};
 await h.run('uploadMilestoneArtwork(input)');assert.equal(h.run('state.data.milestone_catalogue[0].badge_url'),null);assert.match(h.elements.get('#toast').textContent,/not saved/);
});

test("year and chart totals render accessible hover controls and a non-hover summary",()=>{
 const h=harness();h.run('state.dashboardHistogram={key:dashboardHistogramKey(dashboardFilters()),bins:[{label:"10",count:2}],misses:0,xs:1};renderOverview();');
 const html=h.elements.get('#content').innerHTML;assert.match(html,/id="dashboard-year"/);assert.match(html,/Custom range/);assert.match(html,/data-chart-total="10: 2 verified arrows"/);assert.match(html,/tabindex="0" role="button"/);assert.match(html,/class="sr-only chart-accessible-summary"/);assert.match(html,/Arrow score totals/);assert.doesNotMatch(html,/<details class="chart-summary"/);assert.doesNotMatch(html,/<summary>Bow Type totals<\/summary>/);
 const bows=h.run('bowDivisionColumns([{name:"Recurve",count:3}])');assert.match(bows,/data-chart-total="Recurve: 3 members"/);assert.doesNotMatch(bows,/<details/);assert.match(bows,/chart-accessible-summary/);
});

test("historical recent profile window and inclusive membership display remain independent of today",()=>{
 const h=harness();h.run('state.data.results[0].event_date="2020-02-29";renderMemberProfile("123456");');
 const html=h.elements.get('#content').innerHTML;assert.match(html,/1 day \(same day\)/);assert.match(html,/2019/);assert.match(html,/2020/);assert.match(html,/Window ends at this member/);assert.match(html,/All-time baseline/);
});

test("production-backed previews block data writes before a request is sent",async()=>{
 const h=harness();let requests=0;h.ctx.fetch=async()=>{requests++;throw Error('Unexpected mutation');};
 h.run('state.isDataMage=true;state.session={access_token:"fixture"};state.config={writeEnabled:false};');
 await assert.rejects(()=>h.run('adminRpc("quiver_prepare_admin_change",{})'),/preview is read-only/);
 h.ctx.input={dataset:{milestoneUpload:"SWFA-001"},files:[{name:"icon.png",type:"image/png",size:10}]};
 await h.run('uploadMilestoneArtwork(input)');assert.equal(requests,0);
 let prevented=0;h.ctx.submitEvent={preventDefault(){prevented++;}};
 await h.run('signUp(submitEvent)');await h.run('requestArcherProfile(submitEvent)');await h.run('uploadArcherAvatar(submitEvent)');await h.run('createCalendarEvent(submitEvent)');
 assert.equal(prevented,4);assert.equal(requests,0);
});

test("configuration loading retains preview isolation and sends only user JWTs as bearer tokens",async()=>{
 const h=harness();h.ctx.fetch=async()=>({ok:true,json:async()=>({supabaseUrl:"https://fixture.supabase.co",supabaseAnonKey:"sb_publishable_fixture",writeEnabled:false})});
 await h.run('getConfig()');assert.equal(h.run('state.config.writeEnabled'),false);assert.throws(()=>h.run('requireWritableBackend()'),/preview is read-only/);
 assert.equal(h.run('databaseHeaders().authorization'),undefined);assert.equal(h.run('databaseHeaders().apikey'),'sb_publishable_fixture');
 h.run('state.session={access_token:"user-jwt"}');assert.equal(h.run('databaseHeaders().authorization'),'Bearer user-jwt');
});

test('an archive event with no imported results says awaiting results',()=>{
  const h=harness();h.run('state.data.events[0].registered_count=0;state.data.events[0].attended_count=0;state.data.results=[];');
  const html=h.run('eventListCard(state.data.events[0],false)');
  assert.match(html,/Awaiting results/);assert.doesNotMatch(html,/Results recorded|>Results<\/button>/);
});

test('event native score and award panels distinguish adjusted totals and unissued evidence',()=>{
 const h=harness();h.run('state.data.results=[{result_id:"native",event_key:"e",member_name:"Fixture",round_name:"Newcastle",score:720}];state.sourceFacts={rows:{native:{source_actual_score:600,source_adjusted_total:720,source_handicap:40,source_allowance:120,source_rank:null}},awards:{e:[{member_name:"Fixture",category:"target_award",label:"White",round_name:"Newcastle",score:600,issued_confirmed:false}]}};');
 const native=h.run('nativeScoreFactsPanel("e")');assert.match(native,/Actual points/);assert.match(native,/>720</);assert.match(native,/>600</);assert.match(native,/Not published/);
 const awards=h.run('eventAwardEvidencePanel("e")');assert.match(awards,/Not marked issued/);assert.match(awards,/not proof of an award issued/);
});

test("annual observed tenure chart exposes exact counts and keeps gaps missing",()=>{
 const h=harness();
 h.run('state.dashboardHistogram={key:dashboardHistogramKey(dashboardFilters()),bins:[],misses:0,xs:0};renderOverview();');
 const html=h.elements.get('#content').innerHTML;
 assert.match(html,/Average observed tenure by year/);
 assert.doesNotMatch(html,/<summary>Exact values/);assert.match(html,/tenure-point-value/);assert.match(html,/tenure-point-count/);
 assert.match(html,/Observed tenure by calendar year/);
 assert.match(html,/Active members/);
 const gap=h.run('observedTenureChart([{year:2020,cutoff:"2020-12-31",mean_years:null,member_count:0}])');
 assert.match(gap,/Not available/);assert.doesNotMatch(gap,/<circle /);
});
test("public overview does not expose staff tenure calculations or individual history",()=>{
 const h=harness();
 h.run('state.data.publicMode=true;state.data.publicSummary={members:1,events:1};renderOverview();');
 const html=h.elements.get('#content').innerHTML;
 assert.doesNotMatch(html,/Average observed tenure|Observed tenure by calendar year/);
});

test('successful authentication survives a subsequent data-loading failure',async()=>{
 const h=harness(),saved=new Map();h.ctx.sessionStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
 h.ctx.FormData=class{get(k){return k==='email'?'fixture@example.invalid':'synthetic-password';}};
 h.ctx.fetch=async()=>({ok:true,json:async()=>({access_token:'synthetic',refresh_token:'synthetic-refresh',expires_in:3600,user:{id:'fixture'}})});
 h.run('state.config={supabaseUrl:"https://fixture.invalid",supabaseAnonKey:"fixture"};loadRemoteData=async()=>{throw Error("Data read timed out")};');
 const button={disabled:false};await h.run('signIn')({preventDefault(){},currentTarget:{querySelector(){return button;}}});
 assert.equal(button.disabled,false);assert.equal(h.run('state.session.access_token'),'synthetic');
 assert.ok(saved.has('quiverSession'));assert.match(h.elements.get('#auth-message').textContent,/Signed in, but club data/);
});
test('an expired session is renewed before data access',async()=>{
 const h=harness(),saved=new Map([['quiverSession',JSON.stringify({access_token:'expired',refresh_token:'fixture-refresh',expires_at:1})]]);
 h.ctx.sessionStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
 let calls=0;h.ctx.fetch=async(url,options)=>{calls++;assert.match(url,/grant_type=refresh_token/);assert.equal(JSON.parse(options.body).refresh_token,'fixture-refresh');return{ok:true,json:async()=>({access_token:'renewed',expires_in:3600,refresh_token:'rotated'})};};
 h.run('state.config={supabaseUrl:"https://fixture.invalid",supabaseAnonKey:"fixture"}');
 assert.equal((await h.run('restoreSession()')).access_token,'renewed');assert.equal(calls,1);assert.equal(JSON.parse(saved.get('quiverSession')).refresh_token,'rotated');
});
test('staff startup uses core tables without the expensive home RPC or unrelated coverage tables',async()=>{
 const h=harness();const tables=[];
 h.run('state.data.localMode=false;state.session={access_token:"fixture"};loadCurrentRole=async()=>"data_mage";loadMyArcher=async()=>null;loadArcherProfile=async()=>null;loadClassificationProjection=async()=>{};loadDerivedProjection=async()=>{};');
 h.ctx.captureTable=async(name)=>{tables.push(name);return name==='quiver_members'?[{member_number:'fixture'}]:[]};
 h.run('loadTable=captureTable;setData=()=>{}');await h.run('loadRemoteData()');
 assert.deepEqual(tables.sort(),['quiver_events','quiver_members','quiver_results','quiver_snapshot_meta']);
});
test('a stalled request produces a retryable error instead of hanging indefinitely',async()=>{
 const h=harness();h.ctx.fetch=()=>new Promise(()=>{});h.ctx.setTimeout=fn=>{queueMicrotask(fn);return 1};h.ctx.clearTimeout=()=>{};
 await assert.rejects(h.run('quiverFetch("https://fixture.invalid")'),/connection took too long/);
});
test('bow shares use the selected distinct-member total and event headlines use attendance',()=>{
 const h=harness();const bow=h.run('bowDivisionColumns([{name:"Recurve",count:3},{name:"Longbow",count:1}])');
 assert.match(bow,/3 · 75\.0%/);assert.match(bow,/1 · 25\.0%/);
 const card=h.run('eventCard({event_key:"test",event_name:"Test",event_date:"2020-01-01",registered_count:33,attended_count:30,no_show_count:3})');
 assert.match(card,/event-count"><b>30<\/b>attended/);assert.match(card,/33 registered/);
 const future=h.run('eventCard({event_key:"future",event_date:"2099-01-01",registered_count:3,attended_count:0})');
 assert.match(future,/not held yet/);assert.doesNotMatch(future,/>0<\/b>attended/);
});

test("rolling club division is separate from bow type and staff-only in member cards and table",()=>{
 const h=harness();
 h.run('state.view="members";state.isAdmin=true;state.frequentClubDivisions=new Map([["123456","DIV 2"]]);state.memberLayout="cards";renderMembers()');
 assert.match(h.elements.get('#content').innerHTML,/<small>Club division \(12m\)<\/small><strong>DIV 2<\/strong>/);
 assert.match(h.elements.get('#content').innerHTML,/<small>Frequent Bow Type<\/small><strong>Recurve<\/strong>/);
 h.run('state.memberLayout="table";renderMembers()');
 assert.match(h.elements.get('#content').innerHTML,/<th>Club division \(12m\)<\/th>/);
 h.run('state.frequentClubDivisions=new Map();state.memberLayout="cards";renderMembers()');
 assert.match(h.elements.get('#content').innerHTML,/<small>Club division \(12m\)<\/small><strong>Not recorded<\/strong>/);
 h.run('state.isAdmin=false;state.isDataMage=false;renderMembers()');
 assert.doesNotMatch(h.elements.get('#content').innerHTML,/<small>Club division \(12m\)<\/small>/);
});

test("member rolling average is arrow-weighted and registration baseline excludes only earlier no-shows",()=>{
 const h=harness();
 h.run(`state.data.results=[
  {member_number:"123456",event_key:"before",event_date:"2024-01-01",score:0},
  {member_number:"123456",event_key:"old",event_date:"2024-02-01",score:80,verified_arrows:10,verified_arrow_points:80,rating:"20"},
  {member_number:"123456",event_key:"recent",event_date:"2026-01-01",score:12,verified_arrows:2,verified_arrow_points:12,rating:"30"},
  {member_number:"123456",event_key:"recent",event_date:"2026-01-01",score:30,verified_arrows:10,verified_arrow_points:30,rating:"30"},
  {member_number:"123456",event_key:"after",event_date:"2026-03-01",score:0,rating:"99"},
  {member_number:"123456",event_key:"future",event_date:"2099-01-01",score:0}];`);
 const info=h.run('memberInsights("123456")');
 assert.equal(info.registered,3);assert.equal(info.attended,2);assert.equal(info.noShows,1);
 assert.equal(info.memberEvents.length,5);
 assert.equal(info.rollingPerformance.average,42/12);
 assert.equal(info.lifetimePerformance.average,122/22);
 assert.equal(info.latestRating.values[0],"30");
 assert.equal(h.run('memberArrowAverage([{score:10,verified_arrows:2,verified_arrow_points:null}]).average'),null);
 assert.equal(h.run('memberAverageLabel(null)'),"—");
});
test("member source placing displays recorded scope and never invents a ranking",()=>{
 const h=harness();
 h.run('state.frequentClubDivisions=new Map([["123456",{division:"DIV 2",placing:{date:"2026-11-22",places:[{rank:2,scope:"Recurve Open"}]}}]])');
 assert.equal(h.run('memberPlacingLabel(latestSourcePlacing(state.data.members[0],memberInsights("123456")))'),"#2 (Recurve Open)");
 h.run('state.frequentClubDivisions=new Map()');
 assert.equal(h.run('memberPlacingLabel(latestSourcePlacing(state.data.members[0],memberInsights("123456")))'),"Not recorded");
});

test("member performance history uses dated percentage accuracy and native round ratings rather than total scores",()=>{
 const h=harness();
 h.run(`state.data.results=[
 {member_number:"123456",result_id:"r1",event_key:"a",event_date:"2026-11-01",event_name:"First",score:400,verified_arrows:10,verified_arrow_points:50,rating:"16.4",round_name:"Newcastle"},
 {member_number:"123456",result_id:"r2",event_key:"b",event_date:"2026-11-08",event_name:"Second",score:300,verified_arrows:20,verified_arrow_points:120,rating:"21.5",round_name:"Junior Shire"},
 {member_number:"123456",result_id:"r3",event_key:"c",event_date:"2026-11-15",score:0,rating:"99"}];
 state.sourceFacts={rows:{r2:{source_rank:2,source_rank_scope:"Recurve Open"}}};`);
 const history=h.run('memberPerformanceHistory(memberInsights("123456"))');
 assert.deepEqual(Array.from(history.accuracy,r=>r.value),[50,60]);
 assert.deepEqual(Array.from(history.ratings,r=>r.value),[16.4,21.5]);
 assert.equal(history.placings[0].value,2);
 const html=h.run('memberPerformanceMarkup(memberInsights("123456"))');
 assert.match(html,/50\.0%/);assert.match(html,/21\.5/);assert.match(html,/Recurve Open/);
 assert.doesNotMatch(html,/Combined event scores/);
});

test("weekly improvement weights arrows, respects missing weeks and compares ratings within round and bow",()=>{
 const h=harness();
 h.run(`state.data.results=[
 {member_number:"123456",event_key:"a",event_date:"2026-10-18",score:50,verified_arrows:10,verified_arrow_points:50,rating:"20",division:"Recurve",round_name:"Junior Shire"},
 {member_number:"123456",event_key:"b",event_date:"2026-10-25",score:60,verified_arrows:10,verified_arrow_points:60,rating:"25",division:"Recurve",round_name:"Junior Shire"},
 {member_number:"123456",event_key:"c",event_date:"2026-11-08",score:70,verified_arrows:10,verified_arrow_points:70,rating:"30",division:"Recurve",round_name:"Junior Shire"},
 {member_number:"123456",event_key:"d",event_date:"2026-11-15",score:80,verified_arrows:10,verified_arrow_points:80,rating:"40",division:"Recurve",round_name:"Newcastle"}];`);
 const weeks=h.run('memberWeeklyImprovement(memberInsights("123456"))');
 assert.equal(weeks[1].accuracyChange,10);assert.equal(weeks[1].ratingChanges[0].delta,5);
 assert.equal(weeks[2].accuracyChange,null);assert.equal(weeks[2].ratingChanges.length,0);
 assert.equal(weeks[3].ratingChanges.length,0);
 assert.match(h.run('memberImprovementMarkup(memberInsights("123456"))'),/Improvement over time/);
});

test("weekly improvement excludes repeated results, invalid evidence and unknown rating scopes",()=>{
 const h=harness();
 h.run(`state.data.results=[
 {result_id:"w1",member_number:"123456",event_key:"a",event_date:"2026-10-18",score:12,verified_arrows:2,verified_arrow_points:12,rating:"20",division:"Recurve",round_name:"Junior Shire"},
 {result_id:"w1",member_number:"123456",event_key:"a",event_date:"2026-10-18",score:12,verified_arrows:2,verified_arrow_points:12,rating:"20",division:"Recurve",round_name:"Junior Shire"},
 {result_id:"w2",member_number:"123456",event_key:"b",event_date:"2026-10-18",score:30,verified_arrows:10,verified_arrow_points:30,rating:"40",division:"Recurve",round_name:"Junior Shire"},
 {result_id:"invalid",member_number:"123456",event_key:"c",event_date:"2026-10-18",score:100,verified_arrows:10,verified_arrow_points:100,rating:"100",division:"Recurve",round_name:"Junior Shire"},
 {result_id:"unknown",member_number:"123456",event_key:"d",event_date:"2026-10-25",score:70,verified_arrows:10,verified_arrow_points:70,rating:"100",division:"Recurve",round_name:"Unlabelled round"},
 {result_id:"bad-date",member_number:"123456",event_key:"e",event_date:"bad-date",score:100,rating:"99"},
 {result_id:"future",member_number:"123456",event_key:"f",event_date:"2099-01-01",score:100,rating:"99"}];
 state.sourceFacts={rows:{invalid:{flagged_invalid:true}}};`);
 const weeks=h.run('memberWeeklyImprovement(memberInsights("123456"))');
 assert.equal(weeks.length,2);
 assert.equal(weeks[0].accuracy,35);assert.equal(weeks[0].arrows,12);
 assert.equal(weeks[0].ratingMeans.get("Recurve · Junior Shire"),30);
 assert.equal(weeks[1].accuracyChange,35);assert.equal(weeks[1].ratingMeans.size,0);
 assert.equal(weeks[1].ratingChanges.length,0);
});
