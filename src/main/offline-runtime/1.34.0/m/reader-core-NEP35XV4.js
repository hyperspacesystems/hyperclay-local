import{a as Q,b as T,c as Z}from"./c-NUHP2XDB.js";import{h as Y}from"./c-AGAO3B6L.js";import{a as w}from"./c-VKEDWYDF.js";import{b as J}from"./c-ZBB2QMZL.js";import{e as X}from"./c-V6TVJ5II.js";import"./c-IJUK2GPW.js";import{a as M,c as p,d as r,g as f,h as n,i as S,k as N,p as W}from"./c-5RJGEGQ4.js";import"./c-P7KNDG34.js";import{c as k,d as V,f as z}from"./c-2NCRZVBR.js";import"./c-7VRRDAPW.js";import"./c-VSIR3TYZ.js";import"./c-LNV7GAEH.js";import"./c-2YYDMLNZ.js";import{N as G,y as B}from"./c-R4IHFRMT.js";import"./c-MEW6OJZ2.js";import"./c-WRBKEJD4.js";import{a as A}from"./c-VHNSBD2M.js";var O={};A(O,{activateInitialMode:()=>Ae,canEdit:()=>r,default:()=>Pe,init:()=>P,isEditMode:()=>f,isOwner:()=>S,mode:()=>n,modeLifecycle:()=>Le,noteLiveSwitch:()=>De,setMode:()=>g,setPageTypeOnPageLoad:()=>ae,toggleEditMode:()=>ie});var R=!1,Te=e=>{if(typeof e?.id=="string"&&e.id.startsWith("clay:"))throw new TypeError(`clay.modeLifecycle: the id "${e.id}" is reserved`);return W(e)},Le={register:Te,canWrite:()=>N().phase==="idle"&&f,get state(){return Object.freeze(N())}},_=null,te=()=>_||=import("./c-LWP7STXX.js").catch(()=>_=null),C=null,De=e=>{C=globalThis[Symbol.for("clay.liveSwitch")]=e};async function Ae(){if(f)try{await(await te()).activateInitial()}catch(e){console.error("clayjs: the mode lifecycle failed to start:",e)}}var y=null;async function g(e){if(e!=="edit"&&e!=="view")throw new TypeError(`clay.setMode: unknown mode "${e}"`);if(y)return y.target===e?y.promise:{ok:!1,mode:n,code:"busy"};if(e===n&&!_)return{ok:!0,mode:n,changed:!1};if(p)return{ok:!1,mode:n,code:"not-allowed"};let t=Me(e);y={target:e,promise:t};try{return await t}finally{y?.promise===t&&(y=null)}}async function Me(e){if(e!==n){let t=await Ne(e);if(t)return t}return e==="edit"&&n!=="edit"?_e():!r&&!(e==="view"&&n==="edit")?{ok:!1,mode:n,code:"not-allowed"}:ne(e)}async function Ne(e){let t=k!==null;if(!t&&(typeof window>"u"||typeof window.clay?._requestHostMode!="function"))return null;if(t&&n==="edit"){let o=await oe();if(o)return o}try{let{switchThroughHost:o}=await import("./c-SUZVIFZR.js");return await o(e,n,t,i=>{R=i})}catch{return{ok:!1,mode:n,code:"host-failed"}}}async function oe(){let e;try{e=await window.clay?.save?.flush?.()}catch(t){return{ok:!1,mode:n,code:"save-failed",state:t?.state}}return e&&e.state&&e.state!=="saved"&&e.state!=="clean"?{ok:!1,mode:n,code:"save-failed",state:e.state}:null}async function _e(){let e=location.pathname,{checkHostPermission:t}=await import("./core/host-permission-5S25UXXI.js"),o=await t({fresh:!0});return location.pathname!==e?{ok:!1,mode:n,code:"cancelled"}:o===!1?{ok:!1,mode:n,code:"permission-denied"}:r?ne("edit"):{ok:!1,mode:n,code:"not-allowed"}}async function ne(e){if(C){let t=await te(),o=t&&await t.switchMode(e,C);if(o)return o}if(e===n)return{ok:!0,mode:n,changed:!1};if(n==="edit"){let t=await oe();if(t)return t}return R=!0,M({mode:e,canEdit:r,internal:!0}),location.reload(),{ok:!0,mode:e,changed:!0,reloading:!0}}function Ce(){let e=new URL(window.location.href);e.searchParams.set("editmode","true"),window.location.href=e.toString()}var ie=()=>p?Ce():g(n==="edit"?"view":"edit");function Re(){!r||p||k==="edit"||k==="view"||window.addEventListener("pagehide",()=>{R||M({mode:n,canEdit:r,internal:!1})})}function ee(){r?document.documentElement.setAttribute("canedit","true"):document.documentElement.removeAttribute("canedit")}function ae(){w(()=>{document.documentElement.setAttribute("editmode",f?"true":"false"),document.documentElement.setAttribute("pageowner",S?"true":"false"),ee(),document.addEventListener("clay:capabilitychange",ee),p?document.documentElement.setAttribute("draftmode","true"):document.documentElement.removeAttribute("draftmode")})}function P(){ae(),Re()}P();var Pe={init:P,setMode:g,toggleEditMode:ie,isEditMode:f,isOwner:S,canEdit:r,mode:n};var pe={};var re=typeof navigator<"u"&&/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent),Oe=re?"\u2318\u21E7E":"Ctrl+Shift+E",je=`.clay-mode-note {
  position: fixed;
  right: calc(16px + env(safe-area-inset-right, 0px));
  bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  z-index: 2147482000;
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: min(420px, calc(100vw - 32px));
  padding: 10px 10px 10px 14px;
  border: 1px solid rgba(23, 28, 36, .16);
  border-radius: 12px;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 13px;
  line-height: 1.45;
  text-align: left;
  color: var(--clay-ui-fg, #1F2328);
  background: var(--clay-ui-bg, #F4F4F5);
  box-shadow: 0 8px 24px -12px rgba(23, 28, 36, .45);
  transition: opacity .25s ease, transform .25s ease;
}
.clay-mode-note kbd {
  font: inherit;
  font-weight: 600;
  padding: 1px 5px;
  border: 1px solid rgba(23, 28, 36, .2);
  border-radius: 5px;
  background: rgba(23, 28, 36, .07);
}
.clay-mode-note button {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  font: inherit;
  font-size: 16px;
  line-height: 1;
  color: inherit;
  background: none;
  cursor: pointer;
  opacity: .65;
}
.clay-mode-note button:hover { opacity: 1; background: rgba(23, 28, 36, .08); }
.clay-mode-note .clay-view-notice__edit {
  width: auto;
  padding: 0 10px;
  border: 1px solid rgba(23, 28, 36, .2);
  font-size: 13px;
  font-weight: 600;
  opacity: 1;
}
@media (prefers-color-scheme: dark) {
  .clay-mode-note .clay-view-notice__edit { border-color: rgba(233, 233, 236, .22); }
  .clay-mode-note {
    border-color: rgba(233, 233, 236, .16);
    color: var(--clay-ui-fg, #E9E9EC);
    background: var(--clay-ui-bg, #26282C);
    box-shadow: 0 8px 24px -12px rgba(0, 0, 0, .7);
  }
  .clay-mode-note kbd { border-color: rgba(233, 233, 236, .22); background: rgba(233, 233, 236, .1); }
  .clay-mode-note button:hover { background: rgba(233, 233, 236, .12); }
}
@media (prefers-reduced-motion: reduce) {
  .clay-mode-note { transition: none; }
}
@media (max-width: 559px) {
  .clay-mode-note {
    left: calc(16px + env(safe-area-inset-left, 0px));
    right: calc(16px + env(safe-area-inset-right, 0px));
    max-width: none;
  }
}`,se=new WeakSet;function ce(e){import("./c-B3SICZ6M.js").then(({mountEditorUI:t})=>{se.has(e)||t({name:"mode-note",content:e,css:[je]})})}function de(e){se.add(e),e.getRootNode().host?.remove()}function le(e){return g(e).then(t=>{t.ok||import("./c-5NSW4PMS.js").then(({modeRefusalText:o})=>{let i=o(t);i&&(typeof window.clay?.toast=="function"?window.clay.toast(i,"error"):typeof window.clay?.menu?.note=="function"?window.clay.menu.note(i):me(i))})})}function He(e){(r||n==="edit")&&(e.defaultPrevented||!(re?e.metaKey:e.ctrlKey)||!e.shiftKey||e.altKey||e.code!=="KeyE"||e.isComposing||(e.preventDefault(),le(n==="edit"?"view":"edit")))}var Ie="In view mode, so edits won't be saved.",Ke=":is(input, textarea, select):is([persist], [clay-persist])",j='[editmode\\:contenteditable], [editable~="plain"], [clay-editable~="plain"], [viewmode\\:readonly], [viewmode\\:disabled]',s=null;function ue(e){if(!e.isConnected)return!1;let t=G(e);return t.persist===B.FULL&&!t.extension}function fe(e){let t=e?.nodeType===1?e:e?.parentElement;if(!t)return null;let o=t.closest(Ke)||t.closest(j)||(t.isContentEditable?t:null);return o&&ue(o)?o:null}var $e=e=>e.isContentEditable||e.matches("input, textarea, select")&&!e.readOnly&&!e.disabled,H=()=>r&&n==="view";function qe(e){H()&&fe(e.target)&&I()}function Fe(e){if(!H()||e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||!(e.key.length===1&&e.key!==" ")&&e.key!=="Backspace"&&e.key!=="Delete")return;let t=e.target;if(t?.nodeType!==1||$e(t)||t!==document.body&&!t.closest(j))return;fe(t===document.body?document.getSelection()?.anchorNode:t)?.matches(j)&&I()}function Ue(e){if(!H())return;let t=e.target?.closest?.("[viewmode\\:disabled]");t&&ue(t)&&I()}function I(){s||(console.warn('clayjs: this tab is in view mode, so edits made here are not saved. clay.setMode("edit") switches; a page that must edit as soon as it opens declares <html opens-in="edit">.'),document.querySelector('clay-editor-ui[data-clay-ui="mode-note"]')?.remove(),s=document.createElement("div"),s.setAttribute("clay","editor-ui"),s.setAttribute("role","alert"),s.className="clay-mode-note clay-view-notice",s.innerHTML='<span></span><button type="button" class="clay-view-notice__edit">Switch to edit</button>',s.querySelector("span").textContent=Ie,s.querySelector("button").addEventListener("click",()=>le("edit")),ce(s))}function Ve(){n==="view"||!s||(de(s),s=null)}function me(e){let t=document.createElement("div");t.setAttribute("clay","editor-ui"),t.setAttribute("role","status"),t.className="clay-mode-note",t.innerHTML=`<span>This page opens in view mode. Press <kbd>${Oe}</kbd> to edit.</span><button type="button" aria-label="Dismiss">\xD7</button>`,e&&(t.querySelector("span").textContent=e);let o=()=>de(t);t.querySelector("button").addEventListener("click",o),addEventListener("keydown",i=>{i.key==="Escape"&&o()},{once:!0}),setTimeout(o,12e3),ce(t)}p||(document.addEventListener("keydown",He),document.addEventListener("input",qe,!0),document.addEventListener("pointerdown",Ue,!0),window.addEventListener("keydown",Fe),document.addEventListener("clay:modechange",Ve),w(()=>{if(!r||n!=="view"||document.querySelector("[clay-mode-toggle]"))return;(t=>{let o=window.clay?.ready;window.clay?.storage||typeof o?.then!="function"?queueMicrotask(t):o.then(t,()=>{})})(()=>{if(window.clay?.menu||window.clay?.plugins?.includes?.("menu"))return;let t=window.clay?.storage?.local;!t||t.get("mode-note")||(t.set("mode-note",!0),me())})}));var K={};A(K,{whenShown:()=>Je});var ze="This page can't be edited: the app serving it is out of date. Update HTML Clay to 1.9.0 or newer.",c=null,a=null;function v(){if(!c)return;let e=window.visualViewport,t=e?Math.max(0,window.innerHeight-e.height-e.offsetTop):0;T(c,"bottom",`calc(${16+t}px + env(safe-area-inset-bottom,0px))`)}function We(){c&&(T(c,"display","none"),window.visualViewport?.removeEventListener("resize",v),window.visualViewport?.removeEventListener("scroll",v))}function Be(){let e=a.resolveTheme();c=a.bevelSurface("div",["position:fixed","left:50%","transform:translateX(-50%)","z-index:2147483001","display:flex","align-items:center","gap:10px 12px","width:max-content","max-width:calc(100vw - 24px)","flex-wrap:wrap","padding:8px 8px 8px 14px","text-align:left",`color-scheme:${a.pageScheme()}`],{theme:e,parts:["notice.root","notice.panel","staleHost.root","staleHost.panel"]}),c.setAttribute("clay",a.RUNTIME_ONLY),c.setAttribute("data-clay-stale-host",""),c.setAttribute("role","alert");let t=Z("span",["all:initial","color-scheme:inherit","display:inline-block","flex:none","width:8px","height:8px","border-radius:50%",`background:${a.TOKENS.ox}`]);t.setAttribute("clay",a.RUNTIME_ONLY);let o=["notice.dot","staleHost.dot"];a.themed(e)&&(a.markParts(t,e,o),Q(t,a.partRules(e,o,{})));let i=a.bevelButton("Dismiss",{small:!0,variant:"quiet",onClick:We,theme:e,parts:["notice.button","staleHost.button"],labelParts:["notice.buttonLabel","staleHost.buttonLabel"]});i.setAttribute("aria-label","Dismiss this message"),c.append(t,a.bevelText("span",[],ze,{theme:e,parts:["notice.text","staleHost.text"]}),i),document.body.appendChild(c),v(),a.themed(e)?T(c,"color-scheme",e.scheme==="light dark"?"light":e.scheme):a.paintLook(c,{background:a.TOKENS.surface}),window.visualViewport?.addEventListener("resize",v),window.visualViewport?.addEventListener("scroll",v)}async function Ge(){if(!z()||f)return;let[e,t,o,i]=await Promise.all([import("./c-HPIKG5RJ.js"),import("./c-46LJAZZJ.js"),import("./c-JLHXFBUC.js"),import("./c-DVGW7PCN.js")]);a={...e,...i,TOKENS:t.TOKENS,resolveTheme:o.resolveTheme},Be()}var we=Promise.resolve();w(()=>{we=Ge()});var Je=()=>we;var q={};A(q,{createPageDataApi:()=>ve,readData:()=>ot,setPageDataLiveSync:()=>it,writeData:()=>nt});var Ye="data-read",Xe="data-write";function L(e,t,o){let i=new Error(t);return i.code=e,i.details=o,i}var Qe=["changed","recalculated","stale","why","code"];function ye(e,t){let o=t?.headers?.get?.("Clay-Stale")==="true",i=d=>o&&d.stale===void 0?{...d,stale:!0}:d;if(e===null||typeof e!="object"||Array.isArray(e)||!Object.hasOwn(e,"__meta__"))return{data:e,meta:i({})};let{__meta__:m,...D}=e;if(m===null||typeof m!="object"||Array.isArray(m))return{data:e,meta:i({})};let b={};for(let d of Qe)Object.hasOwn(m,d)&&(b[d]=m[d]);return{data:D,meta:i(b)}}async function ge(e){if(typeof e.json=="function")return e.json();let t=await e.text();return t?JSON.parse(t):null}async function Ze(e){let t={};try{t=await ge(e)||{}}catch{}let o=t.message||t.error||e.statusText||`Request failed (${e.status})`,i=new Error(o);return i.status=e.status,i.error=t.error,i.details=t.details,i}function et(e){let t=e.headers?.get?.("ETag");return typeof t=="string"&&t?t:null}function tt(e,t){let o=`${t.origin}${t.pathname}`;return e!==void 0?`${o}?data=${encodeURIComponent(JSON.stringify(e))}`:`${t.origin}/_/api${t.pathname}`}async function he(){let{isDraftMode:e}=await import("./core/is-edit-mode-XXTH7SWX.js");return e?L("DataUnavailableInDraft","Page data is kept in this browser for this visitor."):null}function ve({supports:e=X,token:t=V,fetchImpl:o=(...x)=>fetch(...x),getLocation:i=()=>window.location,eventTarget:m=document,loadWriteModules:D,syncTimeoutMs:b,httpTimeoutMs:d}={}){let x=null,h=null;function be(l){x=l}async function xe(l){let E=await he();if(E)throw E;if(!await e(Ye))throw L("DataReadUnsupported","This host does not support reading page data.");let u;try{u=await o(tt(l,i()),{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error"})}catch(U){throw Object.assign(L("DataReadFailed",U?.message||"Could not read page data."),{cause:U})}if(!u.ok)throw await Ze(u);let{data:F,meta:Se}=ye(await ge(u),u);return{data:F,etag:et(u),...Se}}function Ee(){return h||(h=import("./c-V566BN7B.js").then(({createPageDataWrite:l})=>l({supports:e,token:t,fetchImpl:o,getLocation:i,eventTarget:m,getLiveSync:()=>x,loadWriteModules:D,syncTimeoutMs:b,httpTimeoutMs:d,splitMeta:ye})).catch(l=>{throw h=null,l}),h)}async function ke(l,E){let u=await he();if(u)throw u;if(!await e(Xe))throw L("DataWriteUnsupported","This host does not support writing page data.");return(await Ee()).writeData(l,E)}return{readData:xe,writeData:ke,setLiveSync:be}}var $=ve(),ot=$.readData,nt=$.writeData,it=$.setLiveSync;var vt={"lib/mutation.js":J,"core/preserve-authored.js":Y,"core/edit-mode.js":O,"core/mode-key.js":pe,"core/stale-host-notice.js":K,"core/page-data.js":q};export{vt as core};
