"use strict";
const stations = window.STATIONS;
const PREF = {osaka:"大阪府",tokyo:"東京都"};
const SOURCES = {osaka:"https://chintai-lab.jp/osaka/column/eki-yachin-souba/",tokyo:"https://chintai-lab.jp/tokyo/column/eki-yachin-souba/"};
const allStations = Object.values(stations).flat();
const byId = new Map(allStations.map(s=>[s.id,s]));
const counts = Object.fromEntries(Object.entries(stations).map(([p,a])=>[p,{total:a.length,priced:a.filter(s=>s.rent!==null).length}]));
const $ = id => document.getElementById(id);
const esc = value => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uniq = values => [...new Set(values)];
const stationLabel = s => s.name.endsWith("駅")?s.name:s.name+"駅";
const num = v=>Number(v).toLocaleString("ja-JP");
const amount = v => (v/10000).toFixed(1);
const yen = v => num(v)+"円";
const diffText = n => n===0?"同額":(n>0?"+":"−")+yen(Math.abs(n));
const other = p=>p==="osaka"?"tokyo":"osaka";
const chooseDefault = p => stations[p].find(s=>s.name===(p==="osaka"?"天王寺":"練馬")&&s.rent!==null) || stations[p].find(s=>s.rent!==null);
const normalize = s=>String(s??"").normalize("NFKC").toLowerCase().replace(/[ァ-ン]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60)).replace(/ヶ/g,"ケ").replace(/\s+/g,"");
let pref="osaka", selected=chooseDefault(pref), mode="city", group="", search="", sort="desc", includeMissing=false;
let lastBase={osaka:selected,tokyo:chooseDefault("tokyo")};
let nearestId=null, activeDetail=null, previousFocus=null;

function option(value,label){const o=document.createElement("option");o.value=value;o.textContent=label;return o}
function cityGroups(p){return uniq(stations[p].flatMap(s=>s.city)).sort((a,b)=>a.localeCompare(b,"ja"))}
function lineGroups(p){return uniq(stations[p].flatMap(s=>s.lines)).sort((a,b)=>a.localeCompare(b,"ja"))}
function renderGroup(){
 const sel=$("groupSelect"); sel.replaceChildren();
 $("groupLabel").textContent=mode==="city"?"市区町村":"路線";
 sel.append(option("",mode==="city"?"すべての市区町村":"すべての路線"));
 if(mode==="city"){
   const cities=cityGroups(pref);
   for(const parent of ["大阪市","堺市"]){
     const wards=cities.filter(c=>c.startsWith(parent)&&c!==parent);
     if(wards.length){
       sel.append(option("parent:"+parent,parent+"（すべての区）"));
       const opt=document.createElement("optgroup");opt.label=parent;
       for(const ward of wards)opt.append(option(ward,ward));
       sel.append(opt);
     }
   }
   for(const city of cities.filter(c=>!["大阪市","堺市"].some(parent=>c.startsWith(parent))))sel.append(option(city,city));
 }else{
   for(const line of lineGroups(pref))sel.append(option(line,line));
 }
 if(!Array.from(sel.options).some(o=>o.value===group))group="";
 sel.value=group;
}
function filteredStations(){
 const needle=normalize(search);
 return stations[pref].filter(s=>{
   if(group){
     if(mode==="city" && !(group.startsWith("parent:")?s.city.some(c=>c.startsWith(group.slice(7))):s.city.includes(group)))return false;
     if(mode==="line"&&!s.lines.includes(group))return false;
   }
   return !needle || [s.name,s.baseName,s.reading,stationLabel(s)].some(v=>normalize(v).includes(needle));
 });
}
function renderSelector(){
 const sel=$("stationSelect"), filtered=filteredStations();
 sel.replaceChildren();
 $("stationCount").textContent=filtered.length+"件";
 const hasSelected=filtered.some(s=>s.id===selected.id);
 if(!hasSelected){const o=option("",filtered.length?"駅を選択してください":"該当する駅がありません");o.disabled=true;sel.append(o)}
 for(const s of filtered){
   const city=s.city.join("・");
   const label=stationLabel(s)+"（"+city+"）"+(s.rent===null?" ・相場未公表":" ・"+amount(s.rent)+"万円");
   sel.append(option(s.id,label));
 }
 sel.disabled=!filtered.length;sel.value=hasSelected?selected.id:"";
}
function renderControls(){
 for(const b of $("prefSegment").querySelectorAll("button"))b.setAttribute("aria-pressed",b.dataset.pref===pref);
 for(const b of $("modeSegment").querySelectorAll("button"))b.setAttribute("aria-pressed",b.dataset.mode===mode);
 $("stationSearch").value=search;
 renderGroup();renderSelector();
}
function renderBase(){
 const s=selected;
 const price=s.rent===null?'<strong>相場未公表</strong>':'<strong>'+amount(s.rent)+'<span>万円</span></strong>';
 $("baseCard").innerHTML='<div class="base-top"><span class="base-tag">選択中の駅</span><button type="button" class="base-more" data-id="'+esc(s.id)+'">詳細を見る</button></div>'+
   '<div class="base-name">'+esc(stationLabel(s))+'</div><div class="base-city">'+esc(PREF[s.pref]+" "+s.city.join("・"))+'</div>'+
   '<div class="base-lines">'+esc(s.lines.join(" / "))+'</div><div class="base-amount '+(s.rent===null?"missing":"")+'"><small>一人暮らし向け<br>平均家賃 / 月</small>'+price+'</div>';
}
function createRow(s,minDiff){
 const row=document.createElement("button");
 row.type="button";row.className="result-row";row.dataset.id=s.id;
 let diff=s.rent!==null&&selected.rent!==null?s.rent-selected.rent:null;
 const close=diff!==null&&Math.abs(diff)===minDiff;
 if(close)row.classList.add("nearest");
 const title=stationLabel(s);
 row.setAttribute("aria-label",title+"、"+s.city.join("・")+"、"+(s.rent===null?"相場未公表":amount(s.rent)+"万円")+(diff===null?"":"、差 "+diffText(diff))+"、詳細を表示");
 const price=s.rent===null?'<div class="row-price no-rent">相場未公表</div>':'<div class="row-price">'+amount(s.rent)+'<span>万円</span></div>';
 const badge=close?'<span class="nearest-badge">'+(diff===0?"同額":"最も近い")+'</span>':"";
 const pill=diff===null?'<span class="diff-pill">—</span>':'<span class="diff-pill '+(close?"close":diff<0?"cheaper":"more")+'">'+esc(diffText(diff))+'</span>';
 row.innerHTML='<div><div class="station-title"><strong>'+esc(title)+'</strong>'+badge+'</div><div class="station-city">'+esc(s.city.join("・"))+'</div><div class="station-lines">'+s.lines.map(esc).join('<span class="line-divider">/</span>')+'</div></div>'+
   price+'<div class="row-diff">'+pill+'<span class="chevron" aria-hidden="true">›</span></div>';
 return row;
}
function jumpNearest(animate){
 if(!nearestId)return;
 const list=$("resultList");
 const target=list.querySelector('[data-id="'+nearestId+'"]');
 if(!target)return;
 const offset=target.offsetTop-(list.clientHeight-target.offsetHeight)/2;
 list.scrollTo({top:Math.max(0,offset),behavior:animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches?"smooth":"instant"});
}
function renderResults(jump=true){
 const dest=other(pref), data=stations[dest], priced=data.filter(s=>s.rent!==null), missing=data.filter(s=>s.rent===null);
 $("resultsTitle").textContent=PREF[dest]+"の駅";
 $("resultCount").textContent=num(priced.length);
 const hasBase=selected.rent!==null;
 if(!hasBase&&sort==="near"){sort="desc";$("sortSelect").value=sort;}
 const minDiff=hasBase&&priced.length?Math.min(...priced.map(s=>Math.abs(s.rent-selected.rent))):null;
 const nearest=hasBase?priced.filter(s=>Math.abs(s.rent-selected.rent)===minDiff):[];
 const cmp=sort==="near"&&hasBase?(a,b)=>Math.abs(a.rent-selected.rent)-Math.abs(b.rent-selected.rent)||a.rent-b.rent||a.reading.localeCompare(b.reading,"ja"):sort==="desc"?(a,b)=>b.rent-a.rent||a.reading.localeCompare(b.reading,"ja"):(a,b)=>a.rent-b.rent||a.reading.localeCompare(b.reading,"ja");
 const ordered=priced.slice().sort(cmp);
 nearestId=ordered.find(s=>nearest.some(n=>n.id===s.id))?.id??null;
 $("jumpBtn").disabled=!hasBase;
 $("sortSelect").querySelector('[value="near"]').disabled=!hasBase;
 const msg=$("comparisonMessage");
 if(!hasBase)msg.innerHTML='<strong>'+esc(stationLabel(selected))+'の相場は未公表です。</strong> 比較先の駅を家賃順で表示します。相場がある駅を選ぶと差を比較できます。';
 else msg.innerHTML='<strong>'+esc(stationLabel(selected))+'の家賃は '+amount(selected.rent)+'万円。</strong> '+(minDiff===0?'同額の駅が '+nearest.length+' 件あります。':"最も近い駅との差は "+yen(minDiff)+" です。");
 const list=$("resultList"), old=list.scrollTop, fragment=document.createDocumentFragment();
 for(const s of ordered)fragment.append(createRow(s,minDiff));
 if(includeMissing)for(const s of missing)fragment.append(createRow(s,minDiff));
 list.replaceChildren(fragment);
 $("listStatus").textContent=num(priced.length+(includeMissing?missing.length:0))+" / "+num(data.length)+"件表示";
 if(jump&&hasBase)requestAnimationFrame(()=>jumpNearest(false));
 else if(jump)list.scrollTop=0;
 else list.scrollTop=Math.min(old,list.scrollHeight-list.clientHeight);
}
function setBase(s,reset=false){
 if(!s)return;
 selected=s;pref=s.pref;lastBase[pref]=s;
 if(reset){group="";search="";renderControls()}
 else renderSelector();
 renderBase();renderResults(true);
}
function mapURL(loc){
 const deltaLat=.008,deltaLon=.012;
 return "https://www.openstreetmap.org/export/embed.html?bbox="+[loc.lon-deltaLon,loc.lat-deltaLat,loc.lon+deltaLon,loc.lat+deltaLat].map(v=>v.toFixed(5)).join("%2C")+"&layer=mapnik&marker="+loc.lat+"%2C"+loc.lon;
}
function mapLink(loc){return "https://www.openstreetmap.org/?mlat="+loc.lat+"&mlon="+loc.lon+"#map=16/"+loc.lat+"/"+loc.lon}
function showDetail(s){
 if(!s)return;
 activeDetail=s;previousFocus=document.activeElement;
 const source=s.pref==="osaka"?"大阪賃貸ラボ":"東京賃貸ラボ";
 const locations=s.locations.filter(l=>Number.isFinite(l.lat)&&Number.isFinite(l.lon)).filter((l,i,arr)=>arr.findIndex(x=>x.lat===l.lat&&x.lon===l.lon)===i);
 const loc=locations[0];
 const rent=s.rent===null?'<strong class="unpublished">相場未公表</strong>':'<strong>'+amount(s.rent)+'<small>万円</small></strong>';
 const options=locations.map((l,i)=>'<option value="'+i+'">'+esc(l.co+" "+l.line+"（"+l.city+"）")+'</option>').join("");
 const map=loc?'<div class="detail-map-title"><h3>駅の位置</h3><a id="mapExternal" href="'+esc(mapLink(loc))+'" target="_blank" rel="noopener noreferrer">地図を別タブで開く</a></div>'+
 (locations.length>1?'<select id="mapLocation" class="location-select" aria-label="地図で表示する駅・路線">'+options+'</select>':'')+
 '<div class="map-box"><iframe id="stationMap" title="'+esc(stationLabel(s))+'の位置地図" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" src="'+esc(mapURL(loc))+'"></iframe><p class="map-fallback">© OpenStreetMap contributors ・ 地図が表示されない場合は上のリンクから確認できます。</p></div>':'';
 $("detailBody").innerHTML='<h2 class="detail-title" id="detailTitle">'+esc(stationLabel(s))+'</h2><p class="detail-city">'+esc(PREF[s.pref]+" "+s.city.join("・"))+'</p>'+
 '<div class="detail-lines">'+s.lines.map(l=>'<span class="line-chip">'+esc(l)+'</span>').join("")+'</div>'+
 '<div class="detail-metrics"><div class="metric rent-metric"><span class="metric-label">一人暮らし向け平均家賃</span>'+rent+'</div>'+
 '<div class="metric"><span class="metric-label">掲載数（全間取り）</span><strong>'+(s.listed===null?"—":num(s.listed)+"件")+'</strong></div>'+
 '<div class="metric"><span class="metric-label">徒歩時間の中央値</span><strong>'+(s.walk===null?"—":s.walk+"分")+'</strong></div></div>'+
 map+
 '<p class="detail-source">家賃出典： <a href="'+SOURCES[s.pref]+'" target="_blank" rel="noopener noreferrer">'+source+'</a>（2026年12月19日更新）'+(s.rent===null?'。一人暮らし向けの相場は公表されていません。':'。1R・1K・1DKの月額募集賃料（管理費・共益費を除く）。')+
 (s.locations.length>1?' 駅名・表記で複数路線の値がまとめられている場合があります。':'')+'</p>'+
 '<button id="compareDetail" type="button" class="detail-compare" '+(s.rent===null?"disabled":"")+'>'+esc(stationLabel(s))+'を基準に'+PREF[other(s.pref)]+'の駅を探す</button>'+
 (s.rent===null?'<p class="detail-hint">相場未公表のため、この駅を基準にした家賃差の比較はできません。</p>':'');
 const dlg=$("detailDialog");
 if(!dlg.open)dlg.showModal();
 document.body.style.overflow="hidden";
 const locSel=$("mapLocation");
 if(locSel)locSel.addEventListener("change",()=>{const l=locations[Number(locSel.value)];$("stationMap").src=mapURL(l);$("mapExternal").href=mapLink(l)});
 $("compareDetail").addEventListener("click",()=>{dlg.close();setBase(s,true);if(innerWidth<=730)document.querySelector(".selection").scrollIntoView({behavior:"smooth",block:"start"});});
 $("closeDialog").focus();
}
$("prefSegment").addEventListener("click",e=>{
 const b=e.target.closest("button[data-pref]");if(!b||b.dataset.pref===pref)return;
 setBase(lastBase[b.dataset.pref],true);
});
$("modeSegment").addEventListener("click",e=>{
 const b=e.target.closest("button[data-mode]");if(!b||b.dataset.mode===mode)return;
 mode=b.dataset.mode;group="";renderControls();
});
$("groupSelect").addEventListener("change",e=>{group=e.target.value;renderSelector()});
$("stationSearch").addEventListener("input",e=>{search=e.target.value;renderSelector()});
$("stationSelect").addEventListener("change",e=>setBase(byId.get(e.target.value)));
$("sortSelect").addEventListener("change",e=>{sort=e.target.value;renderResults(false);if(sort==="near")$("resultList").scrollTop=0;else requestAnimationFrame(()=>jumpNearest(false))});
$("includeMissing").addEventListener("change",e=>{includeMissing=e.target.checked;renderResults(false)});
$("jumpBtn").addEventListener("click",()=>jumpNearest(true));
$("baseCard").addEventListener("click",e=>{const b=e.target.closest("[data-id]");if(b)showDetail(byId.get(b.dataset.id))});
$("resultList").addEventListener("click",e=>{const b=e.target.closest("[data-id]");if(b)showDetail(byId.get(b.dataset.id))});
const dialog=$("detailDialog");
$("closeDialog").addEventListener("click",()=>dialog.close());
dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close()});
dialog.addEventListener("close",()=>{
 document.body.style.overflow="";$("detailBody").replaceChildren();activeDetail=null;
 if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
});
$("tokyoCount").textContent=num(counts.tokyo.total);
$("osakaCount").textContent=num(counts.osaka.total);
renderControls();renderBase();renderResults(true);
