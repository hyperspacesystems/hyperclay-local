import{a as Z,b as T,c as ee}from"./c-NUHP2XDB.js";import{h as X}from"./c-KDSNPGV7.js";import{a as w}from"./c-VKEDWYDF.js";import{b as Y}from"./c-T3AME6Q4.js";import{f as Q}from"./c-CDVG3A3Y.js";import"./c-IJUK2GPW.js";import{a as A,c as p,d as r,g as m,h as i,i as S,k as _,p as B}from"./c-RQPRX2Y4.js";import"./c-P7KNDG34.js";import{c as k,d as z,f as W}from"./c-2NCRZVBR.js";import"./c-7VRRDAPW.js";import"./c-VSIR3TYZ.js";import"./c-F3Z6NZPW.js";import"./c-2YYDMLNZ.js";import{N as J,y as G}from"./c-SSC4T5IR.js";import"./c-MEW6OJZ2.js";import"./c-WRBKEJD4.js";import{a as M}from"./c-VHNSBD2M.js";var P={};M(P,{activateInitialMode:()=>Me,canEdit:()=>r,default:()=>Oe,init:()=>O,isEditMode:()=>m,isOwner:()=>S,mode:()=>i,modeLifecycle:()=>Le,noteLiveSwitch:()=>De,setMode:()=>g,setPageTypeOnPageLoad:()=>re,toggleEditMode:()=>ae});var R=!1,Te=e=>{if(typeof e?.id=="string"&&e.id.startsWith("clay:"))throw new TypeError(`clay.modeLifecycle: the id "${e.id}" is reserved`);return B(e)},Le={register:Te,canWrite:()=>_().phase==="idle"&&m,get state(){return Object.freeze(_())}},N=null,oe=()=>N||=import("./c-2564K2GN.js").catch(()=>N=null),C=null,De=e=>{C=globalThis[Symbol.for("clay.liveSwitch")]=e};async function Me(){if(m)try{await(await oe()).activateInitial()}catch(e){console.error("clayjs: the mode lifecycle failed to start:",e)}}var y=null;async function g(e){if(e!=="edit"&&e!=="view")throw new TypeError(`clay.setMode: unknown mode "${e}"`);if(y)return y.target===e?y.promise:{ok:!1,mode:i,code:"busy"};if(e===i&&!N)return{ok:!0,mode:i,changed:!1};if(p)return{ok:!1,mode:i,code:"not-allowed"};let t=Ae(e);y={target:e,promise:t};try{return await t}finally{y?.promise===t&&(y=null)}}async function Ae(e){if(e!==i){let t=await _e(e);if(t)return t}return e==="edit"&&i!=="edit"?Ne():!r&&!(e==="view"&&i==="edit")?{ok:!1,mode:i,code:"not-allowed"}:ie(e)}async function _e(e){let t=k!==null;if(!t&&(typeof window>"u"||typeof window.clay?._requestHostMode!="function"))return null;if(t&&i==="edit"){let o=await ne();if(o)return o}try{let{switchThroughHost:o}=await import("./c-SUZVIFZR.js");return await o(e,i,t,n=>{R=n})}catch{return{ok:!1,mode:i,code:"host-failed"}}}async function ne(){let e;try{e=await window.clay?.save?.flush?.()}catch(t){return{ok:!1,mode:i,code:"save-failed",state:t?.state}}return e&&e.state&&e.state!=="saved"&&e.state!=="clean"?{ok:!1,mode:i,code:"save-failed",state:e.state}:null}async function Ne(){let e=location.pathname,{checkHostPermission:t}=await import("./core/host-permission-LZM747HW.js"),o=await t({fresh:!0});return location.pathname!==e?{ok:!1,mode:i,code:"cancelled"}:o===!1?{ok:!1,mode:i,code:"permission-denied"}:r?ie("edit"):{ok:!1,mode:i,code:"not-allowed"}}async function ie(e){if(C){let t=await oe(),o=t&&await t.switchMode(e,C);if(o)return o}if(e===i)return{ok:!0,mode:i,changed:!1};if(i==="edit"){let t=await ne();if(t)return t}return R=!0,A({mode:e,canEdit:r,internal:!0}),location.reload(),{ok:!0,mode:e,changed:!0,reloading:!0}}function Ce(){let e=new URL(window.location.href);e.searchParams.set("editmode","true"),window.location.href=e.toString()}var ae=()=>p?Ce():g(i==="edit"?"view":"edit");function Re(){!r||p||k==="edit"||k==="view"||window.addEventListener("pagehide",()=>{R||A({mode:i,canEdit:r,internal:!1})})}function te(){r?document.documentElement.setAttribute("canedit","true"):document.documentElement.removeAttribute("canedit")}function re(){w(()=>{document.documentElement.setAttribute("editmode",m?"true":"false"),document.documentElement.setAttribute("pageowner",S?"true":"false"),te(),document.addEventListener("clay:capabilitychange",te),p?document.documentElement.setAttribute("draftmode","true"):document.documentElement.removeAttribute("draftmode")})}function O(){re(),Re()}O();var Oe={init:O,setMode:g,toggleEditMode:ae,isEditMode:m,isOwner:S,canEdit:r,mode:i};var pe={};var se=typeof navigator<"u"&&/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent),Pe=se?"\u2318\u21E7E":"Ctrl+Shift+E",je=()=>typeof matchMedia=="function"&&matchMedia("(hover: none) and (pointer: coarse)").matches,He=`.clay-mode-note {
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
@media (pointer: coarse) {
  .clay-mode-note button { min-width: 44px; height: 44px; }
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
}`,ce=new WeakSet;function de(e){import("./c-6FWGIDMU.js").then(({mountEditorUI:t})=>{ce.has(e)||t({name:"mode-note",content:e,css:[He]})})}function le(e){ce.add(e),e.getRootNode().host?.remove()}function H(e){return g(e).then(t=>{t.ok||import("./c-5NSW4PMS.js").then(({modeRefusalText:o})=>{let n=o(t);n&&(typeof window.clay?.toast=="function"?window.clay.toast(n,"error"):typeof window.clay?.menu?.note=="function"?window.clay.menu.note(n):me(n))})})}function Ie(e){(r||i==="edit")&&(e.defaultPrevented||!(se?e.metaKey:e.ctrlKey)||!e.shiftKey||e.altKey||e.code!=="KeyE"||e.isComposing||(e.preventDefault(),H(i==="edit"?"view":"edit")))}var Ke="In view mode, so edits won't be saved.",$e=":is(input, textarea, select):is([persist], [clay-persist])",j='[editmode\\:contenteditable], [editable~="plain"], [clay-editable~="plain"], [viewmode\\:readonly], [viewmode\\:disabled]',s=null;function ue(e){if(!e.isConnected)return!1;let t=J(e);return t.persist===G.FULL&&!t.extension}function fe(e){let t=e?.nodeType===1?e:e?.parentElement;if(!t)return null;let o=t.closest($e)||t.closest(j)||(t.isContentEditable?t:null);return o&&ue(o)?o:null}var qe=e=>e.isContentEditable||e.matches("input, textarea, select")&&!e.readOnly&&!e.disabled,I=()=>r&&i==="view";function Fe(e){I()&&fe(e.target)&&K()}function Ue(e){if(!I()||e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||!(e.key.length===1&&e.key!==" ")&&e.key!=="Backspace"&&e.key!=="Delete")return;let t=e.target;if(t?.nodeType!==1||qe(t)||t!==document.body&&!t.closest(j))return;fe(t===document.body?document.getSelection()?.anchorNode:t)?.matches(j)&&K()}function Ve(e){if(!I())return;let t=e.target?.closest?.("[viewmode\\:disabled]");t&&ue(t)&&K()}function K(){s||(console.warn('clayjs: this tab is in view mode, so edits made here are not saved. clay.setMode("edit") switches; a page that must edit as soon as it opens declares <html opens-in="edit">.'),document.querySelector('clay-editor-ui[data-clay-ui="mode-note"]')?.remove(),s=document.createElement("div"),s.setAttribute("clay","editor-ui"),s.setAttribute("role","alert"),s.className="clay-mode-note clay-view-notice",s.innerHTML='<span></span><button type="button" class="clay-view-notice__edit">Switch to edit</button>',s.querySelector("span").textContent=Ke,s.querySelector("button").addEventListener("click",()=>H("edit")),de(s))}function ze(){i==="view"||!s||(le(s),s=null)}function me(e){let t=document.createElement("div");t.setAttribute("clay","editor-ui"),t.setAttribute("role","status"),t.className="clay-mode-note";let o=je()?'<span>This page opens in view mode.</span><button type="button" class="clay-view-notice__edit">Switch to edit</button>':`<span>This page opens in view mode. Press <kbd>${Pe}</kbd> to edit.</span>`;t.innerHTML=`${e?"<span></span>":o}<button type="button" aria-label="Dismiss">\xD7</button>`,e&&(t.querySelector("span").textContent=e);let n=()=>le(t);t.querySelector('[aria-label="Dismiss"]').addEventListener("click",n),t.querySelector(".clay-view-notice__edit")?.addEventListener("click",()=>{n(),H("edit")}),addEventListener("keydown",d=>{d.key==="Escape"&&n()},{once:!0}),setTimeout(n,12e3),de(t)}p||(document.addEventListener("keydown",Ie),document.addEventListener("input",Fe,!0),document.addEventListener("pointerdown",Ve,!0),window.addEventListener("keydown",Ue),document.addEventListener("clay:modechange",ze),w(()=>{if(!r||i!=="view"||document.querySelector("[clay-mode-toggle]"))return;(t=>{let o=window.clay?.ready;window.clay?.storage||typeof o?.then!="function"?queueMicrotask(t):o.then(t,()=>{})})(()=>{if(window.clay?.menu||window.clay?.plugins?.includes?.("menu"))return;let t=window.clay?.storage?.local;!t||t.get("mode-note")||(t.set("mode-note",!0),me())})}));var $={};M($,{whenShown:()=>Ye});var We="This page can't be edited: the app serving it is out of date. Update HTML Clay to 1.9.0 or newer.",c=null,a=null;function v(){if(!c)return;let e=window.visualViewport,t=e?Math.max(0,window.innerHeight-e.height-e.offsetTop):0;T(c,"bottom",`calc(${16+t}px + env(safe-area-inset-bottom,0px))`)}function Be(){c&&(T(c,"display","none"),window.visualViewport?.removeEventListener("resize",v),window.visualViewport?.removeEventListener("scroll",v))}function Ge(){let e=a.resolveTheme();c=a.bevelSurface("div",["position:fixed","left:50%","transform:translateX(-50%)","z-index:2147483001","display:flex","align-items:center","gap:10px 12px","width:max-content","max-width:calc(100vw - 24px)","flex-wrap:wrap","padding:8px 8px 8px 14px","text-align:left",`color-scheme:${a.pageScheme()}`],{theme:e,parts:["notice.root","notice.panel","staleHost.root","staleHost.panel"]}),c.setAttribute("clay",a.RUNTIME_ONLY),c.setAttribute("data-clay-stale-host",""),c.setAttribute("role","alert");let t=ee("span",["all:initial","color-scheme:inherit","display:inline-block","flex:none","width:8px","height:8px","border-radius:50%",`background:${a.TOKENS.ox}`]);t.setAttribute("clay",a.RUNTIME_ONLY);let o=["notice.dot","staleHost.dot"];a.themed(e)&&(a.markParts(t,e,o),Z(t,a.partRules(e,o,{})));let n=a.bevelButton("Dismiss",{small:!0,variant:"quiet",onClick:Be,theme:e,parts:["notice.button","staleHost.button"],labelParts:["notice.buttonLabel","staleHost.buttonLabel"]});n.setAttribute("aria-label","Dismiss this message"),c.append(t,a.bevelText("span",[],We,{theme:e,parts:["notice.text","staleHost.text"]}),n),document.body.appendChild(c),v(),a.themed(e)?T(c,"color-scheme",e.scheme==="light dark"?"light":e.scheme):a.paintLook(c,{background:a.TOKENS.surface}),window.visualViewport?.addEventListener("resize",v),window.visualViewport?.addEventListener("scroll",v)}async function Je(){if(!W()||m)return;let[e,t,o,n]=await Promise.all([import("./c-H2HCCT76.js"),import("./c-46LJAZZJ.js"),import("./c-PDRBWRLW.js"),import("./c-DVGW7PCN.js")]);a={...e,...n,TOKENS:t.TOKENS,resolveTheme:o.resolveTheme},Ge()}var we=Promise.resolve();w(()=>{we=Je()});var Ye=()=>we;var F={};M(F,{createPageDataApi:()=>ve,readData:()=>nt,setPageDataLiveSync:()=>at,writeData:()=>it});var Xe="data-read",Qe="data-write";function L(e,t,o){let n=new Error(t);return n.code=e,n.details=o,n}var Ze=["changed","recalculated","stale","why","code"];function ye(e,t){let o=t?.headers?.get?.("Clay-Stale")==="true",n=l=>o&&l.stale===void 0?{...l,stale:!0}:l;if(e===null||typeof e!="object"||Array.isArray(e)||!Object.hasOwn(e,"__meta__"))return{data:e,meta:n({})};let{__meta__:d,...D}=e;if(d===null||typeof d!="object"||Array.isArray(d))return{data:e,meta:n({})};let b={};for(let l of Ze)Object.hasOwn(d,l)&&(b[l]=d[l]);return{data:D,meta:n(b)}}async function ge(e){if(typeof e.json=="function")return e.json();let t=await e.text();return t?JSON.parse(t):null}async function et(e){let t={};try{t=await ge(e)||{}}catch{}let o=t.message||t.error||e.statusText||`Request failed (${e.status})`,n=new Error(o);return n.status=e.status,n.error=t.error,n.details=t.details,n}function tt(e){let t=e.headers?.get?.("ETag");return typeof t=="string"&&t?t:null}function ot(e,t){let o=`${t.origin}${t.pathname}`;return e!==void 0?`${o}?data=${encodeURIComponent(JSON.stringify(e))}`:`${t.origin}/_/api${t.pathname}`}async function he(){let{isDraftMode:e}=await import("./core/is-edit-mode-C436WKNS.js");return e?L("DataUnavailableInDraft","Page data is kept in this browser for this visitor."):null}function ve({supports:e=Q,token:t=z,fetchImpl:o=(...x)=>fetch(...x),getLocation:n=()=>window.location,eventTarget:d=document,loadWriteModules:D,syncTimeoutMs:b,httpTimeoutMs:l}={}){let x=null,h=null;function be(u){x=u}async function xe(u){let E=await he();if(E)throw E;if(!await e(Xe))throw L("DataReadUnsupported","This host does not support reading page data.");let f;try{f=await o(ot(u,n()),{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error"})}catch(V){throw Object.assign(L("DataReadFailed",V?.message||"Could not read page data."),{cause:V})}if(!f.ok)throw await et(f);let{data:U,meta:Se}=ye(await ge(f),f);return{data:U,etag:tt(f),...Se}}function Ee(){return h||(h=import("./c-6XYKONQR.js").then(({createPageDataWrite:u})=>u({supports:e,token:t,fetchImpl:o,getLocation:n,eventTarget:d,getLiveSync:()=>x,loadWriteModules:D,syncTimeoutMs:b,httpTimeoutMs:l,splitMeta:ye})).catch(u=>{throw h=null,u}),h)}async function ke(u,E){let f=await he();if(f)throw f;if(!await e(Qe))throw L("DataWriteUnsupported","This host does not support writing page data.");return(await Ee()).writeData(u,E)}return{readData:xe,writeData:ke,setLiveSync:be}}var q=ve(),nt=q.readData,it=q.writeData,at=q.setLiveSync;var bt={"lib/mutation.js":Y,"core/preserve-authored.js":X,"core/edit-mode.js":P,"core/mode-key.js":pe,"core/stale-host-notice.js":$,"core/page-data.js":F};export{bt as core};
