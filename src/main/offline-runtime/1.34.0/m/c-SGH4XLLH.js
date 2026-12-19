import{a as D,f as I}from"./c-KOQ5D7PE.js";import"./c-6E4DB3TZ.js";import{b as F}from"./c-RVMWGXEJ.js";import{d as $}from"./c-V6TVJ5II.js";import"./c-5RJGEGQ4.js";import"./c-P7KNDG34.js";import"./c-2NCRZVBR.js";import"./c-7VRRDAPW.js";import"./c-VSIR3TYZ.js";import"./c-R4IHFRMT.js";import"./c-MEW6OJZ2.js";import"./c-WRBKEJD4.js";import"./c-VHNSBD2M.js";var j=8,L=2e3,V=3,W=`
.sheet-presence-box {
  position: absolute;
  pointer-events: none;
  border: 2px solid var(--sheet-presence-color);
  background: color-mix(in srgb, var(--sheet-presence-color) 8%, transparent);
  z-index: 1;
}
.sheet-presence-box[data-editing="true"] {
  background: color-mix(in srgb, var(--sheet-presence-color) 18%, transparent);
}
.sheet-presence-box[data-phone="true"] {
  background: none;
}
.sheet-presence-name {
  display: none;
  position: absolute;
  left: -2px;
  bottom: 100%;
  max-width: 160px;
  padding: 0 4px;
  border-radius: 2px 2px 2px 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font: 500 11px/16px system-ui, sans-serif;
  color: #F6F7F9;
  background: var(--sheet-presence-color);
}
.sheet-presence-box[data-named="true"] > .sheet-presence-name {
  display: block;
}
`;function J(n,l=!1){if(!n?.tab||!n.anchor?.row||!n.anchor?.col||!n.focus?.row||!n.focus?.col)return null;let c={kind:"grid",v:D,tab:n.tab,anchor:[n.anchor.row,n.anchor.col],head:[n.focus.row,n.focus.col]};return l&&(c.edit=!0),c}function K(n,l=null){let c=[];for(let u of n?.people??[]){let p=typeof u.name=="string"&&u.name.trim()?u.name.trim():"Someone";for(let f of u.sessions??[]){let d=f.editing;f.you||!d||d.kind!=="grid"||d.v!==D||l!==null&&d.tab!==l||c.push({id:f.id,person:u.id,name:p,color:F(u.you?f.id:u.id),target:d})}}return c}var N=(n,l,c)=>l>=n.left&&l<n.left+n.width&&c>=n.top&&c<n.top+n.height,O=n=>n?`${n.tab}|${n.anchor}|${n.head}|${n.edit?1:0}`:"";function Q({ui:n,first:l,store:c=I,max:u=j,win:p=window,clock:f=()=>Date.now()}){let d=null,m=null,v=null,y=!1,g=new Map,w=[],b=null,k=null,T=null,C=0,S=()=>{let e=l();return e?n.of(e):null};function G(e){if(m===e)return d;if(d?.draw([]),!e.shadow.querySelector("style[data-sheet-presence]")){let s=e.root.ownerDocument.createElement("style");s.setAttribute("data-sheet-presence",""),s.textContent=W,e.shadow.prepend(s)}return d=e.marks("sheet-presence-box",{first:!0,init(s){s.setAttribute("aria-hidden","true");let r=s.ownerDocument.createElement("span");r.className="sheet-presence-name",s.append(r)}}),m=e,d}function H(e){let s=J(e.selection,e.editor?.editing===!0),r=O(s);r!==v&&(v=r,c.setTarget(s))}function R(e){let s=f(),r=new Set;for(let i of e){r.add(i.id);let a=O(i.target);g.get(i.id)?.key!==a&&g.set(i.id,{key:a,at:s})}for(let i of[...g.keys()])r.has(i)||g.delete(i)}let A=e=>g.get(e.id)?.at??0;function Y(e,s){let r=e.chrome?.tabStrip;if(!r)return;let i=new Map;for(let a of[...s].sort((t,o)=>A(o)-A(t))){let t=i.get(a.target.tab)??[];t.length<V&&!t.some(o=>o.person===a.person)&&t.push(a),i.set(a.target.tab,t)}for(let a of r.querySelectorAll("[data-tab-id]")){let t=(i.get(a.getAttribute("data-tab-id"))??[]).map(h=>h.color),o=a.querySelector(":scope > [data-presence-dots]");if(t.length===0){o?.remove();continue}o||(o=a.ownerDocument.createElement("span"),o.setAttribute("data-presence-dots",""),o.setAttribute("aria-hidden","true"),o.style.cssText="display:inline-flex;gap:2px;margin-left:6px;vertical-align:middle;pointer-events:none",a.append(o)),o.getAttribute("data-colors")!==t.join(" ")&&(o.setAttribute("data-colors",t.join(" ")),o.replaceChildren(...t.map(h=>{let x=a.ownerDocument.createElement("span");return x.style.cssText="width:6px;height:6px;border-radius:50%",x.style.background=h,x})))}}function E(e=S()){if(y||!d||!e)return;let s=f(),r=e.chrome?.layout?.()==="phone";k=!r&&b?w.find(({box:t})=>N(t,b.x,b.y))?.id??null:null;let i=1/0,a=new Set;for(let{id:t}of w){let o=r?T?.id===t?s-T.at:1/0:s-(g.get(t)?.at??-1/0);o<L&&(i=Math.min(i,L-o)),(o<L||t===k)&&a.add(t)}for(let t of d.elements()){let o=t.hasAttribute("data-flag")&&a.has(t.getAttribute("data-cursor"))?"true":"false";t.getAttribute("data-named")!==o&&t.setAttribute("data-named",o),t.getAttribute("data-phone")!==String(r)&&t.setAttribute("data-phone",String(r))}p.clearTimeout(C),C=i===1/0?0:p.setTimeout(()=>E(),i)}function P(e){let s=G(e.overlays),r=e.tabs.activeId,i=K(c.getSnapshot());R(i),Y(e,i);let a=i.filter(t=>t.target.tab===r).map(t=>({cursor:t,span:e.cellsSpan(r,t.target.anchor,t.target.head)})).filter(({span:t})=>t).sort((t,o)=>A(o.cursor)-A(t.cursor)).slice(0,u);s.draw(a.map(({cursor:t,span:o})=>({span:[o.top,o.left,o.bottom,o.right],apply(h,x){h.style.setProperty("--sheet-presence-color",t.color),h.setAttribute("data-editing",t.target.edit?"true":"false"),h.setAttribute("data-cursor",t.id),h.toggleAttribute("data-flag",x.edges.top&&x.edges.left),h.firstChild.textContent!==t.name&&(h.firstChild.textContent=t.name)}}))),w=a.map(({cursor:t})=>({id:t.id,box:e.cellsBox(r,t.target.anchor,t.target.head)})),E(e)}function M(){if(y)return;let e=S();e&&(H(e),P(e))}let z=n.onSync(e=>{e===l()&&M()}),B=c.subscribe(()=>{if(y)return;let e=S();e&&P(e)}),q=()=>{v=O(null),c.setTarget(null)},X=e=>{if(e.pointerType&&e.pointerType!=="mouse")return;b={x:e.clientX,y:e.clientY},(w.find(({box:r})=>N(r,b.x,b.y))?.id??null)!==k&&E()},_=e=>{let s=w.find(({box:r})=>N(r,e.clientX,e.clientY));s&&(T={id:s.id,at:f()},E())};return p.addEventListener("pagehide",q),p.addEventListener("pointermove",X,{passive:!0}),p.addEventListener("pointerdown",_,!0),M(),{sync:M,dispose(){if(!y){y=!0,z(),B(),p.removeEventListener("pagehide",q),p.removeEventListener("pointermove",X),p.removeEventListener("pointerdown",_,!0),p.clearTimeout(C);for(let e of S()?.chrome?.tabStrip?.querySelectorAll("[data-presence-dots]")??[])e.remove();d?.draw([]),d=null,m=null,c.setTarget(null),c.releaseTarget()}}}}async function ne({ui:n,first:l,store:c=I,meta:u=null,max:p=j,win:f=window,clock:d}={}){if(!n||typeof l!="function")return null;let m=u??await $();return(Array.isArray(m?.extensions)?m.extensions:[]).includes("grid-awareness-v1")?Q({ui:n,first:l,store:c,max:p,win:f,...d?{clock:d}:{}}):null}export{j as MAX_SHOWN,L as NAME_MS,Q as createGridPresence,J as gridTargetOf,K as peerCursors,ne as startGridPresence};
