/* Separate club scoring previews. Original scores and official awards stay unchanged. */
(function(root){
 'use strict';
 const GROUPS={class_name:'Age class',bow_type:'Bow type',club_division:'Club division',distance_m:'Distance (m)',face:'Target face'};
 const L=()=>root.QuiverLab;
 function validate(plan){
  if(plan?.output_field&&plan.output_field!=='swfa_rating')throw Error('Weightings calculate the separate swfa_rating field.');
  if(!plan||!L().day(plan.from)||!L().day(plan.to)||plan.from>plan.to)throw Error('Choose a valid start and end date.');
  if(!['score','rating','average_arrow'].includes(plan.metric))throw Error('Choose what to weight.');
  if(!['largest','multiply'].includes(plan.combine))throw Error('Choose how matching weights combine.');
  if(!Array.isArray(plan.rules)||!plan.rules.length)throw Error('Add at least one group weighting.');
  const seen=new Set();
  plan.rules.forEach((r,i)=>{
   if(!Object.hasOwn(GROUPS,r.field)||r.value===undefined||String(r.value).trim()==='')throw Error('Choose a group for weighting '+(i+1)+'.');
   if(r.factor===''||r.factor===null||!Number.isFinite(Number(r.factor))||Number(r.factor)<=0)throw Error('Enter a multiplier above zero for weighting '+(i+1)+'.');
   const key=JSON.stringify([r.field,String(r.value)]);if(seen.has(key))throw Error('The same group appears twice. Keep one weighting per group.');seen.add(key);
  });
  return plan;
 }
 function preview(rows,plan){
  validate(plan);
  const period=L().filter(rows,{from:plan.from,to:plan.to},plan.to),output=[];let excluded=0;
  for(const original of period){
   const row=L().normalize(original),base=L().measure(row,plan.metric);
   if(base===null||row.partial||row.flagged_invalid){excluded++;continue;}
   const matched=plan.rules.filter(r=>row[r.field]!==null&&row[r.field]!==undefined&&String(row[r.field])===String(r.value));
   const factor=matched.length?(plan.combine==='largest'?Math.max(...matched.map(r=>Number(r.factor))):matched.reduce((n,r)=>n*Number(r.factor),1)):1;
   const swfa_rating=base*factor;
   if(!Number.isFinite(swfa_rating)||!Number.isFinite(factor))throw Error('The combined multiplier is too large. Reduce the weightings.');
   output.push({...row,base,factor,swfa_rating,swfa_rating_base_metric:plan.metric,swfa_rating_status:'preview',difference:swfa_rating-base,matched:matched.map(r=>({...r,factor:Number(r.factor)})),explanation:matched.length?matched.map(r=>GROUPS[r.field]+': '+r.value+' x '+Number(r.factor)).join(plan.combine==='multiply'?' - ':'; '):'No matching weighting; SWFA Rating equals the source value'});
  }
  return {rows:output,excluded,affected:output.filter(r=>r.factor!==1).length,members:new Set(output.filter(r=>r.factor!==1).map(r=>r.member_number)).size,output_field:'swfa_rating',version:'quiver-swfa-rating-preview-1'};
 }
 root.QuiverWeightings={GROUPS,validate,preview};
})(globalThis);
