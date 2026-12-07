// Published award/record evidence is independent from event Classification labels.
import {parseHtml,dataRows,headerRow,rowTexts} from './html.mjs';
export const AWARDS_PARSER_VERSION='quiver-awards-1';
const categories={gvAwards:'target_award',gvAllGolds:'all_gold',gvPerfects:'perfect',gvClassifications:'classification_history',gvRecords:'record',gvFieldPins:'field_pin'};

export function parseEventClaims(html){
 const page=parseHtml(html);
 const sections=['Performance Awards','Classification Awards'];
 return page.tables.flatMap(table=>{
  const heading=headerRow(table)?.cells[0]?.text;
  if(!sections.includes(heading))return [];
  return dataRows(table).flatMap(row=>{
   const [archer,label,claimStatus]=rowTexts(row);
   if(!archer||!label||row.cells.length!==3)return [];
   const award=label.match(/^(.*?)\s+(\d+(?:\.\d+)?)\s*m\s*x\s*(\d+)$/i);
   return [{archer,label:award?.[1]||label,distance:award?Number(award[2]):null,count:award?Number(award[3]):1,claimStatus,category:heading}];
  });
 });
}
function date(raw){const m=String(raw||'').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(!m)return null;const value=`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value?value:null;}
export function parseAwardsPage(html,{sourceUrl='https://archersdiary.com/Awards.aspx'}={}){
 const page=parseHtml(html),rows=[],review=[];
 for(const table of page.tables){const suffix=Object.keys(categories).find(k=>table.id.endsWith('_'+k));if(!suffix)continue;
  const headers=rowTexts(headerRow(table)||table.rows[0]);
  const expected=suffix==='gvRecords'?['Date','Class','Division','Level','Record','Score']:suffix==='gvClassifications'?['Award','Issued']:['Award','Event','Round','Score','Issued'];
  if(JSON.stringify(headers)!==JSON.stringify(expected)){review.push({table:table.id,reason:'Unrecognised award columns',headers});continue;}
  for(const row of dataRows(table)){if(row.cells.length!==headers.length){review.push({table:table.id,reason:'Award row width differs'});continue;}
   const cells=rowTexts(row),values=Object.fromEntries(headers.map((h,i)=>[h,cells[i]]));const issuedCell=row.cells[headers.indexOf('Issued')],checkbox=issuedCell?.inputs?.find(x=>x.type==='checkbox');
   rows.push({category:categories[suffix],source_table:table.id,source_cells:values,label:values.Award||values.Record||null,event_title:values.Event||null,round_name:values.Round||values.Record||null,score:values.Score!==undefined&&/^\d+(?:\.\d+)?$/.test(values.Score)?Number(values.Score):null,issued_text:values.Issued||null,issued_date:date(values.Issued),issued_year:/^\d{4}$/.test(values.Issued||'')?Number(values.Issued):null,issued_confirmed:checkbox?Object.hasOwn(checkbox,'checked'):date(values.Issued)?true:null,record_date:date(values.Date),source_links:row.cells.flatMap(c=>c.links.map(l=>new URL(l.href,sourceUrl).href))});
  }
 }
 return {parser_version:AWARDS_PARSER_VERSION,rows,review};
}
