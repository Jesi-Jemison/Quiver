import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const srv=spawn('node',['dev-server.mjs'],{env:{...process.env,PORT:'4201'},stdio:'ignore'});
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.QUIVER_CHROMIUM_EXECUTABLE?{executablePath:process.env.QUIVER_CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 const page=await browser.newPage();const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(/\/app\.js(?:\?.*)?$/,route=>route.fulfill({contentType:'text/javascript',body:readFileSync('app.js','utf8').replace(/\nstart\(\);\s*$/,'')+'\nglobalThis.__tenureTest={state,renderOverview,dashboardHistogramKey,dashboardFilters};'}));
 for(const width of [320,390,430,1280]){
  await page.setViewportSize({width,height:850});
  await page.goto('http://127.0.0.1:4201');
  await page.waitForFunction(()=>Boolean(globalThis.__tenureTest));
  await page.evaluate(()=>{
   const {state,renderOverview,dashboardHistogramKey,dashboardFilters}=globalThis.__tenureTest;
   state.data={localMode:true,meta:{snapshot_through:'2026-12-13'},members:[{member_number:'fixture-a',name:'Fixture A'}],
   events:[{event_key:'fixture',event_name:'Synthetic shoot',event_date:'2026-11-22'}],
   results:[{result_id:'a1',member_number:'fixture-a',event_key:'old',event_date:'2020-01-01',score:500,division:'Barebow Compound',class_name:'Open',gender:'Female'},
   {result_id:'a2',member_number:'fixture-a',event_key:'fixture',event_date:'2026-11-22',score:510,division:'Barebow Compound',class_name:'Open',gender:'Female'}],
   scorecards:[],ends:[],milestones:[],milestone_catalogue:[]};
   state.view='overview';state.dashboardHistogram={key:dashboardHistogramKey(dashboardFilters()),bins:[],misses:0,xs:0};renderOverview();
  });
  await page.getByText('Average observed tenure by year',{exact:true}).waitFor();
  assert.ok(await page.locator('.tenure-point-value').first().isVisible());
  assert.match(await page.locator('.bow-bar-figures').innerText(),/1 · 100\.0%/);
  assert.ok(await page.getByText('Members attended',{exact:true}).isVisible());
  assert.equal(await page.getByText('Exact values and member counts',{exact:true}).count(),0);
  const sizing=await page.evaluate(()=>({width:innerWidth,documentWidth:document.documentElement.scrollWidth}));
  assert.ok(sizing.documentWidth<=width+1,JSON.stringify(sizing));
  console.log(JSON.stringify({viewport:width,chart:true,pointLabels:true,pageOverflow:false}));
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();srv.kill();}
