import { deflateRawSync } from 'node:zlib';

export const SHEETS = [
  ['members','Members','member_number'], ['events','Events','event_key'],
  ['results','Results','result_id'], ['scorecards','Scorecards','card_id'],
  ['stages','Stages','stage_id'], ['ends','Ends','end_id'],
  ['native_history','Native History','evidence_id'],
  ['milestone_catalogue','Milestone Catalogue','milestone_id'],
  ['classification_catalogue','Classification Catalogue','mapping_id'],
  ['bow_catalogue','Bow Catalogue','mapping_id'],
  ['scoring_catalogue','Scoring Catalogue','config_id'],
  ['rounds_catalogue','Rounds Observed','round_key'],
  ['target_faces_catalogue','Target Faces Observed','face_key'],
  ['coverage','Coverage','year'],
  ['calculation_versions','Calculation Versions','version_id']
];
export const spreadsheetText = value => /^[\s]*[=+\-@\t\r]/u.test(value) ? `'${value}` : value;
export function cells(rows) {
  const keys=[...new Set(rows.flatMap(row=>Object.keys(row)))].sort();
  return {headers:keys,rows:rows.map(row=>keys.map(key=>row[key]??null))};
}
const display = value => value==null?'':typeof value==='object'?JSON.stringify(value):typeof value==='boolean'?String(value):String(value);
export function csv(rows){
  const {headers,rows:values}=cells(rows);
  const escape=value=>`"${(typeof value==='string'?spreadsheetText(value):display(value)).replaceAll('"','""')}"`;
  return '\ufeff'+[headers.map(escape).join(','),...values.map(row=>row.map(escape).join(','))].join('\r\n')+'\r\n';
}
const xml=value=>String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/gu,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
const column=index=>{let s='';for(let n=index+1;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s};
function worksheet(headers,rows){
  const line=(values,index)=>`<row r="${index}">${values.map((value,i)=>{
    if(value===null||value===undefined)return '';
    const ref=`${column(i)}${index}`;
    if(typeof value==='number'&&Number.isFinite(value))return `<c r="${ref}"><v>${value}</v></c>`;
    const safe=typeof value==='string'?spreadsheetText(value):display(value);
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(safe)}</t></is></c>`;
  }).join('')}</row>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${line(headers,1)}${rows.map((row,i)=>line(row,i+2)).join('')}</sheetData></worksheet>`;
}
const crcTable=Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0});
const crc32=data=>{let c=0xffffffff;for(const byte of data)c=crcTable[(c^byte)&255]^(c>>>8);return (c^0xffffffff)>>>0};
function zip(files){
  const locals=[],central=[];let offset=0;
  for(const [name,text] of files){
    const filename=Buffer.from(name),raw=Buffer.from(text),data=deflateRawSync(raw),crc=crc32(raw);
    const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(8,8);local.writeUInt32LE(crc,14);local.writeUInt32LE(data.length,18);local.writeUInt32LE(raw.length,22);local.writeUInt16LE(filename.length,26);
    locals.push(local,filename,data);
    const directory=Buffer.alloc(46);directory.writeUInt32LE(0x02014b50,0);directory.writeUInt16LE(20,4);directory.writeUInt16LE(20,6);directory.writeUInt16LE(8,10);directory.writeUInt32LE(crc,16);directory.writeUInt32LE(data.length,20);directory.writeUInt32LE(raw.length,24);directory.writeUInt16LE(filename.length,28);directory.writeUInt32LE(offset,42);
    central.push(directory,filename);offset+=local.length+filename.length+data.length;
  }
  const directorySize=central.reduce((n,b)=>n+b.length,0),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(directorySize,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...locals,...central,end]);
}
export function workbook(data,metadata,limit=1048575){
  const sheets=[['Readme',[
    {field:'Exported at (Australia/Sydney)',value:metadata.exported_at},
    {field:'Date from (inclusive)',value:metadata.from||'All time'},
    {field:'Date to (inclusive)',value:metadata.to||'All time'},
    {field:'Event key',value:metadata.event||'All events'},
    {field:'Snapshot status',value:'Live paginated reads; not an atomic database snapshot'},
    {field:'Results grain',value:'One stored result per row; score and source actual/adjusted totals are separate'},
    {field:'Stages grain',value:'One captured stage per row; source_total is not the event total'},
    {field:'Ends grain',value:'One original end per row; M, X and missing arrows remain distinct'},
    {field:'Calculation status',value:'PB, SWFA Rating and ranking not published in this export'},
    {field:'%GMB',value:'Raw source percentage points; 20.50 means 20.50%, not 2050%'}
  ]]];
  for(const [kind,name] of SHEETS){
    const rows=data[kind]||[];
    if(!rows.length){sheets.push([name,[{status:'No records for scope or source not available'}]]);continue}
    for(let start=0;start<rows.length;start+=limit)sheets.push([start?`${name} ${Math.floor(start/limit)+1}`:name,rows.slice(start,start+limit)]);
  }
  const files=[['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>'],
    ['_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map(([name],i)=>`<sheet name="${xml(name.slice(0,31))}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}</Relationships>`]];
  sheets.forEach(([,rows],i)=>{const {headers,rows:values}=cells(rows);files.push([`xl/worksheets/sheet${i+1}.xml`,worksheet(headers,values)])});
  return zip(files);
}
