// Native OOXML export: no additional npm dependencies.
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function esc(v) {
  return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, c => `_x${c.charCodeAt(0).toString(16).padStart(4,'0')}_`).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function col(n) { let s=''; for(;n>0;n=Math.floor((n-1)/26)) s=String.fromCharCode(65+(n-1)%26)+s; return s; }
function str(v) { return v instanceof Date ? v.toISOString() : typeof v==='object' && v!==null ? JSON.stringify(v) : v; }
function chunks(v) { const s=String(str(v)??''); const out=[]; for(let i=0;i<s.length;) {let end=Math.min(i+30000,s.length); if(end<s.length && /[\uD800-\uDBFF]/.test(s[end-1])) end--; out.push(s.slice(i,end)); i=end;} return out.length?out:['']; }
function cell(r,c,v,style=0) {
  const a=`r="${col(c)}${r}" s="${style}"`;
  if(v===null||v===undefined||v==='') return `<c ${a}/>`;
  if(typeof v==='object' && 'formula' in v) return `<c ${a}><f>${esc(v.formula)}</f><v>${v.value}</v></c>`;
  if(typeof v==='boolean') return `<c ${a} t="b"><v>${v?1:0}</v></c>`;
  if(typeof v==='number' && Number.isFinite(v)) return `<c ${a}><v>${v}</v></c>`;
  const text=String(str(v)); if(text.length>32767) throw new Error('Tekst przekracza limit komórki Excel; użyj eksportu JSON.');
  // Inline strings ensure participant input is never interpreted as an Excel formula.
  return `<c ${a} t="inlineStr"><is><t xml:space="preserve">${esc(text.replace(/_x[0-9a-fA-F]{4}_/g,s=>'_x005F_'+s.slice(1)))}</t></is></c>`;
}
function row(r,values,styles,height) { return `<row r="${r}" ht="${height}" customHeight="1">${values.map((v,i)=>cell(r,i+1,v,Array.isArray(styles)?styles[i]??0:styles)).join('')}</row>`; }
function sheet(rows,widths,{filter=false,freeze=false,merges=[],bars=[]}={}) {
  if(rows.length>1048576||widths.length>16384) throw new Error('Przekroczono limit rozmiaru arkusza Excel; użyj eksportu JSON.');
  return decl+`<worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0" showGridLines="0">${freeze?'<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>':''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData>${filter?`<autoFilter ref="A1:${col(widths.length)}${rows.length}"/>`:''}${merges.length?`<mergeCells count="${merges.length}">${merges.map(m=>`<mergeCell ref="${m}"/>`).join('')}</mergeCells>`:''}${bars.map((r,i)=>`<conditionalFormatting sqref="${r}"><cfRule type="dataBar" priority="${i+1}"><dataBar><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FF318B83"/></dataBar></cfRule></conditionalFormatting>`).join('')}</worksheet>`;
}
const colors=['FFFFFF','17324D','EAF1F7','E6F3F0','F2EAF8','D7E9E6','FCE9E8','F4F7FA','254D70'];
const styles=decl+`<styleSheet xmlns="${NS}"><fonts count="4"><font><sz val="11"/><name val="Calibri"/><color rgb="FF24354A"/></font><font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font><font><b/><sz val="23"/><name val="Calibri"/><color rgb="FF17324D"/></font><font><b/><sz val="18"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font></fonts><fills count="${colors.length+2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${colors.map(c=>`<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="11">${[[0,2],[1,3],[0,9],[0,4],[0,5],[0,6],[0,7],[0,8],[2,4],[3,3],[1,10]].map(([font,fill])=>`<xf numFmtId="0" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
const participantKeys='id condition status age gender educationYears userMessageCount outcomeLinkClicked outcomeLinkClickedAt debriefLinkClicked debriefLinkClickedAt comfort naturalness chatbotFrequency aias1 aias2 aias3 aias4 qualityFlags consentVersion consentedAt demographicsCompletedAt chatStartedAt chatCompletedAt posttestCompletedAt completedAt createdAt linkClicked linkClickedAt outcomeClosedAt outcomeIntention outcomeIntentionAt outcomeMeasurement manualAssignment'.split(' ');
const sourceKeys='id consentVersion consentedAt condition status age gender educationYears demographicsCompletedAt chatStartedAt chatCompletedAt userMessageCount linkClicked linkClickedAt outcomeLinkClicked outcomeLinkClickedAt debriefLinkClicked debriefLinkClickedAt comfort naturalness chatbotFrequency aias1 aias2 aias3 aias4 qualityFlags posttestCompletedAt completedAt createdAt outcomeClosedAt outcomeIntention outcomeIntentionAt outcomeMeasurement manualAssignment'.split(' ');
function table(headers,data,widths,styleFn=()=>null) {
  const rows=[row(1,headers,1,44)];
  data.forEach((v,i)=>{const s=styleFn(v,i)||v.map(()=>i%2?2:0); const lines=Math.max(1,...v.map((x,j)=>String(str(x)??'').split('\n').reduce((n,l)=>n+Math.max(1,Math.ceil(l.length/Math.max(8,widths[j]-4))),0)));rows.push(row(i+2,v,s,Math.min(409,Math.max(22,lines*15+6))));});
  return sheet(rows,widths,{freeze:true,filter:true});
}
function formula(formula,value){return {formula,value};}
export function buildStudyWorkbook(sessions) {
  const completed=sessions.filter(s=>s.status==='complete');
  const conversations=[],events=[];
  sessions.forEach((s,i)=>{
    (s.conversation??[]).forEach((m,j)=>chunks(m.content).forEach((part,k)=>conversations.push([i+1,s.id,s.condition,j+1,m.exchangeNo,m.role,m.model,part,m.createdAt,m.latencyMs,k+1])));
    (s.events??[]).forEach(e=>chunks(e.metadata??{}).forEach((part,k)=>events.push([i+1,s.id,s.condition,e.type,e.createdAt,part,k+1])));
  });
  const participants=sessions.map(s=>participantKeys.map(k=>str(s[k])));
  const rawChunks=sessions.map(s=>[chunks(s.conversation??[]),chunks(s.events??[])]);
  const maxC=Math.max(1,...rawChunks.map(x=>x[0].length)),maxE=Math.max(1,...rawChunks.map(x=>x[1].length));
  const rawHeaders=[...sourceKeys,...Array.from({length:maxC},(_,i)=>i?'conversation_'+(i+1):'conversation'),...Array.from({length:maxE},(_,i)=>i?'events_'+(i+1):'events')];
  const raw=sessions.map((s,i)=>[...sourceKeys.map(k=>str(s[k])),...Array.from({length:maxC},(_,j)=>rawChunks[i][0][j]??''),...Array.from({length:maxE},(_,j)=>rawChunks[i][1][j]??'')]);
  const width=k=>k==='id'?39:k.endsWith('At')?30:k==='qualityFlags'?44:k==='chatbotFrequency'?25:k.startsWith('outcome')||k.startsWith('debrief')?25:Math.max(13,Math.min(24,k.length+3));
  const last=Math.max(2,sessions.length+1), lastMsg=Math.max(2,conversations.length+1);
  const p=(c)=>`Uczestnicy!${c}2:${c}${last}`;
  const f=(s,v)=>formula(s,v);
  const pc=k=>p(col(participantKeys.indexOf(k)+1));
  const current=completed.filter(s=>s.outcomeMeasurement==='intention_v1' && typeof s.outcomeIntention==='boolean');
  const eligible=`${pc('outcomeMeasurement')},"intention_v1",${pc('outcomeIntentionAt')},"<>"`;
  const sumRows=[];const add=(r,v,s,h=24)=>sumRows.push(row(r,v,s,h));
  add(1,['BADANIE • WYNIKI I ROZMOWY','','','','','','',''],9,36);
  add(3,[`Eksport z bazy • ${new Date().toISOString()} • czasy w UTC`],2,28);
  add(5,['Wszystkie sesje','','Ukończone','','Wiadomości','','Niedokończone'],10,30);
  add(6,[f(`COUNTA(${p('A')})`,sessions.length),'',f(`COUNTIF(${p('C')},"complete")`,completed.length),'',f(`COUNTIF(Rozmowy!K2:K${lastMsg},1)`,sessions.reduce((n,s)=>n+(s.conversation??[]).length,0)),'',f('A6-C6',sessions.length-completed.length)],8,46);
  add(9,['DEKLARACJA I KLIKNIĘCIE • ukończone ankiety nowej wersji'],9,32);
  add(11,['Scenariusz','Chęć otwarcia','Klik na końcu','Liczba'],1,30);
  const patterns=[['Chce i kliknął',true,true],['Chce, brak kliku',true,false],['Nie chce, kliknął',false,true],['Nie chce, brak kliku',false,false]];
  patterns.forEach(([label,a,b],i)=>{const r=12+i;add(r,[label,a,b,f(`COUNTIFS(${p('C')},"complete",${eligible},${pc('outcomeIntention')},B${r},${p('J')},C${r})`,current.filter(s=>s.outcomeIntention===a&&s.debriefLinkClicked===b).length)],i%2?2:0,26);});
  add(17,['Warunek','Nowe sesje','Ukończone z wyborem','Deklaracje TAK','Kliknięcia na końcu'],1,34);
  ['emotional','factual'].forEach((c,i)=>{const r=18+i;const set=current.filter(s=>s.condition===c);add(r,[c,f(`COUNTIFS(${p('B')},A${r},${pc('outcomeMeasurement')},"intention_v1")`,sessions.filter(s=>s.condition===c&&s.outcomeMeasurement==='intention_v1').length),f(`COUNTIFS(${p('B')},A${r},${p('C')},"complete",${eligible})`,set.length),f(`COUNTIFS(${p('B')},A${r},${p('C')},"complete",${eligible},${pc('outcomeIntention')},TRUE)`,set.filter(s=>s.outcomeIntention===true).length),f(`COUNTIFS(${p('B')},A${r},${p('C')},"complete",${eligible},${p('J')},TRUE)`,set.filter(s=>s.debriefLinkClicked===true).length)],i?3:4,28);});
  add(21,['Główna zmienna: outcomeIntention – deklaracja chęci otwarcia. debriefLinkClicked – zarejestrowane kliknięcie na końcu.'],5,34);
  add(22,['Podsumowanie wyborów dotyczy intention_v1. Wcześniejsze sesje (legacy_click) pozostają w danych; nie łącz ich z nowym pomiarem.'],2,38);
  add(23,['Dane źródłowe: długie pola JSON są dzielone na kolejne kolumny; pełny eksport JSON nadal dostępny. Brak kliku oznacza brak zarejestrowanego zdarzenia.'],2,42);
  const sheets=[
    ['Podsumowanie',sheet(sumRows,[27,22,22,25,25,14,24,14],{merges:['A1:H1','A3:H3','A5:B5','C5:D5','E5:F5','G5:H5','A6:B6','C6:D6','E6:F6','G6:H6','A9:H9','A21:H21','A22:H22','A23:H23'],bars:['D12:D15','B18:B19','D18:D19','E18:E19']})],
    ['Uczestnicy',table(participantKeys,participants,participantKeys.map(width),(v,i)=>v.map((x,j)=>[7,9,participantKeys.indexOf('outcomeIntention')].includes(j)?(x===true?5:x===false?7:2):j===1?(x==='emotional'?4:3):j===2&&x==='complete'?5:i%2?2:0))],
    ['Rozmowy',table(['Sesja','ID','Warunek','Nr wiadomości','Nr wymiany','Rola','Model','Treść','Czas (UTC)','Opóźnienie (ms)','Część tekstu'],conversations,[9,39,16,15,14,15,28,83,31,16,14],v=>v.map(()=>v[5]==='assistant'?3:4))],
    ['Zdarzenia',table(['Sesja','ID','Warunek','Zdarzenie','Czas (UTC)','Metadane','Część tekstu'],events,[9,39,16,32,31,65,14],(v,i)=>v.map(()=>(v[3]?.includes('link_clicked')||v[3]==='outcome_intention_selected')?5:i%2?2:0))],
    ['Dane źródłowe',table(rawHeaders,raw,rawHeaders.map(k=>/^(conversation|events)/.test(k)?65:width(k)))],
  ];
  const files={
    '[Content_Types].xml':decl+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels':decl+`<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':decl+`<workbook xmlns="${NS}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${sheets.map(([name],i)=>`<sheet name="${esc(name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels':decl+`<Relationships xmlns="${PKG}">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${REL}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml':styles,
    ...Object.fromEntries(sheets.map(([,xml],i)=>[`xl/worksheets/sheet${i+1}.xml`,xml]))
  };
  return zip(files);
}
const crcTable=Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(buf){let c=0xffffffff;for(const b of buf)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function zip(files){
  const local=[],central=[];let offset=0,dirSize=0;
  for(const [name,value] of Object.entries(files)){
    const n=Buffer.from(name),b=Buffer.from(value),crc=crc32(b);const h=Buffer.alloc(30),d=Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);h.writeUInt16LE(33,12);h.writeUInt32LE(crc,14);h.writeUInt32LE(b.length,18);h.writeUInt32LE(b.length,22);h.writeUInt16LE(n.length,26);
    d.writeUInt32LE(0x02014b50,0);d.writeUInt16LE(20,4);d.writeUInt16LE(20,6);d.writeUInt16LE(0x800,8);d.writeUInt16LE(33,14);d.writeUInt32LE(crc,16);d.writeUInt32LE(b.length,20);d.writeUInt32LE(b.length,24);d.writeUInt16LE(n.length,28);d.writeUInt32LE(offset,42);
    local.push(h,n,b);central.push(d,n);offset+=h.length+n.length+b.length;dirSize+=d.length+n.length;
  }
  const end=Buffer.alloc(22),count=Object.keys(files).length;end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(count,8);end.writeUInt16LE(count,10);end.writeUInt32LE(dirSize,12);end.writeUInt32LE(offset,16);return Buffer.concat([...local,...central,end]);
}
