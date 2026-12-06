// Pure preview functions. Not an official AA rating calculator or published metric.
const DAY=86400000;
function day(s){if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error("Expected ISO calendar date");const t=Date.parse(s+"T00:00:00Z");if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==s)throw Error("Invalid date");return t;}
const valid=n=>typeof n==="number"&&Number.isFinite(n);
export function rgbPreview(rows,asOf,{decayPerMonth=2}={}){
 const end=day(asOf);if(!valid(decayPerMonth)||decayPerMonth<0)throw Error("Invalid decay");
 const best=new Map();
 for(const r of rows){
  if(r.eligible!==true||!r.memberId||!r.categoryKey||!valid(r.rating)||r.rating<=0)continue;
  const age=(end-day(r.date))/DAY;if(age<0)continue;
  const value=r.rating-decayPerMonth*age/30.4;
  const key=JSON.stringify([r.categoryKey,r.memberId]);const old=best.get(key);
  if(!old||value>old.degradedRating||(value===old.degradedRating&&r.date>old.date))best.set(key,{memberId:r.memberId,categoryKey:r.categoryKey,date:r.date,sourceRating:r.rating,degradedRating:value});
 }
 const categories=new Map();for(const r of best.values()){const list=categories.get(r.categoryKey)||[];list.push(r);categories.set(r.categoryKey,list);}
 return [...categories.values()].flatMap(list=>{list.sort((a,b)=>b.degradedRating-a.degradedRating||String(a.memberId).localeCompare(String(b.memberId)));return list.map((r,i)=>({...r,previewPlace:i&&r.degradedRating===list[i-1].degradedRating?list.findIndex(x=>x.degradedRating===r.degradedRating)+1:i+1}));});
}
export function promotionPreview(division,rating){
 if(!valid(rating))return {recommendedDivision:null,status:"missing-rating"};
 if(division===3&&rating>40)return {recommendedDivision:2,status:"review-promotion"};
 if(division===2&&rating>=65)return {recommendedDivision:1,status:"review-promotion"};
 return {recommendedDivision:null,status:[1,2,3].includes(division)?"no-promotion":"unknown-division"};
}
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
const median=a=>{const b=[...a].sort((x,y)=>x-y),m=Math.floor(b.length/2);return b.length%2?b[m]:(b[m-1]+b[m])/2;};
// Caller supplies complete, reconciled event-level records in one comparable cohort.
// Zero score registrations never count as attendance.
export function performancePreview(events,{from,to,minSamples=5}){
 const start=day(from),end=day(to);if(start>end)throw Error("Invalid period");
 const attended=new Map();for(const e of events){if(e.eventId&&valid(e.score)&&e.score>0&&day(e.date)<=end){if(attended.has(e.eventId))throw Error("Expected one reconciled row per event");attended.set(e.eventId,e);}}
 const all=[...attended.values()].sort((a,b)=>day(a.date)-day(b.date)), first=all[0]?.date??null;
 const rows=all.filter(e=>day(e.date)>=start);const dates=rows.map(e=>day(e.date));
 const rated=rows.filter(e=>valid(e.rating)&&e.rating>0);const values=rated.map(e=>e.rating);
 const avg=values.length?mean(values):null;
 const sd=values.length>=minSamples?Math.sqrt(mean(values.map(x=>(x-avg)**2))):null;
 const med=values.length>=minSamples?median(values):null;
 const mad=med===null?null:median(values.map(x=>Math.abs(x-med)));
 const outliers=mad>0?rated.filter(e=>Math.abs(.67448975*(e.rating-med)/mad)>3.5).map(e=>e.eventId):[];
 const activeDays=first?Math.max(1,(end-Math.max(start,day(first)))/DAY+1):null;
 const split=Math.floor(values.length/2);
 return {firstShoot:first,attendedEvents:rows.length,eventsPer30Days:activeDays?rows.length*30.4/activeDays:null,meanGapDays:dates.length>1?(dates.at(-1)-dates[0])/DAY/(dates.length-1):null,averageRating:avg,ratingSD:sd,improvementRatingPoints:values.length>=Math.max(6,minSamples)?mean(values.slice(split))-mean(values.slice(0,split)):null,outlierEventIds:outliers,outlierStatus:med===null?"insufficient-sample":mad===0?"zero-MAD-review":"preview",ratedCount:values.length};
}
