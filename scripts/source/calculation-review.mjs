import {createHash} from 'node:crypto';
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value==='object' ?
 Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])) : value;
export function reviewDigest(review) {
 const ordered={...review,summary_changes:[...(review.summary_changes??[])].sort((a,b)=>String(a.member_number).localeCompare(String(b.member_number)))};
 return createHash('sha256').update(JSON.stringify(canonical(ordered))).digest('hex');
}
export function privateReviewSummary(review) {
 const changes=review.summary_changes??[];
 return {run_id:review.run_id,source_version:review.source_version,rule_version:review.rule_version,
 as_of:review.as_of,member_count:review.member_count,event_count:review.event_count,changed_members:changes.length,
 attended_changes:changes.filter(x=>x.stored_attended!==x.calculated_attended).length,
 no_show_changes:changes.filter(x=>x.stored_no_shows!==x.calculated_no_shows).length,
 first_date_changes:changes.filter(x=>x.stored_first!==x.calculated_first).length,
 last_date_changes:changes.filter(x=>x.stored_last!==x.calculated_last).length,
 unsupported_families:review.unsupported_families,review_digest:reviewDigest(review)};
}
