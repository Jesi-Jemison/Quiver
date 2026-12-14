const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const content = $("#content");
const QI = globalThis.QuiverIntelligence;
async function quiverFetch(url, options = {}) {
  const {timeoutMs=15000,...requestOptions}=options;
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  let timer;
  try {
    return await Promise.race([
      fetch(url, {...requestOptions, ...(controller ? {signal:controller.signal} : {})}),
      new Promise((_,reject)=>{timer=setTimeout(()=>{controller?.abort();reject(Error("The connection took too long. Please retry."));},timeoutMs);})
    ]);
  } finally { clearTimeout(timer); }
}
function rememberSession(session) {
  if(!session?.access_token)throw Error("The sign-in response did not include a session. Please retry.");
  state.session={...session,expires_at:session.expires_at||Math.floor(Date.now()/1000)+Number(session.expires_in||3600)};
  sessionStorage.setItem("quiverSession",JSON.stringify(state.session));
}
async function restoreSession() {
  let saved;try{saved=JSON.parse(sessionStorage.getItem("quiverSession")||"null");}catch{sessionStorage.removeItem("quiverSession");return null;}
  if(!saved?.access_token)return null;
  let expires=saved.expires_at;
  if(!expires){try{expires=JSON.parse(atob(saved.access_token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).exp;}catch{}}
  if(expires&&expires>Date.now()/1000+60)return saved;
  if(!saved.refresh_token){sessionStorage.removeItem("quiverSession");return null;}
  const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,"")+"/auth/v1/token?grant_type=refresh_token",{method:"POST",headers:{apikey:state.config.supabaseAnonKey,"content-type":"application/json"},body:JSON.stringify({refresh_token:saved.refresh_token})});
  if(!response.ok){if([400,401,403].includes(response.status)){sessionStorage.removeItem("quiverSession");return null;}throw Error("Your session could not be renewed. Please retry.");}
  rememberSession(await response.json());return state.session;
}

function labDemoEnabled(){return globalThis.QuiverLabDemo?.enabled===true;}
const prefersCardResults = window.matchMedia?.("(max-width: 720px)")?.matches ?? false;
const state = {
  data: null, config: null, session: null, isAdmin: false, isDataMage: false, currentRole: "member", myArcher: null, profile: null, view: "overview", selectedMember: null,
  selectedEvent: null, selectedCard: null, cardsLoaded: false, endsCache: new Map(),
  memberQuery: "", eventQuery: "", cardQuery: "", milestoneQuery: "", milestoneLayout: "table", selectedMilestoneId: null, groupBy: "alphabetical", activeTrendPeriod: "yearly", resultSort:"first", navigationHistory:[], poppingHistory:false, darkMode:localStorage.getItem("quiverDarkMode")==="true", distributionView:"bars", eventLayout: "cards", resultLayout: prefersCardResults ? "cards" : "table", memberLayout: prefersCardResults ? "cards" : "table", showUpcoming: true, upcomingCollapsed: false, memberEventFilter: "attended", scorecardLayout: "card",
  dbTable: "quiver_members", dbRows: [], dbOffset: 0, dbSelected: null,
  loadedViews: new Set(), loadedEventKeys: new Set(), loadedScorecardEvents: new Set(), eventTypes: {}, eventTypesLoaded: false,
  memberInsightsCache: null, memberPage: 1, memberGroupFields: [], memberDirectoryDivisions: null, memberDirectoryDivisionLoading: false, frequentClubDivisions: null, frequentClubDivisionLoading: false, frequentClubDivisionError: false,
};
let dashboardFiltersPinned = localStorage.getItem("quiverDashboardFiltersPinned") === "true";
function requireWritableBackend(){if(state.config?.writeEnabled===false)throw Error("This preview is read-only. Production data writes are disabled; use a separately configured test database to exercise saves.");}
function canManageClubRecords(){return state.isAdmin||state.isDataMage;}
const BOW_ICON_PATHS = {
  "barebow compound":"/barebow-compound.png",
  "barebow recurve":"/barebow-recurve.png",
  "compound":"/compound.png",
  "crossbow":"/crossbow.png",
  "longbow":"/longbow.png",
  "recurve":"/recurve.png",
};
function bowTypeIcon(label){
  const path=BOW_ICON_PATHS[String(label||"").trim().toLowerCase()];
  return path?`<img class="bow-type-icon" src="${path}" alt="" aria-hidden="true" loading="lazy" decoding="async">`:uiArt("unknownBow","bow-type-icon");
}
// Supplied artwork stays unchanged; all image boxes preserve intrinsic proportions.
const UI_ASSETS = {
  "home": "Glossy Forest Green Home Button-5.png",
  "membersButton": "Members Button.png",
  "eventsButton": "Events Button.png",
  "calendarButton": "Calendar Button.png",
  "milestonesButton": "Milestones Button.png",
  "coverageButton": "Data Coverage Button.png",
  "scorecardsButton": "Scorecards Button.png",
  "registerButton": "Register Button.png",
  "swfaSignInButton": "SWFA Sign In Button.png",
  "members": "Friendly archer trio-6.png",
  "activeMembers": "Archers with a bright green check-12.png",
  "profile": "Glossy Forest Archer Profile-5.png",
  "events": "Glossy archery target with event pennant-3.png",
  "calendar": "Glossy archery calendar icon-9.png",
  "milestones": "Golden target achievement emblem-7.png",
  "coverage": "Glossy green coverage target-11.png",
  "database": "Connected green database stack-10.png",
  "dataMage": "Friendly Green Data Wizard Icon-4.png",
  "scorecards": "scorecards.png",
  "registration": "Glossy Archery Registration Clipboard-1.png",
  "registered": "Glossy Archery Event Ticket Icon-4.png",
  "signinBadge": "Glossy Forest Archer Sign-In Badge-2.png",
  "unknownBow": "Glossy recurve bow question badge-8.png",
  "back": "Forest green embossed back button-2.png",
  "signOut": "Forest-green sign out button-7.png",
  "signIn": "Forest-green sign-in button with doorway icon-3.png",
  "save": "Glossy forest-green Save button-6.png",
  "refresh": "Glossy forest-green embossed refresh button-4.png"
};
function uiArt(key, className = "ui-symbol") {
  const filename = UI_ASSETS[key];
  return filename ? `<img class="${className}" src="/ui-icons/${encodeURIComponent(filename)}" alt="" aria-hidden="true" decoding="async" loading="lazy">` : "";
}
function controlIcon(name) {
  if(name==="scorecard")return uiArt("scorecards","control-icon supplied-scorecard-icon");
  if(name==="signin")return uiArt("signinBadge","control-icon supplied-signin-icon");
  const artwork = {"ticket":"<path d=\"M5 8h22v5a3 3 0 0 0 0 6v5H5v-5a3 3 0 0 0 0-6V8Z\" fill=\"#f3e7be\" stroke=\"#537a3b\" stroke-width=\"2.3\" stroke-linejoin=\"round\"/><path d=\"M21 11v10\" stroke=\"#7b9e4d\" stroke-width=\"1.7\" stroke-dasharray=\"2 3\"/>","arrow":"<path d=\"m26 5-6 23-5-11-11-5Z\" fill=\"#bad666\" stroke=\"#52783b\" stroke-width=\"2.1\" stroke-linejoin=\"round\"/><path d=\"m26 5-11 12\" stroke=\"#eff3c9\" stroke-width=\"1.7\" stroke-linecap=\"round\"/>","back":"<path d=\"m14 8-9 8 9 8\" fill=\"none\" stroke=\"#719b43\" stroke-width=\"3.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M6 16h13c5 0 7 3 7 8\" fill=\"none\" stroke=\"#c1d876\" stroke-width=\"3.5\" stroke-linecap=\"round\"/>","signin":"<path d=\"M17 5h9v22h-9\" fill=\"#dce8b6\" stroke=\"#577d3e\" stroke-width=\"2\" stroke-linejoin=\"round\"/><path d=\"M5 16h15m-5-5 5 5-5 5\" fill=\"none\" stroke=\"#79a947\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>","scorecard":"<rect x=\"6\" y=\"5\" width=\"21\" height=\"24\" rx=\"4\" fill=\"#f1e7c3\" stroke=\"#537c3e\" stroke-width=\"2\"/><path d=\"M12 4h9v5h-9z\" fill=\"#adc95b\" stroke=\"#537c3e\" stroke-width=\"1.5\"/><path d=\"m10 15 2 2 3-4m-5 9 2 2 3-4\" fill=\"none\" stroke=\"#66953b\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M19 16h4m-4 7h4\" stroke=\"#719548\" stroke-width=\"2\" stroke-linecap=\"round\"/>"};
  return artwork[name] ? `<svg class="control-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false">${artwork[name]}</svg>` : "";
}

function pageArt() {
  const keys = {"overview":"events","members":"members","events":"events","calendar":"calendar","milestones":"milestones","coverage":"coverage","my-archer":"profile","data-mage":"dataMage","database":"database"};
  return uiArt(keys[state.view], "ui-symbol page-symbol");
}

const DATABASE_TABLES = {
  quiver_event_source_details: {label:"Source event details and League status",key:"event_key"},
  quiver_result_source_details: {label:"Source result details",key:"result_id"},
  quiver_scorecard_stages: {label:"Source scorecard stages",key:"stage_id"},
  quiver_upcoming_registrations: {label:"Upcoming registrations",key:"registration_id"},
  quiver_match_changes: {label:"Verified source assignments and rollback",key:"change_id"},
  quiver_classification_versions: {label:"Competition Division versions",key:"mapping_id"},
  quiver_bow_mapping_versions: {label:"Bow Type mapping versions",key:"mapping_id"},
  quiver_scoring_versions: {label:"Scoring configuration versions",key:"config_id"},
  quiver_recalculation_changes: {label:"Reviewed recalculation publication",key:"change_id"},
  quiver_snapshot_meta: { label:"Snapshot metadata", key:"meta_key" },
  quiver_members: { label:"Members", key:"member_number" },
  quiver_events: { label:"Events", key:"event_key" },
  quiver_results: { label:"Member results", key:"result_id" },
  quiver_scorecards: { label:"Scorecards", key:"card_id" },
  quiver_ends: { label:"Scorecard ends", key:"end_id" },
  quiver_milestones: { label:"Milestone evidence", key:"evidence_id" },
  quiver_milestone_catalogue: { label:"Milestone catalogue", key:"milestone_id" },
  quiver_coverage: { label:"Year coverage", key:"year" },
  quiver_growth_monthly: { label:"Monthly growth", key:"month" },
  quiver_growth_yearly: { label:"Yearly growth", key:"year" },
  quiver_source_urls: { label:"Source URLs", key:"source_id" },
  quiver_data_quality: { label:"Data quality", key:"issue_id" },
  quiver_user_archers: { label:"Archer profile requests", key:"user_id" },
};
const MILESTONE_BADGE_FILES = ["01_membership_medal.webp","02_achievement_shield.webp","03_milestone_flag.webp","04_range_compass.webp","05_scores_target.webp","06_attendance_calendar.webp","07_booking_ticket.webp","08_registration_form.webp","09_signin_confirmed.webp","10_progress_chart.webp","11_member_profile.webp","12_division_leaderboard.webp","13_event_calendar.webp","14_club_community.webp","15_analytics_reports.webp","16_coaching_whistle.webp","17_range_weather.webp","18_learning_resources.webp","19_settings_preferences.webp","20_notifications.webp","21_personal_best.webp","22_average_improved.webp","23_attendance_streak.webp","24_first_competition.webp","25_season_goal.webp","26_membership_anniversary.webp","27_accuracy_progress.webp","28_participation_rosette.webp","29_skill_development.webp","30_community_contribution.webp","31_precision_laureate.webp","32_podium_finish.webp","33_climbing_scores.webp","34_award_certificate.webp","35_equipment_ready.webp","36_club_range.webp","37_learning_coaching.webp","38_team_spirit.webp","39_practice_schedule.webp","40_range_location.webp","41_precision_challenge.webp","42_shooting_checklist.webp","43_timed_practice.webp","44_tournament_champion.webp","45_scoring_trend.webp","46_membership_pass.webp","47_range_explorer.webp","48_club_memories.webp","49_help_and_support.webp","50_equipment_maintenance.webp"];

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function number(value, digits = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits }) : "—";
}
function pct(value) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  const n = Number(value) <= 1 ? Number(value) * 100 : Number(value);
  return `${n.toFixed(1)}%`;
}
function dateLabel(value, options = { year: "numeric", month: "short", day: "numeric" }) {
  if (!value) return "—";
  const d = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.valueOf()) ? esc(value) : d.toLocaleDateString(undefined, options);
}
function yearOf(value) { return String(value || "").slice(0, 4); }
function slugDate(value) {
  if (!value) return ["—", ""];
  const d = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.valueOf()) ? ["—", ""] : [d.toLocaleDateString(undefined, { day: "2-digit" }), d.toLocaleDateString(undefined, { month: "short", year: "2-digit" })];
}
function safeHref(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "archersdiary.com" ? url.href : "";
  } catch { return ""; }
}
function archersDiaryMark() {
  return `<svg class="archers-diary-mark" viewBox="0 0 48 48" aria-hidden="true"><circle cx="19" cy="25" r="17" fill="#fff" stroke="#101820" stroke-width="4"/><circle cx="19" cy="25" r="13" fill="#263f9e"/><circle cx="19" cy="25" r="9" fill="#ed1c24"/><circle cx="19" cy="25" r="5" fill="#ffd11a"/><circle cx="19" cy="25" r="2" fill="#fff200"/><path d="M21 25h17M34 22l7 3-7 3M32 24l-3-9" fill="none" stroke="#15232d" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M27 12h9c7 0 7 14 0 14h-9z" fill="#f7f7f5" stroke="#15232d" stroke-width="1.5"/><text x="29" y="22" font-size="8" font-family="Georgia,serif" font-weight="700" fill="#183459">D</text></svg>`;
}
function archersDiaryLink(value,label="Scorecard") {
  const href=safeHref(value);return href?`<a class="source-link diary-source-link icon-only-source" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label.replace(/Original\s*/gi,""))} on Archer’s Diary" title="Open on Archer’s Diary">${archersDiaryMark()}</a>`:"—";
}

function link(value, label = "Open source") {
  const href = safeHref(value);
  if (!href) return "—";
  if (/original/i.test(label)) return archersDiaryLink(value, label.replace(" ↗", ""));
  return `<a class="source-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}

function storedResultsButton(eventKey, label = "View stored results") {
  return eventKey ? `<button type="button" class="source-link stored-link" data-action="event" data-event="${esc(eventKey)}">${esc(label)}</button>` : "—";
}
function storedScorecardButton(eventKey, memberNumber, scorecardUrl, label = "Open scorecard") {
  return eventKey && memberNumber ? `<button type="button" class="scorecard-icon-button" aria-label="${esc(label)}" title="${esc(label)}" data-action="stored-card" data-event="${esc(eventKey)}" data-member="${esc(memberNumber)}" data-scorecard-url="${esc(scorecardUrl||"")}">${controlIcon("scorecard")}</button>` : "-";
}

function memberAvatar(member={},large=false) {
  const own=state.myArcher?.claim_status==="approved"&&String(state.myArcher.member_number)===String(member.member_number)&&trustedAvatarUrl(state.profile?.avatar_url);
  const gender=String(member.last_gender||member.gender||"").toLowerCase();
  const kind=/^(m|male|man)$/.test(gender)?"male":/^(f|female|woman)$/.test(gender)?"female":"neutral";
  return own?`<img class="member-avatar ${large?"member-avatar-large":""}" src="${esc(own)}" alt="" decoding="async">`:`<span class="member-avatar member-avatar-${kind} ${large?"member-avatar-large":""}" aria-hidden="true"></span>`;
}
function profileSections(markup) {
  const wrapper=document.createElement("div");wrapper.innerHTML=markup;
  for(const panel of wrapper.querySelectorAll("section.panel")){
    if(panel.querySelector(".profile-top"))continue;
    const title=panel.querySelector("h2,h3");if(!title)continue;
    const details=document.createElement("details");details.className=panel.className+" profile-section";details.open=true;
    const summary=document.createElement("summary");summary.textContent=title.textContent;
    const body=document.createElement("div");body.className="profile-section-body";
    title.remove();while(panel.firstChild)body.append(panel.firstChild);details.append(summary,body);panel.replaceWith(details);
  }
  return wrapper.innerHTML;
}

function activeMember(member) {
  const snapshot=String(state.data?.meta?.snapshot_through||"2026-11-22").slice(0,10);
  const cut=new Date(snapshot+"T12:00:00Z");cut.setUTCFullYear(cut.getUTCFullYear()-1);
  const lower=cut.toISOString().slice(0,10);
  const rows=(state.data?.results||[]).filter(row=>String(row.member_number)===String(member.member_number));
  if(rows.length)return rows.some(row=>Number(row.score)>0&&String(row.event_date||"").slice(0,10)>=lower&&String(row.event_date||"").slice(0,10)<=snapshot);
  const attended=String(member.last_attended||"").slice(0,10);
  return Boolean(attended&&attended>=lower&&attended<=snapshot);
}

function memberReportingDate(){
  return state.data?.localMode&&state.data.meta?.snapshot_through ? String(state.data.meta.snapshot_through).slice(0,10) : new Intl.DateTimeFormat("en-CA",{timeZone:"Australia/Sydney",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
}
function memberArrowAverage(rows){
  let points=0,arrows=0;
  const seen=new Set();
  for(const row of rows){
    if(row.result_id&&seen.has(row.result_id))continue;
    if(row.result_id)seen.add(row.result_id);
    const n=Number(row.verified_arrows),p=Number(row.verified_arrow_points);
    if(Number(row.score)<=0||row.verified_arrow_points==null||row.verified_arrow_points===""||!Number.isFinite(n)||n<=0||!Number.isFinite(p)||p<0||p>n*10)continue;
    arrows+=n;points+=p;
  }
  return {average:arrows?points/arrows:null,arrows};
}
function latestMemberRating(rows){
  const ratings=rows.filter(row=>Number(row.score)>0&&/^\d+(?:\.\d+)?$/.test(String(row.rating??"").trim())&&Number(row.rating)>0)
    .sort((a,b)=>String(b.event_date).localeCompare(String(a.event_date))||String(a.result_id||a.event_key||"").localeCompare(String(b.result_id||b.event_key||"")));
  if(!ratings.length)return null;
  const date=ratings[0].event_date;
  const recent=ratings.filter(row=>row.event_date===date);
  return {date,values:[...new Set(recent.map(row=>String(row.rating).trim()))]};
}
function memberRatingLabel(rating){return rating?rating.values.join(" / "):"Not recorded";}
function memberAverageLabel(value){return value==null?"—":number(value,2);}
function memberInsights(memberNumber, sourceRows = null) {
  const rows = (sourceRows ?? state.data?.results ?? []).filter(r=>String(r.member_number)===String(memberNumber)).filter(r=>r.event_date).sort((a,b)=>String(a.event_date).localeCompare(String(b.event_date)));
  const {firstSeen,lastSeen,firstRegistration,lastRegistration} = QI.attendanceDates(rows);
  const lastSeenDate = lastSeen ? new Date(String(lastSeen).slice(0,10) + "T12:00:00Z") : null;
  const cutoffDate = lastSeenDate ? new Date(lastSeenDate) : null;
  const attendedRows = rows.filter(r=>Number(r.score)>0);
  const cutoff = QI.previousYear(lastSeen);
  const recentRows = rows.filter(r=>r.event_date>=cutoff && r.event_date<=lastSeen);
  const countByEvent = (items,key) => {
    const counts = new Map();
    for (const row of items) { const value=String(row[key]||"").trim(); if(!value) continue; const event=row.event_key||String(row.event_date)+"|"+String(row.event_name); const set=counts.get(value)||new Set(); set.add(event); counts.set(value,set); }
    return [...counts].map(([name,set])=>({name,count:set.size})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
  };
  const eventMap = new Map();
  for (const row of rows) {
    const key=row.event_key||String(row.event_date)+"|"+String(row.event_name);
    const event=eventMap.get(key)||{event_key:row.event_key,event_date:row.event_date,event_name:row.event_name,event_id:row.event_id,results_url:row.results_url,rows:[],score:0,rounds:new Map(),attended:false,noShow:false};
    event.rows.push(row); const score=Number(row.score); if(Number.isFinite(score)) event.score+=score;
    const round=row.round_name||"Unlabelled round"; event.rounds.set(round,(event.rounds.get(round)||0)+(Number.isFinite(score)?score:0));
    if(score>0)event.attended=true;
    event.noShow=event.noShow||(row.score!=null&&String(row.score).trim()!==""&&score===0);
    eventMap.set(key,event);
  }
  const memberEvents=[...eventMap.values()].map(event=>({...event,noShow:!event.attended&&event.noShow,rounds:[...event.rounds].map(([name,score])=>({name,score})).sort((a,b)=>a.name.localeCompare(b.name))})).sort((a,b)=>String(b.event_date).localeCompare(String(a.event_date)));
  const asOf=memberReportingDate();
  const eligibleEvents=memberEvents.filter(e=>firstSeen&&e.event_date>=firstSeen&&e.event_date<=asOf);
  const registered=eligibleEvents.length;
  const attended=eligibleEvents.filter(e=>e.attended).length;
  const noShows=eligibleEvents.filter(e=>e.noShow).length;
  const performanceRows=attendedRows.filter(row=>row.event_date<=asOf);
  const rollingPerformance=memberArrowAverage(performanceRows.filter(row=>row.event_date>=QI.previousYear(asOf)));
  const lifetimePerformance=memberArrowAverage(performanceRows);
  const latestRating=latestMemberRating(performanceRows);
  const clubEvents=(state.data.events||[]).filter(e=>e.event_date&&firstSeen&&lastSeen&&e.event_date>=firstSeen&&e.event_date<=lastSeen).length;
  const attendedInRange=memberEvents.filter(e=>e.attended&&firstSeen&&lastSeen&&e.event_date>=firstSeen&&e.event_date<=lastSeen).length;
  const recentDivisions=countByEvent(recentRows.filter(row=>Number(row.score)>0),"division");
  const latestClass=[...rows].reverse().find(r=>String(r.class_name||"").trim())?.class_name||"—";
  return {rows,firstSeen,lastSeen,firstRegistration,lastRegistration,recentRows,memberEvents,registered,attended,noShows,rollingPerformance,lifetimePerformance,latestRating,clubEvents,attendedInRange,attendanceRate:clubEvents?attendedInRange/clubEvents:null,noShowRate:registered?noShows/registered:null,latestClass,recentDivision:recentDivisions[0]?.name||"-",recentDivisionCounts:recentDivisions,classCounts:countByEvent(attendedRows,"class_name"),divisionCounts:countByEvent(attendedRows,"division")};
}
function memberInsightsIndex(){
  const results=state.data?.results||[],members=state.data?.members||[],cached=state.memberInsightsCache;
  if(cached?.results===results&&cached?.members===members)return cached.summaries;
  const rowsByMember=new Map();
  for(const row of results){
    const key=String(row.member_number??"");
    if(!key)continue;
    const rows=rowsByMember.get(key)||[];
    rows.push(row);
    rowsByMember.set(key,rows);
  }
  const summaries=new Map(members.map(member=>[member.member_number,memberInsights(member.member_number,rowsByMember.get(String(member.member_number))||[])]));
  state.memberInsightsCache={results,members,summaries};
  return summaries;
}
function isUpcomingEvent(event) {
  if(!event?.event_date)return false;
  const now=new Date(); const today=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
  return String(event.event_date).slice(0,10)>today;
}
function participationIcon(type) {
  return `<i class="participation-icon" aria-hidden="true">${controlIcon(type==="registered"?"ticket":"arrow")}</i>`;
}
function eventParticipation(event,upcoming=false,compact=false) {
  const registered=upcoming&&!Number(event.registered_count)?"Unknown":number(event.registered_count);
  const attended=upcoming?"Not held yet":number(event.attended_count);
  return `<div class="participation-stats ${compact?"is-compact":""}"><span class="participation-stat participation-primary" title="Attended" aria-label="Attended: ${attended}">${participationIcon("attended")}<span class="participation-label">Attended</span><b>${attended}</b></span><span class="participation-stat participation-secondary" title="Registered" aria-label="Registered: ${registered}">${participationIcon("registered")}<span class="participation-label">Registered</span><b>${registered}</b></span></div>`;
}
function archersDiaryIcon(value,label="Open Archer’s Diary source") {
  const href=safeHref(value);
  return href?`<a class="diary-icon-only" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}" title="${esc(label)}">${archersDiaryMark()}</a>`:"—";
}
function eventCardIconKey() {
  return `<div class="event-icon-key"><span>${participationIcon("registered")} Registered</span><span>${participationIcon("attended")} Attended</span><span>${archersDiaryMark()} Archer’s Diary source</span></div>`;
}
function canEditEventTypes(){return Boolean(state.session&&!state.data?.localMode&&(state.isDataMage||state.currentRole==="organizer"||state.currentRole==="data_mage"));}
function eventTypeName(value){return value==="non_league"?"Non League":"League";}
function eventTypeControl(event) {
  const value=state.eventTypes?.[event.event_key]?.shoot_type==="non_league"?"non_league":"league";
  if(!canEditEventTypes())return '<span class="event-type-chip" aria-label="Event type: '+eventTypeName(value)+'">'+eventTypeName(value)+'</span>';
  return '<div class="event-type-editor" data-event-type-editor data-event="'+esc(event.event_key)+'"><label>Event type<select data-event-type-select aria-label="Event type for '+esc(event.event_name)+'"><option value="league" '+(value==="league"?"selected":"") +'>League</option><option value="non_league" '+(value==="non_league"?"selected":"") +'>Non League</option></select></label><button type="button" class="event-type-save" data-save-event-type data-event="'+esc(event.event_key)+'">Save</button></div>';
}
function eventListCard(event,upcoming=false) {
  const hasResults=Number(event.attended_count)>0||state.data.results.some(r=>r.event_key===event.event_key);
  return `<article class="shoot-card" data-action="event" data-event="${esc(event.event_key)}"><div class="shoot-card-top"><span class="event-date-label">${dateLabel(event.event_date)}</span>${badge(upcoming?"Upcoming":hasResults?"Results recorded":"Awaiting results")}</div><h3>${esc(event.event_name)}</h3>${eventTypeControl(event)}${eventParticipation(event,upcoming,true)}<div class="shoot-card-actions">${upcoming||!hasResults?"":`<button type="button" class="source-link stored-link" data-action="event" data-event="${esc(event.event_key)}">Results</button>`}${archersDiaryIcon(event.results_url,upcoming?"Open event on Archer's Diary":"Open original results on Archer's Diary")}</div></article>`;
}
function activeCountAt(results, date) {
  const end = String(date || "").slice(0,10);
  if (!end) return 0;
  const cutoffDate = new Date(end + "T12:00:00Z");
  cutoffDate.setUTCFullYear(cutoffDate.getUTCFullYear() - 1);
  const cutoff = cutoffDate.toISOString().slice(0,10);
  const active = new Set();
  for (const result of results || []) {
    if (Number(result.score) > 0 && result.member_number && result.event_date >= cutoff && result.event_date <= end) active.add(result.member_number);
  }
  return active.size;
}
function activeMemberTrend(results, snapshotThrough, period = "yearly") {
  const attendedDates = (results || []).filter(r=>Number(r.score)>0 && r.event_date).map(r=>String(r.event_date).slice(0,10)).sort();
  if (!attendedDates.length || !snapshotThrough) return [];
  const end = String(snapshotThrough).slice(0,10);
  const endDate = new Date(end + "T12:00:00Z");
  const startDate = new Date(attendedDates[0] + "T12:00:00Z");
  const points = [];
  if (period === "monthly") {
    const monthFloor = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), 1));
    monthFloor.setUTCMonth(monthFloor.getUTCMonth() - 23);
    const firstMonth = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), 1));
    const cursor = monthFloor > firstMonth ? monthFloor : firstMonth;
    while (cursor <= endDate) {
      const monthEnd = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth()+1, 0));
      const pointDate = monthEnd > endDate ? end : monthEnd.toISOString().slice(0,10);
      const label = new Date(pointDate + "T12:00:00Z").toLocaleDateString(undefined,{month:"short",year:"2-digit",timeZone:"UTC"});
      const count = activeCountAt(results,pointDate);
      points.push({label,value:count,name:label + ": " + number(count) + " active members"});
      cursor.setUTCMonth(cursor.getUTCMonth()+1);
    }
  } else {
    const firstYear = startDate.getUTCFullYear();
    const lastYear = endDate.getUTCFullYear();
    for (let year=firstYear;year<=lastYear;year++) {
      const pointDate = year===lastYear ? end : year + "-12-31";
      const count = activeCountAt(results,pointDate);
      points.push({label:String(year),value:count,name:year + " (through " + dateLabel(pointDate) + "): " + number(count) + " active members"});
    }
  }
  return points;
}
function badge(status) {
  const lower = String(status || "").toLowerCase();
  const klass = lower.includes("no-show") || lower.includes("did not attend") ? "no-show" : lower.includes("attend") ? "attended" : lower.includes("active") ? "" : "inactive";
  return `<span class="pill ${klass}">${esc(status || "Unknown")}</span>`;
}
function setData(meta, snapshot) {
  state.data = { ...snapshot, meta: meta || snapshot.meta, dashboardResults:snapshot.dashboardResults||snapshot.results||[],dashboardEvents:snapshot.dashboardEvents||snapshot.events||[] };
  applyDerivedProjection();
  const through = state.data.meta?.snapshot_through || "Data snapshot";
  const throughLabel = new Date(String(through).slice(0,10)+"T12:00:00").toLocaleDateString("en-AU",{day:"numeric",month:"short",year:"numeric"});
  $("#snapshot-date").textContent = state.data.localMode ? `Last Updated: ${throughLabel}` : `Last Updated: ${throughLabel}`;

  $("#account-avatar").textContent = state.session?.user?.email?.slice(0,1)?.toUpperCase() || "Q";
  $("#signout").classList.toggle("hidden", !state.session || state.data.localMode);
  $("#auth-open").classList.toggle("hidden", Boolean(state.session) || state.data.localMode);
  $("#account-avatar").classList.toggle("hidden", !state.session);
  $("#my-archer-nav").classList.toggle("hidden", !state.session || state.data.localMode);
  $("#database-nav").classList.toggle("hidden", !state.isDataMage || state.data.localMode);
  for(const id of ["members-nav","milestones-nav","coverage-nav"]) $("#"+id).classList.toggle("hidden",!canManageClubRecords() || (state.data.localMode&&!labDemoEnabled()));
  $("#lab-nav")?.classList.toggle("hidden", !labDemoEnabled()&&(!state.session || !["organizer","data_mage"].includes(state.currentRole) || state.data.localMode));
  $("#lab-demo-banner")?.classList.toggle("hidden",!labDemoEnabled());
  $("#data-mage-nav").classList.toggle("hidden", !state.isDataMage || state.data.localMode);
  render();
}
function snapshotBanner() {
  const through = state.data?.meta?.snapshot_through;
  return through ? `<span class="snapshot-label"><b>${state.data.localMode?"PREVIEW":"DATABASE"}</b> Imported records through ${dateLabel(through)}</span>` : "";
}
function head(title, subtitle, eyebrow = "Club overview", right = "") {
  return `${state.config?.writeEnabled===false?'<div class="preview-readonly" role="status">Review preview - production data writes are disabled.</div>':""}<div class="page-head"><div><div class="eyebrow">${esc(eyebrow)}</div><div class="page-title-with-art">${pageArt()}<h1>${esc(title)}</h1></div><p>${esc(subtitle)}</p></div>${right}</div>`;
}
function kpi(label, value, note, icon = "◉") {
  const artwork = {"Memberships (Total)":"members","Members attended":"members","Memberships (Active)":"activeMembers","Events":"events","Accuracy":"coverage","Arrows":"scorecards"}[label];
  if (artwork) icon = uiArt(artwork);
  return `<article class="kpi-card"><div class="kpi-top"><span>${esc(label)}</span><span class="kpi-badge ${artwork?"kpi-badge--art":""}" aria-hidden="true">${icon}</span></div><div class="kpi-value">${esc(value)}</div><div class="kpi-note">${esc(note)}</div></article>`;
}
function panelTitle(title, subtitle = "", action = "") {
  return `<div class="panel-head"><div><h2 class="panel-title">${esc(title)}</h2>${subtitle ? `<p class="panel-subtitle">${esc(subtitle)}</p>` : ""}</div>${action}</div>`;
}
function valuesFor(key) {
  const rows = state.data?.results || [];
  return [...new Set(rows.map(r => key==="division"?bowTypeFor(r):r[key]).filter(Boolean))].sort((a,b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
}
function selectFilter(label, id, values, current = "All") {
  return `<label class="filter-label"><span class="filter-field-label">${esc(label)}</span><select class="filter-select" id="${esc(id)}"><option value="All">${esc(label)}: All</option>${values.map(v => `<option value="${esc(v)}" ${current === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
}
const resultDimensions={division:"Bow Type",competition_division:"Division",class_name:"Class",gender:"Gender"};
const resultDimension=(row,key)=>key==="competition_division"?competitionDivisionFor(row):key==="division"?bowTypeFor(row):row[key];
const compareDimension=(a,b)=>String(a||"").localeCompare(String(b||""),undefined,{numeric:true});
function resultFilters(prefix,filters,rows=state.data.results||[]){
  const ids={division:"division",competition_division:"competition",class_name:"class",gender:"gender"};
  return Object.entries(resultDimensions).map(([key,label])=>selectFilter(label,prefix+"-"+ids[key],
    [...new Set(rows.map(row=>resultDimension(row,key)).filter(Boolean))].sort(compareDimension),filters[key]||"All")).join("");
}
function matchesResultFilters(row,filters){
  return Object.keys(resultDimensions).every(key=>!filters[key]||filters[key]==="All"||resultDimension(row,key)===filters[key]);
}
function totalAccuracy(members) {
  let arrows = 0;
  let points = 0;
  for (const m of members) {
    const count = Number(m.verified_arrows) || 0;
    const accuracy = Number(m.overall_accuracy);
    if (count > 0 && Number.isFinite(accuracy)) { arrows += count; points += accuracy * count; }
  }
  return arrows ? points / arrows : null;
}
function chartTotal(label,value,unit=""){const text=String(label)+": "+number(value)+(unit?" "+unit:"");return 'tabindex="0" role="button" data-chart-total="'+esc(text)+'" aria-label="'+esc(text)+'"';}
function chartSummary(rows,label,value,caption="Chart totals"){return '<table class="sr-only chart-accessible-summary"><caption>'+esc(caption)+'</caption><thead><tr><th scope="col">Category</th><th scope="col">Total</th></tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+esc(r[label])+'</th><td>'+number(r[value])+'</td></tr>').join("")+'</tbody></table>';}
function chartBars(rows, keyLabel, keyValue, maxCount = 10) {
  const shown = rows.slice(-maxCount);
  const max = Math.max(1, ...shown.map(r => Number(r[keyValue]) || 0));
  return `<div class="chart-wrap">${shown.map(r => {
    const value = Number(r[keyValue]) || 0;
    const height = Math.max(2, Math.round((value / max) * 148));
    const label=String(r[keyLabel]??""); const labelHtml=/^\d{4}$/.test(label)?`<span class="bar-label year-label"><span class="year-label-full">${esc(label)}</span><span class="year-label-compact">${esc(label.slice(0,2))}<br>${esc(label.slice(2))}</span></span>`:`<span class="bar-label">${esc(label)}</span>`;
    return `<div class="bar-item" ${chartTotal(label,value)}><span class="bar-value">${number(value)}</span><div class="bar" style="height:${height}px" title="${esc(label)}: ${number(value)}"></div>${labelHtml}</div>`;
  }).join("")}</div>${chartSummary(shown,keyLabel,keyValue)}`;
}
async function loadArrowFilterStats(){
  const filters=state.arrowFilters||{year:"All",division:"All",class_name:"All"};
  if(state.data.localMode){
    const rows=await loadArrowFilterRows();state.arrowFilterStats=filteredArrowStats(rows,filters);return state.arrowFilterStats;
  }
  const response=await quiverFetch(`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/rpc/quiver_arrow_distribution`,{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:JSON.stringify({
    p_year:filters.year==="All"?null:filters.year,
    p_division:filters.division==="All"?null:filters.division,
    p_class_name:filters.class_name==="All"?null:filters.class_name
  })});
  if(!response.ok)throw new Error("Could not load the filtered arrow distribution.");
  state.arrowFilterStats=await response.json();return state.arrowFilterStats;
}
async function loadArrowFilterRows() {
  if(state.arrowFilterRows)return state.arrowFilterRows;
  await ensureScorecards();
  const ends=state.data.localMode?(state.data.ends||[]):await loadTable("quiver_ends");
  const cards=new Map((state.data.scorecards||[]).map(card=>[String(card.card_id),card]));
  state.arrowFilterRows=ends.map(end=>({end,card:cards.get(String(end.card_id))})).filter(x=>x.card);
  return state.arrowFilterRows;
}
function filteredArrowStats(rows,filters) {
  const bins=Array.from({length:11},(_,i)=>({label:String(i),count:0}));
  let misses=0,xs=0;
  const resultMap=new Map((state.data.results||[]).map(r=>[String(r.event_key)+"|"+String(r.member_number),r]));
  for(const {end,card} of rows) {
    const result=resultMap.get(String(card.event_key)+"|"+String(card.member_number));
    if((filters.year!=="All"&&yearOf(card.event_date)!==filters.year)
      ||(filters.division!=="All"&&(result?.division||"Unspecified")!==filters.division)
      ||(filters.class_name!=="All"&&(result?.class_name||"Unspecified")!==filters.class_name))continue;
    if(!/verified/i.test(String(end.verification||"")))continue;
    for(let i=1;i<=6;i++){
      const value=String(end["arrow_"+i]??"").trim().toUpperCase();
      if(value==="M"){misses++;continue;}
      if(value==="X"){xs++;bins[10].count++;continue;}
      if(/^([0-9]|10)$/.test(value))bins[Number(value)].count++;
    }
  }
  return{bins,misses,xs};
}

function dashboardFilters() { return state.dashboardFilters||{year:"All",from:"",to:"",class_name:"All",division:"All",gender:"All"}; }
function dashboardMatches(row,filters) {
  const date=String(row.event_date||"").slice(0,10);
  return (!filters.from||date>=filters.from)&&(!filters.to||date<=filters.to)&&
    ["class_name","division","gender"].every(key=>!filters[key]||filters[key]==="All"||String(key==="division"?bowTypeFor(row):row[key]||"Unspecified")===filters[key]);
}
function dashboardModel(data,filters=dashboardFilters()) {
  const all=QI.uniqueRows(data.dashboardResults||data.results||[]);
  const through=String(data.meta?.snapshot_through||"2026-11-22").slice(0,10);
  const end=filters.to&&filters.to<through?filters.to:through;
  const rows=all.filter(row=>dashboardMatches(row,filters)&&String(row.event_date||"").slice(0,10)<=end);
  const attended=rows.filter(row=>Number(row.score)>0);
  const selectedMembers=new Set(rows.map(row=>String(row.member_number)).filter(Boolean));
  const filtered=Boolean(filters.from||filters.to||["class_name","division","gender"].some(k=>filters[k]&&filters[k]!=="All"));
  const totalMembers=filtered?selectedMembers.size:(data.homeSummary?.kpis?.member_count??data.members?.length??0);
  const active=activeCountAt(rows,end);
  const categorical=["class_name","division","gender"].some(k=>filters[k]&&filters[k]!=="All");
  const eventKeys=new Set(rows.map(row=>String(row.event_key)));
  const allEvents=data.dashboardEvents||data.events||[];
  const events=allEvents.filter(event=>dashboardMatches(event,{from:filters.from,to:end})&&(!categorical||eventKeys.has(String(event.event_key))));
  let arrows=0,points=0;
  for(const row of attended){const count=Number(row.verified_arrows),value=Number(row.verified_arrow_points);if(count>0&&Number.isFinite(value)&&value>=0&&value<=count*10){arrows+=count;points+=value;}}
  const memberDivisions=new Map();
  for(const row of attended){
    const division=String(bowTypeFor(row)||"").trim();if(!division||/^unspecified$|^no attended\b/i.test(division))continue;
    const member=String(row.member_number), counts=memberDivisions.get(member)||new Map();
    const distinct=counts.get(division)||new Set();distinct.add(String(row.event_key));counts.set(division,distinct);memberDivisions.set(member,counts);
  }
  const counts=new Map();
  for(const divisions of memberDivisions.values()){
    const most=[...divisions].sort((a,b)=>b[1].size-a[1].size||a[0].localeCompare(b[0]))[0]?.[0];
    if(most)counts.set(most,(counts.get(most)||0)+1);
  }
  const divisionRows=[...counts].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
  const recent=[...events].sort((a,b)=>String(b.event_date).localeCompare(String(a.event_date))).slice(0,5).map(event=>{
    const eventRows=rows.filter(row=>String(row.event_key)===String(event.event_key)), byMember=new Map();
    for(const row of eventRows){const key=String(row.member_number);byMember.set(key,(byMember.get(key)||false)||Number(row.score)>0);}
    return {...event,registered_count:byMember.size,attended_count:[...byMember.values()].filter(Boolean).length,no_show_count:[...byMember.values()].filter(x=>!x).length};
  });
  return {rows,active,totalMembers,attendedMembers:new Set(attended.map(r=>String(r.member_number)).filter(Boolean)).size,registeredMembers:selectedMembers.size,events,arrows,accuracy:arrows?points/(10*arrows):null,divisionRows,recent,end};
}
function dashboardHistogramKey(filters) { return JSON.stringify([filters.from,filters.to,filters.class_name,filters.division,filters.gender]); }
function localDashboardHistogram(data,filters) {
  const through=data.meta?.snapshot_through||"9999-12-31";
  const selected=new Set((data.dashboardResults||data.results||[]).filter(r=>dashboardMatches(r,filters)&&r.event_date<=through&&Number(r.score)>0).map(r=>[r.event_key,r.member_number,String(r.round_name||"").trim().toLowerCase()].join("|")));
  const cards=new Map((data.scorecards||[]).map(c=>[String(c.card_id),c]));
  const bins=Array.from({length:11},(_,i)=>({label:String(i),count:0}));let misses=0,xs=0;
  for(const end of QI.uniqueRows(data.ends||[],"end_id")){
    if(String(end.verification||"").toLowerCase()!=="verified")continue;
    const card=cards.get(String(end.card_id));if(!card)continue;
    const key=[card.event_key,card.member_number,String(end.round_name||"").trim().toLowerCase()].join("|");
    if(!selected.has(key))continue;
    for(let i=1;i<=6;i++){const mark=String(end["arrow_"+i]??"").trim().toUpperCase();if(mark==="M"){bins[0].count++;misses++;}else if(mark==="X"){bins[10].count++;xs++;}else if(/^(?:[0-9]|10)$/.test(mark))bins[Number(mark)].count++;}
  }
  return {bins,misses,xs};
}
async function requestDashboardHistogram(){
  const filters={...dashboardFilters()},key=dashboardHistogramKey(filters);
  const through=state.data.meta?.snapshot_through;
  const effective={...filters,to:through&&(!filters.to||through<filters.to)?through:filters.to};
  if(state.dashboardHistogram?.key===key)return;
  state.dashboardHistogram={key,loading:true};
  try{
    let stats;
    if(state.data.localMode)stats=localDashboardHistogram(state.data,effective);
    else {
      const qs=new URLSearchParams();for(const [k,v] of Object.entries(effective))if(k!=="year"&&v&&v!=="All")qs.set(k,v);
      const response=await quiverFetch("/api/dashboard-arrows?"+qs.toString(),{cache:"no-store",timeoutMs:65000,headers:state.session?.access_token?{authorization:`Bearer ${state.session.access_token}`}:{}});if(!response.ok)throw new Error("Arrow distribution is temporarily unavailable.");
      stats=await response.json();
    }
    if(key!==dashboardHistogramKey(dashboardFilters()))return;
    state.dashboardHistogram={key,...stats};
  }catch(error){if(key===dashboardHistogramKey(dashboardFilters()))state.dashboardHistogram={key,error:error.message};}
  if(state.view==="overview")renderOverview();
}
function bowDivisionColumns(rows){
 const max=Math.max(1,...rows.map(row=>Number(row.count)||0)),total=rows.reduce((n,row)=>n+(Number(row.count)||0),0);
 return rows.length?'<div class="bow-bar-chart" role="group" aria-label="Members by most common Bow Type">'+rows.map(({name,count})=>'<div class="bow-bar-row"><div class="bow-bar-label">'+bowTypeIcon(name)+'<strong>'+esc(name)+'</strong><span class="bow-bar-figures">'+number(count)+' · '+(total?100*Number(count)/total:0).toFixed(1)+'%</span></div><div class="bow-bar-track"><button class="bow-bar-fill" '+chartTotal(name,count,"members")+' style="width:'+Math.max(3,Math.round((Number(count)||0)/max*100))+'%"><span aria-hidden="true">'+number(count)+'</span></button></div></div>').join("")+'</div>'+chartSummary(rows,"name","count","Members by Bow Type"):'<div class="empty-state">No attended bow types match these filters.</div>';
}
function renderPublicOverview(){
  const d=state.data,summary=d.publicSummary||{},events=[...(d.events||[])].sort((a,b)=>String(b.event_date).localeCompare(String(a.event_date))).slice(0,8);
  const day=value=>value?new Date(String(value).slice(0,10)+"T12:00:00").toLocaleDateString("en-AU",{day:"numeric",month:"short",year:"numeric"}):"—";
  const signIn=state.session?"":'<div class="callout">Sign in to see the member directory and your own archer profile.</div>';
  content.innerHTML=`${head("The club at a glance","Club-wide totals and recent shoots. Individual member results are visible to organisers and to each archer for their own record.","Shirewood Forest Archers","")}${signIn}<div class="kpi-grid dashboard-kpis">${kpi("Memberships (Total)",number(summary.members||0),"All memberships on record")}${kpi("Memberships (Active)",number(summary.active_members||0),"Attended in the last 12 months")}${kpi("Events",number(summary.events||0),`${day(summary.first_event)} to ${day(summary.last_event)}`)}${kpi("Scored attendances",number(summary.scored_attendances||0),"Attendances with a positive score")}</div><section class="panel">${panelTitle("Recent recorded shoots","Registrations and attendance by event.",'<button class="subtle-link" data-action="view" data-view="events">Browse events</button>')}<div class="event-list">${events.map(eventCard).join("")||'<div class="empty-state">No shoots recorded yet.</div>'}</div></section>`;
}

function observedTenureChart(rows){
  if(!rows.length)return '<div class="empty-state">No positive-score attendance matches these filters.</div>';
  const chartWidth=Math.max(640,rows.length*60),max=Math.max(1,...rows.map(r=>r.mean_years||0)),width=(chartWidth-80)/Math.max(1,rows.length-1);
  const points=rows.map((r,i)=>r.mean_years===null?null:{...r,x:40+i*width,y:190-r.mean_years/max*150});
  const segments=[];let current=[];for(const p of points){if(p)current.push(p);else if(current.length){segments.push(current);current=[];}}if(current.length)segments.push(current);
  const lines=segments.map(group=>'<polyline points="'+group.map(p=>p.x+','+p.y).join(' ')+'" fill="none" stroke="#78a467" stroke-width="3"/>').join('');
  const dots=points.filter(Boolean).map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="4" fill="#6d965f"><title>'+p.year+': '+p.mean_years.toFixed(2)+' years; '+p.member_count+' active members; cutoff '+p.cutoff+'</title></circle><text class="tenure-point-value" x="'+p.x+'" y="'+(p.y-14)+'" text-anchor="middle">'+p.mean_years.toFixed(2)+'y</text><text class="tenure-point-count" x="'+p.x+'" y="'+(p.y+18)+'" text-anchor="middle">n='+p.member_count+'</text><text x="'+p.x+'" y="218" text-anchor="middle" font-size="10" fill="#68776c">'+p.year+'</text>').join('');
  const table='<table class="sr-only chart-accessible-summary"><caption>Observed tenure by calendar year</caption><thead><tr><th>Year</th><th>Mean years</th><th>Active members</th><th>Cutoff</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+r.year+'</td><td>'+(r.mean_years===null?'Not available':r.mean_years.toFixed(2))+'</td><td>'+r.member_count+'</td><td>'+esc(r.cutoff)+'</td></tr>').join('')+'</tbody></table>';
  return '<div class="labelled-trend-scroll"><svg class="trend-chart" style="min-width:'+chartWidth+'px" viewBox="0 0 '+chartWidth+' 230" role="img" aria-label="Mean observed tenure in years; n is active members"><line x1="40" y1="190" x2="'+(chartWidth-40)+'" y2="190" stroke="#e4ebe3"/>'+lines+dots+'</svg></div><p class="small-muted">Years of observed tenure · n = active members. Scroll sideways to see every labelled year.</p>'+table;
}

function renderOverview() {
  if(state.data?.publicMode)return renderPublicOverview();
  const activeId=document.activeElement?.id;
  const d=state.data,filters=dashboardFilters(),model=dashboardModel(d,filters);
  const all=d.dashboardResults||d.results||[];
  const options=key=>[...new Set(all.map(r=>String(key==="division"?bowTypeFor(r):r[key]||"Unspecified")))].sort((a,b)=>a.localeCompare(b));
  const dates=all.map(r=>String(r.event_date||"").slice(0,10)).filter(Boolean).sort();
  const years=[...new Set(dates.map(date=>date.slice(0,4)))].sort().reverse();
  const yearControl=`<label class="filter-label"><span class="filter-field-label">Year</span><select class="filter-select" id="dashboard-year"><option value="All">All years</option><option value="Custom" ${filters.year==="Custom"?"selected":""}>Custom range</option>${years.map(year=>`<option value="${year}" ${filters.year===year?"selected":""}>${year}</option>`).join("")}</select></label>`;
  const dateControls=filters.year==="Custom"?`<label class="filter-label"><span class="filter-field-label">From date</span><input class="filter-select" id="dashboard-from" type="date" value="${esc(filters.from)}"></label><label class="filter-label"><span class="filter-field-label">To date</span><input class="filter-select" id="dashboard-to" type="date" value="${esc(filters.to)}"></label>`:"";
  const trend=activeMemberTrend(model.rows,model.end,state.activeTrendPeriod);
  const tenure=QI.annualObservedTenure(all,{asOf:new Date().toLocaleDateString("en-CA",{timeZone:"Australia/Sydney"}),through:d.meta?.snapshot_through,from:filters.from,to:filters.to,matches:row=>dashboardMatches(row,{...filters,from:"",to:""})});
  const histogram=state.dashboardHistogram?.key===dashboardHistogramKey(filters)?state.dashboardHistogram:null;
  const bins=histogram?.bins||[],maxBin=Math.max(1,...bins.map(b=>b.count)),plottedArrows=bins.reduce((sum,bin)=>sum+Number(bin.count||0),0);
  const filterMarkup=`<section class="panel dashboard-filters ${dashboardFiltersPinned?"is-pinned":""}" aria-label="Dashboard filters"><div class="dashboard-filter-heading"><div><h2>Filter the dashboard</h2><p>Choose a year, or select Custom range to enter dates. Reset restores all years and categories.</p></div><div class="dashboard-filter-actions"><button type="button" class="secondary-button dashboard-pin-button" id="dashboard-pin" aria-pressed="${dashboardFiltersPinned}" title="${dashboardFiltersPinned?"Filters stay visible while you scroll":"Keep filters visible while you scroll"}">${dashboardFiltersPinned?"Unpin filters":"Pin filters"}</button><button type="button" class="secondary-button" id="dashboard-reset">Reset filters</button></div></div><div class="dashboard-filter-fields">${yearControl}${dateControls}${selectFilter("Class","dashboard-class",options("class_name"),filters.class_name)}${selectFilter("Bow Type","dashboard-division",options("division"),filters.division)}${selectFilter("Gender","dashboard-gender",options("gender"),filters.gender)}</div></section>`;
  const arrowChart=histogram?.error?`<div class="callout">${esc(histogram.error)} <button class="subtle-link" id="dashboard-retry-arrows">Retry</button></div>`:!histogram?.bins?'<div class="empty-state">Loading the matching verified arrow scores…</div>':plottedArrows===0?'<div class="empty-state">No verified arrows match these filters.</div>':`<div class="group-tabs distribution-toggle" aria-label="Arrow chart display"><button class="group-tab ${state.distributionView==="bars"?"active":""}" data-action="distribution-view" data-view="bars">Score bars</button><button class="group-tab ${state.distributionView==="target"?"active":""}" data-action="distribution-view" data-view="target">Target view</button></div>${state.distributionView==="bars"?`<div class="score-bars">${bins.map(b=>`<div class="score-col" ${chartTotal(b.label,b.count,"verified arrows")}>${arrowStack(b.count,Number(b.score??b.label)===10?histogram.xs:0,Number(b.count)?Math.max(3,Math.round(b.count/maxBin*128)):0)}<span>${b.label}</span></div>`).join("")}</div>`:`${distributionTarget(bins,histogram.xs,histogram.misses,6)}`}${chartSummary(bins,"label","count","Arrow score totals")}<div class="score-legend"><span class="score-chip">M misses: ${number(histogram.misses)}</span><span class="score-chip">10s: ${number(Math.max(0,(bins.find(b=>Number(b.score??b.label)===10)?.count||0)-histogram.xs))}</span><span class="score-chip">Xs: ${number(histogram.xs)}</span></div><p class="small-muted">Expanded scorecard marks: ${number(plottedArrows)}.${plottedArrows===model.arrows?"":" Result summaries and expanded scorecards currently have different coverage."}</p>`;
  content.innerHTML=`${head("The club at a glance","Explore the club records with one set of filters.","Shirewood Forest Archers","")}${filterMarkup}<div class="kpi-grid dashboard-kpis">${kpi("Members attended",number(model.attendedMembers),`${number(model.registeredMembers)} registered in the selection`)}${kpi("Memberships (Active)",number(model.active),"Positive score in the latest 12 months of the selection")}${kpi("Events",number(model.events.length),"Distinct shoots matching the filters")}${kpi("Accuracy",pct(model.accuracy),"Verified arrow points / possible points")}${kpi("Arrows",number(model.arrows),"Verified arrows in matching result summaries")}</div>
  <section class="panel dashboard-chart-panel">${panelTitle("Active members over time","Distinct members with a positive result in the preceding 12 months, within the selected filters.",`<label class="filter-label"><span class="filter-field-label">Trend interval</span><select class="filter-select" id="active-period"><option value="yearly" ${state.activeTrendPeriod==="yearly"?"selected":""}>Yearly</option><option value="monthly" ${state.activeTrendPeriod==="monthly"?"selected":""}>Monthly · last 24 months</option></select></label>`)}${trend.length?`<svg class="trend-chart" viewBox="0 0 640 230" role="img" aria-label="Filtered active members over time">${trendSvg(trend)}</svg>`:'<div class="empty-state">No attended results match these filters.</div>'}</section>
  <section class="panel dashboard-chart-panel">${panelTitle("Average observed tenure by year","Elapsed years since first positive result, among members active in each selected year. Historical years use their own cutoff; current/custom selections stop at the shown date. Recorded history may begin after actual membership.")}${observedTenureChart(tenure)}</section>
  <section class="panel dashboard-chart-panel">${panelTitle("Most common bow types","Members grouped by their most frequent attended bow type within the selection. Each member is counted once.")}${bowDivisionColumns(model.divisionRows)}</section>
  <div class="grid-even"><section class="panel">${panelTitle("Arrow score distribution","Verified arrows only. M counts as zero; X is included in the 10 bucket.")}${arrowChart}</section><section class="panel">${panelTitle("Recent recorded shoots","Registrations and attendance within the selected filters.",'<button class="subtle-link" data-action="view" data-view="events">Browse events</button>')}<div class="event-list">${model.recent.map(eventCard).join("")||'<div class="empty-state">No shoots match these filters.</div>'}</div></section></div><div class="callout"><strong>Selection rules:</strong> The main member total counts distinct members with a positive score; registrations are shown separately. Active requires a positive score in the trailing year. Activity is measured over the 12 months ending ${dateLabel(model.end)} and is limited to the selected dates, class, bow type and gender. Accuracy and arrows use verified records. Blank arrows are not misses.</div>`;
  const update=(key,value)=>{
    let next;try{next=QI.changeDateFilter(dashboardFilters(),key,value);}catch(error){notify(error.message);renderOverview();return;}
    if(next.from&&next.to&&next.from>next.to){notify("The start date must be on or before the end date.");renderOverview();return;}
    state.dashboardFilters=next;renderOverview();void requestDashboardHistogram();
  };
  for(const [id,key] of [["dashboard-year","year"],["dashboard-from","from"],["dashboard-to","to"],["dashboard-class","class_name"],["dashboard-division","division"],["dashboard-gender","gender"]])$("#"+id)?.addEventListener("change",e=>update(key,e.target.value));
  $("#dashboard-pin")?.addEventListener("click",()=>{dashboardFiltersPinned=!dashboardFiltersPinned;localStorage.setItem("quiverDashboardFiltersPinned",String(dashboardFiltersPinned));renderOverview();});
  $("#dashboard-reset")?.addEventListener("click",()=>{state.dashboardFilters=QI.changeDateFilter({},"year","All");renderOverview();void requestDashboardHistogram();});
  $("#active-period")?.addEventListener("change",e=>{state.activeTrendPeriod=e.target.value;renderOverview();});
  $("#dashboard-retry-arrows")?.addEventListener("click",()=>{state.dashboardHistogram=null;void requestDashboardHistogram();});
  if(activeId)$("#"+CSS.escape(activeId))?.focus();
  if(!histogram)void requestDashboardHistogram();
}

function eventCard(event) {
  const [day, month] = slugDate(event.event_date);
  return `<div class="event-card" data-action="event" data-event="${esc(event.event_key)}"><div class="event-date"><b>${esc(day)}</b><small>${esc(month)}</small></div><div><div class="event-title">${esc(event.event_name)}</div><div class="event-meta">${number(event.registered_count)} registered · ${number(event.no_show_count)} no-shows</div></div><div class="event-count"><b>${isUpcomingEvent(event)?"—":number(event.attended_count)}</b>${isUpcomingEvent(event)?"not held yet":"attended"}</div></div>`;
}
function bindFilter(id,key,rerender,stateKey){
  const control=$("#"+id); if(!control)return;
  control.addEventListener("change",()=>{state[stateKey]||={};state[stateKey][key]=control.value;rerender();});
}
async function loadMemberDirectoryDivisions(){
  if(state.data?.localMode||state.memberDirectoryDivisions||state.memberDirectoryDivisionLoading)return;
  state.memberDirectoryDivisionLoading=true;
  try{
    const values=new Map();let offset=0;
    do{
      const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,"")+"/rest/v1/rpc/quiver_member_directory_divisions",{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:JSON.stringify({p_offset:offset})});
      if(!response.ok)throw Error("Directory divisions unavailable");
      const page=await response.json();
      for(const row of page.rows||[])values.set(String(row.member_number),row.competition_division);
      offset=page.next_offset;
    }while(offset!==null);
    state.memberDirectoryDivisions=values;
    if(state.view==="members")renderMembers();
  }catch{state.memberDirectoryDivisionError=true;}
  finally{state.memberDirectoryDivisionLoading=false;}
}
function groupDirectoryMembers(members,summaries,results,fields,divisionLookup=null){
  if(!fields.length)return [{label:"All members",members}];
  const latest=new Map();
  for(const row of results){
    const id=String(row.member_number||"");
    const previous=latest.get(id);
    if(id&&(!previous||String(row.event_date||"")>String(previous.event_date||"")))latest.set(id,row);
  }
  const labels={bow:"Bow Type",division:"Club Division",gender:"Gender",class_name:"Class"};
  const buckets=new Map();
  for(const member of members){
    const summary=summaries.get(member.member_number),row=latest.get(String(member.member_number));
    const reviewed=row?competitionDivisionFor(row):null;
    const values={bow:summary?.recentDivision,division:reviewed&&reviewed!=="Not assigned"?reviewed:divisionLookup?.get(String(member.member_number)),gender:member.last_gender,class_name:summary?.latestClass};
    const label=fields.map(field=>`${labels[field]}: ${values[field]&&values[field]!=="-"?values[field]:field==="division"&&!divisionLookup&&!state.data?.localMode?(state.memberDirectoryDivisionError?"Source unavailable":"Source loading"):"Not recorded"}`).join(" / ");
    if(!buckets.has(label))buckets.set(label,[]);
    buckets.get(label).push(member);
  }
  return [...buckets].sort(([a],[b])=>a.localeCompare(b)).map(([label,items])=>({label,members:items}));
}
async function loadDivisionRecommendations(){
  if(state.data?.localMode||!canManageClubRecords()||state.divisionRecommendations)return;
  try{
    const rows=await achievementRpc("quiver_division_recommendations",{});
    state.divisionRecommendations=new Map(rows.map(row=>[String(row.member_number),row]));
  }catch{state.divisionRecommendationsError=true;}
}
function divisionRecommendationMarkup(memberNumber){
  if(!canManageClubRecords())return "";
  const recommendation=state.divisionRecommendations?.get(String(memberNumber));
  return recommendation?`<span class="score-chip division-recommendation">Review for Div ${recommendation.division-1} (${recommendation.qualifying} of last 5 shoots)</span>`:"";
}
function directoryDivision(member,summaries){
  const row=summaries.get(member.member_number)?.memberEvents.find(event=>event.attended&&event.rows.some(item=>/^DIV [123]$/i.test(competitionDivisionFor(item))))?.rows.find(item=>/^DIV [123]$/i.test(competitionDivisionFor(item)));
  return row?competitionDivisionFor(row):state.memberDirectoryDivisions?.get(String(member.member_number));
}
async function loadFrequentClubDivisions(){
  if(state.data?.localMode||!canManageClubRecords()||state.frequentClubDivisions||state.frequentClubDivisionLoading||state.frequentClubDivisionError)return;
  state.frequentClubDivisionLoading=true;
  try{
    const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,"")+"/rest/v1/rpc/quiver_member_frequent_club_divisions",{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:"{}"});
    if(!response.ok)throw Error("Frequent club divisions unavailable");
    state.frequentClubDivisions=new Map(Object.entries(await response.json()));
  }catch{state.frequentClubDivisionError=true;}
  finally{state.frequentClubDivisionLoading=false;if(state.view==="members")renderMembers();}
}
function frequentClubDivisionLabel(member){
  if(state.frequentClubDivisionError)return "Unavailable";
  if(state.frequentClubDivisions){const value=state.frequentClubDivisions.get(String(member.member_number));return (typeof value==="string"?value:value?.division)||"Not recorded";}
  return state.data?.localMode?"Not recorded":"Loading…";
}
function latestSourcePlacing(member,info){
  const metric=state.frequentClubDivisions?.get(String(member.member_number));
  if(metric&&typeof metric==="object"&&metric.placing)return metric.placing;
  const facts=state.sourceFacts?.rows||{};
  const rows=(info?.rows||[]).filter(r=>Number(r.score)>0&&Number(facts[r.result_id]?.source_rank)>0&&!facts[r.result_id]?.flagged_invalid);
  const latest=rows.at(-1);
  if(!latest)return null;
  const places=rows.filter(r=>r.event_date===latest.event_date).map(r=>({rank:facts[r.result_id].source_rank,scope:facts[r.result_id].source_rank_scope||r.round_name||"Scope not recorded"}));
  return {date:latest.event_date,places};
}
function memberPlacingLabel(placing){return placing?.places?.length?[...new Set(placing.places.map(p=>"#"+p.rank+" ("+p.scope+")"))].join(" / "):"Not recorded";}
function renderMembers() {
  void loadFrequentClubDivisions();
  if(!state.data.localMode&&!state.memberDirectoryDivisions&&!state.memberDirectoryDivisionLoading&&!state.memberDirectoryDivisionError)void loadMemberDirectoryDivisions();
  const d=state.data; const search=state.memberQuery.trim().toLowerCase();
  const summaries=memberInsightsIndex();
  const filters={division:"All",competition_division:"All",class_name:"All",gender:"All",activeOnly:false,...state.memberFilters};
  const clubDivisions=[...new Set(d.members.map(member=>directoryDivision(member,summaries)).filter(Boolean))].sort(compareDimension);
  const directoryFields={division:"Bow Type",competition_division:"Division",class_name:"Class",gender:"Gender"};
  const divisions=[...new Set([...summaries.values()].map(x=>x.recentDivision).filter(x=>x&&x!=="—"))].sort();
  const classes=[...new Set([...summaries.values()].map(x=>x.latestClass).filter(x=>x&&x!=="—"))].sort();
  let members=(d.members||[]).filter(member=>{
    const summary=summaries.get(member.member_number);
    const rows=summary?.rows||[];
    if(search&&!`${member.name} ${member.member_number} ${member.original_name||""}`.toLowerCase().includes(search))return false;
    if(filters.division!=="All"&&summary?.recentDivision!==filters.division)return false;
    if(filters.competition_division!=="All"&&directoryDivision(member,summaries)!==filters.competition_division)return false;
    if(filters.class_name!=="All"&&summary?.latestClass!==filters.class_name)return false;
    if(filters.gender!=="All"&&member.last_gender!==filters.gender)return false;
    if(filters.activeOnly&&!activeMember(member))return false;
    return true;
  }).sort((a,b)=>a.name.localeCompare(b.name));
  const pageSize=50,pageCount=Math.max(1,Math.ceil(members.length/pageSize));
  state.memberPage=Math.min(Math.max(1,Number(state.memberPage)||1),pageCount);
  const pageStart=(state.memberPage-1)*pageSize,visibleMembers=members.slice(pageStart,pageStart+pageSize);
  const memberGroups=groupDirectoryMembers(visibleMembers,summaries,d.results||[],state.memberGroupFields,state.memberDirectoryDivisions);
  const pagination=pageCount>1?'<nav class="member-pagination" aria-label="Member list pages"><button type="button" class="secondary-button" data-member-page="prev" '+(state.memberPage===1?'disabled':'')+'>Previous</button><span>Page '+state.memberPage+' of '+pageCount+' · showing '+(pageStart+1)+'–'+Math.min(pageStart+pageSize,members.length)+' of '+number(members.length)+' members</span><button type="button" class="secondary-button" data-member-page="next" '+(state.memberPage===pageCount?'disabled':'')+'>Next</button></nav>':'';
  const memberTable=`<table><thead><tr><th>Member</th><th>Activity</th><th>Registered</th><th>Attended</th><th>First seen</th><th>Last seen</th><th>Frequent bow type</th>${canManageClubRecords()?`<th>Club division (12m)</th>`:""}<th>Last recorded class</th><th>Accuracy (12m)</th><th>Lifetime accuracy</th><th>Latest rating</th><th>Latest source placing</th></tr></thead><tbody>${members.length?memberGroups.map(group=>`${state.memberGroupFields.length?`<tr><th colspan="${canManageClubRecords()?13:12}" scope="colgroup">${esc(group.label)} (${number(group.members.length)} on this page)</th></tr>`:""}${group.members.map(member=>{const summary=summaries.get(member.member_number);return `<tr class="clickable" data-action="member" data-member="${esc(member.member_number)}"><td><span class="member-identity">${memberAvatar(member)}<span><span class="member-name">${esc(member.name)}</span><span class="member-id">#${esc(member.member_number)}</span></span></span></td><td>${badge(activeMember(member)?"Active":"Inactive")}${divisionRecommendationMarkup(member.member_number)}</td><td>${number(summary.registered)}</td><td>${number(summary.attended)}</td><td>${dateLabel(summary.firstSeen)}</td><td>${dateLabel(summary.lastSeen)}</td><td>${esc(summary.recentDivision)}${summary.recentDivisionCounts[0]?`<div class="small-muted">${number(summary.recentDivisionCounts[0].count)} recorded events</div>`:""}</td>${canManageClubRecords()?`<td>${esc(frequentClubDivisionLabel(member))}</td>`:""}<td>${esc(summary.latestClass)}</td><td><span class="score-value">${pct(summary.rollingPerformance.average==null?null:summary.rollingPerformance.average/10)}</span></td><td>${pct(summary.lifetimePerformance.average==null?null:summary.lifetimePerformance.average/10)}</td><td>${esc(memberRatingLabel(summary.latestRating))}<div class="small-muted">${dateLabel(summary.latestRating?.date)}</div></td><td>${esc(memberPlacingLabel(latestSourcePlacing(member,summary)))}</td></tr>`}).join("")}`).join(""):`<tr><td class="empty-row" colspan="${canManageClubRecords()?13:12}">No members match these filters.</td></tr>`}</tbody></table>`;
  const memberCards=members.length?memberGroups.map(group=>`${state.memberGroupFields.length?`<h3 class="member-group-heading">${esc(group.label)} (${number(group.members.length)} on this page)</h3>`:""}${group.members.map(member=>{const summary=summaries.get(member.member_number);return `<button type="button" class="member-directory-card clickable" data-action="member" data-member="${esc(member.member_number)}"><div class="member-directory-card-head"><span class="member-identity">${memberAvatar(member)}<span><span class="member-name">${esc(member.name)}</span><span class="member-id">#${esc(member.member_number)}</span></span></span>${badge(activeMember(member)?"Active":"Inactive")}</div>${divisionRecommendationMarkup(member.member_number)}<div class="member-directory-card-stats"><div class="participation-primary"><small>Attended</small><strong>${number(summary.attended)}</strong></div><div class="participation-secondary"><small>Registered</small><strong>${number(summary.registered)}</strong></div><div><small>Accuracy (12m)</small><strong>${pct(summary.rollingPerformance.average==null?null:summary.rollingPerformance.average/10)}</strong></div><div><small>Lifetime accuracy</small><strong>${pct(summary.lifetimePerformance.average==null?null:summary.lifetimePerformance.average/10)}</strong></div><div><small>Latest rating</small><strong>${esc(memberRatingLabel(summary.latestRating))}</strong><small>${dateLabel(summary.latestRating?.date)}</small></div><div><small>Latest source placing</small><strong>${esc(memberPlacingLabel(latestSourcePlacing(member,summary)))}</strong></div><div><small>Frequent Bow Type</small><strong>${esc(summary.recentDivision)}</strong></div><div><small>Last class</small><strong>${esc(summary.latestClass)}</strong></div>${canManageClubRecords()?`<div><small>Club division (12m)</small><strong>${esc(frequentClubDivisionLabel(member))}</strong></div>`:""}</div><div class="member-directory-card-dates"><span>First seen <b>${dateLabel(summary.firstSeen)}</b></span><span>Last seen <b>${dateLabel(summary.lastSeen)}</b></span></div></button>`}).join("")}`).join(""):`<div class="empty-state">No members match these filters.</div>`;
  const layoutToggle=`<div class="group-tabs member-layout-toggle" role="group" aria-label="Member list layout"><button type="button" class="group-tab ${state.memberLayout==="table"?"active":""}" data-member-layout="table" aria-pressed="${state.memberLayout==="table"}">Table</button><button type="button" class="group-tab ${state.memberLayout==="cards"?"active":""}" data-member-layout="cards" aria-pressed="${state.memberLayout==="cards"}">Cards</button></div>`;
  content.innerHTML=`${head("Member directory","Search members and compare their activity, attendance history, latest class and most frequent recent division.","Members")}<section class="panel table-panel"><div class="table-toolbar"><div class="search-wrap"><input class="search-input" id="member-search" value="${esc(state.memberQuery)}" placeholder="Search name or member number" /></div>${selectFilter("Bow Type","member-division",divisions,filters.division)}${selectFilter("Division","member-competition",clubDivisions,filters.competition_division)}<label class="filter-label">Sort by<select class="filter-select" id="member-sort"><option value="name">Name</option>${Object.entries(directoryFields).map(([key,label])=>`<option value="${key}" ${state.memberSort===key?"selected":""}>${label}</option>`).join("")}</select></label>${selectFilter("Last class","member-class",classes,filters.class_name)}${selectFilter("Gender","member-gender",[...new Set(d.members.map(m=>m.last_gender).filter(Boolean))].sort(),filters.gender)}<label class="active-members-toggle"><input id="member-active-only" type="checkbox" ${filters.activeOnly?"checked":""}>Active members only</label>${layoutToggle}</div><fieldset class="control-set member-group-controls"><legend>Group members (select more than one)</legend><div class="group-tabs">${[["bow","Bow Type"],["division","Club Division"],["gender","Gender"],["class_name","Class"]].map(([field,label])=>`<button type="button" class="group-tab ${state.memberGroupFields.includes(field)?"active":""}" data-member-group="${field}" aria-pressed="${state.memberGroupFields.includes(field)}">${label}</button>`).join("")}</div></fieldset>${state.memberLayout==="cards"?`<div class="member-directory-cards">${memberCards}</div>`:`<div class="table-scroll">${memberTable}</div>`}${pagination}<div class="table-toolbar"><span class="small-muted">${number(members.length)} members shown. Bow type frequency uses the 12 months ending at each member’s last attended shoot. Club division and rolling arrow metrics use the last 12 months to today. Arrow averages are weighted by verified arrows. Registration counts start at first attended shoot. Source placing is not the annual SWFA ranking, which is not published.</span></div></section>`;

  $("#member-search")?.addEventListener("input",e=>{state.memberQuery=e.target.value;state.memberPage=1;renderMembers();const input=$("#member-search");input.focus();input.setSelectionRange(input.value.length,input.value.length)});
  for(const [id,key] of [["member-division","division"],["member-competition","competition_division"],["member-class","class_name"],["member-gender","gender"]]){$("#"+id)?.addEventListener("change",event=>{state.memberFilters={...filters,[key]:event.target.value};state.memberPage=1;renderMembers();});}
  $("#member-sort")?.addEventListener("change",event=>{state.memberSort=event.target.value;state.memberPage=1;renderMembers();});
  $("#member-active-only")?.addEventListener("change",event=>{state.memberFilters={...filters,activeOnly:event.target.checked};state.memberPage=1;renderMembers()});
  $(".member-layout-toggle")?.addEventListener("click",event=>{const button=event.target.closest("[data-member-layout]");if(!button)return;state.memberLayout=button.dataset.memberLayout;renderMembers();});
  $(".member-group-controls")?.addEventListener("click",event=>{const field=event.target.closest("[data-member-group]")?.dataset.memberGroup;if(!field)return;state.memberGroupFields=state.memberGroupFields.includes(field)?state.memberGroupFields.filter(value=>value!==field):[...state.memberGroupFields,field];state.memberPage=1;renderMembers();});
  $(".member-pagination")?.addEventListener("click",event=>{const button=event.target.closest("[data-member-page]");if(!button||button.disabled)return;state.memberPage+=button.dataset.memberPage==="next"?1:-1;renderMembers();});
}
function divisionBadgesMarkup(memberNumber){
  const rows=state.sourceFacts?.achievements?.[memberNumber]?.division_badges||[];
  if(!rows.length)return "";
  const labels={first:"First shoot",five:"Five shoots",above:"Shot above main division"};
  return `<section class="panel"><h2>Division badges</h2><div class="member-badge-list">${rows.map(row=>`<span class="member-badge"><strong>Div ${number(row.division)} &middot; ${labels[row.kind]}</strong><small>${dateLabel(row.event_date)} &middot; Provisional</small></span>`).join("")}</div></section>`;
}
function memberAchievementChart(info,memberNumber){
  const counts=new Map();
  for(const event of info.memberEvents){
    const labels=new Set(event.rows.filter(row=>Number(row.score)>0).map(resultClassification).filter(Boolean));
    for(const label of labels)counts.set(label,(counts.get(label)||0)+1);
  }
  const rows=[...counts].map(([label,count])=>({label,count}));
  const max=Math.max(1,...rows.map(row=>row.count));
  const extras=state.sourceFacts?.achievements?.[memberNumber];
  return `<section class="panel"><h2>Classifications and awards</h2>${rows.length?`<div class="classification-columns" role="group" aria-label="Attended shoots by classification">${rows.map(row=>`<div ${chartTotal(row.label,row.count,"shoots")}><strong>${row.count}</strong><i style="height:${80*row.count/max}px"></i><span>${esc(row.label)}</span></div>`).join("")}</div>${chartSummary(rows,"label","count","Classification counts")}`:"<p>No source classifications recorded.</p>"}${extras?`<p>Bronze All Gold &middot; <strong>${number(extras.bronze_all_gold)} recorded ends</strong></p>`:""}</section>`;
}
function memberPerformanceHistory(info){
  const accuracy=[],ratings=[],placings=[];
  const facts=state.sourceFacts?.rows||{};
  for(const event of info.memberEvents.filter(e=>e.attended&&e.event_date<=memberReportingDate()).sort((a,b)=>a.event_date.localeCompare(b.event_date))){
    const rows=event.rows.filter(r=>Number(r.score)>0&&!facts[r.result_id]?.flagged_invalid);
    const stats=memberArrowAverage(rows);
    if(stats.average!=null)accuracy.push({date:event.event_date,name:event.event_name,value:stats.average*10,detail:stats.arrows+" verified arrows"});
    for(const row of rows){
      const rating=String(row.rating??"").trim();
      if(/^\d+(?:\.\d+)?$/.test(rating)&&Number(rating)>0)ratings.push({date:event.event_date,name:event.event_name,value:Number(rating),detail:row.round_name||""});
      const fact=facts[row.result_id];
      if(Number(fact?.source_rank)>0)placings.push({date:event.event_date,name:event.event_name,value:Number(fact.source_rank),detail:fact.source_rank_scope||row.round_name||"Scope not recorded"});
    }
  }
  return {accuracy,ratings,placings};
}
function memberMetricChart(rows,{label,suffix="",digits=1,maximum=null,connect=false,reverse=false}){
  if(!rows.length)return '<div class="empty-state">No recorded '+esc(label.toLowerCase())+' available.</div>';
  const dates=[...new Set(rows.map(r=>r.date))].sort();
  const max=maximum??Math.max(1,...rows.map(r=>r.value));
  const min=reverse?1:0;
  const x=d=>dates.length===1?320:48+544*dates.indexOf(d)/(dates.length-1);
  const y=v=>reverse?30+(v-min)/(max-min||1)*140:170-(v-min)/(max-min||1)*140;
  const fmt=v=>number(v,digits)+suffix;
  const points=rows.map(r=>`${x(r.date)},${y(r.value)}`).join(" ");
  const ticks=dates.filter((d,i)=>dates.length<=5||i===0||i===dates.length-1||i%Math.ceil((dates.length-1)/4)===0);
  return `<svg class="trend-chart" viewBox="0 0 640 210" role="img" aria-label="${esc(label)} over time"><line x1="48" y1="170" x2="592" y2="170" stroke="#e4ebe3"/><text x="4" y="30" font-size="11" fill="currentColor">${fmt(reverse?min:max)}</text><text x="4" y="170" font-size="11" fill="currentColor">${fmt(reverse?max:min)}</text>${connect?`<polyline points="${points}" fill="none" stroke="#78a467" stroke-width="3"/>`:""}${rows.map(r=>`<circle cx="${x(r.date)}" cy="${y(r.value)}" r="4" fill="#6d965f"><title>${esc(dateLabel(r.date)+" · "+r.name+" · "+r.detail+": "+fmt(r.value))}</title></circle>${rows.length<=10?`<text x="${x(r.date)}" y="${y(r.value)-8}" text-anchor="middle" font-size="12" fill="currentColor">${fmt(r.value)}</text>`:""}`).join("")}${ticks.map(d=>`<text x="${x(d)}" y="194" text-anchor="middle" font-size="11" fill="currentColor">${esc(dateLabel(d,{day:"numeric",month:"short",year:"2-digit"}))}</text>`).join("")}</svg><details><summary>Recorded values</summary><div class="table-scroll"><table><thead><tr><th>Date</th><th>Event / scope</th><th>${esc(label)}</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${dateLabel(r.date)}</td><td>${esc(r.name)}<div class="small-muted">${esc(r.detail)}</div></td><td>${fmt(r.value)}</td></tr>`).join("")}</tbody></table></div></details>`;
}
function memberWeeklyImprovement(info){
  const weeks=new Map(), facts=state.sourceFacts?.rows||{};
  const monday=date=>{const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);};
  const nextWeek=date=>{const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+7);return d.toISOString().slice(0,10);};
  const today=memberReportingDate();
  for(const row of QI.uniqueRows(info.rows).filter(r=>Number(r.score)>0&&/^\d{4}-\d{2}-\d{2}$/.test(String(r.event_date||""))&&Number.isFinite(Date.parse(r.event_date+"T12:00:00Z"))&&r.event_date<=today&&!facts[r.result_id]?.flagged_invalid)){
    const week=monday(row.event_date);
    if(!weeks.has(week))weeks.set(week,[]);
    weeks.get(week).push(row);
  }
  const output=[];
  for(const [week,rows] of [...weeks].sort(([a],[b])=>a.localeCompare(b))){
    const stats=memberArrowAverage(rows);
    // Ratings are compared only within a known bow type and discipline; don't mix unknown disciplines.
    const accuracy=stats.average==null?null:stats.average*10;
    const ratings=new Map();
    for(const row of rows){
      const raw=String(row.rating??"").trim();
      if(!/^\d+(?:\.\d+)?$/.test(raw)||!Number.isFinite(Number(raw))||Number(raw)<=0)continue;
      const bow=String(row.division||"").trim(),round=String(row.round_name||"").trim();
      if(!bow||!round||/^(?:unknown|unspecified|unlabelled|unlabeled)\b/i.test(round)||/^(?:unknown|unspecified)\b/i.test(bow))continue;
      const key=bow+" · "+round;
      if(!ratings.has(key))ratings.set(key,[]);
      ratings.get(key).push(Number(raw));
    }
    const ratingMeans=new Map([...ratings].map(([key,values])=>[key,values.reduce((a,b)=>a+b,0)/values.length]));
    const previous=output.at(-1),adjacent=previous&&nextWeek(previous.week)===week;
    const ratingChanges=adjacent?[...ratingMeans].filter(([key])=>previous.ratingMeans.has(key)).map(([key,value])=>({key,delta:value-previous.ratingMeans.get(key)})):[];
    output.push({week,accuracy,arrows:stats.arrows,accuracyChange:adjacent&&accuracy!=null&&previous.accuracy!=null?accuracy-previous.accuracy:null,ratingMeans,ratingChanges});
  }
  return output;
}
function memberImprovementMarkup(info){
  const weeks=memberWeeklyImprovement(info);
  const signed=(n,suffix)=>n==null?"—":(n>0?"+":"")+number(n,1)+suffix;
  const latest=weeks.at(-1);
  return `<section class="panel member-improvement-panel">${panelTitle("Improvement over time","Monday–Sunday weeks in Sydney. Accuracy is arrow-weighted; change is versus the immediately preceding calendar week. Missing weeks are not treated as zero.")}${latest?`<div class="recent-profile-grid"><div class="coverage-stat"><b>${signed(latest.accuracyChange," pp")}</b><span>Latest recorded week accuracy change</span></div><div class="coverage-stat"><b>${latest.accuracy==null?"—":number(latest.accuracy,1)+"%"}</b><span>Latest recorded week accuracy · ${number(latest.arrows)} verified arrows</span></div></div>`:""}<div class="table-scroll"><table><thead><tr><th>Week beginning</th><th>Accuracy</th><th>Change (pp)</th><th>Rating by round / bow</th><th>Same-round rating change</th></tr></thead><tbody>${weeks.slice().reverse().map(w=>`<tr><td>${dateLabel(w.week)}</td><td>${w.accuracy==null?"—":number(w.accuracy,1)+"%"}</td><td>${signed(w.accuracyChange," pp")}</td><td>${[...w.ratingMeans].map(([key,v])=>esc(key)+": "+number(v,1)).join("<br>")||"—"}</td><td>${w.ratingChanges.map(r=>esc(r.key)+": "+signed(r.delta,"")).join("<br>")||"—"}</td></tr>`).join("")||'<tr><td colspan="5">No attended weeks recorded.</td></tr>'}</tbody></table></div><p class="small-muted">Raw accuracy changes can reflect different distances or faces rather than skill improvement. Rating changes here are conservative same-round comparisons; cross-round rating parity and published SWFA rankings remain separate work.</p></section>`;
}
function memberPerformanceMarkup(info){
  const history=memberPerformanceHistory(info);
  return `<h3>Accuracy (%)</h3><p class="small-muted">Verified arrow points as a percentage of possible points for each attended shoot.</p>${memberMetricChart(history.accuracy,{label:"Accuracy",suffix:"%",maximum:100,connect:true})}<h3>Archer's Diary rating</h3><p class="small-muted">Recorded rating for each round. Multiple rounds can have different ratings.</p>${memberMetricChart(history.ratings,{label:"Rating"})}<h3>Ranking / event placing</h3><p class="small-muted">Recorded source placing within its original scope (1 is best). Annual SWFA ranking is not published.</p>${memberMetricChart(history.placings,{label:"Source placing",digits:0,reverse:true})}`;
}
function renderMemberProfile(memberNumber,returnMarkup=false) {
  const personalProfile=state.myArcher?.claim_status==="approved"&&state.myArcher.member_number===memberNumber;
  const member=state.data.members.find(x=>x.member_number===memberNumber);
  if(!member){if(returnMarkup)return "";state.view="members";render();return;}
  const info=memberInsights(memberNumber);
  const attendedEvents=info.memberEvents.filter(event=>event.attended).sort((a,b)=>String(a.event_date).localeCompare(String(b.event_date)));

  const badgeRules=new Map((state.data.milestone_catalogue||[]).map(rule=>[rule.milestone_id,rule]));
  const evidence=(state.data.milestones||[]).filter(item=>item.member_number===memberNumber&&badgeRules.get(item.milestone_id)?.display_as_badge!==false).sort((a,b)=>String(a.occurrence_date).localeCompare(String(b.occurrence_date)));
  const journeyRules=(state.data.milestone_catalogue||[]).filter(rule=>rule.display_as_badge!==false&&String(rule.measure||"").toLowerCase()==="shoots"&&Number(rule.threshold)>0).sort((a,b)=>Number(a.threshold)-Number(b.threshold));
  const distribution=member.score_distribution||{};
  const visibleEvents=state.memberEventFilter==="all"?info.memberEvents:info.memberEvents.filter(event=>event.attended);
  const frequencyTable=(title,rows,label)=>`<section class="member-frequency"><h3>${title}</h3><div class="table-scroll"><table><thead><tr><th>${label}</th><th>Attended events</th></tr></thead><tbody>${rows.map(row=>`<tr><td>${esc(row.name)}</td><td>${number(row.count)}</td></tr>`).join("")||`<tr><td colspan="2" class="empty-row">No attended records</td></tr>`}</tbody></table></div></section>`;
  let profileHtml=`<div class="profile-top">${memberAvatar(member,true)}<div class="profile-heading"><div class="eyebrow">Member profile · ${esc(member.member_number)}</div><h1>${esc(member.name)}</h1><p>Membership length: <strong>${QI.membership(info.firstSeen,info.lastSeen).label}</strong> (first through last seen, inclusive)</p><p>First seen ${dateLabel(info.firstSeen)} · Last seen ${dateLabel(info.lastSeen)}</p></div><button class="icon-text-button" data-action="view" data-view="${personalProfile?"my-archer":"members"}">${controlIcon("back")}<span>${personalProfile?"Back to Archer Profile":"Back to members"}</span></button></div><div class="profile-kpis"><div class="mini-stat"><span>Activity</span><b>${activeMember(member)?"Active":"Inactive"}</b><small>12 months to snapshot date</small></div><div class="mini-stat"><span>Attended events</span><b>${number(info.attended)}</b><small>At least one score above zero</small></div><div class="mini-stat participation-secondary"><span>Registered events</span><b>${number(info.registered)}</b><small>Distinct event entries from first attended shoot</small></div><div class="mini-stat"><span>Club attendance</span><b>${pct(info.attendanceRate)}</b><small>${number(info.attendedInRange)} of ${number(info.clubEvents)} club events between first and last seen</small></div><div class="mini-stat"><span>No-show rate</span><b>${pct(info.noShowRate)}</b><small>${number(info.noShows)} zero-score events of ${number(info.registered)} registrations</small></div><div class="mini-stat"><span>Accuracy (12m)</span><b>${pct(info.rollingPerformance.average==null?null:info.rollingPerformance.average/10)}</b><small>${number(info.rollingPerformance.arrows)} verified arrows</small></div><div class="mini-stat"><span>Lifetime accuracy</span><b>${pct(info.lifetimePerformance.average==null?null:info.lifetimePerformance.average/10)}</b><small>${number(info.lifetimePerformance.arrows)} verified arrows</small></div><div class="mini-stat"><span>Latest rating</span><b>${esc(memberRatingLabel(info.latestRating))}</b><small>${dateLabel(info.latestRating?.date)}</small></div><div class="mini-stat"><span>Latest source placing</span><b>${esc(memberPlacingLabel(latestSourcePlacing(member,info)))}</b><small>Annual SWFA ranking not published</small></div></div><div class="grid-two"><section class="panel">${panelTitle("Performance over time","Comparable accuracy, rating and recorded placing for attended shoots.")}${memberPerformanceMarkup(info)}</section><section class="panel">${panelTitle("Recent shooting profile",`12 months from ${dateLabel(QI.previousYear(info.lastSeen))} through ${dateLabel(info.lastSeen)}. Window ends at this member's last seen date.`)}<div class="recent-profile-grid"><div class="coverage-stat"><b>${esc(info.recentDivision)}</b><span>Most frequent Bow Type · latest 12 months</span></div><div class="coverage-stat"><b>${esc(info.latestClass)}</b><span>Last recorded class</span></div><div class="coverage-stat"><b>${esc(member.last_gender||"—")}</b><span>Latest recorded gender</span></div><div class="coverage-stat"><b>${esc(member.last_round||"—")}</b><span>Latest recorded round</span></div><div class="coverage-stat"><b>${number(distribution.M||0)}</b><span>Recorded misses (M)</span></div><div class="coverage-stat"><b>${number(distribution.X||0)}</b><span>Special X tens</span></div></div></section></div>${profileArrowComparisonMarkup(memberNumber)}<section class="panel member-history-panel">${panelTitle("Bow type and class history","Counts are distinct attended events across all available years.")}<div class="member-frequency-grid">${frequencyTable("Bow Types",info.divisionCounts,"Bow Type")}${frequencyTable("Classes",info.classCounts,"Class")}</div></section><section class="panel table-panel member-events-panel">${panelTitle("Event history",state.memberEventFilter==="all"?"All registered events, including zero-score no-shows.":"All attended events. Switch to registrations to include no-shows.",`<div class="group-tabs"><button class="group-tab ${state.memberEventFilter==="attended"?"active":""}" data-action="member-events-filter" data-filter="attended">Attended</button><button class="group-tab ${state.memberEventFilter==="all"?"active":""}" data-action="member-events-filter" data-filter="all">All registrations</button></div>`)}<div class="table-scroll"><table><thead><tr><th>Date</th><th>Event</th><th>Status</th><th>Round scores</th><th>Overall</th><th>Stored event results</th><th>Scorecards and original links</th></tr></thead><tbody>${visibleEvents.length?visibleEvents.map(event=>`<tr><td>${dateLabel(event.event_date)}</td><td><span class="member-name">${esc(event.event_name)}</span></td><td>${badge(event.attended?"Attended":event.noShow?"Registered, did not attend":"Registration recorded")}</td><td>${event.rounds.map(round=>`<span class="round-score-chip">${esc(round.name)}: ${number(round.score)}</span>`).join("")||"—"}</td><td class="score-value">${number(event.score)}</td><td>${storedResultsButton(event.event_key)} ${archersDiaryIcon(event.results_url,"Open original results on Archer's Diary")}</td><td>${resultScorecardLinks(event.rows)}</td></tr>`).join(""):`<tr><td colspan="7" class="empty-row">${state.memberEventFilter==="attended"&&info.memberEvents.length?"No attended events are recorded. Switch to All registrations to review no-shows.":"No event registrations are recorded for this member."}</td></tr>`}</tbody></table></div><div class="table-toolbar"><span class="small-muted">Club attendance rate = attended events divided by all events recorded between first and last seen. No-show rate = zero-score registered events divided by registrations since first positive attendance. Earlier registrations remain visible in history but do not count.</span></div></section><section class="panel" style="margin-bottom:16px">${panelTitle("Attendance milestones","Progress is calculated from distinct attended events in the records.")}<div class="milestone-grid">${journeyRules.map(rule=>{const target=Number(rule.threshold);const done=info.attended;const ratio=Math.min(100,Math.round(done/target*100));return `<article class="milestone-card"><div class="milestone-top">${milestoneIcon(rule)}${badge(done>=target?"Threshold met":"In progress")}</div><h3>${esc(rule.milestone_name||rule.milestone_id)}</h3><p>${number(Math.min(done,target))} of ${number(target)} attended shoots${done>=target?" · first met by current snapshot":""}</p><div class="progress-track"><div class="progress-fill" style="width:${ratio}%"></div></div></article>`}).join("")||`<div class="empty-state">No attendance-threshold milestones are listed.</div>`}</div></section>`;
  profileHtml+=memberImprovementMarkup(info);
  profileHtml+=memberAchievementChart(info,memberNumber);
  profileHtml+=divisionBadgesMarkup(memberNumber);
  profileHtml+=verifiedSourceLinksMarkup(null,memberNumber);
  if(state.isDataMage)profileHtml+=`<section class="panel"><button class="secondary-button" id="manage-member-record">Manage member record</button><p class="small-muted">Review fields, dependent records and controlled deletion.</p></section>`;
  profileHtml=profileSections(profileHtml);
  if(returnMarkup){const wrapper=document.createElement("div");wrapper.innerHTML=profileHtml;wrapper.querySelector(".profile-top")?.remove();return wrapper.innerHTML;}
  content.innerHTML=profileHtml;
  $("#manage-member-record")?.addEventListener("click",()=>void manageMemberRecord(memberNumber).catch(error=>notify(error.message)));
  $$("[data-profile-arrow-filter]").forEach(select=>select.addEventListener("change",()=>{state.profileArrowFilters||={year:"All",division:"All",class_name:"All"};state.profileArrowFilters[select.dataset.profileArrowFilter]=select.value;if(state.view==="my-archer")renderMyArcher();else renderMemberProfile(state.selectedMember);}));
}

function profileArrowComparisonMarkup(memberNumber){
 const rows=(state.profileBenchmarkResults||state.data.results||[]).map(row=>({...row,source_division:row.division,division:bowTypeFor(row)})),filters=state.profileArrowFilters||{year:"All",division:"All",class_name:"All"};
 const options=key=>[...new Set(rows.map(row=>key==="year"?yearOf(row.event_date):String(row[key]||"Unspecified")).filter(Boolean))].sort((a,b)=>key==="year"?Number(b)-Number(a):a.localeCompare(b));
 const select=(key,label)=>'<label class="profile-filter-label">'+label+'<select class="filter-select" data-profile-arrow-filter="'+key+'"><option value="All">'+(key==="year"?'All years':key==="division"?'All bow types':'All classes')+'</option>'+options(key).map(value=>'<option value="'+esc(value)+'" '+(filters[key]===value?'selected':'')+'>'+esc(value)+'</option>').join("")+'</select></label>';
 const stats=QI.comparison(rows,memberNumber,filters),baseline=stats.baseline;
 const weighted=(items)=>{let arrows=0,points=0;const members=new Set(),seen=new Set();for(const row of items){if(row.result_id){if(seen.has(row.result_id))continue;seen.add(row.result_id);}const n=Number(row.verified_arrows),p=Number(row.verified_arrow_points);if(Number(row.score)<=0||!Number.isFinite(n)||n<=0||!Number.isFinite(p))continue;arrows+=n;points+=p;members.add(String(row.member_number));}return{arrows,points,members:members.size,average:arrows?points/arrows:null};};
 const comparable=rows.filter(row=>(filters.division==="All"||String(row.division||"Unspecified")===filters.division)&&(filters.class_name==="All"||String(row.class_name||"Unspecified")===filters.class_name));
 const period=comparable.filter(row=>filters.year==="All"||yearOf(row.event_date)===filters.year);
 const own=weighted(period.filter(row=>String(row.member_number)===String(memberNumber)));
 const cohort=weighted(period);
 const points=stats.points.map(p=>({...p,label:dateLabel(p.date),name:String(p.event||"Event")+" - "+String(p.round||"Round")}));
 const stat=(title,value,detail)=>'<article class="comparison-metric"><span>'+title+'</span><strong>'+value+'</strong><small>'+detail+'</small></article>';
 const fmt=entry=>entry.average===null?"No verified arrows":number(entry.average,2)+" / 10";
 return '<section class="panel profile-arrow-comparison"><h2>Arrow score comparison</h2><p>Population is always All Members. Select a year for the period view and a class or bow type to compare like with like. The all-time baseline uses the same class and bow type across every year.</p><div class="profile-arrow-filters">'+select("year","Year")+select("division","Bow Type")+select("class_name","Class")+'</div><div class="comparison-metric-grid">'+stat("Your average arrow · selected period",fmt(own),number(own.arrows)+" verified arrows")+stat("All Members · selected period",fmt(cohort),number(cohort.members)+" members · "+number(cohort.arrows)+" verified arrows")+stat("All-time baseline · all years",fmt(baseline),number(baseline.members)+" members · "+number(baseline.arrows)+" verified arrows")+'</div><p class="small-muted comparison-cohort-note">Selected cohort: '+esc(filters.division==="All"?"all bow types":filters.division)+' · '+esc(filters.class_name==="All"?"all classes":filters.class_name)+' · '+esc(filters.year==="All"?"all years":filters.year)+'. All-time baseline stays independent of Year and is calculated from total verified points divided by total verified arrows.</p>'+(points.length?profileArrowCompareSvg(points,baseline):'<div class="empty-state">No period-specific comparison for this selection. The all-time baseline remains above.</div>')+'</section>';
}
function profileArrowCompareSvg(points,baseline){
 const baselineValue=Number(baseline?.average),hasBaseline=Number.isFinite(baselineValue);
 const values=points.flatMap(point=>[point.member,point.club]).concat(hasBaseline?[baselineValue]:[]);
 const min=Math.max(0,Math.min(...values)-1),max=Math.min(10,Math.max(...values)+1),span=max-min||1;
 const xy=(value,index)=>({x:42+index*(556/Math.max(1,points.length-1)),y:174-((value-min)/span)*130});
 const line=(key,color,label)=>{const series=key==="baseline"?points.map(()=>baselineValue):points.map(point=>point[key]);return '<polyline points="'+series.map((value,index)=>{const p=xy(value,index);return p.x+","+p.y}).join(" ")+'" fill="none" stroke="'+color+'" stroke-width="'+(key==="baseline"?"2.5":"3")+'" '+(key==="baseline"?'stroke-dasharray="7 5"':"")+' stroke-linecap="round" stroke-linejoin="round"/>'+series.map((value,index)=>{const p=xy(value,index);return '<circle cx="'+p.x+'" cy="'+p.y+'" r="'+(key==="baseline"?"3.5":"4")+'" fill="'+color+'"><title>'+esc(label)+' · '+esc(points[index].name)+': '+number(value,2)+' / 10</title></circle>'}).join("")};
 const baselineMarkup=hasBaseline?'<span><i class="baseline-series"></i>All-time cohort baseline · all years</span>':"";
 return '<div class="profile-arrow-legend"><span><i class="member-series"></i>Your average arrow · selected period</span><span><i class="club-series"></i>Club average · selected period</span>'+baselineMarkup+'</div><svg class="trend-chart profile-arrow-chart" viewBox="0 0 640 210" role="img" aria-label="Your selected-period average arrow, selected-period club average, and all-time cohort baseline">'+line("club","#d2a449","Club average")+line("member","#6d965f","Your average arrow")+(hasBaseline?line("baseline","#547a9f","All-time cohort baseline"):"")+'<line x1="40" y1="175" x2="600" y2="175" stroke="#e4ebe3"/><text x="40" y="200" fill="#87918a" font-size="10">'+esc(points[0].label)+'</text><text x="600" y="200" text-anchor="end" fill="#87918a" font-size="10">'+esc(points.at(-1).label)+'</text></svg>';
}
function trendSvg(rows) {
  const values = rows.map(r=>r.value); const min = Math.min(0,...values); const max = Math.max(1,...values);
  const points = rows.map((r,i)=>`${40+i*(560/Math.max(1,rows.length-1))},${190-((r.value-min)/(max-min||1))*150}`).join(" ");
  const circles = rows.map((r,i)=>{const x=40+i*(560/Math.max(1,rows.length-1));const y=190-((r.value-min)/(max-min||1))*150;return `<circle cx="${x}" cy="${y}" r="4" fill="#6d965f"><title>${esc(r.name)}: ${number(r.value)}</title></circle><text x="${x}" y="${y-9}" text-anchor="middle" fill="#527b5a" font-size="10" font-weight="700">${number(r.value)}</text>`}).join("");
  return `<line x1="40" y1="190" x2="600" y2="190" stroke="#e4ebe3"/><polyline points="${points}" fill="none" stroke="#78a467" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${circles}<text x="40" y="218" fill="#87918a" font-size="10">${esc(rows[0]?.label||"")}</text><text x="600" y="218" text-anchor="end" fill="#87918a" font-size="10">${esc(rows.at(-1)?.label||"")}</text>`;
}
function renderEventCollection(events,upcoming=false) {
  if(!events.length)return `<div class="empty-state">${upcoming?"No future events are included in the current snapshot.":"No events match these filters."}</div>`;
  if(state.eventLayout==="cards")return `<div class="shoot-grid">${events.map(event=>eventListCard(event,upcoming)).join("")}</div>`;
  return `<div class="table-scroll"><table><thead><tr><th>Date</th><th>Event</th><th>Type</th><th>Attended / registered</th><th>Source</th></tr></thead><tbody>${events.map(event=>`<tr class="clickable" data-action="event" data-event="${esc(event.event_key)}"><td>${dateLabel(event.event_date)}</td><td><span class="member-name">${esc(event.event_name)}</span></td><td>${eventTypeControl(event)}</td><td>${eventParticipation(event,upcoming)}</td><td>${link(event.results_url,"Original source ↗")}</td></tr>`).join("")}</tbody></table></div>`;
}
async function loadEventTypes(force=false){
  if(state.data?.localMode||(!force&&state.eventTypesLoaded))return;
  const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,"")+"/rest/v1/rpc/quiver_public_event_types",{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:"{}"});
  if(!response.ok)throw Error("Event types are temporarily unavailable.");
  const rows=await response.json();state.eventTypes=Object.fromEntries((rows||[]).map(row=>[row.event_key,row]));state.eventTypesLoaded=true;
}
async function saveEventType(eventKey,type){
  if(!canEditEventTypes())throw Error("Organizer or Data Mage access is required to change event type.");
  if(!["league","non_league"].includes(type))throw Error("Choose League or Non League.");
  requireWritableBackend();
  const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,"")+"/rest/v1/rpc/quiver_set_event_type_manual",{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:JSON.stringify({p_event_key:eventKey,p_shoot_type:type})});
  if(!response.ok){let message="Could not save the event type.";try{const detail=await response.json();message=detail.message||detail.details||message;}catch{}throw Error(message);}
  const row=await response.json();state.eventTypes||={};state.eventTypes[eventKey]=row;
  if(state.view==="event-detail"&&state.selectedEvent===eventKey){state.sourceFacts=null;await loadSourceFacts({event:eventKey},true);await renderEventDetail(eventKey);}
  else renderEvents();
  notify(eventTypeName(type)+" saved for this event.");
}
function renderEvents() {
  const search=state.eventQuery.trim().toLowerCase();
  const years=[...new Set(state.data.events.map(e=>yearOf(e.event_date)).filter(Boolean))].sort().reverse();
  const year=state.eventFilters?.year||"All"; const month=state.eventFilters?.month||"All";
  const monthNames=Array.from({length:12},(_,i)=>new Date(Date.UTC(2020,i,1)).toLocaleDateString(undefined,{month:"long",timeZone:"UTC"}));
  const filtered=(state.data.events||[]).filter(e=>{
    const date=String(e.event_date||"");
    return (`${e.event_name||""} ${e.event_id||""} ${date}`).toLowerCase().includes(search)&&(year==="All"||yearOf(date)===year)&&(month==="All"||date.slice(5,7)===month);
  });
  const upcoming=filtered.filter(isUpcomingEvent).sort((a,b)=>String(a.event_date).localeCompare(String(b.event_date)));
  const archive=filtered.filter(e=>!isUpcomingEvent(e)).sort((a,b)=>String(b.event_date).localeCompare(String(a.event_date)));
  content.innerHTML=`${head("Event history","Browse upcoming shoots and the full archive. Filter by year or month, and switch between cards and a table.","Events")}${state.eventLayout==="cards"?eventCardIconKey():""}<section class="panel table-panel"><div class="table-toolbar"><div class="search-wrap"><input class="search-input" id="event-search" value="${esc(state.eventQuery)}" placeholder="Search event name or date" /></div>${selectFilter("Year","event-year",years,year)}<label class="filter-label"><span class="filter-field-label">Month</span><select class="filter-select" id="event-month"><option value="All">Month: All</option>${monthNames.map((name,i)=>`<option value="${String(i+1).padStart(2,"0")}" ${month===String(i+1).padStart(2,"0")?"selected":""}>${name}</option>`).join("")}</select></label><label class="upcoming-toggle"><input id="show-upcoming" type="checkbox" ${state.showUpcoming?"checked":""}> Show upcoming</label><div class="group-tabs" aria-label="Event layout"><button class="group-tab ${state.eventLayout==="cards"?"active":""}" data-action="event-layout" data-layout="cards">Cards</button><button class="group-tab ${state.eventLayout==="table"?"active":""}" data-action="event-layout" data-layout="table">Table</button></div></div></section>${state.showUpcoming?`<section class="event-section"><div class="event-section-heading"><div><div class="eyebrow">Next on the calendar</div><h2>Upcoming</h2><span class="small-muted">${number(upcoming.length)} future events</span></div><button class="subtle-link" data-action="upcoming-collapse" aria-expanded="${!state.upcomingCollapsed}">${state.upcomingCollapsed?"Expand":"Collapse"} upcoming</button></div>${state.upcomingCollapsed?"":renderEventCollection(upcoming,true)}</section>`:""}<section class="event-section"><div class="event-section-heading"><div><div class="eyebrow">Latest from the archive</div><h2>Event archive</h2><span class="small-muted">${number(archive.length)} events</span></div></div>${renderEventCollection(archive,false)}</section><p class="small-muted">Stored event snapshot through ${dateLabel(state.data.meta?.snapshot_through)}. Future events appear here when included in the records.</p>`;
  $("#event-search")?.addEventListener("input",e=>{state.eventQuery=e.target.value;renderEvents();const x=$("#event-search");x.focus();x.setSelectionRange(x.value.length,x.value.length)});
  $("#event-year")?.addEventListener("change",e=>{state.eventFilters||={};state.eventFilters.year=e.target.value;renderEvents()});
  $("#event-month")?.addEventListener("change",e=>{state.eventFilters||={};state.eventFilters.month=e.target.value;renderEvents()});
  $("#show-upcoming")?.addEventListener("change",e=>{state.showUpcoming=e.target.checked;renderEvents()});
  content.querySelectorAll("[data-event-type-editor]").forEach(editor=>editor.addEventListener("click",e=>e.stopPropagation()));
  content.querySelectorAll("[data-save-event-type]").forEach(button=>button.addEventListener("click",async e=>{
    e.preventDefault();e.stopPropagation();const editor=button.closest("[data-event-type-editor]");
    const value=editor?.querySelector("[data-event-type-select]")?.value;button.disabled=true;
    try{await saveEventType(button.dataset.event,value);}catch(error){notify(error.message);}finally{button.disabled=false;}
  }));
}
function compareArcherNames(a,b,by="first"){const parts=n=>{const raw=String(n||"").trim();if(raw.includes(",")){const [last,...first]=raw.split(",");return {first:first.join(" ").trim(),last:last.trim()};}const words=raw.split(/\s+/);return {first:words[0]||"",last:words.slice(1).join(" ")||words[0]||""};};const x=parts(a),y=parts(b);return (by==="last"?x.last.localeCompare(y.last)||x.first.localeCompare(y.first):x.first.localeCompare(y.first)||x.last.localeCompare(y.last));}
function normalizeResultClassification(value) {
  const label = String(value ?? '').trim();
  return /^(?:n\/?a|[-\u2013\u2014]|)$/i.test(label) ? null : label;
}

function attendance(rows) {
  const people = new Map();
  for (const row of rows) {
    if (row.score == null || String(row.score).trim() === '') continue;
    const score = Number(row.score);
    if (!Number.isFinite(score) || score < 0) continue;
    const key = row.member_number || row.member_name;
    people.set(key, Boolean(people.get(key)) || score > 0);
  }
  const attended = [...people.values()].filter(Boolean).length;
  return {registered: people.size, attended, noShows: people.size - attended};
}

function resultClassification(row){return normalizeResultClassification(row.classification);}
function summarizeResultRows(rows) {
  const members=new Map();
  for(const row of rows){
    const key=row.member_number||row.member_name;
    const item=members.get(key)||{member_number:row.member_number,member_name:row.member_name,event_key:row.event_key,rows:[],overall:0,attended:false,zero:false,divisions:new Set(),classes:new Set(),average:row.average,rating:row.rating,gmb_percent:row.gmb_percent,classifications:new Set()};
    for(const field of ["average","rating","gmb_percent"])if(item[field]==null&&row[field]!=null)item[field]=row[field];
    item.rows.push(row); const score=row.score==null||String(row.score).trim()===""?NaN:Number(row.score);
    const label=resultClassification(row);if(label)item.classifications.add(label);
    if(Number.isFinite(score)){item.overall+=score;if(score>0)item.attended=true;if(score===0)item.zero=true;}
    item.divisions.add(bowTypeFor(row));if(row.class_name)item.classes.add(row.class_name);
    members.set(key,item);
  }
  return [...members.values()].map(item=>({...item,status:item.attended?"Attended":item.zero?"Registered, did not attend":"Unknown",divisions:[...item.divisions].sort(),classes:[...item.classes].sort()})).sort((a,b)=>compareArcherNames(a.member_name,b.member_name,state.resultSort));
}
function formatResultStat(value,digits=0,suffix=""){const n=Number(value);return value==null||value===""||!Number.isFinite(n)?"—":`${n.toFixed(digits)}${suffix}`;}
function resultScorecardLinks(rows) {
  const seen=new Set();
  const cards=rows.filter(row=>row.member_number).filter(row=>{const key=String(row.event_key)+"|"+String(row.member_number);if(seen.has(key))return false;seen.add(key);return true;}).map(row=>`<div class="source-pair">${storedScorecardButton(row.event_key,row.member_number,row.scorecard_url,"Open stored scorecard")}${archersDiaryIcon(row.scorecard_url,"Open original scorecard on Archer's Diary")}</div>`);
  return cards.length?cards.join(""):"—";
}
function renderResultMembers(entries) {
  if(state.resultLayout==="cards")return `<div class="result-card-grid">${entries.map(item=>`<article class="member-result-card"><div class="result-card-top">${item.member_number?`<button class="member-profile-link member-identity" data-action="member" data-member="${esc(item.member_number)}">${memberAvatar((state.data.members||[]).find(member=>String(member.member_number)===String(item.member_number))||{})}<strong class="member-name">${esc(item.member_name)}</strong><span class="member-id">#${esc(item.member_number)}</span></button>`:`<strong class="member-name">${esc(item.member_name)}</strong>`}${badge(item.status)}</div><div class="result-overall"><span>Overall · Avg · %GMB</span><strong>${number(item.overall)} · ${formatResultStat(item.average,2)} · ${formatResultStat(item.gmb_percent,1,"%")}</strong></div><div class="small-muted">Rating: ${esc(item.rating??"\u2013")} · Classification: ${esc([...item.classifications].join(", ")||"\u2013")}</div><div class="small-muted">${[item.divisions.join(", "),item.classes.join(", ")].filter(Boolean).map(esc).join(" · ")||"Division/class not recorded"}</div><div class="small-muted">Competition Division: ${esc([...new Set(item.rows.map(competitionDivisionFor))].join(", "))}</div><div class="result-card-links">${resultScorecardLinks(item.rows)}</div></article>`).join("")}</div>`;
  return `<div class="table-scroll"><table><thead><tr><th>Member</th><th>Bow Type</th><th>Competition Division</th><th>Class</th><th>Overall</th><th>Average</th><th>Rating</th><th>%GMB</th><th>Classification</th><th>Status</th><th>Scorecards</th></tr></thead><tbody>${entries.map(item=>`<tr><td>${item.member_number?`<button class="member-profile-link member-identity" data-action="member" data-member="${esc(item.member_number)}">${memberAvatar((state.data.members||[]).find(member=>String(member.member_number)===String(item.member_number))||{})}<span class="member-name">${esc(item.member_name)}</span><span class="member-id">#${esc(item.member_number)}</span></button>`:`<span class="member-name">${esc(item.member_name)}</span>`}</td><td>${esc(item.divisions.join(", ")||"—")}</td><td>${esc([...new Set(item.rows.map(competitionDivisionFor))].join(", "))}</td><td>${esc(item.classes.join(", ")||"—")}</td><td class="score-value">${number(item.overall)}</td><td>${formatResultStat(item.average,2)}</td><td>${esc(item.rating??"\u2013")}</td><td>${formatResultStat(item.gmb_percent,1,"%")}</td><td>${esc([...item.classifications].join(", ")||"\u2013")}</td><td>${badge(item.status)}</td><td>${resultScorecardLinks(item.rows)}</td></tr>`).join("")||`<tr><td colspan="11" class="empty-row">No member results in this group.</td></tr>`}</tbody></table></div>`;
}
async function loadVerifiedSourceLinks(eventKey=null,memberNumber=null){
 if(state.data?.localMode)return;
 try{const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,"")+"/rest/v1/rpc/quiver_public_source_links",{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:JSON.stringify({p_event:eventKey,p_member:memberNumber})});if(response.ok){const links=await response.json();state.verifiedSourceLinks=[...(state.verifiedSourceLinks||[]).filter(l=>!((!eventKey||l.event_key===eventKey)&&(!memberNumber||l.member_number===memberNumber))),...links];}}catch{}
}
function verifiedSourceLinksMarkup(eventKey=null,memberNumber=null){
 const links=(state.verifiedSourceLinks||[]).filter(l=>(!eventKey||l.event_key===eventKey)&&(!memberNumber||l.member_number===memberNumber));
 return links.length?'<section class="panel"><h2>Verified source scorecards</h2><p>Verified event/member relationships. Arrow expansion is separate; no missing arrow values are inferred.</p>'+links.map(l=>'<p>'+esc(l.member_name)+' - '+dateLabel(l.event_date)+' - '+link(l.source_url,"Source scorecard")+'</p>').join("")+'</section>':"";
}
async function renderEventDetail(eventKey) {
  await loadSourceFacts({event:eventKey});
  await loadVerifiedSourceLinks(eventKey);
  const event=state.data.events.find(x=>x.event_key===eventKey);
  if(!event){state.view="events";state.selectedEvent=null;render();return;}
  const all=state.data.results.filter(r=>r.event_key===eventKey);
  const filters=state.eventDetailFilters||{};
  const filtered=all.filter(r=>matchesResultFilters(r,filters));
  const counts=attendance(all);
  const eventCounts=all.length?counts:{registered:event.registered_count,attended:event.attended_count,noShows:event.no_show_count};
  const buckets=new Map();
  for(const row of filtered){
    const label=state.groupBy==="alphabetical"?"All results":resultDimension(row,state.groupBy)||"Not recorded";
    if(!buckets.has(label))buckets.set(label,[]);
    buckets.get(label).push(row);
  }
  const groups=[...buckets].sort(([a],[b])=>compareDimension(a,b)).map(([label,items])=>({
    label,entries:summarizeResultRows(items).sort((a,b)=>{
      const sort=state.resultSort;
      if(sort==="first"||sort==="last")return compareArcherNames(a.member_name,b.member_name,sort);
      return compareDimension(resultDimension(a.rows[0],sort),resultDimension(b.rows[0],sort))||compareArcherNames(a.member_name,b.member_name);
    })
  }));
  content.innerHTML=`<div class="page-head"><div><div class="eyebrow">Event detail · ${dateLabel(event.event_date)}</div><h1>${esc(event.event_name)}</h1><p>Recorded results by member.</p></div><button class="icon-text-button" data-action="view" data-view="events">${controlIcon("back")}<span>Back to events</span></button></div><div class="event-detail-meta"><span class="score-chip participation-primary">${number(eventCounts.attended)} attended</span><span class="score-chip participation-secondary">${number(eventCounts.registered)} registered</span><span class="score-chip">${number(eventCounts.noShows)} no-shows</span>${archersDiaryIcon(event.results_url,"Open original results on Archer's Diary")}</div><section id="event-results" class="panel table-panel"><div class="results-controls"><div class="results-filter-row"><div class="control-description"><strong>Filter results</strong><p>Narrow which results are shown.</p></div><div class="filter-fields">${resultFilters("event-detail",filters,all)}</div></div><div class="results-organise-row"><fieldset class="control-set"><legend>Group by</legend><p>Arrange matching results into sections.</p><div class="group-tabs" aria-label="Group results">${["alphabetical",...Object.keys(resultDimensions)].map(value=>`<button type="button" class="group-tab ${state.groupBy===value?"active":""}" aria-pressed="${state.groupBy===value}" data-action="group" data-group="${value}">${value==="alphabetical"?"No grouping":resultDimensions[value]}</button>`).join("")}</div></fieldset><fieldset class="control-set"><legend>Sort by</legend><div class="group-tabs" aria-label="Sort results"><button type="button" class="group-tab ${state.resultSort==="first"?"active":""}" data-action="result-sort" data-sort="first">First name A–Z</button><button type="button" class="group-tab ${state.resultSort==="last"?"active":""}" data-action="result-sort" data-sort="last">Last name A–Z</button>${Object.entries(resultDimensions).map(([value,label])=>`<button type="button" class="group-tab ${state.resultSort===value?"active":""}" aria-pressed="${state.resultSort===value}" data-action="result-sort" data-sort="${value}">${label}</button>`).join("")}</div></fieldset><fieldset class="control-set"><legend>Display</legend><div class="group-tabs" aria-label="Results layout"><button type="button" class="group-tab ${state.resultLayout==="table"?"active":""}" data-action="result-layout" data-layout="table">Table</button><button type="button" class="group-tab ${state.resultLayout==="cards"?"active":""}" data-action="result-layout" data-layout="cards">Cards</button></div></fieldset></div></div>${groups.map(group=>{const key=JSON.stringify([eventKey,state.groupBy,group.label]);return `<details class="result-group" data-result-group="${esc(key)}" ${state.collapsedResultGroups?.has(key)?"":"open"}><summary><h2>${esc(group.label)} <span class="small-muted">· ${group.entries.length} members</span></h2></summary><div class="result-group-body">${renderResultMembers(group.entries)}</div></details>`;}).join("")||`<div class="empty-state">No results in this view. Try clearing a filter or selecting another group.</div>`}</section>${eventSourcePanel(eventKey)}${verifiedSourceLinksMarkup(eventKey)}<p class="small-muted">${number(filtered.length)} result rows for ${number(summarizeResultRows(filtered).length)} members shown. Overall adds recorded result totals for this event; a combined card is counted once. A zero score means registered but did not attend.</p>`;
  content.querySelector('#event-league-form')?.addEventListener('submit',saveEventLeague);
  void loadEventClaims(event).then(()=>{
    const panel=state.view==="event-detail"&&state.selectedEvent===eventKey?$("#event-claims"):null;
    if(panel)panel.innerHTML=eventClaimsMarkup(eventKey);
  });
  content.querySelector('#retry-source-facts')?.addEventListener('click',async()=>{await loadSourceFacts({event:eventKey},true);await renderEventDetail(eventKey);});
  content.querySelectorAll('[data-action="stored-card"]').forEach(button=>button.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();void openStoredScorecard(button.dataset.event,button.dataset.member,button.dataset.scorecardUrl);}));
  content.querySelectorAll("[data-result-group]").forEach(section=>section.addEventListener("toggle",()=>{
    state.collapsedResultGroups||=new Set();
    if(section.open)state.collapsedResultGroups.delete(section.dataset.resultGroup);
    else state.collapsedResultGroups.add(section.dataset.resultGroup);
  }));
  bindFilter("event-detail-division","division",render,"eventDetailFilters");
  bindFilter("event-detail-competition","competition_division",render,"eventDetailFilters");
  bindFilter("event-detail-class","class_name",render,"eventDetailFilters");
  bindFilter("event-detail-gender","gender",render,"eventDetailFilters");
}
async function ensureScorecards(eventKey=null) {
  if(eventKey){
    if(state.loadedScorecardEvents.has(eventKey))return;
    const rows=state.data.localMode?(state.data.scorecards||[]).filter(card=>card.event_key===eventKey):await loadTable("quiver_scorecards",`&event_key=eq.${encodeURIComponent(eventKey)}`);
    state.data.scorecards=[...(state.data.scorecards||[]).filter(card=>card.event_key!==eventKey),...rows];
    state.loadedScorecardEvents.add(eventKey);return;
  }
  if(state.cardsLoaded)return;
  try{state.data.scorecards=await loadTable("quiver_scorecards");state.cardsLoaded=true;}
  catch{notify("Could not load scorecards. Check the database setup.");}
}
async function openEventDetail(eventKey, section = "results") {
  if (!state.poppingHistory && (state.view !== "event-detail" || state.selectedEvent !== eventKey)) {
    state.navigationHistory.push({view:state.view,selectedMember:state.selectedMember,selectedEvent:state.selectedEvent,selectedCard:state.selectedCard});
    if(state.navigationHistory.length>30)state.navigationHistory.shift();
  }
  state.selectedEvent=eventKey;
  state.selectedCard=null;
  state.eventShowScorecards=section==="scorecards";
  state.view="event-detail";
  await navigate("event-detail",true);
  const anchor=section==="scorecards"?$("#event-scorecards"):$("#event-results");
  anchor?.scrollIntoView({behavior:"smooth",block:"start"});
}

function closeScorecardModal() { $("#scorecard-dialog")?.close(); }
function scorecardResultFacts(card){
  const matches=(state.data.results||[]).filter(row=>row.event_key===card.event_key&&String(row.member_number)===String(card.member_number));
  const byCard=matches.filter(row=>row.scorecard_url&&card.scorecard_url&&row.scorecard_url===card.scorecard_url);
  const result=byCard.length===1?byCard[0]:matches.length===1?matches[0]:null;
  if(!result)return "";
  return `<p class="small-muted">Archer's Diary result &middot; Score ${formatResultStat(result.score)} &middot; Rating ${esc(result.rating??"-")} &middot; %GMB ${formatResultStat(result.gmb_percent,2,"%")} &middot; Classification ${esc(resultClassification(result)||"\u2013")}</p>`;
}
function scorecardModalContents(card, ends, fullDayEnds=ends) {
  return `<div class="scorecard-modal-meta"><span>${dateLabel(card.event_date)} · ${number(card.expanded_end_count)} expanded ends</span>${archersDiaryLink(card.scorecard_url,"Original scorecard")}</div>${scorecardResultFacts(card)}
    <fieldset class="scorecard-display-options"><legend>Display scorecard</legend><div class="scorecard-layout-toggle" role="group" aria-label="Scorecard display">${[["card","Arrow cards"],["table","Table"],["target","Target"],["full-day","Full day"]].map(([value,label])=>`<button type="button" data-modal-layout="${value}" aria-pressed="${state.scorecardLayout===value}" class="${state.scorecardLayout===value?"active":""}">${label}</button>`).join("")}</div></fieldset>
    ${state.scorecardLayout==="full-day"?fullDayScorecard(fullDayEnds):scorecardGroups(ends).map(group=>`<section class="round-block"><div class="round-head"><strong>${esc(group.title)}</strong><span>${group.items.length} ends · ordered as recorded</span></div>${state.scorecardLayout==="table"?scorecardEndTable(group.items):state.scorecardLayout==="target"?scorecardTarget(group.items):scorecardEndCards(group.items)}</section>`).join("")||'<div class="empty-state">This scorecard has no expanded end rows.</div>'}
    <div class="callout"><strong>Score notation:</strong> M counts as zero and X counts as ten. Blank arrows remain unrecorded. Target view is illustrative; physical impact coordinates are not recorded.</div>`;
}
async function openScorecardModal(card) {
  if(!card){notify("No scorecard is linked to this result.");return;}
  closeScorecardModal();
  if(state.scorecardLayout==="full-day")state.scorecardLayout="card";
  const trigger=document.activeElement;
  const dialog=document.createElement("dialog");
  dialog.id="scorecard-dialog";dialog.className="scorecard-dialog";
  dialog.setAttribute("aria-labelledby","scorecard-dialog-title");
  dialog.innerHTML=`<header class="scorecard-modal-header"><div><div class="eyebrow">Stored scorecard</div><h2 id="scorecard-dialog-title">${esc(card.member_name)}<small>${esc(card.event_name)}</small></h2></div><button type="button" class="icon-text-button scorecard-modal-close" data-close-scorecard aria-label="Close scorecard"><span aria-hidden="true">×</span><span>Close</span></button></header><div class="scorecard-modal-body" aria-live="polite"><div class="loading-state"><div class="spinner"></div><p>Loading scorecard…</p></div></div>`;
  document.body.append(dialog);
  document.body.classList.add("scorecard-modal-open");
  dialog.addEventListener("close",()=>{dialog.remove();document.body.classList.remove("scorecard-modal-open");if(trigger?.isConnected)trigger.focus();},{once:true});
  dialog.addEventListener("click",event=>{
    if(event.target.closest("[data-close-scorecard]")){dialog.close();return;}
    if(event.target===dialog){const bounds=dialog.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close();}
  });
  dialog.showModal();
  try{
    const ends=await getCardEnds(card);
    let fullDayEnds=null;
    if(!dialog.isConnected||!dialog.open)return;
    const body=dialog.querySelector(".scorecard-modal-body");
    body.innerHTML=scorecardModalContents(card,ends);
    body.addEventListener("click",async event=>{
      const button=event.target.closest("[data-modal-layout]");if(!button)return;
      state.scorecardLayout=button.dataset.modalLayout;
      if(state.scorecardLayout==="full-day"&&!fullDayEnds){
        button.disabled=true;try{await ensureScorecards(card.event_key);const cards=(state.data.scorecards||[]).filter(item=>String(item.event_key)===String(card.event_key)&&String(item.member_number)===String(card.member_number));fullDayEnds=(await Promise.all((cards.length?cards:[card]).map(getCardEnds))).flat();}
        catch(error){button.disabled=false;notify("Could not load the full day: "+error.message);return;}
      }
      if(!dialog.open)return;
      body.innerHTML=scorecardModalContents(card,ends,fullDayEnds||ends);
      body.querySelector(`[data-modal-layout="${state.scorecardLayout}"]`)?.focus();
    });
  }catch(error){if(dialog.open)dialog.querySelector(".scorecard-modal-body").innerHTML=`<div class="callout" role="alert">Could not load this scorecard. ${esc(error.message||"Please try again.")}</div>`;}
}

async function openStoredScorecard(eventKey, memberNumber, scorecardUrl) {
  try {
    await ensureScorecards(eventKey);
    const cards=state.data.scorecards||[];
    const same=(a,b)=>String(a??"")===String(b??"");
    const card=(scorecardUrl&&cards.find(item=>same(item.event_key,eventKey)&&same(item.member_number,memberNumber)&&same(item.scorecard_url,scorecardUrl)))
      ||cards.find(item=>same(item.event_key,eventKey)&&same(item.member_number,memberNumber));
    await openScorecardModal(card);
  } catch(error) {notify(error?.message||"Could not open this scorecard.");}
}
async function loadTable(table, filter = "", columns = "*") {
  const rows = [];
  const headers = databaseHeaders();
  for (let start=0; ; start+=1000) {
    const response = await quiverFetch(`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/${table}?select=${columns}${filter}`, { headers: { ...headers, range: `${start}-${start+999}` } });
    if (!response.ok) { const error=new Error(`Could not load ${table} (HTTP ${response.status}). Please retry.`);error.status=response.status;throw error; }
    const page = await response.json();
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}
function scorecardGroups(ends) {
  const baseGroups=new Map();
  const ordered=[...ends].sort((a,b)=>(Number(a.line_number)||0)-(Number(b.line_number)||0));
  for(const end of ordered){
    const key=[end.round_name,end.distance,end.target].filter(Boolean).join(" · ")||"Round";
    let bucket=baseGroups.get(key);
    if(!bucket){bucket={key,stages:[]};baseGroups.set(key,bucket);}
    let stage=bucket.stages.at(-1), endNo=Number(end.end_number), previous=stage?.items.at(-1), previousNo=Number(previous?.end_number);
    if(!stage||(Number.isFinite(endNo)&&Number.isFinite(previousNo)&&endNo<=previousNo)){stage={items:[]};bucket.stages.push(stage);}
    stage.items.push(end);
  }
  const result=[];
  for(const bucket of baseGroups.values()) bucket.stages.forEach((stage,index)=>result.push({title:bucket.stages.length>1?`Stage ${index+1} · ${bucket.key}`:bucket.key,items:stage.items}));
  return result;
}
function arrowMark(value) {
  const mark=value==null||value===""?"·":String(value), upper=mark.toUpperCase();
  const cls=upper==="X"?"x":upper==="M"?"m":/^([0-9]|10)$/.test(upper)?`score-${Number(upper)}`:"";
  const title=mark==="·"?"No arrow recorded":`Arrow score ${mark}`;
  return `<span class="arrow-mark ${cls}" title="${esc(title)}">${esc(mark)}</span>`;
}
function endNotesMarkup(end){const notes=(end.source_notes||[]).filter(Boolean);return notes.length?`<p class="scorecard-note">${esc(notes.join(" / "))}</p>`:"";}
function scorecardEndCards(items) {
  return `<div class="scorecard-end-grid">${items.map(end=>`<article class="scorecard-end-card"><div class="end-card-head"><strong>End ${number(end.end_number)}</strong><span>${number(end.end_score)} pts</span></div><div class="end-arrows" aria-label="Arrow scores">${[1,2,3,4,5,6].map(i=>end[`arrow_${i}`]).filter(v=>v!=null&&String(v).trim()&&String(v).trim()!==".").map(arrowMark).join("")}</div><div class="end-card-foot"><span>Running total <b>${number(end.cumulative_score)}</b></span><span>Avg <b>${number(end.average,2)}</b></span></div>${endNotesMarkup(end)}</article>`).join("")}</div>`;
}

function trustedAvatarUrl(value){try{const url=new URL(value);return url.protocol==="https:"&&url.origin===new URL(state.config.supabaseUrl).origin?url.href:"";}catch{return "";}}
function targetRings(){return Array.from({length:10},(_,i)=>{const score=i+1;return `<circle cx="80" cy="80" r="${(10-i)*7}" fill="${score<=2?"#fff":score<=4?"#202124":score<=6?"#2d9cdc":score<=8?"#ed343d":"#ffe13a"}" stroke="${score<=4&&score>=3?"#aaa":"#526253"}" stroke-width=".45"/>`;}).join("")+ '<circle cx="80" cy="80" r="3.5" fill="none" stroke="#526253" stroke-width=".45"/>';}
function targetArrows(marks,seed=0){
  return marks.map((mark,index)=>{
    const score=mark==="X"?10:Number(mark);
    const inner=mark==="X"?0:score===10?3.5:score===0?71:(10-score)*7;
    const width=score===10?3.5:score===0?5:7;
    const radius=inner+width*(0.2+((index*17+seed*13)%29)/48);
    const angle=(index*137.508+seed*43)%360;
    const radians=angle*Math.PI/180;
    const x=80+radius*Math.cos(radians),y=80+radius*Math.sin(radians);
    return `<path d="M0 0 7 -2 6 0 13 0 M0 0 7 2 6 0 M10 0 12 -2 M10 0 12 2" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle+32})" fill="none" stroke="${score===3||score===4?"#fff":"#26362c"}" stroke-width="1.15" stroke-linecap="round"><title>${esc(mark)}</title></path>`;
  }).join("");
}
function distributionTarget(bins,xs=0,misses=0,markLimit=Infinity){
  const get=score=>Math.max(0,Number(bins.find(bin=>Number(bin.score??bin.label)===score)?.count||(score===0?misses:0))-(score===10?xs:0));
  const marks=Array.from({length:11},(_,score)=>Array.from({length:Math.min(markLimit,get(score))},()=>score===0?"M":String(score))).flat().concat(Array(Math.min(markLimit,xs)).fill("X"));
  return `<div class="ring-distribution"><svg class="distribution-face" viewBox="-4 -4 168 168" role="img" aria-label="Illustrative arrow positions by scoring ring.${Number.isFinite(markLimit)?" Up to six markers per score.":""}">${targetRings()}${targetArrows(marks)}</svg><div class="ring-counts" aria-label="Arrows by score">${Array.from({length:10},(_,i)=>{const score=i+1;return `<span class="ring-count"><i style="background:${score<=2?"#fff":score<=4?"#202124":score<=6?"#2d9cdc":score<=8?"#ed343d":"#ffe13a"}"></i><b>${score}</b><span>${number(get(score))} arrows</span></span>`;}).join("")}<span class="ring-count"><b>X</b><span>${number(xs)} inner tens</span></span><span class="ring-count"><b>M</b><span>${number(misses)} misses · outside face</span></span></div></div>`;
}
function fullDayArrowSummary(ends){
  const counts=Array(11).fill(0);let xs=0,misses=0,unknown=0;
  const seen=new Set();
  for(const end of ends){const key=end.end_id||[end.card_id,end.line_number??end.end_number].join(":");if(seen.has(key))continue;seen.add(key);
    for(let i=1;i<=6;i++){const mark=String(end['arrow_'+i]??"").trim().toUpperCase();if(!mark||mark===".")continue;
      if(mark==="X"){counts[10]++;xs++;}else if(mark==="M"){counts[0]++;misses++;}else if(/^(10|[0-9])$/.test(mark)){counts[Number(mark)]++;}else unknown++;
    }
  }
  const arrows=counts.reduce((n,v)=>n+v,0),total=counts.reduce((n,v,i)=>n+v*i,0);
  return {bins:counts.map((count,score)=>({score,label:score===0?"M / 0":String(score),count})),xs,misses,unknown,arrows,total,average:arrows?total/arrows:null};
}
function arrowStack(total,xs,height){
  const inner=Math.min(total,Number(xs)||0);
  return `<div aria-hidden="true" class="daily-score-stack" style="height:${height}px">${inner?`<span class="inner-ten" style="flex:${inner}" title="${inner} Xs"></span>`:""}<span style="flex:${total-inner}"></span></div>`;
}
function fullDayScorecard(ends){const s=fullDayArrowSummary(ends),max=Math.max(1,...s.bins.map(b=>b.count));return `<section class="full-day-scorecard"><h3>Full day scorecard</h3><div class="full-day-totals"><div><span>Recorded total</span><strong>${number(s.total)}</strong></div><div><span>Recorded arrows</span><strong>${number(s.arrows)}</strong></div><div><span>Average / 10</span><strong>${s.average===null?"-":number(s.average,2)}</strong></div></div><p class="small-muted">Combines all available scorecards for this member at this event. Totals cover recorded arrow marks only; missing scorecards and blank slots are excluded.</p>${distributionTarget(s.bins,s.xs,s.misses)}<h3>Daily score distribution</h3><p class="small-muted">10s: ${s.bins[10].count-s.xs} &middot; Xs: ${s.xs}</p><div class="daily-score-columns" role="group" aria-label="Frequency of each arrow score">${s.bins.map(b=>`<div ${chartTotal(b.label,b.count,"arrows")}><strong>${number(b.count)}</strong>${arrowStack(b.count,b.score===10?s.xs:0,b.count/max*160)}<span>${b.label}</span></div>`).join("")}</div>${chartSummary(s.bins,"label","count","Daily score totals")}${s.unknown?`<p>${number(s.unknown)} unrecognised marks excluded from totals.</p>`:""}</section>`;}

function scorecardTarget(items){return '<div class="target-end-list">'+items.map((end,index)=>{
const arrows=[1,2,3,4,5,6].map(i=>String(end['arrow_'+i]??"").trim().toUpperCase()).filter(v=>/^(X|M|10|[0-9])$/.test(v));
const placements=targetArrows(arrows,index);
return `<article class="target-end-card"><div class="end-card-head"><strong>End ${number(end.end_number)}</strong><span>${number(end.end_score)} pts</span></div><svg class="target-face" viewBox="-4 -4 168 168" role="img" aria-label="Illustrative scoring rings for end ${number(end.end_number)}">${targetRings()}${placements}</svg><div class="target-arrow-key">${arrows.map((mark,i)=>`<span>${i+1}: ${esc(mark)}${mark==="M"||mark==="0"?" · outside face":""}</span>`).join("")||"No arrows recorded"}</div>${endNotesMarkup(end)}</article>`;}).join("")+'</div>';}

function scorecardEndTable(items) {
  const slotCount=Math.max(0,...items.map(end=>{let n=0;for(let i=1;i<=6;i++)if(end[`arrow_${i}`]!=null&&String(end[`arrow_${i}`]).trim()&&String(end[`arrow_${i}`]).trim()!==".")n=i;return n;}));
  return `<div class="table-scroll"><table class="arrow-grid"><thead><tr><th>End</th>${Array.from({length:slotCount},(_,i)=>`<th>Arrow ${i+1}</th>`).join("")}<th>End score</th><th>Running total</th><th>Average</th><th>Notes</th><th>Check</th></tr></thead><tbody>${items.map(end=>`<tr><td>${number(end.end_number)}</td>${Array.from({length:slotCount},(_,i)=>{const v=end[`arrow_${i+1}`];return v!=null&&String(v).trim()&&String(v).trim()!=="."?`<td class="arrow-cell">${arrowMark(v)}</td>`:`<td class="empty-arrow">—</td>`}).join("")}<td>${number(end.end_score)}</td><td>${number(end.cumulative_score)}</td><td>${number(end.average,2)}</td><td>${endNotesMarkup(end)||"\u2013"}</td><td>${esc(end.verification||"—")}</td></tr>`).join("")}</tbody></table></div>`;
}
async function renderScorecards() {
  if(!state.cardsLoaded&&!state.data.localMode){
    content.innerHTML=`<section class="loading-state"><div class="spinner"></div><h1>Loading scorecards</h1><p>Retrieving linked member scorecards…</p></section>`;
    await ensureScorecards();
  }
  const q=state.cardQuery.trim().toLowerCase(), allCards=state.data.scorecards||[];
  const cards=allCards.filter(c=>`${c.member_name} ${c.member_number} ${c.event_name} ${c.event_date}`.toLowerCase().includes(q)).sort((a,b)=>String(b.event_date).localeCompare(String(a.event_date))).slice(0,100);
  const selected=allCards.find(c=>String(c.card_id)===String(state.selectedCard));
  const ends=selected?await getCardEnds(selected):[], groups=scorecardGroups(ends);
  const list=`<section class="panel table-panel"><div class="table-toolbar"><div class="search-wrap"><input class="search-input" id="card-search" value="${esc(state.cardQuery)}" placeholder="Search by member, number or event" /></div><span class="small-muted">${number(allCards.length)} scorecards · showing up to 100 matches</span></div><div class="card-list" style="padding:14px">${cards.map(c=>`<div class="card-item"><span class="card-symbol">▤</span><span class="card-summary"><button class="member-profile-link card-name-link" data-action="member" data-member="${esc(c.member_number)}"><strong>${esc(c.member_name)} <span class="small-muted">#${esc(c.member_number||"—")}</span></strong></button><small><button class="card-event-link" data-action="event" data-event="${esc(c.event_key)}">${dateLabel(c.event_date)} · ${esc(c.event_name)}</button> · ${number(c.expanded_end_count)} ends</small></span><button class="card-arrow" type="button" data-action="card" data-card="${esc(c.card_id)}" aria-label="Open stored scorecard">Open card <span aria-hidden="true">›</span></button></div>`).join("")||`<div class="empty-state">No scorecards match your search.</div>`}</div></section>`;
  const detail=selected?`<section class="panel selected-scorecard" id="selected-scorecard" style="margin-top:16px"><div class="scorecard-detail-toolbar"><button class="subtle-link" type="button" data-action="scorecard-list">← All scorecards</button><div class="scorecard-layout-toggle" role="group" aria-label="Scorecard display"><button type="button" data-scorecard-layout="card" class="${state.scorecardLayout==="card"?"active":""}">Arrow cards</button><button type="button" data-scorecard-layout="table" class="${state.scorecardLayout==="table"?"active":""}">Table</button></div></div>${panelTitle(`${selected.member_name} · ${selected.event_name}`,`${dateLabel(selected.event_date)} · ${number(selected.expanded_end_count)} expanded ends · ${number(selected.verified_end_count)} verified`,archersDiaryLink(selected.scorecard_url,"Original scorecard"))}<div class="event-detail-meta"><span class="score-chip">Member number ${esc(selected.member_number||"—")}</span><span class="score-chip">Recorded name ${esc(selected.original_recorded_name||selected.member_name)}</span><span class="score-chip">Linked to member profile</span><button class="subtle-link" data-action="member" data-member="${esc(selected.member_number)}">View member profile</button><button class="subtle-link" data-action="event" data-event="${esc(selected.event_key)}">View event results</button></div>${groups.map(group=>`<div class="round-block"><div class="round-head"><strong>${esc(group.title)}</strong><span>${group.items.length} ends · ordered as recorded</span></div>${state.scorecardLayout==="card"?scorecardEndCards(group.items):scorecardEndTable(group.items)}</div>`).join("")||`<div class="empty-state">This scorecard has no expanded end rows.</div>`}<div class="callout"><strong>Score notation:</strong> M counts as zero points. X counts as ten points and is retained as its own special mark. Arrow colors show recorded score values; stored data does not include exact target impact coordinates.</div></section>`:"";
  content.innerHTML=`${head("Scorecards","Open a member’s stored scorecard to see each round and end, with the original scorecard one tap away.","Scorecards")}${selected?detail:list}`;
  $("#card-search")?.addEventListener("input",e=>{state.cardQuery=e.target.value;renderScorecards();const x=$("#card-search");x.focus();x.setSelectionRange(x.value.length,x.value.length)});
  $$("[data-scorecard-layout]").forEach(button=>button.addEventListener("click",()=>{state.scorecardLayout=button.dataset.scorecardLayout;renderScorecards()}));
  $("[data-action='scorecard-list']")?.addEventListener("click",()=>{state.selectedCard=null;renderScorecards()});
  if(selected)setTimeout(()=>$("#selected-scorecard")?.scrollIntoView({block:"start",behavior:"smooth"}),0);
}

async function getCardEnds(card) {
  if (state.data.localMode) return state.data.ends.filter(x=>x.card_id===card.card_id);
  if (state.endsCache.has(card.card_id)) return state.endsCache.get(card.card_id);
  const url = `${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/quiver_ends?select=*&card_id=eq.${encodeURIComponent(card.card_id)}&order=line_number.asc`;
  const response = await quiverFetch(url, { headers: databaseHeaders() });
  if (!response.ok) throw new Error("The scorecard data is unavailable. Try again in a moment.");
  const rows = await response.json();
  const own=state.myArcher?.claim_status==="approved"&&String(state.myArcher.member_number)===String(card.member_number);
  if(canManageClubRecords()||own){
    try{
      const notes=await achievementRpc("quiver_read_end_source_notes",{p_card:card.card_id});
      for(const row of rows)if(notes?.[row.end_id])row.source_notes=notes[row.end_id];
    }catch{}
  }
  state.endsCache.set(card.card_id,rows); return rows;
}

function derivedMilestoneEvidence(data=state.data){
 const result=[];const snapshot=String(data.meta?.snapshot_through||"9999-12-31").slice(0,10);
 const byMember=new Map();for(const row of data.results||[]){if(!(Number(row.score)>0)||!row.event_date||String(row.event_date).slice(0,10)>snapshot)continue;const member=String(row.member_number),events=byMember.get(member)||new Map(),key=row.event_key||String(row.event_date)+"|"+String(row.event_name);const event=events.get(key)||{date:String(row.event_date).slice(0,10),arrows:0};event.arrows+=Math.max(0,Number(row.verified_arrows)||0);events.set(key,event);byMember.set(member,events);}
 for(const [member,events] of byMember){const list=[...events.values()].sort((a,b)=>a.date.localeCompare(b.date));
  for(const rule of data.milestone_catalogue||[]){const id=Number(String(rule.milestone_id).replace("SWFA-","")),threshold=Number(rule.threshold);if(!(threshold>0))continue;
   let date=null;const firstWhere=(valueFor,keyFor)=>{const values=new Map();for(const event of list){const key=keyFor(event),value=(values.get(key)||0)+valueFor(event);values.set(key,value);if(value>=threshold)return event.date;}return null;};
   if(id>=1&&id<=9)date=list[threshold-1]?.date||null;
   else if(id>=10&&id<=12){const years=new Set();for(const event of list){years.add(event.date.slice(0,4));if(years.size>=threshold){date=event.date;break;}}}
   else if(id===14){const seasons=new Map();for(const event of list){const year=event.date.slice(0,4),months=seasons.get(year)||new Set();months.add(Math.floor((Number(event.date.slice(5,7))%12)/3));seasons.set(year,months);if(months.size>=4){date=event.date;break;}}}
   else if(id===15||id===16)date=firstWhere(()=>1,event=>event.date.slice(0,4));
   else if(id===17){for(let i=1;i<list.length;i++)if((Date.parse(list[i].date)-Date.parse(list[i-1].date))/86400000>=threshold){date=list[i].date;break;}}
   else if(id===18)date=firstWhere(()=>1,event=>event.date.slice(0,7));
   else if(id>=21&&id<=30)date=firstWhere(event=>event.arrows,()=>"career");
   else if(id>=35&&id<=37)date=list.find(event=>event.arrows>=threshold)?.date||null;
   else if(id>=38&&id<=40)date=firstWhere(event=>event.arrows,event=>event.date.slice(0,4));
   else if(id>=101&&id<=109){let previous=null,streak=0;const months=id>=107;for(const event of list){const d=new Date(event.date+"T12:00:00Z"),period=months?d.getUTCFullYear()*12+d.getUTCMonth():Math.floor((Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())/86400000+3)/7);if(period===previous)continue;streak=period===previous+1?streak+1:1;previous=period;if(streak>=threshold){date=event.date;break;}}}
   if(date)result.push({member_number:member,milestone_id:rule.milestone_id,milestone_name:rule.milestone_name,occurrence_date:date,status:"Calculated",calculation_source:"positive results and verified arrow summaries"});
  }
 }
 return [...result,...QI.additionalMilestoneEvidence(data)];
}
function currentMilestoneEvidence(){const data=state.data;if(state.derivedMilestones?.rows!==data.results||state.derivedMilestones?.catalogue!==data.milestone_catalogue)state.derivedMilestones={rows:data.results,catalogue:data.milestone_catalogue,items:derivedMilestoneEvidence(data)};return [...(data.milestones||[]),...state.derivedMilestones.items,...(state.derivedProjection?.current?state.derivedProjection.milestone_evidence||[]:[])];}

function milestoneEligibleMembers(){
  return (state.data.members||[]).filter(member=>String(member.most_common_division||"").trim()||String(member.last_division||"").trim());
}
function milestoneEarners(milestoneId){const members=new Map((state.data.members||[]).map(member=>[String(member.member_number),member])),earners=new Map();for(const item of currentMilestoneEvidence()){const key=String(item.member_number);if(item.milestone_id!==milestoneId||!members.has(key))continue;const previous=earners.get(key);if(!previous||String(item.occurrence_date||"")<String(previous.item.occurrence_date||""))earners.set(key,{item,member:members.get(key)});}return [...earners.values()].sort((a,b)=>String(a.item.occurrence_date||"").localeCompare(String(b.item.occurrence_date||""))||String(a.member.name).localeCompare(String(b.member.name)));}

function downloadMilestoneEarners(){
  const id=state.selectedMilestoneId;
  const rule=(state.data.milestone_catalogue||[]).find(item=>item.milestone_id===id);
  if(!rule)return;
  const rows=milestoneEarners(id);
  const cell=value=>'"'+String(value??"").replace(/"/g,'""')+'"';
  const csv=[["Milestone","Member","Member number","Earned date"],...rows.map(({item,member})=>[rule.milestone_name||id,member.name,member.member_number,item.occurrence_date||""])]
    .map(row=>row.map(cell).join(",")).join("\r\n");
  const blob=new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);const anchor=document.createElement("a");
  anchor.href=url;anchor.download=(String(rule.milestone_name||id).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"milestone")+"-earners.csv";
  anchor.click();URL.revokeObjectURL(url);
}
function milestoneCardArtworkUpload(rule,disabled=false){
  return `<label class="milestone-card-art-upload ${disabled?"is-disabled":""}" title="${disabled?"Milestone display settings are not ready":"Click the icon to upload artwork"}">
    <input type="file" accept="image/png,image/jpeg,image/webp" data-milestone-upload="${esc(rule.milestone_id)}" aria-label="Upload artwork for ${esc(rule.milestone_name||rule.milestone_id)}" ${disabled?"disabled":""}>
    ${milestoneIcon(rule)}<span>Change icon</span>
  </label>`;
}
function milestoneDescription(rule){
  return String(rule.explanation||rule.description||rule.unlock_rule||"—");
}
function renderMilestones() {
  const catalogue=state.data.milestone_catalogue||[]; const earned=state.data.milestones||[];
  const publicCatalogue=catalogue.filter(rule=>rule.display_in_master!==false);
  const listed=state.isDataMage?catalogue:publicCatalogue;
  const q=state.milestoneQuery.toLowerCase().trim();
  const categories=[...new Set(listed.map(rule=>rule.category).filter(Boolean))].sort();
  const category=state.milestoneCategory||"All";
  const shown=listed.filter(rule=>(category==="All"||rule.category===category)&&`${rule.milestone_id} ${rule.milestone_name} ${rule.category} ${rule.unlock_rule}`.toLowerCase().includes(q));
  const provisional=earned.filter(item=>String(item.status||"").toLowerCase().includes("provisional")).length;
  const displayReady=catalogue.length>0&&catalogue.every(rule=>Object.prototype.hasOwnProperty.call(rule,"display_in_master")&&Object.prototype.hasOwnProperty.call(rule,"display_as_badge"));
  const masterCount=catalogue.filter(rule=>rule.display_in_master!==false).length;
  const badgeCount=catalogue.filter(rule=>rule.display_as_badge!==false).length;
  const selected=state.selectedMilestoneId?catalogue.find(rule=>rule.milestone_id===state.selectedMilestoneId):null;
  const selectedEarners=selected?milestoneEarners(selected.milestone_id):[];
  const layout=state.milestoneLayout||"table";
  const layoutSwitch=`<div class="milestone-layout-switch" role="group" aria-label="Milestone catalogue layout"><button type="button" class="${layout==="table"?"active":""}" data-action="milestone-layout" data-layout="table">Table</button><button type="button" class="${layout==="cards"?"active":""}" data-action="milestone-layout" data-layout="cards">Cards</button></div>`;
  const catalogueContent=layout==="table"?`<div class="table-scroll"><table class="milestone-admin-table"><thead><tr><th>Milestone</th><th>Category</th><th>Rule threshold</th><th>Recorded evidence</th><th>Badge artwork</th>${state.isDataMage?`<th>Master view</th><th>Profile badge</th>`:""}<th>Explanation</th></tr></thead><tbody>${shown.map(rule=>{const count=milestoneEarners(rule.milestone_id).length;return `<tr><td><button type="button" class="milestone-open-link" data-action="milestone-open" data-milestone="${esc(rule.milestone_id)}"><span class="member-name">${esc(rule.milestone_name||rule.milestone_id)}</span><span class="member-id">${esc(rule.milestone_id)}</span></button></td><td>${esc(rule.category||"—")}</td><td>${esc(rule.threshold??"—")} ${esc(rule.measure||"")}</td><td><button type="button" class="milestone-evidence-link" data-action="milestone-open" data-milestone="${esc(rule.milestone_id)}">Milestone achieved by ${number(count)} members</button></td><td>${state.isDataMage?milestoneArtworkPicker(rule,!displayReady):milestoneIcon(rule)}</td>${state.isDataMage?`<td>${milestoneDisplayToggle(rule,"display_in_master","Show in master view",!displayReady)}</td><td>${milestoneDisplayToggle(rule,"display_as_badge","Show as Archer badge",!displayReady)}</td>`:""}<td class="milestone-explanation">${esc(milestoneDescription(rule))}</td></tr>`}).join("")||`<tr><td colspan="${state.isDataMage?8:6}" class="empty-row">No milestones match your search.</td></tr>`}</tbody></table></div>`:`<div class="milestone-admin-cards">${shown.map(rule=>{const count=milestoneEarners(rule.milestone_id).length;return `<article class="milestone-admin-card"><div class="milestone-card-heading">${state.isDataMage?milestoneCardArtworkUpload(rule,!displayReady):milestoneIcon(rule)}<button type="button" class="milestone-card-title" data-action="milestone-open" data-milestone="${esc(rule.milestone_id)}"><strong>${esc(rule.milestone_name||rule.milestone_id)}</strong><span>${number(count)} earned · ${esc(rule.category||"Uncategorised")}</span></button></div><p class="milestone-card-threshold">${esc(rule.threshold??"—")} ${esc(rule.measure||"")}</p><p class="milestone-card-explanation">${esc(milestoneDescription(rule))}</p><button type="button" class="milestone-evidence-link" data-action="milestone-open" data-milestone="${esc(rule.milestone_id)}">Milestone achieved by ${number(count)} members</button>${state.isDataMage?`<div class="milestone-card-toggles"><div class="milestone-card-toggle-row"><span>Show on milestones page</span>${milestoneDisplayToggle(rule,"display_in_master","Show on milestones page",!displayReady)}</div><div class="milestone-card-toggle-row"><span>Show on Archer profile</span>${milestoneDisplayToggle(rule,"display_as_badge","Show on Archer profile",!displayReady)}</div></div>`:""}</article>`}).join("")||`<div class="empty-state">No milestones match your search.</div>`}</div>`;
  const detail=selected?`<section class="panel milestone-earners-panel"><div class="milestone-detail-head"><div><button type="button" class="subtle-link" data-action="milestone-back">← All milestones</button><h2>${esc(selected.milestone_name||selected.milestone_id)} earned by members</h2><p class="panel-subtitle">${number(selectedEarners.length)} qualifying members across all historical records.</p></div><button type="button" class="secondary-button" data-action="milestone-download" ${selectedEarners.length?"":"disabled"}>Download CSV</button></div><div class="table-scroll"><table><thead><tr><th>Member</th><th>Member number</th><th>Earned</th></tr></thead><tbody>${selectedEarners.map(({item,member})=>`<tr><td>${esc(member.name)}</td><td>#${esc(member.member_number)}</td><td>${dateLabel(item.occurrence_date)}</td></tr>`).join("")||`<tr><td colspan="4" class="empty-row">No qualifying members are recorded for this milestone.</td></tr>`}</tbody></table></div></section>`:"";
  content.innerHTML=`${head("Milestones",state.isDataMage?"Manage milestone visibility and badge artwork, then review who earned each milestone.":"Browse milestones displayed to members and review recorded evidence.","Member milestones")}<div class="coverage-grid"><div class="coverage-stat"><b>${number(state.isDataMage?catalogue.length:publicCatalogue.length)}</b><span>${state.isDataMage?"Milestones in catalogue":"Milestones in master view"}</span></div><div class="coverage-stat"><b>${number(masterCount)}</b><span>Enabled in master view</span></div><div class="coverage-stat"><b>${number(badgeCount)}</b><span>Enabled as profile badges</span></div><div class="coverage-stat"><b>${number(earned.length)}</b><span>Recorded evidence rows</span></div></div>${state.isDataMage?`<div class="callout milestone-admin-note"><strong>Admin display controls:</strong> ${displayReady?"changes save to the Quiver database immediately. Hidden milestones stay in this catalogue so you can turn them back on later.":"apply supabase/migrations/202611270002_quiver_milestone_display_controls.sql in Supabase before changing display settings."}</div>`:""}<section class="panel table-panel milestone-catalogue-panel"><div class="table-toolbar"><div class="search-wrap"><input class="search-input" id="milestone-search" value="${esc(state.milestoneQuery)}" placeholder="Search milestones" /></div>${selectFilter("Category","milestone-category",categories,category)}${layoutSwitch}</div>${catalogueContent}</section>${detail}`;
  $("#milestone-search")?.addEventListener("input",event=>{state.milestoneQuery=event.target.value;renderMilestones();const input=$("#milestone-search");input.focus();input.setSelectionRange(input.value.length,input.value.length)});
  $("#milestone-category")?.addEventListener("change",event=>{state.milestoneCategory=event.target.value;renderMilestones()});
  $$("[data-milestone-flag]").forEach(input=>input.addEventListener("change",()=>void saveMilestoneDisplay(input)));
  $$("[data-milestone-badge]").forEach(select=>select.addEventListener("change",()=>void saveMilestoneBadge(select)));
  $$("[data-milestone-upload]").forEach(input=>input.addEventListener("change",()=>void uploadMilestoneArtwork(input)));
}
function milestoneIcon(rule) {
  const raw=String(rule?.badge_url||"").trim();
  let href="";
  if(raw){try{const url=new URL(raw,location.origin);const supabaseOrigin=state.config?.supabaseUrl?new URL(state.config.supabaseUrl).origin:"";if(url.protocol==="https:"&&(url.origin===location.origin||url.origin===supabaseOrigin))href=url.href;}catch{}}
  return href?`<img class="milestone-art" src="${esc(href)}" alt="" loading="lazy">`:`<span class="milestone-mark" aria-hidden="true">✳</span>`;
}
function milestoneArtworkPicker(rule,disabled=false) {
  const selected=String(rule.badge_url||"").split("/").pop();
  const labelFor=file=>file.replace(/^\d+_/,"").replace(/\.webp$/i,"").replace(/_/g," ").replace(/\b\w/g,c=>c.toUpperCase());
  const options=MILESTONE_BADGE_FILES.map(file=>'<option value="'+esc(file)+'" '+(selected===file?"selected":"")+'>'+esc(labelFor(file))+'</option>').join("");
  return '<div class="milestone-art-picker">'+milestoneIcon(rule)+'<select data-milestone-badge="true" data-milestone="'+esc(rule.milestone_id)+'" aria-label="Badge artwork for '+esc(rule.milestone_name||rule.milestone_id)+'" '+(disabled?"disabled":"")+'><option value="">No badge selected</option>'+options+'</select>'+(disabled?"":'<label class="milestone-art-upload"><span>Upload icon</span><input type="file" accept="image/png,image/jpeg,image/webp" data-milestone-upload="'+esc(rule.milestone_id)+'"></label>')+'</div>';
}
async function uploadMilestoneArtwork(input){
  try{requireWritableBackend();}catch(error){notify(error.message);return;}
  if(!state.isDataMage||!state.session)return;
  const file=input.files?.[0];const id=input.dataset.milestoneUpload||input.dataset.milestone;
  if(!file)return;
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>5*1024*1024){notify("Choose PNG, JPEG or WebP artwork under 5 MB.");input.value="";return;}
  const rule=(state.data.milestone_catalogue||[]).find(item=>item.milestone_id===id);if(!rule)return;
  input.disabled=true;
  try{
    const base=state.config.supabaseUrl.replace(/\/$/,"");
    const name=file.name.toLowerCase().replace(/[^a-z0-9._-]+/g,"-").slice(-100)||"milestone-icon";
    const objectPath="milestones/"+encodeURIComponent(id)+"/"+crypto.randomUUID()+"-"+encodeURIComponent(name);
    let response=await quiverFetch(base+"/storage/v1/object/quiver-milestone-art/"+objectPath,{method:"POST",headers:databaseHeaders({"content-type":file.type}),body:file});
    if(!response.ok)throw new Error(await response.text());
    const badgeUrl=base+"/storage/v1/object/public/quiver-milestone-art/"+objectPath;
    response=await quiverFetch(base+"/rest/v1/quiver_milestone_catalogue?milestone_id=eq."+encodeURIComponent(id),{method:"PATCH",headers:databaseHeaders({"content-type":"application/json",prefer:"return=representation"}),body:JSON.stringify({badge_url:badgeUrl})});
    if(!response.ok)throw new Error(await response.text());
    const saved=await response.json();
    if(saved.length!==1||saved[0].badge_url!==badgeUrl)throw new Error("The artwork uploaded, but the badge assignment was not saved. Check Data Mage access.");
    Object.assign(rule,saved[0]);renderMilestones();notify("Milestone icon uploaded and saved.");
  }catch(error){input.disabled=false;notify(error.message||"Could not upload this milestone icon.");}
}
function milestoneDisplayToggle(rule,field,label,disabled=false) {
  return `<label class="milestone-toggle"><input type="checkbox" data-milestone-flag="true" data-milestone="${esc(rule.milestone_id)}" data-field="${field}" aria-label="${esc(label)} for ${esc(rule.milestone_name||rule.milestone_id)}" ${rule[field]!==false?"checked":""} ${disabled?"disabled":""}><span></span></label>`;
}
async function saveMilestoneDisplay(input) {
  try{requireWritableBackend();}catch(error){notify(error.message);return;}
  if(!state.isDataMage||!state.session){notify("Sign in with an Data Mage account to change milestone display settings.");return;}
  const field=input.dataset.field;
  if(!["display_in_master","display_as_badge"].includes(field)){notify("This milestone setting is not available.");return;}
  const rule=(state.data.milestone_catalogue||[]).find(item=>item.milestone_id===input.dataset.milestone);
  if(!rule)return;
  const previous=rule[field]!==false; const value=input.checked;
  const url=`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/quiver_milestone_catalogue?milestone_id=eq.${encodeURIComponent(rule.milestone_id)}`;
  const response=await quiverFetch(url,{method:"PATCH",headers:databaseHeaders({"content-type":"application/json",prefer:"return=minimal"}),body:JSON.stringify({[field]:value})});
  if(!response.ok){input.checked=previous;notify(response.status===400?"Apply the milestone display migration in Supabase, then refresh this page.":"Could not save the milestone setting. Confirm your Data Mage access and try again.");return;}
  rule[field]=value;notify("Milestone display setting saved.");renderMilestones();
}

async function saveMilestoneBadge(input) {
  try{requireWritableBackend();}catch(error){notify(error.message);return;}
  if(!state.isDataMage||!state.session)return;
  const rule=(state.data.milestone_catalogue||[]).find(item=>item.milestone_id===input.dataset.milestone);
  if(!rule)return;
  const previous=String(rule.badge_url||"").split("/").pop();
  const file=MILESTONE_BADGE_FILES.find(item=>item===input.value)||"";
  const badgeUrl=file?"/milestone-badges/"+file:null;
  const url=state.config.supabaseUrl.replace(/\/$/,"")+"/rest/v1/quiver_milestone_catalogue?milestone_id=eq."+encodeURIComponent(rule.milestone_id);
  input.disabled=true;
  try {
    const response=await quiverFetch(url,{method:"PATCH",headers:databaseHeaders({"content-type":"application/json",prefer:"return=representation"}),body:JSON.stringify({badge_url:badgeUrl})});
    if(!response.ok)throw new Error("Could not save the badge choice. Apply the milestone display migration in Supabase first.");
    const saved=await response.json();if(saved.length!==1||saved[0].badge_url!==badgeUrl)throw new Error("The badge choice was not saved. Check Data Mage access.");
    Object.assign(rule,saved[0]);renderMilestones();notify("Milestone badge saved.");
  } catch(error) {input.value=previous;input.disabled=false;notify(error.message);}
}
async function labRpc(name,payload,write=false){
  if(!state.session||!["organizer","data_mage"].includes(state.currentRole))throw Error("Organiser or Data Mage sign-in required.");
  if(!["quiver_swfa_rating_inputs","quiver_lab_read","quiver_lab_review_event","quiver_lab_save_draft","quiver_ingest_request"].includes(name))throw Error("Unsupported club lab operation.");
  if(write)requireWritableBackend();
  const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,"")+"/rest/v1/rpc/"+name,{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:JSON.stringify(payload)});
  if(!response.ok){let data;try{data=await response.json();}catch{}throw Error(data?.message||"Private lab request failed.");}
  return response.json();
}
async function renderLabWorkspace(){
 if(labDemoEnabled()){await globalThis.QuiverLabDemo.render({view:state.view,content,esc,notify});return;}
 await globalThis.QuiverLabWorkspace.render({state,content,esc,rpc:labRpc,notify,normalizeRow:row=>({...row,bow_type:bowTypeFor(row),club_division:row.club_division||competitionDivisionFor(row)})});
}
async function renderIntelligenceWorkspace(){
 await globalThis.QuiverWorkspace.render({state,content,esc,number,dateLabel,rpc:adminRpc,loadTable,notify,
 milestoneEvidence:derivedMilestoneEvidence,
 review:(table,row)=>reviewDatabaseChange("save",row,{table,onSaved:async()=>{state.classificationProjection=null;await loadClassificationProjection();await renderIntelligenceWorkspace();}})});
}
async function renderDataMagePanel(){
  if(!state.isDataMage){content.innerHTML=`${head("Data Mage","This panel is restricted to Data Mage accounts.","Access control")}<div class="callout">Data Mage access is required.</div>`;return;}
  if(state.data.localMode){content.innerHTML=`${head("Data Mage","User requests, roles and milestone settings.","Access control")}<div class="callout">Connect the Supabase project and apply the approved permissions migrations to load account requests.</div>`;return;}
  content.innerHTML=`${head("Data Mage","Review member claims, manage account roles and configure milestone visibility.","Super administration")}`+`<section class="panel"><div class="loading-state"><div class="spinner"></div><p>Loading account requests…</p></div></section>`;
  try{
    const [profiles,roles,claims]=await Promise.all([loadTable("quiver_profiles"),loadTable("quiver_user_roles"),loadTable("quiver_user_archers")]);
    const roleByUser=new Map(roles.map(row=>[row.user_id,row]));
    const profileByUser=new Map(profiles.map(row=>[row.user_id,row]));
    const pending=claims.filter(row=>row.claim_status==="pending");
    content.innerHTML=`${head("Data Mage","Review member claims, manage account roles and configure milestone visibility.","Super administration")}`+
    `<section class="panel table-panel"><div class="panel-head"><div><h2 class="panel-title">Archer profile requests</h2><p class="panel-subtitle">Requests require a Data Mage decision before the account is linked.</p></div><span class="pill">${number(pending.length)} pending</span></div><div class="table-scroll"><table><thead><tr><th>Account</th><th>Requested member</th><th>Requested</th><th>Review</th></tr></thead><tbody>${pending.map(row=>`<tr><td>${esc(profileByUser.get(row.user_id)?.email||row.user_id)}</td><td>${esc(state.data.members.find(m=>m.member_number===row.member_number)?.name||row.member_number||"—")} <span class="member-id">#${esc(row.member_number||"")}</span></td><td>${dateLabel(row.requested_at)}</td><td><button class="secondary-button" data-claim-decision="approve" data-user="${esc(row.user_id)}">Approve</button> <button class="secondary-button" data-claim-decision="reject" data-user="${esc(row.user_id)}">Reject</button></td></tr>`).join("")||`<tr><td colspan="4">No pending Archer profile requests.</td></tr>`}</tbody></table></div></section>`+
    `<section class="panel table-panel"><div class="panel-head"><div><h2 class="panel-title">Account roles</h2><p class="panel-subtitle">New accounts begin as Members. Assign Organizer access only when appropriate.</p></div></div><div class="table-scroll"><table><thead><tr><th>Account</th><th>Current role</th><th>Assign role</th></tr></thead><tbody>${profiles.map(profile=>{const role=roleByUser.get(profile.user_id)?.role||"member";return `<tr><td>${esc(profile.display_name||profile.email||profile.user_id)}<span class="member-id">${esc(profile.email||"")}</span></td><td>${esc(role)}</td><td><select class="filter-select" data-role-select="${esc(profile.user_id)}"><option value="member" ${role==="member"?"selected":""}>Member</option><option value="organizer" ${role==="organizer"?"selected":""}>Organizer</option><option value="data_mage" ${role==="data_mage"?"selected":""}>Data Mage</option></select> <button class="secondary-button" data-role-save="${esc(profile.user_id)}">Save role</button></td></tr>`}).join("")||`<tr><td colspan="3">No signed-in accounts are available.</td></tr>`}</tbody></table></div></section>`+
    `<section class="panel"><h2>SWFA Rating / Weightings</h2><p>Set up private weighting previews using recorded class, Bow Type, competition Division, distance and target face.</p><button type="button" class="primary-button" data-action="view" data-view="lab-rules">Open Weightings</button></section><section class="panel"><h2>Data intelligence</h2><p>Review unmatched scorecards, competition divisions, milestone calculations, scoring versions and recalculation jobs.</p><button type="button" class="primary-button" id="open-intelligence">Open data intelligence</button></section><section class="panel"><h2>Milestone settings</h2><p class="small-muted">Visibility and badge defaults are managed in the Milestones workspace. Master list defaults on; profile badges default off.</p><button class="secondary-button" id="open-milestones">Manage milestones</button></section>`;
    $$("[data-claim-decision]").forEach(button=>button.addEventListener("click",()=>void reviewClaim(button)));
    $$("[data-role-save]").forEach(button=>button.addEventListener("click",()=>void assignRole(button)));
    $("#open-intelligence").addEventListener("click",()=>navigate("data-intelligence"));
    $("#open-milestones").addEventListener("click",()=>navigate("milestones"));
  }catch(error){content.innerHTML=`${head("Data Mage","Review member claims, manage account roles and configure milestone visibility.","Super administration")}<div class="callout">The Data Mage migration is not available in the connected database yet, or the account directory could not be loaded. ${esc(error.message||"")}</div>`;}
}
async function reviewClaim(button){
  try{requireWritableBackend();}catch(error){notify(error.message);return;}
  button.disabled=true;
  try{
    const userId=button.dataset.user;const approve=button.dataset.claimDecision==="approve";
    const response=await quiverFetch(`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/rpc/quiver_review_archer_claim`,{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:JSON.stringify({target_user_id:userId,approve,note:null})});
    if(!response.ok)throw new Error(await response.text());
    notify(approve?"Archer profile approved.":"Archer profile request rejected.");await renderDataMagePanel();
  }catch(error){button.disabled=false;notify(error.message||"Could not review the request.");}
}
async function assignRole(button){
  try{requireWritableBackend();}catch(error){notify(error.message);return;}
  const userId=button.dataset.roleSave;const newRole=$(`[data-role-select="${CSS.escape(userId)}"]`)?.value;
  if(!newRole)return;
  button.disabled=true;
  try{
    const response=await quiverFetch(`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/rpc/quiver_assign_user_role`,{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:JSON.stringify({target_user_id:userId,new_role:newRole})});
    if(!response.ok)throw new Error(await response.text());
    notify("Account role updated.");await renderDataMagePanel();
  }catch(error){button.disabled=false;notify(error.message||"Could not update this role.");}
}

function renderCoverage() {
  const rows = state.data.coverage || [];
  const years = [...rows].sort((a,b)=>String(a.year).localeCompare(String(b.year)));
  const sources = state.data.source_urls || [];
  const issues = state.data.data_quality || [];
  const captured = rows.reduce((n,r)=>n+(Number(r.captured_event_records)||0),0);
  const resultRows = rows.reduce((n,r)=>n+(Number(r.result_rows)||0),0);
  const ends = rows.reduce((n,r)=>n+(Number(r.verified_ends)||0),0);
  content.innerHTML = `${head("Data coverage", "See which years have event records, results and verified scorecards, plus the source provenance and rows needing review.", "Workbook snapshot")}<div class="coverage-grid"><div class="coverage-stat"><b>${number(captured)}</b><span>Captured event records</span></div><div class="coverage-stat"><b>${number(resultRows)}</b><span>Result rows in coverage table</span></div><div class="coverage-stat"><b>${number(ends)}</b><span>Verified ends</span></div><div class="coverage-stat"><b>${number(sources.length || state.data.meta.source_url_count)}</b><span>Source URL records</span></div><div class="coverage-stat"><b>${number(issues.length || state.data.meta.data_quality_count)}</b><span>Data quality review rows</span></div><div class="coverage-stat"><b>${esc(state.data.meta.snapshot_through||"—")}</b><span>Latest results snapshot date</span></div></div><section class="panel table-panel"><div class="table-toolbar">${panelTitle("Year-by-year coverage", "Capture counts come from the workbook, not a live refresh.")}</div><div class="table-scroll"><table><thead><tr><th>Year</th><th>Captured events</th><th>Events with results</th><th>Result rows</th><th>Positive results</th><th>Scorecard URLs</th><th>Scorecards verified</th><th>Verified ends</th></tr></thead><tbody>${years.map(r=>`<tr><td>${esc(r.year)}</td><td>${number(r.captured_event_records)}</td><td>${number(r.events_with_results)}</td><td>${number(r.result_rows)}</td><td>${number(r.positive_result_rows)}</td><td>${number(r.linked_scorecard_urls)}</td><td>${number(r.verified_scorecards)}</td><td>${number(r.verified_ends)}</td></tr>`).join("")}</tbody></table></div></section><section class="panel table-panel" style="margin-top:16px"><div class="table-toolbar">${panelTitle("Data quality queue", "Unmatched source cards and other review issues are kept visible.")}</div><div class="table-scroll"><table><thead><tr><th>Issue</th><th>Date</th><th>Member</th><th>Event ID</th><th>Review</th><th>Source</th></tr></thead><tbody>${issues.slice(0,300).map(r=>`<tr><td class="quality-issue">${esc(r.issue)}</td><td>${dateLabel(r.event_date)}</td><td>${esc(r.member_name||"—")}<div class="small-muted">${esc(r.member_number||"")}</div></td><td>${esc(r.event_id||"—")}</td><td>${esc(r.review||"—")}</td><td>${link(r.scorecard_url,"Open card")}</td></tr>`).join("") || `<tr><td colspan="6" class="empty-row">${state.isAdmin ? "No data quality details were loaded." : "Detailed review notes are available to organisers."}</td></tr>`}</tbody></table></div><div class="table-toolbar"><span class="small-muted">${state.isAdmin ? `Showing the first 300 of ${number(issues.length)} rows.` : "Source inventory and review notes are organiser-only."}</span></div></section>`;
  if(state.session&&state.isAdmin&&window.QuiverSourceCoverage){const target=document.createElement('section');target.className='panel';content.prepend(target);void window.QuiverSourceCoverage.render({target,esc,number,rpc:async(name,payload)=>{const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{method:'POST',headers:databaseHeaders({'content-type':'application/json'}),body:JSON.stringify(payload)});if(!response.ok)throw Error('Source coverage unavailable');return response.json();}});}
  if(state.session&&state.isDataMage&&window.QuiverReviewQueue){
    const queuePanel=document.createElement('section');queuePanel.className='panel';content.append(queuePanel);
    void window.QuiverReviewQueue.render({target:queuePanel,esc,rpc:async(name,payload)=>{
      const res=await fetch(state.config.supabaseUrl.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{method:'POST',headers:databaseHeaders({'content-type':'application/json'}),body:JSON.stringify(payload)});
      if(!res.ok)throw Error('Review queue unavailable');return res.json();
    }});
  }
  if(state.session&&state.isAdmin&&window.QuiverSourceRefresh){
    const refreshPanel=document.createElement('section');refreshPanel.className='panel';content.prepend(refreshPanel);
    void window.QuiverSourceRefresh.render({target:refreshPanel,esc,fetchNow:async()=>{try{const r=await quiverFetch('/api/fetch-now',{method:'POST',headers:{authorization:'Bearer '+state.session.access_token}});return r.status===202?'started':'queue';}catch{return 'queue';}},rpc:async(name,payload)=>{
      const res=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{method:'POST',headers:databaseHeaders({'content-type':'application/json'}),body:JSON.stringify(payload)});
      if(!res.ok){const body=await res.json().catch(()=>({}));throw Error((body.code||res.status)+' '+(body.message||''));}return res.json();
    }});
  }
  if(state.session&&state.isAdmin&&window.QuiverDependencies){
    const panel=document.createElement('section');panel.className='panel';content.prepend(panel);
    void window.QuiverDependencies.render({target:panel,isDataMage:state.isDataMage,esc,rpc:async(name,payload)=>{
      const res=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{method:'POST',headers:databaseHeaders({'content-type':'application/json'}),body:JSON.stringify(payload)});
      if(!res.ok)throw Error('Evidence checks unavailable');return res.json();
    }});
  }}
function archerDiaryLinks(){return '<div class="profile-action-links profile-shoot-actions"><a class="icon-text-button" target="_blank" rel="noopener noreferrer" href="https://archersdiary.com/EventEnrol.aspx?id=a0f7cc2e-b39a-455d-8689-f1acbe6b9cdd">'+uiArt("registration","control-icon")+'<span>Register</span></a><a class="icon-text-button" target="_blank" rel="noopener noreferrer" href="https://docs.google.com/forms/d/e/1FAIpQLSdzfUKknurh6PQ0PJKJEiOFBKcTgIy3bzh7jLkZjKTApRTkfQ/viewform?pli=1">'+uiArt("signinBadge","control-icon")+'<span>Sign In</span></a><a class="icon-text-button" target="_blank" rel="noopener noreferrer" href="https://archersdiary.com/UpcomingEvents.aspx">'+uiArt("calendar","control-icon")+'<span>Upcoming Events</span></a></div>';}
function renderMyArcher() {
  const claim=state.myArcher;
  if(!state.session){content.innerHTML=`${head("Archer Profile","Sign in to save a link to your own member record.","Personal profile")}<button class="primary-button" id="auth-open-inline">Sign in or sign up</button>`;$("#auth-open-inline").addEventListener("click",showAuthModal);return;}
  if(claim?.claim_status==="approved"){
    const member=state.data.members.find(m=>m.member_number===claim.member_number);
    const catalogue=new Map((state.data.milestone_catalogue||[]).map(rule=>[rule.milestone_id,rule]));
    const badges=member?currentMilestoneEvidence().filter(item=>item.member_number===member.member_number&&catalogue.get(item.milestone_id)?.display_as_badge!==false).sort((a,b)=>String(b.occurrence_date).localeCompare(String(a.occurrence_date))):[];
    content.innerHTML=`${head("Archer Profile","Your account is linked to this member record.","Personal profile")}${archerDiaryLinks()}<section class="panel"><div class="profile-top">${memberAvatar(member||{},true)}<div class="profile-heading"><div class="eyebrow">Approved Archer profile · ${esc(claim.member_number)}</div><h1>${esc(member?.name||"Member record")}</h1><p>Lifetime attended ${number(member?.lifetime_attended_events)} shoots · Last attended ${dateLabel(member?.last_attended)}</p></div></div><div class="callout">Your linked Archer profile uses the club’s event and scorecard records. Data Mages manage the underlying records.</div>${member?renderMemberProfile(member.member_number,true):""}<section class="member-badge-summary"><h2>Milestone badges</h2><div class="member-badge-list">${badges.filter((item,index,all)=>all.findIndex(other=>other.milestone_id===item.milestone_id)===index).map(item=>`<span class="member-badge">${milestoneIcon(catalogue.get(item.milestone_id))}<strong>${esc(item.milestone_name||catalogue.get(item.milestone_id)?.milestone_name||item.milestone_id)}</strong><small>${dateLabel(item.occurrence_date)}</small></span>`).join("")||`<div class="empty-state">No enabled milestone badges are recorded for this Archer.</div>`}</div></section></section><details class="panel profile-settings"><summary>Profile settings</summary>${archerAvatarPanel()}</details>`;$$("[data-profile-arrow-filter]").forEach(select=>select.addEventListener("change",()=>{state.profileArrowFilters||={year:"All",division:"All",class_name:"All"};state.profileArrowFilters[select.dataset.profileArrowFilter]=select.value;renderMyArcher();}));$ ("#avatar-upload-form")?.addEventListener("submit",uploadArcherAvatar);return;
  }
  if(claim){const status=claim.claim_status||"pending";content.innerHTML=`${head("Archer Profile","Your profile link is awaiting Data Mage review.","Personal profile")}${archerAvatarPanel()}${archerDiaryLinks()}<section class="panel"><div class="eyebrow">${status==="rejected"?"Request needs review":"Request submitted"}</div><h1>${esc(state.data.members.find(m=>m.member_number===claim.member_number)?.name||claim.member_number||"Archer profile")}</h1><p class="small-muted">Status: ${esc(status)} · Requested ${dateLabel(claim.requested_at)}</p><div class="callout">A Data Mage checks that each account is linked to the correct member record. Contact a Data Mage if this request was rejected or needs changing.</div></section><details class="panel profile-settings"><summary>Profile settings</summary>${archerAvatarPanel()}</details>`;$ ("#avatar-upload-form")?.addEventListener("submit",uploadArcherAvatar);return;}
  const members=[...state.data.members].sort((a,b)=>a.name.localeCompare(b.name));
  content.innerHTML=`${head("Archer Profile","Request a link between your sign-in and your own club member record.","Personal profile")}${archerAvatarPanel()}<section class="panel auth-panel-inline"><h2>Choose your member record</h2><p class="small-muted">Your request stays pending until Data Mage confirms the match. Each member record can be linked to one account.</p><form id="archer-request-form" class="login-form"><label><span class="small-muted">Search member name</span><input class="filter-input" id="archer-search" type="search" placeholder="Start typing your name" autocomplete="off"><select class="filter-select" name="member_number" id="archer-member" required><option value="">Choose your matching member record</option>${members.map(m=>`<option value="${esc(m.member_number)}">${esc(m.name)} · #${esc(m.member_number)}</option>`).join("")}</select></label><button class="primary-button" type="submit">Request Archer profile link</button><div class="login-message" id="archer-message" role="status"></div></form></section>`;
  $("#archer-search").addEventListener("input",event=>{
    const q=event.target.value.trim().toLowerCase();
    const select=$("#archer-member");
    const matches=members.filter(member=>`${member.name} ${member.member_number}`.toLowerCase().includes(q));
    const placeholder=matches.length
      ? `Choose your matching member record (${matches.length} found)`
      : q ? "No matching member records" : "Choose your matching member record";
    select.replaceChildren(new Option(placeholder,""));
    for(const member of matches){
      select.add(new Option(`${member.name} · #${member.member_number}`,member.member_number));
    }
  });
  $("#archer-request-form").addEventListener("submit",requestArcherProfile);
}
async function requestArcherProfile(event){
  event.preventDefault();
  try{requireWritableBackend();}catch(error){notify(error.message);return;}
  event.preventDefault();const memberNumber=new FormData(event.currentTarget).get("member_number");const message=$("#archer-message");
  const response=await quiverFetch(`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/quiver_user_archers`,{method:"POST",headers:databaseHeaders({"content-type":"application/json",prefer:"return=representation"}),body:JSON.stringify({user_id:state.session.user.id,member_number:memberNumber,claim_status:"pending"})});
  if(!response.ok){message.textContent=response.status===409?"This account or member record already has a request. Contact a Data Mage if it needs changing.":`Could not submit the request: ${await response.text()}`;return;}
  state.myArcher=(await response.json())[0];renderMyArcher();notify("Archer profile request sent for review.");
}

async function adminRpc(name,payload){if(/prepare|review_admin_change|commit_admin_change|log_recalculation_retry/.test(name))requireWritableBackend();if(!state.isDataMage||!state.session)throw Error("Data Mage sign-in required.");const res=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,"")+"/rest/v1/rpc/"+name,{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:JSON.stringify(payload)});if(!res.ok){let error;try{error=await res.json();}catch{}throw Error(error?.message||"The database could not complete this request.");}const text=await res.text();return text?JSON.parse(text):null;}
function databaseFieldType(name,value){const column=state.dbColumnTypes?.[state.dbTable]?.find(column=>column.name===name);if(column){if(column.type==="boolean")return "boolean";if(["smallint","integer","bigint","numeric","real","double precision"].includes(column.type))return "number";if(["json","jsonb","ARRAY"].includes(column.type))return "json";if(column.type==="date")return "date";if(column.type.startsWith("timestamp"))return "datetime-local";}if(typeof value==="boolean")return "boolean";if(typeof value==="number")return "number";if(value!==null&&typeof value==="object")return "json";if(/_date$|^date$/.test(name))return "date";if(/_at$/.test(name))return "datetime-local";if(/_url$/.test(name))return "url";return "text";}
function databaseFormMarkup(row){const key=DATABASE_TABLES[state.dbTable].key;return Object.entries(row).map(([name,value])=>{const type=databaseFieldType(name,value),locked=name===key&&state.dbSelected!=="__new__",id="db-field-"+name;let input;if(type==="boolean")input=`<select id="${esc(id)}" data-db-field="${esc(name)}" data-field-type="boolean"><option value="true" ${value?"selected":""}>True</option><option value="false" ${!value?"selected":""}>False</option></select>`;else if(type==="json")input=`<textarea id="${esc(id)}" data-db-field="${esc(name)}" data-field-type="json">${esc(JSON.stringify(value,null,2))}</textarea>`;else input=`<input id="${esc(id)}" type="${type}" ${type==="number"?'step="any"':""} data-db-field="${esc(name)}" data-field-type="${type}" value="${esc(type==="datetime-local"&&value?String(value).slice(0,19):value??"")}" ${locked?"readonly":""}>`;return `<label class="db-field" for="${esc(id)}"><span>${esc(name)}</span>${input}<span class="db-null-option"><input type="checkbox" data-db-null="${esc(name)}" ${value===null?"checked":""} ${locked?"disabled":""}>Null</span></label>`;}).join("");}
function bindDatabaseForm(){const json=$("#db-json"),container=$("#db-form-fields");if(!json||!container)return;const rebuild=()=>{try{const row=JSON.parse(json.value);if(!row||Array.isArray(row)||typeof row!=="object")throw Error("Expected an object");container.innerHTML=databaseFormMarkup(row);$("#db-message").textContent="Form and JSON are synchronised. Review changes before saving.";}catch(error){$("#db-message").textContent="Invalid JSON: "+error.message;}};rebuild();json.addEventListener("input",rebuild);container.addEventListener("input",event=>{const field=event.target.closest("[data-db-field],[data-db-null]");if(!field)return;try{const row=JSON.parse(json.value),name=field.dataset.dbField||field.dataset.dbNull,input=container.querySelector('[data-db-field="'+CSS.escape(name)+'"]'),nullable=container.querySelector('[data-db-null="'+CSS.escape(name)+'"]');if(field.dataset.dbField)nullable.checked=false;const raw=input.value,type=input.dataset.fieldType;row[name]=nullable.checked?null:type==="boolean"?raw==="true":type==="number"?(raw===""?null:Number(raw)):type==="json"?JSON.parse(raw):type==="datetime-local"&&raw?new Date(raw+"Z").toISOString():raw;json.value=JSON.stringify(row,null,2);$("#db-message").textContent="Unsaved changes. Review before saving.";}catch(error){$("#db-message").textContent="Invalid field: "+error.message;}});}
async function reviewDatabaseChange(operation,row,options={}){
 const table=options.table||state.dbTable,key=DATABASE_TABLES[table].key;
 const review=await adminRpc("quiver_prepare_admin_change",{p_table:table,p_operation:operation,p_key:String(row[key]),p_row:operation==="save"?row:null});
 const dialog=document.createElement("dialog");dialog.className="admin-review-dialog";dialog.setAttribute("aria-labelledby","admin-review-title");
 const differences=Object.keys({...review.before,...review.after}).filter(name=>JSON.stringify(review.before?.[name])!==JSON.stringify(review.after?.[name]));
 dialog.innerHTML=`<h2 id="admin-review-title">Review ${operation==="save"?"record changes":"record deletion"}</h2><p>${esc(table)} · ${esc(row[key])}</p>${operation==="save"?`<div class="table-scroll"><table><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>${differences.map(name=>`<tr><th>${esc(name)}</th><td>${esc(JSON.stringify(review.before?.[name])??"Not set")}</td><td>${esc(JSON.stringify(review.after?.[name])??"Not set")}</td></tr>`).join("")||'<tr><td colspan="3">No field differences.</td></tr>'}</tbody></table></div>`:""}${review.before?.name?`<p><strong>Member: ${esc(review.before.name)}</strong> (#${esc(review.before.member_number)})</p>`:""}<h3>Affected relationships</h3><ul>${review.dependencies.map(dep=>`<li>${esc(dep.table)}: ${number(dep.count)} linked records (${esc(dep.on_delete)})<details><summary>Inspect dependent records</summary><button type="button" class="secondary-button" data-dependency-table="${esc(dep.table)}">Load records</button><div class="dependency-rows"></div></details></li>`).join("")||"<li>No dependent records.</li>"}</ul>${review.blocked?'<p class="callout" role="alert">Deletion is blocked. Resolve or reassign linked records first. Results, scorecards and account links will not be silently removed.</p>':`<button type="button" class="primary-button" id="admin-confirm-review">1. I have reviewed this change</button><form id="admin-final-confirm" hidden><label>Type <strong>${esc(review.phrase)}</strong><input name="confirmation" required autocomplete="off" spellcheck="false"></label><button class="danger-button" type="submit">2. Confirm ${operation==="save"?"save":"permanent deletion"}</button></form>`}<p id="admin-review-error" role="alert"></p><button type="button" class="secondary-button" id="admin-cancel">Cancel</button>`;
 document.body.append(dialog);const trigger=document.activeElement;dialog.addEventListener("close",()=>{dialog.remove();if(trigger?.isConnected)trigger.focus();},{once:true});dialog.showModal();dialog.querySelector("#admin-cancel").addEventListener("click",()=>dialog.close());
 dialog.querySelectorAll("[data-dependency-table]").forEach(button=>{let offset=0;button.addEventListener("click",async()=>{button.disabled=true;try{const page=await adminRpc("quiver_admin_dependency_rows",{p_table:table,p_key:String(row[key]),p_child:button.dataset.dependencyTable,p_offset:offset});const target=button.parentElement.querySelector(".dependency-rows");const block=document.createElement("pre");block.textContent=JSON.stringify(page.records,null,2);target.append(block);offset+=page.records.length;button.textContent=page.has_more?"Load next 100 records":"All "+page.total+" dependent records shown";button.disabled=!page.has_more;}catch(error){button.disabled=false;dialog.querySelector("#admin-review-error").textContent=error.message;}});});
 dialog.querySelector("#admin-confirm-review")?.addEventListener("click",async event=>{event.target.disabled=true;try{await adminRpc("quiver_review_admin_change",{p_request:review.request_id});dialog.querySelector("#admin-final-confirm").hidden=false;dialog.querySelector("input").focus();}catch(error){event.target.disabled=false;dialog.querySelector("#admin-review-error").textContent=error.message;}});
 dialog.querySelector("#admin-final-confirm")?.addEventListener("submit",async event=>{event.preventDefault();const button=event.target.querySelector("button");button.disabled=true;try{await adminRpc("quiver_commit_admin_change",{p_request:review.request_id,p_confirmation:event.target.elements.confirmation.value});dialog.close();notify(operation==="save"?"Record saved.":"Record deleted.");state.dbSelected=null;state.endsCache.clear();state.sourceFacts=null;state.profileBenchmarkResults=null;state.derivedProjection=null;state.arrowFilterRows=null;state.derivedMilestones=null;state.dashboardHistogram=null;await loadRemoteData();if(options.onSaved){await options.onSaved();return;}state.view="database";await loadDatabaseRows();await renderDatabase();}catch(error){button.disabled=false;dialog.querySelector("#admin-review-error").textContent=error.message;}});
}
async function manageMemberRecord(memberNumber){if(!state.isDataMage)return;const rows=await loadTable("quiver_members","&member_number=eq."+encodeURIComponent(memberNumber));if(!rows.length){notify("Member record was not found.");return;}state.dbTable="quiver_members";state.dbRows=rows;state.dbOffset=0;state.dbSelected=0;state.view="database";await renderDatabase();}

function databaseHeaders(extra={}) { return {apikey:state.config.supabaseAnonKey,...(state.session?.access_token?{authorization:`Bearer ${state.session.access_token}`} : {}),accept:"application/json",...extra}; }
async function loadDatabaseRows() {
  const key=DATABASE_TABLES[state.dbTable].key;
  const url=`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/${state.dbTable}?select=*&order=${encodeURIComponent(key)}.asc`;
  const response=await quiverFetch(url,{headers:databaseHeaders({range:`${state.dbOffset}-${state.dbOffset+99}`})});
  if(!response.ok)throw new Error(await response.text());
  state.dbRows=await response.json();
}
async function renderDatabase() {
  if(!state.isDataMage){content.innerHTML=`${head("Database","Database access is restricted to Data Mage accounts.","Data management","")}<div class="callout">A Data Mage account is required to view or edit database records.</div>`;return;}
  if(state.data.localMode){content.innerHTML=`${head("Database","Database editing is available after connecting an authenticated Supabase project.","Data management","")}<div class="callout">This local preview reads the private workbook export. Connect Supabase to save changes permanently.</div>`;return;}
  state.dbColumnTypes||={};if(!state.dbColumnTypes[state.dbTable]){try{state.dbColumnTypes[state.dbTable]=await adminRpc("quiver_admin_columns",{p_table:state.dbTable});}catch(error){notify(error.message);}}
  const cfg=DATABASE_TABLES[state.dbTable];
  content.innerHTML=`${head("Database","Create, edit and remove rows in the private Quiver database. Changes require a review and two deliberate confirmations.","Data management","")}<div class="callout db-warning"><strong>Careful editing:</strong> source edits do not automatically recalculate workbook-derived summaries. Refresh those by rebuilding and reimporting the snapshot after changing underlying results or ends.</div><section class="panel table-panel db-workspace"><div class="db-toolbar"><label>Table<select class="filter-select" id="db-table">${Object.entries(DATABASE_TABLES).map(([k,v])=>`<option value="${k}" ${k===state.dbTable?"selected":""}>${esc(v.label)} · ${esc(k)}</option>`).join("")}</select></label><button class="art-control" id="db-refresh" aria-label="Refresh database rows">${uiArt("refresh","control-button-art")}</button><button class="primary-button" id="db-new">New row</button><span class="small-muted">Key: ${esc(cfg.key)} · ${number(state.dbOffset+1)}–${number(state.dbOffset+state.dbRows.length)}</span></div><div class="db-grid"><div class="db-records"><div class="db-records-head">Rows on this page</div>${state.dbRows.map((r,i)=>`<button class="db-record ${state.dbSelected===i?"selected":""}" data-action="db-row" data-row="${i}"><b>${esc(String(r[cfg.key]??"(missing key)"))}</b><small>${esc(JSON.stringify(r).slice(0,140))}</small></button>`).join("")||`<div class="empty-state">No rows in this page.</div>`}<div class="db-pages"><button class="secondary-button" id="db-prev" ${state.dbOffset===0?"disabled":""}>Previous</button><button class="secondary-button" id="db-next" ${state.dbRows.length<100?"disabled":""}>Next</button></div></div><form id="db-editor" class="db-editor"><div class="panel-head"><div><h2 class="panel-title">${state.dbSelected==="__new__"?"Create row":state.dbSelected===null?"Select a row":"Edit row"}</h2><p class="panel-subtitle">Edit fields in the form or JSON. Both views remain synchronised. Date-time fields use UTC.</p></div>${state.dbSelected!==null&&state.dbSelected!=="__new__"?`<button type="button" class="danger-button" id="db-delete">Delete row</button>`:""}</div><div id="db-form-fields" class="db-form-fields"></div><details class="db-code-editor" open><summary>Structured data / JSON</summary><textarea id="db-json" spellcheck="false" aria-label="Database row JSON" ${state.dbSelected===null?"disabled":""}>${state.dbSelected===null?"":esc(JSON.stringify(state.dbSelected==="__new__"?Object.fromEntries(Object.keys(state.dbRows[0]||{[cfg.key]:null}).map(key=>[key,null])):state.dbRows[state.dbSelected],null,2))}</textarea></details><div class="db-editor-actions"><span class="small-muted" id="db-message">${state.dbSelected===null?"Select a row or choose New row.":"The primary key is required and cannot be changed on an existing row."}</span><button class="art-control database-save-art" type="submit" ${state.dbSelected===null?"disabled":""} aria-label="Review database changes">${uiArt("save","control-button-art")}<span>Review changes</span></button></div></form></div></section>`;
  $("#db-table").addEventListener("change",async e=>{state.dbTable=e.target.value;state.dbOffset=0;state.dbSelected=null;try{await loadDatabaseRows();renderDatabase()}catch(err){notify(`Could not load table: ${err.message}`)}});
  $("#db-refresh").addEventListener("click",async()=>{try{await loadDatabaseRows();renderDatabase();notify("Database rows refreshed.")}catch(err){notify(`Refresh failed: ${err.message}`)}});
  $("#db-new").addEventListener("click",()=>{state.dbSelected="__new__";renderDatabase()});
  $("#db-prev").addEventListener("click",async()=>{state.dbOffset=Math.max(0,state.dbOffset-100);state.dbSelected=null;try{await loadDatabaseRows();renderDatabase()}catch(err){notify(err.message)}});
  $("#db-next").addEventListener("click",async()=>{state.dbOffset+=100;state.dbSelected=null;try{await loadDatabaseRows();renderDatabase()}catch(err){notify(err.message)}});
  bindDatabaseForm();
  $("#db-editor").addEventListener("submit",saveDatabaseRow);
  $("#db-delete")?.addEventListener("click",deleteDatabaseRow);
}
async function saveDatabaseRow(event){event.preventDefault();if(!state.isDataMage)return;let row;try{row=JSON.parse($("#db-json").value);if(!row||Array.isArray(row)||typeof row!=="object")throw Error("Enter one JSON object.");const key=DATABASE_TABLES[state.dbTable].key;if(row[key]===undefined||row[key]===null||String(row[key])==="")throw Error(key+" is required.");const current=state.dbSelected!=="__new__"?state.dbRows[state.dbSelected]:null;if(current&&String(row[key])!==String(current[key]))throw Error("The primary key cannot change.");await reviewDatabaseChange("save",row);}catch(error){$("#db-message").textContent=error.message;}}

async function deleteDatabaseRow(){if(!state.isDataMage||state.dbSelected===null||state.dbSelected==="__new__")return;try{await reviewDatabaseChange("delete",state.dbRows[state.dbSelected]);}catch(error){notify(error.message);}}

function localMonthKey(date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}`;}
function renderCalendar(){
  const rows=state.calendarEvents||[];const responses=state.calendarResponses||[];
  const month=state.calendarMonth||localMonthKey(new Date());
  const start=new Date(`${month}-01T00:00:00`),year=start.getFullYear(),monthIndex=start.getMonth();
  const daysInMonth=new Date(year,monthIndex+1,0).getDate();
  const offset=(start.getDay()+6)%7;
  const monthEnd=new Date(year,monthIndex+1,0,23,59,59,999);
  const instances=(state.data.events||[]).filter(ev=>String(ev.event_date||"").startsWith(month)).map(ev=>({id:ev.event_key,title:ev.event_name,kind:"shoot",instance_at:new Date(`${ev.event_date}T12:00:00`).toISOString(),details:`${number(ev.attended_count)} attended`,event_key:ev.event_key}));
  for(const ev of rows){
    const first=new Date(ev.starts_at);if(!Number.isFinite(first.getTime()))continue;
    const until=new Date(ev.recurrence_until||ev.starts_at);
    for(let d=new Date(first);d<=monthEnd&&d<=until;){
      if(d.getFullYear()===year&&d.getMonth()===monthIndex)instances.push({...ev,instance_at:d.toISOString()});
      if(ev.recurrence==="weekly")d.setDate(d.getDate()+7);
      else if(ev.recurrence==="fortnightly")d.setDate(d.getDate()+14);
      else if(ev.recurrence==="monthly"){const nextMonth=d.getMonth()+1;d.setMonth(nextMonth);if(d.getMonth()!==nextMonth%12)d.setDate(0);}
      else break;
    }
  }
  instances.sort((a,b)=>a.instance_at.localeCompare(b.instance_at));
  const byDay=new Map();for(const ev of instances){const d=new Date(ev.instance_at);const day=d.getDate();const list=byDay.get(day)||[];list.push(ev);byDay.set(day,list);}
  const mine=new Map(responses.map(x=>[x.event_id,x]));
  const weekdays=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  const eventMarkup=(ev)=>{
      const kind=String(ev.kind||"club event").toLowerCase();
      const eventClass=kind==="shoot"?"shoot":kind==="practice"?"practice":kind.replace(/[^a-z0-9-]/g,"-");
      const time=ev.event_key?"Time not supplied":new Date(ev.instance_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
      const action=ev.event_key?`<button class="calendar-event-chip ${eventClass}" data-action="event" data-event="${esc(ev.event_key)}"><span class="calendar-event-kind">Shoot</span><strong>${esc(ev.title)}</strong><small>${time}</small></button>`:`<article class="calendar-event-chip ${eventClass}"><span class="calendar-event-kind">${esc(ev.kind||"Club event")}</span><strong>${esc(ev.title)}</strong><small>${time}</small><span class="calendar-event-actions">${state.session?`<button class="calendar-response-button ${mine.get(ev.id)?.pinned?"active":""}" data-action="calendar-response" data-id="${esc(ev.id)}" data-field="pinned">${mine.get(ev.id)?.pinned?"★ Pinned":"☆ Pin"}</button><button class="calendar-response-button ${mine.get(ev.id)?.attending?"active":""}" data-action="calendar-response" data-id="${esc(ev.id)}" data-field="attending">${mine.get(ev.id)?.attending?"✓ Going":"I’m going"}</button>`:`<span class="small-muted">Sign in to RSVP</span>`}</span></article>`;
      return action;

  };
  const cells=Array.from({length:Math.ceil((offset+daysInMonth)/7)*7},(_,i)=>{
    const day=i-offset+1;if(day<1||day>daysInMonth)return '<div class="club-calendar-day is-outside" aria-hidden="true"></div>';
    const dayRows=byDay.get(day)||[];
    const eventsHtml=dayRows.map(eventMarkup).join("");
    return `<div class="club-calendar-day"><div class="club-calendar-date">${day}${day===new Date().getDate()&&month===localMonthKey(new Date())?'<span>Today</span>':""}</div><div class="club-calendar-events">${eventsHtml||'<span class="calendar-empty-day"> </span>'}</div></div>`;
  }).join("");
  const agenda=[...byDay.entries()].sort((a,b)=>a[0]-b[0]).map(([day,items])=>`<section class="calendar-agenda-day"><h3>${new Intl.DateTimeFormat("en-AU",{weekday:"long",day:"numeric",month:"short"}).format(new Date(year,monthIndex,day))}</h3><div class="calendar-agenda-events">${items.map(eventMarkup).join("")}</div></section>`).join("")||'<div class="empty-state">No events are recorded for this month.</div>';
  content.innerHTML=`${head("Club calendar","Shoots, practice sessions and club dates in one place.","Calendar")}<section class="panel calendar-month-nav"><button class="secondary-button" data-action="calendar-month" data-step="-1">← Previous</button><strong>${new Intl.DateTimeFormat("en-AU",{month:"long",year:"numeric"}).format(start)}</strong><button class="secondary-button" data-action="calendar-month" data-step="1">Next →</button></section><section class="panel calendar-month-panel"><div class="calendar-key"><span><i class="calendar-key-dot shoot"></i>Shoots</span><span><i class="calendar-key-dot practice"></i>Practice</span><span><i class="calendar-key-dot club_event"></i>Club events</span></div><div class="calendar-agenda"><div class="calendar-agenda-label">Month agenda</div>${agenda}</div><div class="club-calendar-scroll"><div class="club-calendar-grid"><div class="club-calendar-weekdays">${weekdays.map(day=>`<span>${day}</span>`).join("")}</div><div class="club-calendar-days">${cells}</div></div></div></section>${state.isAdmin?`<details class="panel calendar-admin-details"><summary>Add a club event or practice session</summary><form id="calendar-create-form" class="calendar-create-form"><label>Title<input name="title" required maxlength="120"></label><label>Type<select name="kind"><option value="practice">Practice session</option><option value="club_event">Club event</option><option value="agm">AGM</option><option value="presentation">Presentation</option><option value="anniversary">Member anniversary</option></select></label><label>Starts<input name="starts_at" type="datetime-local" required></label><label>Ends<input name="ends_at" type="datetime-local"></label><label>Repeats<select name="recurrence"><option value="none">One time</option><option value="weekly">Weekly</option><option value="fortnightly">Fortnightly</option><option value="monthly">Monthly</option></select></label><label>Repeat until<input name="recurrence_until" type="date"></label><label>Details<input name="details" maxlength="500"></label><button class="primary-button" type="submit">Add to calendar</button></form></details>`:""}`;
  $("#calendar-create-form")?.addEventListener("submit",createCalendarEvent);
}
async function createCalendarEvent(e){e.preventDefault();try{requireWritableBackend();}catch(error){notify(error.message);return;}e.preventDefault();if(!canManageClubRecords())return;const form=e.currentTarget;const data=Object.fromEntries(new FormData(form));const payload={title:data.title,kind:data.kind,starts_at:new Date(data.starts_at).toISOString(),ends_at:data.ends_at?new Date(data.ends_at).toISOString():null,details:data.details||null,recurrence:data.recurrence,recurrence_until:data.recurrence_until?new Date(`${data.recurrence_until}T23:59:59`).toISOString():null,created_by:state.session.user.id};const res=await quiverFetch(`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/quiver_calendar_events`,{method:"POST",headers:databaseHeaders({"content-type":"application/json",prefer:"return=representation"}),body:JSON.stringify(payload)});if(!res.ok){notify("Could not save this club date. Apply the calendar migration, then try again.");return;}state.calendarEvents=[...(state.calendarEvents||[]),...(await res.json())];renderCalendar();notify("Added to the club calendar.");}
async function toggleCalendarResponse(button){try{requireWritableBackend();}catch(error){notify(error.message);return;}if(!state.session)return;const field=button.dataset.field;const eventId=button.dataset.id;const prior=(state.calendarResponses||[]).find(x=>x.event_id===eventId);const payload={user_id:state.session.user.id,event_id:eventId,pinned:field==="pinned"?!prior?.pinned:!!prior?.pinned,attending:field==="attending"?!prior?.attending:!!prior?.attending};const url=`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/quiver_calendar_responses?on_conflict=user_id,event_id`;const res=await quiverFetch(url,{method:"POST",headers:databaseHeaders({"content-type":"application/json",prefer:"resolution=merge-duplicates,return=representation"}),body:JSON.stringify(payload)});if(!res.ok){notify("Could not update your calendar RSVP.");return;}state.calendarResponses=[...(state.calendarResponses||[]).filter(x=>x.event_id!==eventId),...(await res.json())];renderCalendar();}
function render() {
  if (!state.data) return;
  const restricted=["members","milestones","coverage"].includes(state.view)||(state.view.startsWith("lab-")&&!labDemoEnabled());
  const ownProfile=state.view==="member-detail"&&state.myArcher?.claim_status==="approved"&&state.myArcher.member_number===state.selectedMember;
  if((restricted&&!canManageClubRecords())||(state.view==="member-detail"&&!canManageClubRecords()&&!ownProfile)){state.view="overview";notify("This page is available to Organizers and Data Mages.");}
  $("#back-button")?.classList.toggle("hidden",!state.navigationHistory.length);
  document.body.classList.toggle("dark-mode",state.darkMode);
  $("#page-label").textContent = state.view === "member-detail" ? "Member profile" : state.view === "event-detail" ? "Event detail" : state.view === "overview" ? "Overview" : state.view === "coverage" ? "Data coverage" : state.view === "my-archer" ? "Archer Profile" : state.view[0].toUpperCase()+state.view.slice(1);
  $$(".nav-item").forEach(n=>{
    const active=n.dataset.view===state.view || (state.view.endsWith("-detail")&&n.dataset.view===(state.view==="member-detail"?"members":"events"));
    n.classList.toggle("active",active);
    if(active)n.setAttribute("aria-current","page");else n.removeAttribute("aria-current");
  });
  if (state.view==="overview") renderOverview();
  else if(state.view==="calendar")renderCalendar();
  else if(state.view.startsWith("lab-"))void renderLabWorkspace();
  else if(state.view==="data-intelligence")void renderIntelligenceWorkspace();
  else if (state.view==="members") renderMembers();
  else if (state.view==="member-detail") renderMemberProfile(state.selectedMember);
  else if (state.view==="events") renderEvents();
  else if (state.view==="event-detail") renderEventDetail(state.selectedEvent);
  else if (state.view==="scorecards") { state.view="events"; renderEvents(); }
  else if (state.view==="milestones") renderMilestones();
  else if (state.view==="coverage") renderCoverage();
  else if (state.view==="my-archer") renderMyArcher();
  else if (state.view==="data-mage") void renderDataMagePanel();
  else if (state.view==="database") void (state.dbRows.length||state.dbSelected!==null?renderDatabase():loadDatabaseRows().then(renderDatabase).catch(e=>notify(`Could not load database table: ${e.message}`)));
}
async function loadDerivedProjection(){
 if(state.data?.localMode||!state.config)return;
 try{const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,"")+"/rest/v1/rpc/quiver_public_derived_summary",{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:"{}"});if(response.ok)state.derivedProjection=await response.json();}catch{}
}
function applyDerivedProjection(){
 const p=state.derivedProjection;if(!p?.current||!state.data)return;
 const members=new Map((p.members||[]).map(m=>[String(m.member_number),m])),events=new Map((p.events||[]).map(e=>[e.event_key,e]));
 state.data.members=(state.data.members||[]).map(m=>{const c=members.get(String(m.member_number));return c?{...m,lifetime_attended_events:c.attended,registered_no_shows:c.registered-c.attended,...(c.change_allowed?{verified_arrows:c.arrows,average_arrow_score:c.average_arrow,overall_accuracy:c.arrows?c.points/(10*c.arrows):null}:{}),derived_version:p.version_id}:m;});
 state.data.events=(state.data.events||[]).map(e=>{const c=events.get(e.event_key);return c?{...e,registered_count:c.registered,attended_count:c.attended,no_show_count:c.registered-c.attended,derived_version:p.version_id}:e;});
}
async function achievementRpc(name,body){
  const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,"")+"/rest/v1/rpc/"+name,{
    method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:JSON.stringify(body)
  });
  if(!response.ok)throw Error("Result achievements could not load");
  return response.json();
}
async function loadSourceFacts({event=null,member=null},force=false){
 if(!state.data||state.data.localMode||labDemoEnabled())return;
 state.sourceFacts||={rows:{},stages:{},events:{},loaded:{},errors:{}};
 const cache=state.sourceFacts,key=event?'event:'+event:'member:'+member;
 if(!force&&cache.loaded[key])return;
 try{
  const rows=[],stages=[],events=[];let offset=0;
  do{
   const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,"")+"/rest/v1/rpc/quiver_public_source_facts",{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:JSON.stringify({p_event:event,p_member:member,p_offset:offset})});
   if(!response.ok)throw Error('Source dimensions are temporarily unavailable.');
   const page=await response.json();rows.push(...page.rows);stages.push(...page.stages);events.push(...page.events);offset=page.next_offset;
  }while(offset!==null);
  for(const row of rows)cache.rows[row.result_id]=row;
  for(const stage of stages)cache.stages[stage.stage_id]=stage;
  for(const item of events)cache.events[item.event_key]=item;
    if(event){cache.awards||={};try{const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,'')+'/rest/v1/rpc/quiver_event_award_evidence',{method:'POST',headers:databaseHeaders({'content-type':'application/json'}),body:JSON.stringify({p_event:event})});if(!response.ok)throw Error('Award history unavailable');cache.awards[event]=await response.json();}catch{cache.awardErrors||={};cache.awardErrors[event]=true;}}
  if(member){
    cache.achievements||={};
    try{cache.achievements[member]=await achievementRpc("quiver_member_achievements",{p_member:String(member)});}catch{}
  }
  cache.loaded[key]=true;delete cache.errors[key];
 }catch(error){cache.errors[key]='Recorded divisions and target details could not load. Retry this section.';}
}
async function loadEventClaims(event){
 if(state.data?.localMode||labDemoEnabled())return;
  state.eventClaims||={};
  if(state.eventClaims[event.event_key]?.rows||state.eventClaims[event.event_key]?.loading)return;
  let sourceId=event.event_id;
  if(!sourceId&&event.results_url){try{sourceId=new URL(event.results_url).searchParams.get("id");}catch{}}
  const id=String(sourceId||"").replace(/^0(?=[0-9a-f]{8}-)/i,"");
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return;
  const url="https://archersdiary.com/ViewEventClaims.aspx?id="+id;
  state.eventClaims[event.event_key]={url,loading:true};
  try{
    const response=await quiverFetch("/api/event-claims?id="+id);
    if(!response.ok)throw Error("Awards unavailable");
    state.eventClaims[event.event_key]={url,rows:(await response.json()).rows};
  }catch{state.eventClaims[event.event_key]={url,error:true};}
}
function eventClaimsMarkup(eventKey){
  const claims=state.eventClaims?.[eventKey];
  if(!claims)return "";
  const rows=claims.rows||[];
  return `<details open><summary>Event awards${claims.rows?` (${number(rows.reduce((n,row)=>n+row.count,0))})`:""}</summary><p>${archersDiaryLink(claims.url,"Archer's Diary event claims")}</p>${claims.loading?"<p>Loading event awards.</p>":claims.error?"<p>Event awards could not load.</p>":rows.length?`<div class="table-scroll"><table><thead><tr><th>Archer</th><th>Award</th><th>Distance</th><th>Count</th><th>Claim status</th></tr></thead><tbody>${rows.map(row=>`<tr><td>${esc(row.archer)}</td><td>${esc(row.label)}</td><td>${row.distance==null?"-":number(row.distance)+" m"}</td><td>${number(row.count)}</td><td>${esc(row.claimStatus)}</td></tr>`).join("")}</tbody></table></div>`:"<p>No event awards listed.</p>"}</details>`;
}
function eventAwardEvidencePanel(eventKey){
 const rows=state.sourceFacts?.awards?.[eventKey]||[];
 return `<details><summary>Published award evidence (${number(rows.length)})</summary><p>These are separate Archer's Diary award-history entries. The Classification column above is a source performance label, not proof of an award issued.</p>${state.sourceFacts?.awardErrors?.[eventKey]?'<p>Award evidence could not load. Reload this event to retry.</p>':rows.length?`<div class="table-scroll"><table><thead><tr><th>Archer</th><th>Category</th><th>Award</th><th>Round</th><th>Score</th><th>Issuance recorded by source</th></tr></thead><tbody>${rows.map(a=>`<tr><td>${esc(a.member_name)}</td><td>${esc(a.category.replaceAll('_',' '))}</td><td>${esc(a.label)}</td><td>${esc(a.round_name||'Not recorded')}</td><td>${a.score==null?'Not recorded':number(a.score)}</td><td>${a.issued_confirmed===false?'Not marked issued':esc(a.issued_date||a.issued_year||(a.issued_confirmed===true?'Marked issued':'Not recorded'))}</td></tr>`).join('')}</tbody></table></div>`:'<p>No published award-history entries have been linked to this event. This does not certify that no awards were given.</p>'}</details>`;
}
function nativeScoreFactsPanel(eventKey){
 const rows=(state.data.results||[]).filter(r=>r.event_key===eventKey).map(r=>({r,f:state.sourceFacts?.rows?.[r.result_id]})).filter(x=>x.f);
 if(!rows.length)return '';
 const value=v=>v===null||v===undefined?'Not published':number(v);
 return `<details><summary>Original score details and source placings</summary><p>Some historic totals include handicap allowances. Actual shooting points and adjusted totals are kept separately. A missing source place is never inferred from table order.</p><div class="table-scroll"><table><thead><tr><th>Archer</th><th>Round</th><th>Recorded total</th><th>Actual points</th><th>Adjusted total</th><th>Handicap</th><th>Allowance</th><th>Source place</th></tr></thead><tbody>${rows.map(({r,f})=>`<tr><td>${esc(r.member_name)}</td><td>${esc(r.round_name)}</td><td>${value(r.score)}</td><td>${value(f.source_actual_score)}</td><td>${value(f.source_adjusted_total)}</td><td>${value(f.source_handicap)}</td><td>${value(f.source_allowance)}</td><td>${value(f.source_rank)}</td></tr>`).join('')}</tbody></table></div></details>`;
}
function eventSourcePanel(eventKey){
 const facts=state.sourceFacts,event=facts?.events?.[eventKey],stages=Object.values(facts?.stages||{}).filter(s=>s.event_key===eventKey).sort((a,b)=>String(a.member_name).localeCompare(String(b.member_name))||String(a.card_id).localeCompare(String(b.card_id))||a.stage_index-b.stage_index);
 const label=t=>t==="league"?"League":t==="non_league"?"Non League":t==="mixed"?"Mixed sessions":"Source not labelled";
 const choice=event?.shoot_type==="non_league"?"non_league":"league";
 const edit=canEditEventTypes()?'<form id="event-league-form" class="intelligence-form" data-event="'+esc(eventKey)+'"><label>Event type<select name="choice"><option value="league" '+(choice==="league"?"selected":"")+'>League</option><option value="non_league" '+(choice==="non_league"?"selected":"")+'>Non League</option></select></label><button class="primary-button">Save event type</button></form>':"";
 const warning=facts?.errors?.['event:'+eventKey]?`<p role="alert">${esc(facts.errors['event:'+eventKey])}</p><button type="button" class="secondary-button" id="retry-source-facts">Retry source details</button>`:'';
 return `<section class="panel"><h2>League status and recorded targets</h2><p><strong>${label(event?.shoot_type)}</strong> - ${event?.manual_override?"Manual override":event?.shoot_type_source==="event title"?"From event title":"League default"}. Captured source type: ${label(event?.source_shoot_type)}.</p>${warning}${edit}${nativeScoreFactsPanel(eventKey)}<div id="event-claims">${eventClaimsMarkup(eventKey)}</div>${eventAwardEvidencePanel(eventKey)}<details><summary>Recorded stage distances and target faces (${number(stages.length)} stages)</summary>${stages.length?`<div class="table-scroll"><table><thead><tr><th>Archer</th><th>Round</th><th>Stage</th><th>Distance</th><th>Target face</th><th>Recorded ends</th></tr></thead><tbody>${stages.map(s=>`<tr><td>${esc(s.member_name)}</td><td>${esc(s.round_name)}</td><td>${number(s.stage_index)}</td><td>${s.distance_m===null?'Not recorded':number(s.distance_m)+'m'}</td><td>${esc(s.target_face_raw||[s.target_type,s.target_face_cm===null?'':s.target_face_cm+'cm',s.target_face_variant].filter(Boolean).join(' '))}</td><td>${number(s.end_count)}</td></tr>`).join('')}</tbody></table></div>`:'<p>No structured source stages are captured for this event yet. Existing scorecards may still contain recorded target text; no dimensions are inferred.</p>'}</details></section>`;
}
async function saveEventLeague(event){
 event.preventDefault();const form=event.currentTarget,data=Object.fromEntries(new FormData(form));
 try{await saveEventType(form.dataset.event,data.choice);}catch(error){notify(error.message);}
}

async function loadClassificationProjection(){
 if(state.classificationProjection||state.data?.localMode)return;
 try{const response=await quiverFetch(state.config.supabaseUrl.replace(/\/$/,"")+"/rest/v1/rpc/quiver_public_classifications",{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:"{}"});if(response.ok)state.classificationProjection=await response.json();}catch{}
}
function competitionDivisionFor(row){
 const matches=(state.classificationProjection?.competition||[]).filter(m=>m.event_key===row.event_key&&m.round_name===row.round_name&&row.event_date>=m.effective_from&&(!m.effective_to||row.event_date<=m.effective_to));
 return matches.length===1?matches[0].competition_division:matches.length>1?"Conflicting assignments":(state.sourceFacts?.rows?.[row.result_id]?.competition_division||"Not assigned");
}
function bowTypeFor(row){
 const matches=(state.classificationProjection?.bow_types||[]).filter(m=>m.source_division===row.division&&row.event_date>=m.effective_from&&(!m.effective_to||row.event_date<=m.effective_to));
 return matches.length===1?matches[0].bow_type:row.division||"Unspecified";
}
async function ensureViewData(view) {
  await loadClassificationProjection();
  await loadDerivedProjection();
  if(["member-detail","my-archer"].includes(view)){const member=view==="my-archer"?state.myArcher?.member_number:state.selectedMember;if(member)await loadSourceFacts({member});}
  if(state.data?.localMode)return;
  const data=state.data;
  if(view==="calendar"&&!state.loadedViews.has("calendar")){const [calendarEvents,clubEvents,responses]=await Promise.all([loadTable("quiver_calendar_events","&order=starts_at.asc"),loadTable("quiver_events"),state.session?loadTable("quiver_calendar_responses",`&user_id=eq.${encodeURIComponent(state.session.user.id)}`):Promise.resolve([])]);state.calendarEvents=calendarEvents;state.data.events=clubEvents;state.calendarResponses=responses;state.loadedViews.add("calendar");}
  if(view==="events"&&!state.loadedViews.has("events")){
    data.events=await loadTable("quiver_events");await loadEventTypes();state.loadedViews.add("events");
  }
  if(view==="members")await loadDivisionRecommendations();
  if(view==="members"&&!state.loadedViews.has("members")){
    const [members,results]=await Promise.all([loadTable("quiver_members"),loadTable("quiver_results")]);
    data.members=members;data.results=results;state.loadedViews.add("members");
  }
  if(view==="member-detail"){
    const memberNumber=state.selectedMember;
    await loadVerifiedSourceLinks(null,memberNumber);
    const own=!canManageClubRecords()&&state.myArcher?.claim_status==="approved"&&state.myArcher.member_number===memberNumber;
    if(own&&!state.loadedViews.has("member-detail:"+memberNumber)){
      const [members,events,milestones,catalogue,benchmark]=await Promise.all([
        loadTable("quiver_members",`&member_number=eq.${encodeURIComponent(memberNumber)}`),
        state.loadedViews.has("events")?Promise.resolve(data.events):loadTable("quiver_events"),
        loadTable("quiver_milestones",`&member_number=eq.${encodeURIComponent(memberNumber)}`),
        loadTable("quiver_milestone_catalogue"),
        loadTable("quiver_results","", "result_id,member_number,event_key,event_date,event_name,event_id,results_url,score,round_name,division,class_name,gender,average,rating,gmb_percent,classification,verified_arrows,verified_arrow_points")
      ]);
      data.members=[...(data.members||[]).filter(member=>member.member_number!==memberNumber),...members];
      data.results=benchmark;
      data.events=events;data.milestones=[...(data.milestones||[]).filter(row=>row.member_number!==memberNumber),...milestones];data.milestone_catalogue=catalogue;state.profileBenchmarkResults=benchmark;
      state.loadedViews.add("member-detail:"+memberNumber);
    }else{
      if(!state.loadedViews.has("members")){
        const [members,results]=await Promise.all([loadTable("quiver_members"),loadTable("quiver_results")]);data.members=members;data.results=results;state.loadedViews.add("members");
      }
      if(!state.loadedViews.has("member-profile-support")){
        const [milestones,catalogue]=await Promise.all([loadTable("quiver_milestones"),loadTable("quiver_milestone_catalogue")]);data.milestones=milestones;data.milestone_catalogue=catalogue;state.loadedViews.add("member-profile-support");
      }
    }
  }
  if(view==="milestones"&&!state.loadedViews.has("members")){const [members,results]=await Promise.all([loadTable("quiver_members"),loadTable("quiver_results")]);data.members=members;data.results=results;state.loadedViews.add("members");}
  if(view==="milestones"&&!state.loadedViews.has("milestones")){
    const [milestones,catalogue]=await Promise.all([loadTable("quiver_milestones"),loadTable("quiver_milestone_catalogue")]);
    data.milestones=milestones;data.milestone_catalogue=catalogue;state.loadedViews.add("milestones");
  }
  if(view==="coverage"&&!state.loadedViews.has("coverage")){
    const [coverage,sourceUrls,dataQuality]=await Promise.all([loadTable("quiver_coverage"),state.isAdmin?loadTable("quiver_source_urls"):Promise.resolve([]),state.isAdmin?loadTable("quiver_data_quality"):Promise.resolve([])]);
    data.coverage=coverage;data.source_urls=sourceUrls;data.data_quality=dataQuality;state.loadedViews.add("coverage");
  }
  if(view==="event-detail"){
    const key=state.selectedEvent;
    if(!key)return;
    if(!data.events.some(event=>event.event_key===key)){
      const rows=await loadTable("quiver_events",`&event_key=eq.${encodeURIComponent(key)}`);
      data.events=[...data.events,...rows];
    }
    if(!state.loadedEventKeys.has(key)){
      const [results]=await Promise.all([loadTable("quiver_results",`&event_key=eq.${encodeURIComponent(key)}`)]);
      data.results=[...(data.results||[]).filter(row=>row.event_key!==key),...results];
      state.loadedEventKeys.add(key);
    }
    await ensureScorecards(key);
  }
  if(view==="my-archer"&&state.myArcher?.claim_status==="approved"){
    await loadVerifiedSourceLinks(null,state.myArcher.member_number);
    if(!state.profileBenchmarkResults)state.profileBenchmarkResults=await loadTable("quiver_results");
    const key=state.myArcher.member_number;
    if(!state.loadedViews.has("my-archer:"+key)){
      const filter=`&member_number=eq.${encodeURIComponent(key)}`;
      const [members,results,milestones,catalogue]=await Promise.all([
        loadTable("quiver_members",filter),loadTable("quiver_results",filter),
        loadTable("quiver_milestones",filter),loadTable("quiver_milestone_catalogue")
      ]);
      data.members=[...(data.members||[]).filter(member=>member.member_number!==key),...members];
      data.results=[...(data.results||[]).filter(row=>row.member_number!==key),...results];
      data.milestones=[...(data.milestones||[]).filter(row=>row.member_number!==key),...milestones];
      data.milestone_catalogue=catalogue;
      state.loadedViews.add("my-archer:"+key);
    }
  }
}
async function navigate(view,preserveSelection=false) {
  if(!state.poppingHistory&&state.view!==view){state.navigationHistory.push({view:state.view,selectedMember:state.selectedMember,selectedEvent:state.selectedEvent,selectedCard:state.selectedCard});if(state.navigationHistory.length>30)state.navigationHistory.shift();}
  if(!preserveSelection){state.selectedMember=null;state.selectedEvent=null;}
  state.view=view;
  const restricted=["members","milestones","coverage"].includes(view)||(view.startsWith("lab-")&&!labDemoEnabled());
  const databaseDenied=view==="database"&&!state.isDataMage;
  const ownProfile=view==="member-detail"&&state.myArcher?.claim_status==="approved"&&state.myArcher.member_number===state.selectedMember;
  if((restricted&&!canManageClubRecords())||databaseDenied||(view==="member-detail"&&!canManageClubRecords()&&!ownProfile)){state.view="overview";render();notify(databaseDenied?"Database access is restricted to Data Mages.":"This page is available to Organizers and Data Mages.");return;}
  if(view!=="overview"&&view!=="my-archer"&&view!=="database"&&view!=="data-mage")content.innerHTML=`<section class="loading-state"><div class="spinner"></div><p>Loading ${esc(view.replace(/-/g," "))}…</p></section>`;
  try{await ensureViewData(view);applyDerivedProjection();render();}
  catch(error){content.innerHTML=`<div class="callout">Could not load this page. ${esc(error.message||"")}</div>`;}
}

function notify(message) { const toast=$("#toast"); toast.textContent=message; toast.classList.add("visible"); setTimeout(()=>toast.classList.remove("visible"),2600); }

async function localStart() {
  const response = await quiverFetch("/api/local-snapshot", { cache:"no-store" });
  if (!response.ok) throw new Error("local snapshot unavailable");
  const snapshot = await response.json();
  snapshot.localMode = true;
  state.cardsLoaded = true;
  setData(snapshot.meta,snapshot);
}
async function getConfig() {
  const response = await quiverFetch("/api/config", { cache:"no-store" });
  if (!response.ok) throw new Error("Supabase configuration is not available.");
  const cfg = await response.json();
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) throw new Error("Supabase URL and anon key have not been set.");
  state.config={supabaseUrl:cfg.supabaseUrl,supabaseAnonKey:cfg.supabaseAnonKey,writeEnabled:cfg.writeEnabled!==false};
}
function showSetup(message) {
  content.innerHTML = `<section class="setup-box"><div class="eyebrow">Dashboard setup</div><h1>Quiver data connection is not ready</h1><p>${esc(message||"Set the Supabase URL and publishable key, apply the Quiver migrations, and import the workbook snapshot.")}</p><p>For a local preview, run <code>python scripts/prepare_snapshot.py /path/to/QUIVER_Formula_Dashboard.xlsx</code>, then start <code>node dev-server.mjs</code>.</p><p class="small-muted">The public dashboard shows member names, results and scorecard histories.</p></section>`;
}
function closeAuthModal() { $("#auth-overlay")?.remove(); }
function showAuthModal() {
  closeAuthModal();
  document.body.insertAdjacentHTML("beforeend",`<div class="auth-overlay" id="auth-overlay"><section class="auth-panel" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button class="auth-close" id="auth-close" aria-label="Close sign in">×</button><div class="eyebrow">Shirewood Forest Archers</div><div class="page-title-with-art">${uiArt("signinBadge")}<h1 id="auth-title">Join Quiver</h1></div><p>Anyone can browse the club’s events and scorecards. Sign up only if you want to link your own Archer profile.</p><div class="auth-forms"><form class="login-form" id="login-form"><h2>Sign in</h2><label><span class="small-muted">Email</span><input class="text-input" type="email" name="email" autocomplete="username" required /></label><label><span class="small-muted">Password</span><span class="password-field"><input class="text-input" type="password" name="password" autocomplete="current-password" required /><button class="password-toggle" type="button" data-password-toggle aria-label="Show password" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label><button class="primary-button" type="submit">Sign in</button></form><form class="login-form" id="signup-form"><h2 class="section-title-with-art">${uiArt("registration")}Create an account</h2><label><span class="small-muted">Email</span><input class="text-input" type="email" name="email" autocomplete="email" required /></label><label><span class="small-muted">Password</span><span class="password-field"><input class="text-input" type="password" name="password" autocomplete="new-password" minlength="8" required /><button class="password-toggle" type="button" data-password-toggle aria-label="Show password" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label><button class="secondary-button" type="submit">Sign up</button></form></div><div class="login-message" id="auth-message" role="status"></div><div class="small-muted">Signing up does not give permission to change club records. Archer profile links are reviewed by an organiser.</div></section></div>`);
  $("#auth-close").addEventListener("click",closeAuthModal);
  $("#auth-overlay").addEventListener("click",e=>{if(e.target.id==="auth-overlay")closeAuthModal()});
  $("#login-form").addEventListener("submit",signIn);
  $("#signup-form").addEventListener("submit",signUp);
  $$("[data-password-toggle]", $("#auth-overlay")).forEach(button=>button.addEventListener("click",()=>{
    const input=button.parentElement.querySelector("input");const show=input.type==="password";
    input.type=show?"text":"password";button.setAttribute("aria-label",show?"Hide password":"Show password");button.setAttribute("aria-pressed",String(show));
    button.innerHTML=show?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17.2 17.2 0 0 1-3.1 3.8M6.2 6.2C3.5 8.1 2 12 2 12s3.6 7 10 7a10.7 10.7 0 0 0 2-.2"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  }));
}
async function signIn(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const msg=$("#auth-message"); msg.textContent="Signing in…";
  const submit=event.currentTarget.querySelector("button[type=submit]");if(submit)submit.disabled=true;
  let authenticated=false;
  try {
    const response = await quiverFetch(`${state.config.supabaseUrl.replace(/\/$/,"")}/auth/v1/token?grant_type=password`, { method:"POST", headers:{apikey:state.config.supabaseAnonKey,"content-type":"application/json"}, body:JSON.stringify({email:form.get("email"),password:form.get("password")}) });
    if (!response.ok) throw new Error("Sign-in failed. Check the email and password.");
    rememberSession(await response.json());authenticated=true;msg.textContent="Signed in. Loading club data…";
    await loadRemoteData();
    closeAuthModal();notify(state.isAdmin?"Signed in as an organiser.":"Signed in.");
  } catch (error) { msg.textContent=authenticated?"Signed in, but club data could not load. "+error.message:error.message||"Could not sign in."; }
  finally {if(submit)submit.disabled=false;}
}
async function signUp(event) {
  event.preventDefault();
  try{requireWritableBackend();}catch(error){notify(error.message);return;}
  event.preventDefault();const form=new FormData(event.currentTarget);const msg=$("#auth-message");msg.textContent="Creating your account…";
  try{
    const signupUrl=new URL(`${state.config.supabaseUrl.replace(/\/$/,"")}/auth/v1/signup`);signupUrl.searchParams.set("redirect_to","https://swfa.jesicat.online/");
    const response=await quiverFetch(signupUrl.toString(),{method:"POST",headers:{apikey:state.config.supabaseAnonKey,"content-type":"application/json"},body:JSON.stringify({email:form.get("email"),password:form.get("password")})});
    const result=await response.json();if(!response.ok)throw new Error(result.msg||result.message||result.error_description||"Could not create the account.");
    if(result.access_token){state.session=result;sessionStorage.setItem("quiverSession",JSON.stringify(result));await loadRemoteData();closeAuthModal();notify("Account created. You can request your Archer profile.")}
    else msg.textContent="Account created. Check your inbox and junk/spam folder for your Quiver confirmation email, currently sent through Supabase. Follow the link, then return to Quiver to sign in and request your Archer profile.";
  }catch(error){msg.textContent=error.message||"Could not create the account."}
}
async function checkIsAdmin(){
  if(!state.session?.access_token)return false;
  try{const response=await quiverFetch(`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/rpc/quiver_is_admin`,{method:"POST",headers:{apikey:state.config.supabaseAnonKey,authorization:`Bearer ${state.session.access_token}`,"content-type":"application/json"},body:"{}"});return response.ok&&await response.json()===true}catch{return false}
}
async function loadCurrentRole(){
  if(!state.session?.access_token)return "member";
  try{
    const response=await quiverFetch(`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/rpc/quiver_current_role`,{method:"POST",headers:{apikey:state.config.supabaseAnonKey,authorization:`Bearer ${state.session.access_token}`,"content-type":"application/json"},body:"{}"});
    if(response.ok)return await response.json();
  }catch{}
  return await checkIsAdmin()?"organizer":"member";
}
async function loadMyArcher(){
  if(!state.session?.user?.id)return null;
  const url=`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/quiver_user_archers?select=*&user_id=eq.${encodeURIComponent(state.session.user.id)}&limit=1`;
  const response=await quiverFetch(url,{headers:databaseHeaders()});if(!response.ok)return null;
  const rows=await response.json();return rows[0]||null;
}
async function loadArcherProfile(){
  if(!state.session?.user?.id)return null;
  const base=state.config.supabaseUrl.replace(/\/$/,"");
  try{
    const url=`${base}/rest/v1/quiver_profiles?select=*&user_id=eq.${encodeURIComponent(state.session.user.id)}&limit=1`;
    const response=await quiverFetch(url,{headers:databaseHeaders()});if(!response.ok)return null;
    const profile=(await response.json())[0]||null;if(!profile?.avatar_path)return profile;
    const signed=await quiverFetch(`${base}/storage/v1/object/sign/quiver-avatars/${profile.avatar_path}`,{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:JSON.stringify({expiresIn:3600})});
    if(signed.ok){const data=await signed.json();profile.avatar_url=data.signedURL?.startsWith("http")?data.signedURL:`${base}/storage/v1${data.signedURL}`;}
    return profile;
  }catch{return null}
}
function archerAvatarPanel(){
  const url=state.profile?.avatar_url;
  return `<section class="panel archer-avatar-panel"><div class="profile-top"><div class="profile-initial avatar-preview">${url?`<img src="${esc(url)}" alt="Your avatar">`:"♙"}</div><div class="profile-heading"><h2>Your profile photo</h2><p class="small-muted">Upload a PNG, JPEG or WebP image up to 5 MB. Only your account and Data Mage reviewers can access this private file.</p></div></div><form id="avatar-upload-form" class="login-form"><label><span class="small-muted">Choose an avatar</span><input id="avatar-file" type="file" accept="image/png,image/jpeg,image/webp" required></label><button class="secondary-button" type="submit">Upload photo</button><div class="login-message" id="avatar-message" role="status"></div></form></section>`;
}
async function uploadArcherAvatar(event){
  event.preventDefault();
  try{requireWritableBackend();}catch(error){notify(error.message);return;}
  event.preventDefault();const file=$("#avatar-file")?.files?.[0];const msg=$("#avatar-message");if(!file||!msg)return;
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>5*1024*1024){msg.textContent="Choose a PNG, JPEG or WebP under 5 MB.";return;}
  const base=state.config.supabaseUrl.replace(/\/$/,"");const ext=file.type==="image/jpeg"?"jpg":file.type.split("/")[1];const path=`${state.session.user.id}/avatar.${ext}`;
  try{
    let response=await quiverFetch(`${base}/storage/v1/object/quiver-avatars/${path}`,{method:"POST",headers:databaseHeaders({"content-type":file.type,"x-upsert":"true"}),body:file});
    if(!response.ok)throw new Error(await response.text());
    response=await quiverFetch(`${base}/rest/v1/quiver_profiles?on_conflict=user_id`,{method:"POST",headers:databaseHeaders({"content-type":"application/json",prefer:"resolution=merge-duplicates,return=representation"}),body:JSON.stringify({user_id:state.session.user.id,email:state.session.user.email,avatar_path:path,updated_at:new Date().toISOString()})});
    if(!response.ok)throw new Error(await response.text());
    state.profile=await loadArcherProfile();renderMyArcher();notify("Profile photo updated.");
  }catch(error){msg.textContent=error.message||"Could not upload this photo."}
}
async function loadRemoteData() {
  content.innerHTML=`<section class="loading-state"><div class="spinner"></div><h1>Preparing the club dashboard</h1><p>Loading the club overview…</p></section>`;
  state.currentRole=await loadCurrentRole();state.isDataMage=state.currentRole==="data_mage";state.isAdmin=["organizer","data_mage"].includes(state.currentRole);
  [state.myArcher,state.profile]=await Promise.all([loadMyArcher().catch(()=>null),loadArcherProfile().catch(()=>null)]);
  state.classificationProjection=null;state.derivedProjection=null;
  await Promise.all([loadClassificationProjection(),loadDerivedProjection()]);
  state.loadedViews=new Set();state.loadedEventKeys=new Set();state.loadedScorecardEvents=new Set();state.cardsLoaded=false;state.arrowFilterRows=null;state.arrowFilterStats=null;
  if(!canManageClubRecords()){
    // Public and member mode: only aggregates, events and the signed-in member's own approved records are requested.
    const rpcJson=async name=>{try{const response=await quiverFetch(`${state.config.supabaseUrl.replace(/\/$/,"")}/rest/v1/rpc/${name}`,{method:"POST",headers:databaseHeaders({"content-type":"application/json"}),body:"{}"});return response.ok?await response.json():null;}catch{return null;}};
    const [metaRows,events,summary,directory]=await Promise.all([loadTable("quiver_snapshot_meta"),loadTable("quiver_events"),rpcJson("quiver_public_club_summary"),state.session?rpcJson("quiver_member_directory"):Promise.resolve(null)]);
    const meta=metaRows.find(x=>x.meta_key==="workbook_snapshot")?.meta_value||{};
    setData(meta,{meta,members:[],events,results:[],dashboardResults:[],dashboardEvents:events,scorecards:[],ends:[],milestones:[],milestone_catalogue:[],coverage:[],growth_monthly:[],growth_yearly:[],source_urls:[],data_quality:[],memberDirectory:Array.isArray(directory)?directory:[],publicSummary:summary||{},publicMode:true,localMode:false});
    return;
  }
  // Load the core records directly. The aggregate home RPC repeatedly timed out
  // while constructing a whole-club payload, then fell back to unrelated tables.
  const [metaRows,members,events,results]=await Promise.all([
    loadTable("quiver_snapshot_meta"),loadTable("quiver_members"),loadTable("quiver_events"),loadTable("quiver_results")
  ]);
  const meta=metaRows.find(x=>x.meta_key==="workbook_snapshot")?.meta_value||{};
  state.dashboardHistogram=null;
  setData(meta,{meta,members,events,results,dashboardResults:results,dashboardEvents:events,
    milestones:[],milestone_catalogue:[],coverage:[],growth_monthly:[],growth_yearly:[],source_urls:[],data_quality:[],localMode:false});
}
async function consumeSignupConfirmation(){
  const params=new URLSearchParams(location.hash.replace(/^#/,""));
  const accessToken=params.get("access_token");
  if(!accessToken||params.get("type")!=="signup")return null;
  const response=await quiverFetch(`${state.config.supabaseUrl.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:state.config.supabaseAnonKey,authorization:`Bearer ${accessToken}`}});
  if(!response.ok)throw new Error("Your email was confirmed. Sign in to continue.");
  const user=await response.json();
  const expiresIn=Number(params.get("expires_in")||3600);
  const session={access_token:accessToken,refresh_token:params.get("refresh_token")||"",token_type:params.get("token_type")||"bearer",expires_in:expiresIn,expires_at:Math.floor(Date.now()/1000)+expiresIn,user};
  sessionStorage.setItem("quiverSession",JSON.stringify(session));
  history.replaceState(null,"",location.pathname+location.search);
  return session;
}
async function start() {
  $("#signout").addEventListener("click",async()=>{sessionStorage.removeItem("quiverSession");state.session=null;state.isAdmin=false;state.myArcher=null;state.profile=null;state.view="overview";await loadRemoteData()});
  $("#auth-open").addEventListener("click",showAuthModal);
  $("#back-button")?.addEventListener("click",()=>{const p=state.navigationHistory.pop();if(!p)return;state.poppingHistory=true;state.view=p.view;state.selectedMember=p.selectedMember;state.selectedEvent=p.selectedEvent;state.selectedCard=p.selectedCard;void navigate(p.view,true).finally(()=>state.poppingHistory=false);});
  $("#theme-toggle")?.addEventListener("click",()=>{state.darkMode=!state.darkMode;localStorage.setItem("quiverDarkMode",String(state.darkMode));document.body.classList.toggle("dark-mode",state.darkMode);});
  $("#account-avatar").addEventListener("click",()=>navigate("my-archer"));
  $("#mobile-menu").addEventListener("click",()=>{const open=$("#sidebar").classList.toggle("open");$("#mobile-menu").setAttribute("aria-expanded",String(open));});
  $("#sidebar-collapse")?.addEventListener("click",()=>{const collapsed=document.body.classList.toggle("sidebar-collapsed");$("#sidebar-collapse").setAttribute("aria-expanded",String(!collapsed));$("#sidebar-collapse").setAttribute("aria-label",collapsed?"Expand navigation":"Collapse navigation");});
  $$(".nav-item").forEach(n=>n.addEventListener("click",()=>{ $("#sidebar").classList.remove("open"); navigate(n.dataset.view); }));
  content.addEventListener("click", e=>{
    const target=e.target.closest("[data-action]"); if (!target) return;
    const action=target.dataset.action;
    if(action==="view") navigate(target.dataset.view);
    if(action==="member"){state.navigationHistory.push({view:state.view,selectedMember:state.selectedMember,selectedEvent:state.selectedEvent,selectedCard:state.selectedCard});state.selectedMember=target.dataset.member;void navigate("member-detail",true);}
    if(action==="event"){void openEventDetail(target.dataset.event,"results");}
    if(action==="event-scorecards"){void openEventDetail(target.dataset.event,"scorecards");}
    if(action==="stored-card"){void openStoredScorecard(target.dataset.event,target.dataset.member,target.dataset.scorecardUrl);}
    if(action==="group"){state.groupBy=target.dataset.group;render();}
    if(action==="event-layout"){state.eventLayout=target.dataset.layout;renderEvents();}
    if(action==="member-events-filter"){state.memberEventFilter=target.dataset.filter;if(state.view==="my-archer")renderMyArcher();else renderMemberProfile(state.selectedMember);}
    if(action==="result-layout"){state.resultLayout=target.dataset.layout;void renderEventDetail(state.selectedEvent);}
    if(action==="result-sort"){state.resultSort=target.dataset.sort;void renderEventDetail(state.selectedEvent);}
    if(action==="distribution-view"){state.distributionView=target.dataset.view;renderOverview();}
    if(action==="milestone-layout"){state.milestoneLayout=target.dataset.layout;renderMilestones();}
    if(action==="milestone-open"){state.selectedMilestoneId=target.dataset.milestone;renderMilestones();$(".milestone-earners-panel")?.scrollIntoView({behavior:"smooth",block:"start"});}
    if(action==="milestone-back"){state.selectedMilestoneId=null;renderMilestones();}
    if(action==="milestone-download")downloadMilestoneEarners();
    if(action==="calendar-month"){const d=new Date(`${state.calendarMonth||new Date().toISOString().slice(0,7)}-01T00:00:00`);d.setMonth(d.getMonth()+Number(target.dataset.step));state.calendarMonth=localMonthKey(d);renderCalendar();}
    if(action==="calendar-response")void toggleCalendarResponse(target);
    if(action==="upcoming-collapse"){state.upcomingCollapsed=!state.upcomingCollapsed;renderEvents();}
    if(action==="card"){const card=state.data.scorecards?.find(c=>String(c.card_id)===String(target.dataset.card));void openScorecardModal(card);}
    if(action==="db-row"){state.dbSelected=Number(target.dataset.row);renderDatabase();}
  });
  if(labDemoEnabled()){
    state.config={supabaseUrl:"",supabaseAnonKey:"",writeEnabled:false};
    state.session=null;state.isAdmin=true;state.isDataMage=false;state.currentRole="organizer";
    state.cardsLoaded=true;state.view=globalThis.QuiverLabDemo.initialView;
    const snapshot=globalThis.QuiverLabDemo.snapshot();setData(snapshot.meta,snapshot);return;
  }
  if (["localhost","127.0.0.1"].includes(location.hostname)) {
    try { await localStart(); return; } catch { /* fall through to hosted configuration */ }
  }
  try {
    await getConfig();
    if(labDemoEnabled())state.view=globalThis.QuiverLabDemo.initialView;
    state.session=await consumeSignupConfirmation()||await restoreSession();
    if (!state.session?.access_token)state.session=null;
    try { await loadRemoteData(); } catch (error) {
      if(state.session&&error.status===401){state.session=null;state.isAdmin=false;state.isDataMage=false;state.myArcher=null;sessionStorage.removeItem("quiverSession");try{await loadRemoteData();return}catch{}}
      showSetup(error.message||"Database tables are not available yet. Apply the Quiver migrations and import the snapshot.");
    }
  } catch (error) { showSetup(error.message); }
}
start();
