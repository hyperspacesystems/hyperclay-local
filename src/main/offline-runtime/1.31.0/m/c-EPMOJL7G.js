import{b as an}from"./c-HAWFNBYG.js";import{c as Ct}from"./c-I45W5PI3.js";import{b as rn,k as ln}from"./c-3BTZGCPI.js";import{a as on}from"./c-AQLFEATB.js";import{b as en}from"./c-R7JZFY7U.js";import{a as sn}from"./c-AQYCG7QW.js";import{b as tn,d as nn}from"./c-XOX2WS2L.js";import{c as Kt}from"./c-PKCCHJ5X.js";import{a as Xt}from"./c-VP4U7NHB.js";import{d as dt}from"./c-Q26ZFMTP.js";import"./c-2NST2CBG.js";import"./c-P7KNDG34.js";import{c as St}from"./c-JN7BZU4M.js";import"./c-7VRRDAPW.js";import"./c-VSIR3TYZ.js";import{m as Yt,v as Jt}from"./c-JPQYG7CW.js";import"./c-EB5Z5W4D.js";import"./c-JFCPW33M.js";import"./c-JOO4GFCL.js";import"./c-2YYDMLNZ.js";import"./c-IQ3UUIZU.js";import"./c-6LR6FKYY.js";import"./c-WRBKEJD4.js";import"./c-VHNSBD2M.js";var yo=/^[a-z][a-z0-9+.-]*:/i,vo=["noindex","nofollow"],wo=["ogTitle","ogDescription","ogImage","ogImageAlt","siteName"],te=e=>e==null?"":String(e),Qe=e=>te(e).trim()!=="",et=e=>e.head||e.querySelector("head"),Ve=(e,t,n)=>Array.from(et(e).querySelectorAll("meta")).filter(o=>te(o.getAttribute(t)).trim().toLowerCase()===n),zt=(e,t)=>Array.from(et(e).querySelectorAll("link")).filter(n=>te(n.getAttribute("rel")).trim().toLowerCase().split(/\s+/).includes(t)),Tt=e=>Array.from(et(e).querySelectorAll("title")),jt=e=>Ve(e,"name","robots"),ze=e=>e.remove();function ht(e,t,n){let o=e.createElement("meta");return o.setAttribute(t,n),et(e).appendChild(o),o}function ko(e,t){let n=e.createElement("link");return n.setAttribute("rel",t),et(e).appendChild(n),n}function Lt(e,t,n,o){(Ve(e,t,n)[0]||ht(e,t,n)).setAttribute("content",o)}function Ze(e,t,{trim:n=!1}={}){let o=a=>Ve(a,e,t);return{find:o,read(a){let p=o(a)[0];return p?te(p.getAttribute("content")):""},write(a,p){let u=o(a),f=te(p);if(!Qe(f)){u.forEach(ze);return}(u[0]||ht(a,e,t)).setAttribute("content",n?f.trim():f),u.slice(1).forEach(ze)}}}var dn=e=>te(e.getAttribute("content")).split(",").map(t=>t.trim()).filter(Boolean);function Eo(e,t){let n=jt(e),o=(n[0]?dn(n[0]):[]).filter(f=>!vo.includes(f.toLowerCase())),a=[];t.index===!1&&a.push("noindex"),t.follow===!1&&a.push("nofollow");let p=a.concat(o);if(!p.length){n.forEach(ze);return}(n[0]||ht(e,"name","robots")).setAttribute("content",p.join(", ")),n.slice(1).forEach(ze)}function cn(e){let t=e==="noindex"?"index":"follow",n=t==="index"?"follow":"index";return{find:jt,read(o){let a=jt(o)[0];return a?!dn(a).some(p=>p.toLowerCase()===e):!0},write(o,a){let p={index:!0,follow:!0};p[t]=!!a,p[n]=Ee[n].read(o),Eo(o,p)}}}var Ao={find:Tt,read(e){let t=Tt(e)[0];return t?te(t.textContent):""},write(e,t){let n=Tt(e),o=te(t);if(!Qe(o)){n.forEach(ze);return}let a=n[0]||e.createElement("title");n.length||et(e).appendChild(a),a.textContent=o,n.slice(1).forEach(ze)}},So={find(e){let t=e.documentElement;return t&&t.hasAttribute("lang")?[t]:[]},read(e){let t=e.documentElement;return t&&t.hasAttribute("lang")?te(t.getAttribute("lang")):""},write(e,t){let n=e.documentElement;if(!n)return;let o=te(t);if(!Qe(o)){n.removeAttribute("lang");return}n.setAttribute("lang",o.trim())}},Co={find:e=>zt(e,"canonical"),read(e){let t=zt(e,"canonical")[0];return t?te(t.getAttribute("href")):""},write(e,t){let n=zt(e,"canonical"),o=te(t);if(!Qe(o)){n.forEach(ze);return}(n[0]||ko(e,"canonical")).setAttribute("href",o.trim()),n.slice(1).forEach(ze)}},pt="clay-seo-title-mode",zo={find:e=>Ve(e,"name",pt),read(e){return Ve(e,"name",pt).some(n=>te(n.getAttribute("content")).trim().toLowerCase()==="custom")?"custom":"derived"},write(e,t){let n=Ve(e,"name",pt);if(te(t).trim().toLowerCase()!=="custom"){n.forEach(ze);return}(n[0]||ht(e,"name",pt)).setAttribute("content","custom"),n.slice(1).forEach(ze)}},Ee={title:Ao,description:Ze("name","description"),lang:So,canonical:Co,index:cn("noindex"),follow:cn("nofollow"),ogTitle:Ze("property","og:title"),ogDescription:Ze("property","og:description"),ogImage:Ze("property","og:image",{trim:!0}),ogImageAlt:Ze("property","og:image:alt"),siteName:Ze("property","og:site_name"),twitterSite:Ze("name","twitter:site"),titleMode:zo},pn=Object.fromEntries(Object.keys(Ee).map(e=>[e,{read:Ee[e].read,write:Ee[e].write}]));function hn(e){let t=e.hostname.toLowerCase();return t==="localhost"||t.endsWith(".localhost")||t==="127.0.0.1"}function Mt(e){try{return new URL(e)}catch{return null}}function It(e){return e.protocol==="http:"||e.protocol==="https:"}function fn(e){let t=e.location&&e.location.href||e.URL||e.baseURI||"",n=Mt(t);return!n||!It(n)||hn(n)?"":n.origin+n.pathname}function un(e){let t=te(e).trim();if(!t)return"";let n=Mt(t);return!n||!It(n)?"Enter a full http: or https: address.":hn(n)?"A localhost address cannot be a canonical URL.":""}function To(e,t){let n=te(e).trim();if(!n)return"";if(yo.test(n)){let o=Mt(n);return!o||!It(o)?"Use an http: or https: image address.":""}if(t)try{new URL(n,t)}catch{return"Use an http: or https: image address."}return""}function mn(e,t){let n=("canonical"in t?te(t.canonical).trim():Ee.canonical.read(e)).trim();return n&&!un(n)?n:""}function Lo(e,t,n){let o=wo.some(f=>f in t&&Qe(t[f])),a="canonical"in t&&Qe(t.canonical);if(!o&&!a&&!("ogImage"in t)&&typeof n!="boolean")return;if(o||a){Ve(e,"property","og:type").length||Lt(e,"property","og:type","website");let f=mn(e,t)||fn(e);f&&Lt(e,"property","og:url",f)}let p="ogImage"in t?t.ogImage:Ee.ogImage.read(e),u=typeof n=="boolean"?n:Qe(p);Lt(e,"name","twitter:card",u?"summary_large_image":"summary")}function Nt(e){let t={},n={};for(let o of Object.keys(Ee)){let a=Ee[o];t[o]=a.read(e),n[o]=a.find(e).length>0}return{values:t,present:n}}function ft(e,t,{largeImage:n}={}){let o=t||{},a=Object.keys(Ee).filter(w=>w in o),p={};if(a.includes("canonical")){let w=un(o.canonical);w&&(p.canonical=w)}if(a.includes("ogImage")){let w=mn(e,o)||fn(e),m=To(o.ogImage,w);m&&(p.ogImage=m)}if(Object.keys(p).length)return{normalized:[],errors:p};let u=[],f=new Set;for(let w of a){let m=Ee[w].find;m(e).length>1&&!f.has(m)&&(f.add(m),u.push(w))}for(let w of a)Ee[w].write(e,o[w]);return Lo(e,o,n),{normalized:u,errors:{}}}var y={modes:"Preview image",modeShare:"Template",modeUpload:"Upload image",modeNone:"None",names:{"split-folio":"Split Folio",scoreboard:"Scoreboard","index-card":"Index Card",specimen:"Specimen","leaf-frame":"Leaf Frame","dot-ribbon":"Dot Ribbon",bookplate:"Bookplate"},tagDefault:"Default",tagEdited:"Edited",previousDesign:"Previous design",nextDesign:"Next design",headDefault:"Default design",headLarge:"Large image card \xB7 1.91:1",headSummary:"Summary card",headBusy:"Making image\u2026",headFailed:"Image failed",noteDefault:"Links show this default design until you pick one.",noteHeadline:"Click the headline to change it.",noteHeadlineChanged:"Headline changed for the share image only.",syncWithPage:"Sync with page",noteBusy:"Links keep the last image until the new one is ready.",busyLabel:"Making the share image",noteOnExport:"The image is made when this file is exported.",noteUpload:"Your own image is used instead of the share image. The design is kept if you switch back.",noteNone:"Shared links show the title and description with no image.",noExtension:"This host can't make share images. Hyperclay and HTML Clay can.",photoNote:"Only used in the share image, never added to the page.",photoNone:"No photo",photoNoneNote:"The page's own image is used. Without one the card shows text only.",photoUpload:"Upload photo",photoReplace:"Replace",photoRemove:"Remove",photoUploaded:"Card photo",photoFailed:{"too-large":"The photo is larger than 10 MB.","unsupported-type":"The photo must be a JPEG, PNG or WebP image.",other:"The photo could not be uploaded. Try again."},editCode:"Edit HTML and CSS",editorHeading:"Card HTML and CSS",tabHtml:"HTML",tabCss:"CSS",resetTo:e=>`Reset to ${e}`,editorNote:"Changes show in the preview as you type. The title and description fields come back when you close the editor.",failTitle:"The share image could not be made.",failTail:"Links keep showing the last image that worked.",failReason:{"render-timeout":"The image took too long to make.","render-failed":"Something in the card stopped the image from being made.","too-large":"The image came out too large to store.","photo-missing":"The card photo is missing or is not an image.","empty-card":"The card's HTML and CSS made an empty card.","image-deleted":"The share image was deleted from this file's uploads.",other:"The host could not make it."}};var jo=/[\t\n\f\r ]+/g,Mo=/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g,bn=new Set(["SCRIPT","STYLE","TEMPLATE","NOSCRIPT","TITLE","DESC"]),Io=new Set(["not","has","nth-child","nth-last-child","nth-of-type","nth-last-of-type","first-child","last-child","first-of-type","last-of-type","only-child","only-of-type","root"]),No=["share-field","share-text","share-count","share-src"],Ro=["title","description","image","site"],Oe=/^\/_\/uploads\/[^?#]+\/share-image-[0-9a-f]{8,64}\.png$/;function Ut(e){let t=String(e??"").trim();return t.startsWith("/_/uploads/")&&!t.startsWith("//")||/^data:image\//i.test(t)}function We(e){return String(e??"").replace(jo," ").replace(Mo,"")}function Ho(e){let t=0;for(let n of String(e))t+=1;return t}function Uo(e){let t=Ho(e);return t<45?"sm":t<=90?"md":"lg"}function $e(e){return String(e.tagName||e.nodeName||"").toUpperCase()}function Ht(e){let t="",n=o=>{for(let a=o.firstChild;a;a=a.nextSibling)a.nodeType===3?t+=a.data:a.nodeType===1&&$e(a)==="BR"?t+=" ":a.nodeType===1&&!bn.has($e(a))&&n(a)};return n(e),We(t)}function mt(e){let t=String(e??"").trim();if(!t)return"empty selector";let n=null,o=0;for(let a=0;a<t.length;a++){let p=t[a];if(n){p==="\\"?a++:p===n&&(n=null);continue}if(p==='"'||p==="'"){n=p;continue}if(p==="["){o++;continue}if(p==="]"){o--;continue}if(!o&&p===":"){if(t[a+1]===":")return"pseudo-elements are not allowed";let u=/^[a-zA-Z-]+/.exec(t.slice(a+1)),f=u?u[0].toLowerCase():"";if(!Io.has(f))return":"+f+" is not in the share-image selector subset";if(f==="has"&&/^\(\s*[>+~]/.test(t.slice(a+4)))return":has() with a leading combinator is not in the share-image selector subset"}}return null}function ot(e){return e.filter(t=>!(t.closest&&t.closest("template")))}function Rt(e,t){if(mt(t))return null;try{return ot(Array.from(e.querySelectorAll(t)))}catch{return null}}function ut(e,t,n){for(let o of ot(Array.from(e.querySelectorAll("head meta"))))if(String(o.getAttribute(t)||"").trim().toLowerCase()===n)return We(o.getAttribute("content"));return""}function gn(e,t){for(let n of ot(Array.from(e.querySelectorAll(t))).filter(o=>!o.closest("[hidden]"))){let o=Ht(n);if(o)return o}return""}function le(e){let t=e.head||e.querySelector("head");if(!t)return null;for(let n=t.firstElementChild;n;n=n.nextElementSibling)if($e(n)==="TEMPLATE"&&n.hasAttribute("share-image"))return n;return null}function Ot(e){for(let t of ot(Array.from(e.querySelectorAll("head meta")))){if(String(t.getAttribute("property")||"").trim().toLowerCase()!=="og:image")continue;let n=We(t.getAttribute("content"));if(n&&!Oe.test(n))return n}return""}function Dt(e,t=Ut){for(let n of ot(Array.from(e.querySelectorAll("body img[src]"))).filter(o=>!o.closest("[hidden]"))){let o=String(n.getAttribute("src")||"").trim();if(o&&!Oe.test(o)&&t(o))return o}return""}function Oo(e,{fileName:t="",site:n="",imageAllowed:o=Ut}={}){let a=String(t).replace(/\.(html?|htmlclay)$/i,""),p=ut(e,"property","og:title")||gn(e,"body h1")||We((e.querySelector("head title")||e.querySelector("title"))?.textContent)||gn(e,"body h2")||We(a),u=ut(e,"property","og:description")||ut(e,"name","description"),f=ut(e,"property","og:site_name")||We(n);return{title:p,description:u,image:Dt(e,o),site:f}}function xn(e){return e.content||e}function Do(e){let t=xn(e);return Array.from(t.querySelectorAll(No.map(n=>"["+n+"]").join(","))).filter(n=>{let o=n.closest?n.closest("template"):null;return!o||o===e})}function yn(e,t){let n=new Map;return o=>(n.has(o)||n.set(o,t&&t[o]?le(e("<!doctype html><html><head>"+t[o]+"</head><body></body></html>")):null),n.get(o))}function vn(e){for(let t=e.firstChild;t;t=t.nextSibling){if(t.nodeType!==1)continue;if($e(t)==="H1")return t;if($e(t)==="TEMPLATE")continue;let n=vn(t);if(n)return n}return null}function Fo(e,t,n){let o=vn(xn(e));if(!o)return null;let a=new Map(t.map((f,w)=>[f,n[w]])),p="",u=f=>{let w=a.get(f);if(w){!w.hidden&&"text"in w&&(p+=w.text);return}for(let m=f.firstChild;m;m=m.nextSibling)m.nodeType===3?p+=m.data:m.nodeType===1&&$e(m)==="BR"?p+=" ":m.nodeType===1&&!bn.has($e(m))&&u(m)};return u(o),We(p)}function wn(e,t={}){let n=t.template||le(e),o=t.imageAllowed||Ut,a=Ot(e);if(a)return{mode:"hand-set",image:a};let p=n?String(n.getAttribute("share-image")||"").trim().toLowerCase():"";if(n&&n.hasAttribute("disabled"))return{mode:"none",starter:p};let u=Oo(e,{...t,imageAllowed:o}),f=n?p:u.image?"split-folio":"leaf-frame",w=n||(t.starterTemplate?t.starterTemplate(f):null),m=[],W=[],F=!1,J=!1,D=w?Do(w):null;(D||[]).forEach((S,j)=>{let P=Ht(S),T,Z="";if(S.hasAttribute("share-field")){T="field";let R=String(S.getAttribute("share-field")).trim().toLowerCase();if(Ro.includes(R)||W.push({i:j,attr:"share-field",value:R,reason:"unknown field"}),Z=u[R]||"",R==="image"){F=!0,Z||(J=!0),m.push({i:j,kind:T,field:R,src:Z,hidden:!Z});return}}else if(S.hasAttribute("share-text")){T="text";let R=S.getAttribute("share-text"),O=Rt(e,R);O||W.push({i:j,attr:"share-text",value:R,reason:mt(R)||"invalid selector"}),Z=O&&O.length?Ht(O[0]):""}else if(S.hasAttribute("share-count")){T="count";let R=S.getAttribute("share-count"),O=Rt(e,R);O||W.push({i:j,attr:"share-count",value:R,reason:mt(R)||"invalid selector"}),Z=O&&O.length?String(O.length):""}else{T="src";let R=S.getAttribute("share-src"),O=Rt(e,R);O||W.push({i:j,attr:"share-src",value:R,reason:mt(R)||"invalid selector"});let V=O&&O.length?String(O[0].getAttribute("src")||"").trim():"";V&&!o(V)&&W.push({i:j,attr:"share-src",value:V,reason:"image is not on this host"});let $=V&&o(V)?V:"";m.push({i:j,kind:T,src:$,hidden:!$});return}let Q=Z||P;m.push({i:j,kind:T,text:Q,hidden:!Q})});let se=w?Fo(w,D,m):null,K={"data-title-size":Uo(se??u.title)};F&&J&&(K["data-missing-image"]="");let v=!!(w&&w.hasAttribute("inherit-styles"));return{mode:n?"card":"default",starter:f,fields:u,slots:m,hostAttrs:K,inherit:v,problems:W}}var kn=["split-folio","scoreboard","index-card","specimen","leaf-frame","dot-ribbon","bookplate"],gt={"split-folio":`<template share-image="split-folio">
  <style>
    :host { --card-ground: #F0ECE4; --card-ink: #1F1D1A; --card-muted: #67625A; --card-line: #CFC8BB;
      background: var(--card-ground); color: var(--card-ink); display: grid; grid-template-columns: 56% 44%; font-family: var(--share-page-font-body, system-ui, sans-serif), "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"; }
    .text { display: flex; flex-direction: column; padding: 64px 60px 64px 72px; min-width: 0; }
    .site { font: 500 22px/1 var(--share-page-font-mono, ui-monospace, "SF Mono", Menlo, monospace); letter-spacing: .04em; color: var(--card-muted); }
    .site::before { content: ""; display: inline-block; width: 14px; height: 14px; margin-right: 14px; vertical-align: -1px; background: var(--share-page-accent, #8C4633); }
    .main { margin: auto 0; padding-top: 28px; }
    h1 { margin: 0; font: 600 66px/1.04 var(--share-page-font-heading, "Iowan Old Style", Georgia, serif), "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"; letter-spacing: -.015em; text-wrap: balance; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
    :host([data-title-size="md"]) h1 { font-size: 52px; }
    :host([data-title-size="lg"]) h1 { font-size: 42px; line-height: 1.1; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 5; overflow: hidden; }
    p { margin: 22px 0 0; font-size: 26px; line-height: 1.4; color: var(--card-muted); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
    .art { position: relative; border-inline-start: 1px solid var(--card-line); overflow: hidden; }
    .art img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    :host([data-missing-image]) { grid-template-columns: 1fr; }
    :host([data-missing-image]) .art { display: none; }
    :host([data-missing-image]) .text { padding: 72px 96px 76px; }
    :host([data-missing-image]) h1 { font-size: 80px; }
    :host([data-missing-image][data-title-size="md"]) h1 { font-size: 62px; }
    :host([data-missing-image][data-title-size="lg"]) h1 { font-size: 50px; }
  </style>
  <div class="text">
    <span class="site" share-field="site"></span>
    <div class="main">
      <h1 share-field="title" dir="auto"></h1>
      <p share-field="description" dir="auto"></p>
    </div>
  </div>
  <div class="art"><img share-field="image" alt=""></div>
</template>`,scoreboard:`<template share-image="scoreboard">
    <style>
      :host {
        --card-ground: #22252a;
        --card-ink: #ebe6dc;
        --card-muted: #9e988d;
        --card-rule: #3a3f47;
        --card-accent: color-mix(in oklab, var(--share-page-accent, #d49a6a) 58%, #ebe6dc);

        box-sizing: border-box;
        width: 1200px;
        height: 630px;
        overflow: hidden;
        background-color: var(--card-ground);
        color: var(--card-ink);
        padding: 52px 72px 56px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        font-family: var(--share-page-font-body, "Plus Jakarta Sans", system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji");
      }
      *, *::before, *::after { box-sizing: border-box; }
      [hidden] { display: none !important; }
      :host(:dir(rtl)) * { letter-spacing: normal !important; }

      .top {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
      }
      .site {
        font-size: 24px;
        line-height: 1.2;
        color: var(--card-muted);
        font-weight: 500;
      }
      .upper {
        display: flex;
        flex-direction: column;
        gap: 14px;
        margin-block: auto;
        padding-block: 16px;
      }
      h1 {
        margin: 0;
        font-family: var(--share-page-font-heading, "Newsreader", Georgia, serif, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji");
        font-weight: 600;
        font-size: 66px;
        line-height: 1.09;
        padding-block: 0.03em;
        text-align: start;
        text-wrap: balance;
        overflow-wrap: anywhere;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
        overflow: hidden;
      }
      :host([data-title-size="md"]) h1 { font-size: 52px; line-height: 1.11; }
      :host([data-title-size="lg"]) h1 { font-size: 42px; line-height: 1.13; }

      p {
        margin: 0;
        font-size: 26px;
        line-height: 1.35;
        color: var(--card-muted);
        text-align: start;
        max-width: 960px;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 1;
        overflow: hidden;
      }
      .counts {
        padding-top: 28px;
        display: flex;
        align-items: flex-start;
      }
      .stat {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding-inline-end: 40px;
      }
      .stat + .stat {
        padding-inline-start: 40px;
        border-inline-start: 1px solid var(--card-rule);
      }
      .stat:has(.num[hidden]) {
        display: none;
      }
      .num {
        font-family: var(--share-page-font-mono, "JetBrains Mono", ui-monospace, monospace, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji");
        font-variant-numeric: tabular-nums;
        font-size: 66px;
        line-height: 1;
        font-weight: 600;
        color: var(--card-accent);
        text-align: start;
      }
      .lbl {
        font-size: 24px;
        line-height: 1.2;
        color: var(--card-muted);
        text-align: start;
      }
    </style>
    <div class="top">
      <span class="site" share-field="site" dir="auto"></span>
    </div>
    <div class="upper">
      <h1 share-field="title" dir="auto"></h1>
      <p share-field="description" dir="auto"></p>
    </div>
    <div class="counts">
      <div class="stat">
        <b class="num" share-count="[item]:not([data-done]), [data-item]:not([data-done])"></b>
        <span class="lbl" share-text="[data-label-active]" dir="auto">Active</span>
      </div>
      <div class="stat">
        <b class="num" share-count="[item][data-done], [data-item][data-done]"></b>
        <span class="lbl" share-text="[data-label-done]" dir="auto">Completed</span>
      </div>
      <div class="stat">
        <b class="num" share-text="[data-stat-extra]"></b>
        <span class="lbl" share-text="[data-label-extra]" dir="auto">Total</span>
      </div>
    </div>
  </template>`,"index-card":`<template share-image="index-card">
    <style>
      :host {
        --card-border-mat: #dfd8c8;
        --card-ground: #f8f4ea;
        --card-ink: #21201d;
        --card-muted: #625c51;
        --card-rule: #cbc3b2;
        --card-head-rule: color-mix(in oklab, var(--share-page-accent, #b05540) 58%, #cfc5b4);

        box-sizing: border-box;
        width: 1200px;
        height: 630px;
        overflow: hidden;
        background-color: var(--card-border-mat);
        color: var(--card-ink);
        padding: 34px;
        font-family: var(--share-page-font-body, "Plus Jakarta Sans", system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji");
      }
      *, *::before, *::after { box-sizing: border-box; }
      [hidden] { display: none !important; }
      :host(:dir(rtl)) * { letter-spacing: normal !important; }

      .card {
        width: 100%;
        height: 100%;
        background-color: var(--card-ground);
        border: 1px solid var(--card-rule);
        display: flex;
        flex-direction: column;
      }
      .meta {
        padding: 26px 52px 20px;
        border-bottom: 2px solid var(--card-head-rule);
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 24px;
        font-family: var(--share-page-font-mono, "JetBrains Mono", ui-monospace, monospace, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji");
        font-size: 24px;
        line-height: 1.2;
        color: var(--card-muted);
      }
      .body {
        flex: 1;
        padding: 40px 52px 44px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 22px;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='48'%3E%3Cline x1='0' y1='47.5' x2='12' y2='47.5' stroke='%23e7e0d0' stroke-width='1'/%3E%3C/svg%3E");
        background-position: 0 8px;
      }
      h1 {
        margin: 0;
        font-family: var(--share-page-font-heading, "Newsreader", Georgia, serif, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji");
        font-weight: 600;
        font-size: 64px;
        line-height: 1.12;
        padding-block: 0.03em;
        text-align: start;
        text-wrap: balance;
        overflow-wrap: anywhere;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
        overflow: hidden;
      }
      :host([data-title-size="md"]) h1 { font-size: 50px; line-height: 1.14; }
      :host([data-title-size="lg"]) h1 { font-size: 42px; line-height: 1.15; }

      p {
        margin: 0;
        font-size: 27px;
        line-height: 1.42;
        color: var(--card-muted);
        text-align: start;
        max-width: 960px;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        overflow: hidden;
      }
    </style>
    <div class="card">
      <div class="meta">
        <span share-field="site" dir="auto"></span>
        <span share-text="[data-ref]" dir="auto">INDEX // HTML</span>
      </div>
      <div class="body">
        <h1 share-field="title" dir="auto"></h1>
        <p share-field="description" dir="auto"></p>
      </div>
    </div>
  </template>`,specimen:`<template share-image="specimen">
  <style>
    :host { --card-ground: #ECEDE8; --card-ink: #1F2328; --card-muted: #5F656C; --card-line: #1F2328;
      background: var(--card-ground); color: var(--card-ink); padding: 40px; font-family: var(--share-page-font-body, system-ui, sans-serif), "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"; }
    .sheet { height: 100%; box-sizing: border-box; border: 1.5px solid var(--card-line); display: grid; grid-template-rows: 88px 1fr; }
    .cells { display: grid; grid-template-columns: 1fr auto auto; border-bottom: 1.5px solid var(--card-line); }
    .cell { display: flex; align-items: center; gap: 14px; padding: 0 28px; font: 500 21px/1 var(--share-page-font-mono, ui-monospace, "SF Mono", Menlo, monospace); color: var(--card-muted); letter-spacing: .03em; border-inline-start: 1px solid var(--card-line); white-space: nowrap; }
    .cell:first-child { border-inline-start: 0; }
    .cell:has(> [share-count][hidden]) { display: none; }
    .swatch { width: 40px; height: 40px; background: var(--share-page-accent, #3B6E8F); }
    .main { display: flex; flex-direction: column; justify-content: flex-end; padding: 40px 56px 48px; min-height: 0; }
    h1 { margin: 0; font: 600 72px/1.03 var(--share-page-font-heading, "Iowan Old Style", Georgia, serif), "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"; letter-spacing: -.02em; text-wrap: balance; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
    :host([data-title-size="md"]) h1 { font-size: 56px; }
    :host([data-title-size="lg"]) h1 { font-size: 44px; }
    p { margin: 20px 0 0; font-size: 26px; line-height: 1.4; color: var(--card-muted); max-width: 900px; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
    :host([data-title-size="lg"]) p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 1; overflow: hidden; }
  </style>
  <div class="sheet">
    <div class="cells">
      <span class="cell" share-field="site"></span>
      <span class="cell"><span share-count="main li"></span> items</span>
      <span class="cell"><span class="swatch"></span></span>
    </div>
    <div class="main">
      <h1 share-field="title" dir="auto"></h1>
      <p share-field="description" dir="auto"></p>
    </div>
  </div>
</template>`,"leaf-frame":`<template share-image="leaf-frame">
  <style>
    :host { --card-ground: var(--share-page-bg, #F3EEE5); --card-ink: var(--share-page-text, #221F1B); --card-orn: var(--share-page-accent, #8A5A3B); --card-muted: color-mix(in oklab, var(--card-ink) 64%, var(--card-ground));
      background: var(--card-ground); color: var(--card-ink); font-family: var(--share-page-font-body, system-ui, sans-serif), "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"; padding: 34px; }
    .frame { position: relative; height: 100%; border: 2px solid var(--card-orn); padding: 8px; }
    .inner { height: 100%; border: 1px solid var(--card-orn); display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 56px 110px; gap: 22px; }
    .leaf { position: absolute; left: 50%; width: 260px; height: 70px; margin-left: -146px; color: var(--card-orn); background: var(--card-ground); padding: 0 16px; box-sizing: content-box; }
    .leaf.top { top: -35px; } .leaf.bot { bottom: -35px; }
    h1 { margin: 0; font: 600 72px/1.06 var(--share-page-font-heading, "Iowan Old Style", Georgia, serif), "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"; letter-spacing: -.012em; text-wrap: balance; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; padding-block: .04em; }
    :host([data-title-size="md"]) h1 { font-size: 56px; }
    :host([data-title-size="lg"]) h1 { font-size: 44px; line-height: 1.12; -webkit-line-clamp: 4; }
    p { margin: 0; font-size: 26px; line-height: 1.4; color: var(--card-muted); text-wrap: pretty; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
    :host([data-title-size="lg"]) p { -webkit-line-clamp: 1; }
    .site { font: 500 22px/1.2 var(--share-page-font-mono, ui-monospace, "SF Mono", Menlo, monospace); letter-spacing: .04em; color: var(--card-muted); }
  </style>
  <div class="frame">
    <svg class="leaf top" viewBox="0 0 240 64" fill="currentColor" aria-hidden="true"><path d="M120 2 Q131 18 120 29 Q109 18 120 2Z"></path><path d="M120 62 Q131 46 120 35 Q109 46 120 62Z"></path><path d="M14 32 Q70 20 113 32 Q70 44 14 32Z"></path><path d="M226 32 Q170 20 127 32 Q170 44 226 32Z"></path></svg>
    <div class="inner">
      <h1 share-field="title" dir="auto"></h1>
      <p share-field="description" dir="auto"></p>
      <span class="site" share-field="site"></span>
    </div>
    <svg class="leaf bot" viewBox="0 0 240 64" fill="currentColor" aria-hidden="true"><path d="M120 2 Q131 18 120 29 Q109 18 120 2Z"></path><path d="M120 62 Q131 46 120 35 Q109 46 120 62Z"></path><path d="M14 32 Q70 20 113 32 Q70 44 14 32Z"></path><path d="M226 32 Q170 20 127 32 Q170 44 226 32Z"></path></svg>
  </div>
</template>`,"dot-ribbon":`<template share-image="dot-ribbon">
  <style>
    :host { --card-ground: var(--share-page-bg, #F3EEE5); --card-ink: var(--share-page-text, #221F1B); --card-orn: var(--share-page-accent, #8A5A3B); --card-muted: color-mix(in oklab, var(--card-ink) 64%, var(--card-ground));
      background: var(--card-ground); color: var(--card-ink); font-family: var(--share-page-font-body, system-ui, sans-serif), "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"; display: flex; flex-direction: column; padding: 64px 72px 56px; }
    .site { font: 500 22px/1.2 var(--share-page-font-mono, ui-monospace, "SF Mono", Menlo, monospace); letter-spacing: .04em; color: var(--card-muted); }
    .main { margin: auto 0; display: flex; flex-direction: column; gap: 22px; max-width: 1000px; }
    h1 { margin: 0; font: 600 80px/1.06 var(--share-page-font-heading, "Iowan Old Style", Georgia, serif), "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"; letter-spacing: -.012em; text-wrap: balance; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; padding-block: .04em; }
    :host([data-title-size="md"]) h1 { font-size: 60px; }
    :host([data-title-size="lg"]) h1 { font-size: 44px; line-height: 1.12; -webkit-line-clamp: 4; }
    p { margin: 0; font-size: 26px; line-height: 1.4; color: var(--card-muted); text-wrap: pretty; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
    :host([data-title-size="lg"]) p { -webkit-line-clamp: 1; }
    .orn { display: block; width: 100%; height: 32px; color: var(--card-orn); flex: none; }
  </style>
  <span class="site" share-field="site"></span>
  <div class="main"><h1 share-field="title" dir="auto"></h1><p share-field="description" dir="auto"></p></div>
  <svg class="orn" viewBox="0 0 1056 32" fill="currentColor" aria-hidden="true"><circle cx="16.0" cy="16" r="3.0"></circle><circle cx="80.0" cy="16" r="5.3"></circle><circle cx="144.0" cy="16" r="7.6"></circle><circle cx="208.0" cy="16" r="9.7"></circle><circle cx="272.0" cy="16" r="11.5"></circle><circle cx="336.0" cy="16" r="13.0"></circle><circle cx="400.0" cy="16" r="14.1"></circle><circle cx="464.0" cy="16" r="14.8"></circle><circle cx="528.0" cy="16" r="15.0"></circle><circle cx="592.0" cy="16" r="14.8"></circle><circle cx="656.0" cy="16" r="14.1"></circle><circle cx="720.0" cy="16" r="13.0"></circle><circle cx="784.0" cy="16" r="11.5"></circle><circle cx="848.0" cy="16" r="9.7"></circle><circle cx="912.0" cy="16" r="7.6"></circle><circle cx="976.0" cy="16" r="5.3"></circle><circle cx="1040.0" cy="16" r="3.0"></circle></svg>
</template>`,bookplate:`<template share-image="bookplate">
  <style>
    :host { --card-ground: var(--share-page-bg, #F3EEE5); --card-ink: var(--share-page-text, #221F1B); --card-orn: var(--share-page-accent, #8A5A3B); --card-muted: color-mix(in oklab, var(--card-ink) 64%, var(--card-ground));
      background: var(--card-ground); color: var(--card-ink); font-family: var(--share-page-font-body, system-ui, sans-serif), "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"; --card-plate: var(--card-ground); background: color-mix(in oklab, var(--card-orn) 22%, var(--card-ground)); display: grid; place-items: center; }
    .plate { position: absolute; left: 98px; top: 78px; width: 1004px; height: 474px; color: var(--card-orn); }
    .inner { position: relative; width: 860px; height: 400px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 20px; }
    .site { font: 500 22px/1.2 var(--share-page-font-mono, ui-monospace, "SF Mono", Menlo, monospace); letter-spacing: .04em; color: var(--card-muted); }
    .site { display: flex; align-items: center; gap: 16px; }
    .site::before, .site::after { content: ""; width: 9px; height: 9px; background: var(--card-orn); transform: rotate(45deg); }
    h1 { margin: 0; font: 600 68px/1.06 var(--share-page-font-heading, "Iowan Old Style", Georgia, serif), "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"; letter-spacing: -.012em; text-wrap: balance; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; padding-block: .04em; }
    :host([data-title-size="md"]) h1 { font-size: 52px; }
    :host([data-title-size="lg"]) h1 { font-size: 42px; line-height: 1.12; -webkit-line-clamp: 4; }
    p { margin: 0; font-size: 26px; line-height: 1.4; color: var(--card-muted); text-wrap: pretty; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
    :host([data-title-size="lg"]) p { -webkit-line-clamp: 1; }
  </style>
  <svg class="plate" viewBox="-2 -2 1004 474" aria-hidden="true"><g fill="var(--card-plate)" stroke="currentColor" stroke-width="2.5"><path transform="translate(0 0)" d="M34 0 H966 A34 34 0 0 0 1000 34 V436 A34 34 0 0 0 966 470 H34 A34 34 0 0 0 0 436 V34 A34 34 0 0 0 34 0Z"></path></g><g fill="none" stroke="currentColor" stroke-width="1.2"><path transform="translate(12 12)" d="M29.2 0 H946.8 A29.2 29.2 0 0 0 976 29.2 V416.8 A29.2 29.2 0 0 0 946.8 446 H29.2 A29.2 29.2 0 0 0 0 416.8 V29.2 A29.2 29.2 0 0 0 29.2 0Z"></path></g></svg>
  <div class="inner">
    <h1 share-field="title" dir="auto"></h1>
    <p share-field="description" dir="auto"></p>
    <span class="site" share-field="site"></span>
  </div>
</template>`};function En(e){return e?"split-folio":"leaf-frame"}var yt=kn,bt=["share-field","share-text","share-count","share-src"],zn=["og:image","twitter:image"],Tn=["og:image:width","og:image:height","og:image:type"];function Ae(e){let t=document.createElement("template");t.innerHTML=String(e||"").trim();let n=t.content.firstElementChild;return n&&n.localName==="template"&&n.hasAttribute("share-image")?n:null}var Po=e=>String(e.getAttribute("share-image")||"").trim().toLowerCase(),nt=e=>gt[e]||"";function Ln(e=document){let t=le(e);if(!t)return null;let n=t.cloneNode(!0);return n.removeAttribute("disabled"),{name:Po(t),draft:n.outerHTML,disabled:t.hasAttribute("disabled")}}function An(e){let t=e.cloneNode(!0),n=a=>{let p=[...a.attributes].map(u=>[u.name,u.value]).sort(([u],[f])=>u<f?-1:u>f?1:0);for(let[u]of p)a.removeAttribute(u);for(let[u,f]of p)a.setAttribute(u,f)},o=a=>{for(let p of a.querySelectorAll("*"))n(p),p.localName==="template"&&o(p.content)};return n(t),o(t.content),t.outerHTML.replace(/\s+/g," ").replace(/>\s+</g,"><").trim()}function vt(e,t){let n=Ae(e),o=Ae(t);return!!n&&!!o&&An(n)===An(o)}function jn(e,t){let n=Ae(e);return n?(t(n.content),n.outerHTML):e}function Ft(e){for(let t of e.children){if(t.localName==="h1")return t;if(t.localName==="template")continue;let n=Ft(t);if(n)return n}return null}var Bo=e=>bt.some(t=>e.hasAttribute(t));function Pt(e){let t=Ae(e),n=t&&Ft(t.content);return n&&!Bo(n)?n.textContent:null}function wt(e,t){return jn(e,n=>{let o=Ft(n);if(o)if(t==null){for(let a of bt)o.removeAttribute(a);o.setAttribute("share-field","title"),o.textContent=""}else{for(let a of bt)o.removeAttribute(a);o.textContent=t}})}var Sn=e=>!bt.some(t=>e.hasAttribute(t)),_o=/\/share-photo-[0-9a-f]{16}\.(?:jpg|png)$/;function Bt(e){if(!e)return null;let t=[...e.querySelectorAll("img")];return t.find(n=>String(n.getAttribute("share-field")||"").trim().toLowerCase()==="image")||t.find(n=>Sn(n)&&_o.test(n.getAttribute("src")||""))||t.find(Sn)||null}var _t=e=>!!Bt(Ae(e)?.content);function Mn(e){let t=Bt(Ae(e)?.content);return t&&!t.hasAttribute("share-field")&&t.getAttribute("src")||""}function kt(e,t){return jn(e,n=>{let o=Bt(n);o&&(t?(o.removeAttribute("share-field"),o.setAttribute("src",t)):(o.setAttribute("share-field","image"),o.removeAttribute("src")))})}function In(e,t){let n=nt(e);return!!n&&!vt(kt(wt(t,null),""),n)}function Cn(e){let t=String(e).replace(/^\s*\n/,"").replace(/\s+$/,"").split(`
`),n=t.filter(a=>a.trim()).map(a=>a.match(/^ */)[0].length),o=n.length?Math.min(...n):0;return t.map(a=>a.slice(o)).join(`
`)}function qt(e){let t=Ae(e);if(!t)return{html:"",css:""};let n=[...t.content.children].find(a=>a.localName==="style"),o=n?n.textContent:"";return n&&n.remove(),{html:Cn(t.innerHTML),css:Cn(o)}}function Nn(e,{html:t,css:n}){let o=Ae(e);if(!o)return e;if(o.innerHTML=`
`+t+`
`,String(n).trim()){let a=document.createElement("style");a.textContent=`
`+n+`
`,o.content.prepend(a)}return o.outerHTML}function Rn(e,t,{disabled:n=!1}={}){let o=Ae(t);if(!o||!e.head)return!1;let a=e.importNode(o,!0);a.toggleAttribute("disabled",n);let p=le(e);return p?p.replaceWith(a):e.head.append(a),!0}function Hn(e,t){let n=le(e);return n?(n.toggleAttribute("disabled",t),!0):!1}var tt=e=>String(e.getAttribute("property")||e.getAttribute("name")||"").trim().toLowerCase(),xt=e=>String(e.getAttribute("content")||"").trim(),Un=e=>e.head?[...e.head.children].filter(t=>t.localName==="meta"):[];function at(e){let t=Un(e),n=t.some(o=>tt(o)==="og:image"&&Oe.test(xt(o)));return t.filter(o=>zn.includes(tt(o))&&Oe.test(xt(o))||n&&Tn.includes(tt(o)))}function Ye(e){let t=Un(e),n=a=>xt(a)&&!Oe.test(xt(a)),o=t.some(a=>tt(a)==="og:image"&&n(a));return t.filter(a=>zn.includes(tt(a))&&n(a)||o&&Tn.includes(tt(a)))}function On(e){for(let t of e)t.remove();return e.length}var qo=["fonts.googleapis.com","fonts.gstatic.com","fonts.bunny.net"];function Gt(e,t=qo){let n=e.defaultView,o={"#ffffff":"#F6F7F9","#000000":"#0B0C13"},a=new Set(["serif","sans-serif","monospace","cursive","fantasy","system-ui","ui-serif","ui-sans-serif","ui-monospace","ui-rounded","emoji","math","fangsong"]),p="*,*::before,*::after{box-sizing:border-box}[hidden]{display:none !important}",u=null,f=i=>n.getComputedStyle(i);function w(i){let s=/rgba?\(([^)]+)\)/.exec(i||"");if(!s)return null;let c=s[1].split(/[ ,\/]+/).filter(Boolean).map(Number);return{r:c[0],g:c[1],b:c[2],a:c.length>3?c[3]:1}}let m=i=>"#"+[i.r,i.g,i.b].map(s=>Math.round(s).toString(16).padStart(2,"0")).join(""),W=i=>(i/=255,i<=.03928?i/12.92:Math.pow((i+.055)/1.055,2.4)),F=i=>.2126*W(i.r)+.7152*W(i.g)+.0722*W(i.b),J=(i,s)=>{let c=F(i),d=F(s);return(Math.max(c,d)+.05)/(Math.min(c,d)+.05)},D=(i,s,c)=>({r:i.r+(s.r-i.r)*c,g:i.g+(s.g-i.g)*c,b:i.b+(s.b-i.b)*c,a:1});function se(i,s,c){if(J(i,s)>=c)return i;let d=F(s)>.4?{r:11,g:12,b:19}:{r:246,g:247,b:249};for(let g=.1;g<=1.0001;g+=.1){let C=D(i,d,g);if(J(C,s)>=c)return C}return d}let K=i=>o[i.toLowerCase()]||i;function v(){if(u)return u;let i=e.createElement("iframe");i.setAttribute("style","position:absolute;width:0;height:0;border:0;visibility:hidden"),e.documentElement.appendChild(i);let s=i.contentDocument;s.open(),s.write('<!doctype html><html><body><h1>x</h1><code>x</code><a href="#">x</a><button>x</button></body></html>'),s.close();let c=(d,g)=>i.contentWindow.getComputedStyle(s.querySelector(d)).getPropertyValue(g);return u={h1:c("h1","font-family"),body:c("body","font-family"),mono:c("code","font-family"),color:c("body","color"),link:c("a","color"),buttonBg:c("button","background-color")},i.remove(),u}function S(i){for(let s of e.querySelectorAll(i))if(!s.closest("template")&&!s.closest("[hidden]"))return s;return null}function j(){let i=new Set,s=C=>{for(let N of C){if(N.cssRules&&!N.selectorText)try{s(N.cssRules)}catch{}if(N.styleSheet)try{s(N.styleSheet.cssRules)}catch{}if(N.selectorText&&/(^|,)\s*(:root|html)\s*(,|$)/i.test(N.selectorText))for(let B=0;B<N.style.length;B++)N.style[B].startsWith("--")&&i.add(N.style[B])}};for(let C of e.styleSheets)try{s(C.cssRules)}catch{}let c=e.documentElement.style;for(let C=0;C<c.length;C++)c[C].startsWith("--")&&i.add(c[C]);let d=f(e.documentElement),g={};for(let C of i)g[C]=d.getPropertyValue(C).trim();return g}function P(i){let s=[],c="",d=null;for(let g of i){if(d){g===d?d=null:c+=g;continue}if(g==='"'||g==="'"){d=g;continue}if(g===","){s.push(c.trim()),c="";continue}c+=g}return c.trim()&&s.push(c.trim()),s.filter(Boolean)}function T(i){let s=e.createElement("canvas").getContext("2d"),c="mmmmmmmmmmlli1WQ@#";return["monospace","serif","sans-serif"].some(d=>{s.font="72px "+d;let g=s.measureText(c).width;return s.font='72px "'+i+'", '+d,s.measureText(c).width!==g})}function Z(i){let s=new Map;for(let d of e.fonts){let g=d.family.replace(/^["']|["']$/g,"");s.set(g,s.get(g)||d.status==="loaded")}let c=P(i).filter(d=>a.has(d.toLowerCase())||(s.has(d)?s.get(d):T(d)));return c.some(d=>!a.has(d.toLowerCase()))?c.map(d=>a.has(d.toLowerCase())?d:'"'+d+'"').join(", "):""}function Q(i){let s=e.createElement("i");if(s.style.color=i,!s.style.color)return null;e.documentElement.appendChild(s);let c=w(f(s).color);return s.remove(),c}async function R(){await Promise.race([e.fonts.ready,new Promise(d=>n.setTimeout(d,3e3))]);let i=v(),s=[],c=d=>{let g=e.createElement(d);return g.textContent="x",g.setAttribute("style","position:absolute;left:-9999px;top:0"),(e.body||e.documentElement).appendChild(g),s.push(g),g};try{let d={},g=S("body h1")||c("h1"),C=S("body code, body pre, body kbd, body samp")||c("code"),N=e.body||e.documentElement,B=_=>f(_).getPropertyValue("font-family"),Y=B(g),E=B(N),G=B(C),oe=(_,ae)=>{let be=Z(ae);be&&(d[_]=be)};Y!==i.h1&&Y!==i.body?oe("--share-page-font-heading",Y):E!==i.body&&oe("--share-page-font-heading",E),E!==i.body&&oe("--share-page-font-body",E),G!==i.mono&&oe("--share-page-font-mono",G);let M=w(f(N).backgroundColor);(!M||M.a===0)&&(M=w(f(e.documentElement).backgroundColor));let q=M&&M.a>0,de=w(f(N).color),Te=q?M:{r:255,g:255,b:255};q&&(d["--share-page-bg"]=K(m(M))),(q||f(N).color!==i.color)&&de&&(d["--share-page-text"]=K(m(se(de,Te,4.5))));let pe=j(),Se=Object.keys(pe).find(_=>/accent|primary|brand|highlight/i.test(_)&&Q(pe[_])),X=Se?Q(pe[Se]):null;if(!X){let _=S("body a[href]");if(_){let ae=f(_).color;ae!==i.link&&ae!==f(N).color&&(X=w(ae))}}if(!X){let _=S("body button");if(_){let ae=f(_).backgroundColor,be=w(ae);be&&be.a>0&&ae!==i.buttonBg&&(X=be)}}X&&(d["--share-page-accent"]=K(m(se(X,Te,3))));for(let _ of Object.keys(pe))_.startsWith("--share-page-")&&pe[_]&&(d[_]=pe[_]);return{look:d,rootVars:pe}}finally{for(let d of s)d.remove()}}function O(i,s){return i.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g,(c,d,g)=>{try{return'url("'+new URL(g,s).href+'")'}catch{return c}})}function V(i){try{return t.includes(new URL(i).hostname)}catch{return!1}}function $(i,s){let c=d=>{let g;try{g=d.cssRules}catch{d.href&&V(d.href)&&s(d.href);return}let C=d.href||e.baseURI;for(let N of Array.from(g)){if(N.type===n.CSSRule.IMPORT_RULE){N.styleSheet&&c(N.styleSheet);continue}i(N,C)}};for(let d of Array.from(e.styleSheets))d.ownerNode&&d.ownerNode.closest&&d.ownerNode.closest("template")||c(d)}function ge(){let i=[],s=[];return $((c,d)=>{c.type===n.CSSRule.FONT_FACE_RULE&&s.push(O(c.cssText,d))},c=>i.push('@import url("'+c+'");')),i.concat(s).join(`
`)}function ve(){let i=[],s=[];return $((c,d)=>{c.type===n.CSSRule.FONT_FACE_RULE||c.type===n.CSSRule.NAMESPACE_RULE||c.type===n.CSSRule.CHARSET_RULE||s.push(O(c.cssText,d))},c=>i.push('@import url("'+c+'") layer(inherited);')),i.concat(`@layer inherited {
`+s.join(`
`).replace(/!\s*important/gi,"")+`
}`).join(`
`)}function ce(){let i=s=>{let c;try{c=s.cssRules}catch{return}for(let d=c.length-1;d>=0;d--){let g=c[d];if(g.type!==n.CSSRule.FONT_FACE_RULE){if(g.type===n.CSSRule.IMPORT_RULE&&g.styleSheet){i(g.styleSheet);continue}s.deleteRule(d)}}};for(let s of Array.from(e.styleSheets))i(s);for(let s of[e.documentElement,e.body])if(s)for(let c of Array.from(s.attributes))c.name!=="lang"&&c.name!=="dir"&&s.removeAttribute(c.name);e.querySelectorAll("base").forEach(s=>s.remove()),e.body&&e.body.replaceChildren()}function ne({templateInner:i,plan:s,look:c={},rootVars:d={},inherit:g=""}){let C=e.createElement("div"),N=Object.entries(c).map(([M,q])=>M+":"+q).join(";");C.setAttribute("style","position:absolute;left:0;top:0;width:1200px;height:630px;box-sizing:border-box;overflow:hidden;"+N);for(let[M,q]of Object.entries(s.hostAttrs||{}))C.setAttribute(M,q);let B=C.attachShadow({mode:"open"}),Y=e.createElement("style");Y.textContent=p,B.appendChild(Y);let E=Object.entries(d).map(([M,q])=>M+":"+q).join(";");if(E){let M=e.createElement("style");M.textContent=":host{"+E+"}",B.appendChild(M)}if(g){let M=e.createElement("style");M.textContent=g,B.appendChild(M)}let G=e.createElement("template");G.innerHTML=i,B.appendChild(G.content.cloneNode(!0));let oe=Array.from(B.querySelectorAll("[share-field],[share-text],[share-count],[share-src]"));for(let M of s.slots||[]){let q=oe[M.i];if(q){if(M.hidden){q.setAttribute("hidden","");continue}"src"in M&&q.tagName==="IMG"?q.setAttribute("src",M.src):"text"in M&&(q.textContent=M.text)}}return(e.body||e.documentElement).appendChild(C),C}async function Ne(i,s){let c=Array.from(i.shadowRoot.querySelectorAll("img[src]")),d=new Promise(E=>n.setTimeout(E,s));await Promise.race([Promise.all([e.fonts.ready,...c.map(E=>E.decode().catch(()=>{E.setAttribute("data-broken","")}))]),d]);let g=c.filter(E=>E.hasAttribute("data-broken")||!E.naturalWidth);for(let E of g)E.setAttribute("hidden",""),E.matches('[share-field="image"]')&&i.setAttribute("data-missing-image","");let C=i.getBoundingClientRect(),N=[];for(let E of i.shadowRoot.querySelectorAll("*")){let G=E.getBoundingClientRect();G.width&&(G.right>C.right+.5||G.bottom>C.bottom+.5||G.left<C.left-.5||G.top<C.top-.5)&&N.push(E.localName+(typeof E.className=="string"&&E.className?"."+E.className.split(/\s+/)[0]:""))}let B=[];for(let E of i.shadowRoot.querySelectorAll("[share-field],[share-text]")){if(E.hidden||E.localName==="img")continue;let G=parseFloat(n.getComputedStyle(E).lineHeight)||parseFloat(n.getComputedStyle(E).fontSize)*1.2;(E.scrollHeight-E.clientHeight>G/2||E.scrollWidth-E.clientWidth>G/2)&&B.push(E.getAttribute("share-field")||E.getAttribute("share-text"))}let Y=Array.from(e.fonts).filter(E=>E.status==="loaded").map(E=>E.family);return{width:C.width,height:C.height,overflow:N.slice(0,5),clipped:B,brokenImages:g.length,loadedFonts:Array.from(new Set(Y))}}return{measure:R,fontFaceCss:ge,collectPageCss:ve,stripToFonts:ce,mount:ne,settle:Ne}}var qn=()=>window.location.origin+window.location.pathname,Gn=`<meta http-equiv="Content-Security-Policy" content="script-src 'none'; frame-src 'none'; child-src 'none'; object-src 'none'; media-src 'none'">`,Dn=`position:absolute;left:0;top:0;width:${1200}px;height:${630}px;border:0;margin:0;padding:0;color-scheme:light;`,Zn=e=>new DOMParser().parseFromString(e,"text/html"),Fn=yn(Zn,gt),Zt=e=>String(e).replace(/&/g,"&amp;").replace(/"/g,"&quot;");function Zo(e,t,n=null){let o=Zn(e);n&&n(o),On(Ye(o));for(let a of o.querySelectorAll('meta[http-equiv="refresh" i]'))a.remove();if(t!=null){let a=Ae(t);if(a){let p=o.importNode(a,!0);p.removeAttribute("disabled");let u=le(o);u?u.replaceWith(p):o.head.append(p)}}if(!o.querySelector("base[href]")){let a=o.createElement("base");a.setAttribute("href",qn()),o.head.prepend(a)}return Wo(o),o.head.insertAdjacentHTML("afterbegin",Gn),"<!DOCTYPE html>"+o.documentElement.outerHTML}var Qo=/prefers-color-scheme\s*:\s*dark/gi,Vo=/prefers-color-scheme\s*:\s*light/gi,Pn=e=>e.replace(Qo,"prefers-color-scheme: none").replace(Vo,"min-width: 0px");function Wo(e){for(let n of e.querySelectorAll("style"))n.textContent=Pn(n.textContent);for(let n of e.querySelectorAll("[media]"))n.setAttribute("media",Pn(n.getAttribute("media")));let t=e.createElement("style");t.textContent=":root{color-scheme:light only !important}",e.head.append(t)}function Bn(e,t){return new Promise(n=>{e.addEventListener("load",()=>n(e.contentDocument),{once:!0}),e.srcdoc=t})}function Qn(e,{title:t=""}={}){let n=document.createElement("iframe");n.setAttribute("aria-hidden","true"),n.tabIndex=-1,n.style.cssText=Dn+"position:fixed;left:-20000px;visibility:hidden;pointer-events:none;";let o=document.createElement("iframe");o.className="clay-share-frame",t&&(o.title=t),o.style.cssText=Dn+"transform-origin:0 0;",e.append(o,n);let a=()=>{let F=e.clientWidth;F&&(o.style.transform=`scale(${F/1200})`)},p=typeof ResizeObserver=="function"?new ResizeObserver(a):null;p&&p.observe(e),a();let u=0,f=null;async function w({saved:F,draft:J=null,prepare:D=null,fileName:se="",site:K=""}){let v=++u,S=await Bn(n,Zo(F,J,D));if(v!==u)return null;let j=wn(S,{fileName:se,site:K,starterTemplate:Fn});if(j.mode!=="card"&&j.mode!=="default")return{plan:j,host:null};let P=j.mode==="card"?le(S):Fn(j.starter);if(!P)return{plan:j,host:null};let T=Gt(S),{look:Z,rootVars:Q}=await T.measure(),R=j.inherit?T.collectPageCss():"",O=T.fontFaceCss().replace(/<\/style/gi,"<\\/style");if(v!==u)return null;let V=S.documentElement,$=V.getAttribute("lang"),ge=V.getAttribute("dir"),ve=($?` lang="${Zt($)}"`:"")+(ge?` dir="${Zt(ge)}"`:""),ce=await Bn(o,`<!DOCTYPE html><html${ve}><head>${Gn}<base href="${Zt(qn())}"><style>:root{color-scheme:light only}</style><style>html,body{margin:0;overflow:hidden;background:transparent}</style><style>${O}</style></head><body></body></html>`);return v!==u?null:(ce.__clayGuarded||(ce.__clayGuarded=!0,ce.addEventListener("click",ne=>{ne.target.closest&&ne.target.closest("a[href], area[href]")&&ne.preventDefault()},!0),ce.addEventListener("submit",ne=>ne.preventDefault(),!0)),f=Gt(ce).mount({templateInner:P.innerHTML,plan:j,look:Z,rootVars:Q,inherit:R}),a(),{plan:j,host:f})}function m(){return f&&f.shadowRoot?f.shadowRoot.querySelector("h1"):null}function W(){u++,p&&p.disconnect(),n.remove(),o.remove(),f=null}return{update:w,headline:m,destroy:W}}var $o="/_/share-image";function Vn(e){let t=St();return new URL($o+(e?`/${e}`:"")+(t?`/${t}`:""),window.location.origin).href}var Wn=()=>({credentials:St()?"omit":"same-origin",redirect:"manual"});async function $n(){let e=null;try{e=await dt()}catch{e=null}let t=e&&Array.isArray(e.extensions)?e.extensions:[];return{shareImage:t.includes("share-image"),upload:t.includes("upload")}}async function Yo({signal:e}={}){try{let t=await fetch(Vn(""),{...Wn(),cache:"no-store",headers:{Accept:"application/json","Document-URL":window.location.href},signal:e});if(!t.ok)return null;let n=await t.json();return n&&typeof n.status=="string"?n:null}catch{return null}}function Yn(e,{every:t=2e3,limit:n=3e4}={}){let o=new AbortController,a=Date.now(),p=0,u=async()=>{let f=await Yo({signal:o.signal});o.signal.aborted||(e(f),f&&f.status==="pending"&&Date.now()-a+t<=n&&(p=setTimeout(u,t)))};return u(),()=>{o.abort(),clearTimeout(p)}}async function Jn(e){let t=new FormData;t.append("file",e);try{let n=await fetch(Vn("photo"),{...Wn(),method:"POST",headers:{"Document-URL":window.location.href},body:t}),o=await n.json().catch(()=>null);return n.ok&&o&&o.ok&&typeof o.url=="string"?{ok:!0,url:o.url}:{ok:!1,code:o&&o.code||"error"}}catch{return{ok:!1,code:"network"}}}var Qt=`.clay-seo-preview { position: relative; }
.clay-og { max-width: 400px; }
.clay-og-image.is-share { display: block; aspect-ratio: 1200 / 630; max-height: none; padding: 0; background: var(--bevel-sunk); }
.clay-seo-preview-head .clay-share-status { display: inline-flex; align-items: center; gap: 5px; }
.clay-share-status svg { width: 11px; height: 11px; }
.clay-share-status[data-tone="busy"] { color: var(--bevel-brass); }
.clay-share-status[data-tone="bad"] { color: var(--bevel-ox); }
.clay-share-progress { position: relative; height: 3px; margin: -3px 0 0; background: var(--bevel-line); overflow: hidden; max-width: 400px; }
.clay-share-progress::after { content: ""; position: absolute; top: 0; bottom: 0; left: 38%; width: 34%; background: var(--bevel-brass); }
.clay-share-modes { display: inline-flex; }
.clay-share-modes.is-fill { display: flex; }
.clay-share-mode { box-sizing: border-box; height: 28px; margin: 0; padding: 0 11px; border: 2px solid; border-color: var(--bevel-edge-hi) var(--bevel-edge-lo) var(--bevel-edge-lo) var(--bevel-edge-hi); background: var(--bevel-face); color: var(--bevel-ink); font: 500 12.5px/1 var(--bevel-font-sans); white-space: nowrap; cursor: pointer; }
.clay-share-mode + .clay-share-mode { margin-left: -2px; }
.clay-share-mode:hover { background: color-mix(in srgb, var(--bevel-face), var(--bevel-edge-hi) 45%); }
.clay-share-mode[aria-checked="true"] { position: relative; z-index: 1; background: var(--bevel-face-in); border-color: var(--bevel-edge-in) var(--bevel-edge-in-hi) var(--bevel-edge-in-hi) var(--bevel-edge-in); }
.clay-share-mode[aria-checked="true"] span { display: inline-block; translate: 1px 1px; font-weight: 600; }
.clay-share-mode[aria-disabled="true"] { color: var(--bevel-faint); background: var(--bevel-sunk); border-color: var(--bevel-line-2); border-width: 1px; cursor: not-allowed; }
.clay-share-mode:focus-visible { outline: 2px solid var(--bevel-brass); outline-offset: 2px; }
.clay-share-tag { margin-left: auto; font: 400 10.5px/1 var(--bevel-font-mono); color: var(--bevel-muted); }
.clay-share-photo { display: flex; align-items: center; gap: 10px; min-height: 34px; }
.clay-share-photo-thumb, .clay-share-photo-empty { flex: none; box-sizing: border-box; width: 56px; height: 34px; object-fit: cover; box-shadow: 0 0 0 1px var(--bevel-line-2); }
.clay-share-photo-empty { display: inline-grid; place-items: center; background: var(--bevel-sunk); color: var(--bevel-faint); }
.clay-share-photo-empty svg { width: 16px; height: 16px; }
.clay-share-photo-copy { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
.clay-share-photo-name { font-size: 12.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.clay-share-photo-meta { font-size: 12px; line-height: 1.35; color: var(--bevel-muted); }
.clay-share-photo-actions { display: flex; flex: none; align-items: center; gap: 6px; }
.clay-menu-btn svg { flex: none; width: 13px; height: 13px; }
.clay-menu-btn:has(svg) { gap: 6px; }
.clay-menu-btn[aria-pressed="true"] { background: var(--bevel-face-in); border-color: var(--bevel-edge-in) var(--bevel-edge-in-hi) var(--bevel-edge-in-hi) var(--bevel-edge-in); }
.clay-menu-btn:disabled { color: var(--bevel-faint); cursor: not-allowed; }
.clay-menu-btn:disabled:hover { background: var(--bevel-face); }
.clay-share-sync { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; margin: 0; font-size: 12px; color: var(--bevel-ink-2); }
.clay-share-alert { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 9px; max-width: 400px; box-sizing: border-box; padding: 9px 11px 10px; border: 1px solid color-mix(in srgb, var(--bevel-ox) 28%, var(--bevel-ox-soft)); background: var(--bevel-ox-soft); color: var(--bevel-ink); font-size: 12.5px; line-height: 1.4; }
.clay-share-alert > svg { width: 16px; height: 16px; margin-top: 1px; color: var(--bevel-ox); }
.clay-share-alert p { margin: 0; }
.clay-share-alert-title { font-weight: 600; }
.clay-share-alert-actions { display: flex; gap: 6px; margin-top: 8px; }
.clay-share-unavailable { display: flex; align-items: baseline; gap: 8px; margin: 0; font-size: 12px; color: var(--bevel-ink-2); }
.clay-share-unavailable svg { flex: none; width: 13px; height: 13px; color: var(--bevel-muted); translate: 0 2px; }
.clay-share-col { display: flex; flex-direction: column; gap: 8px; }
.clay-share-col .clay-seo-field { gap: 6px; }
.clay-share-step { display: inline-grid; place-items: center; box-sizing: border-box; width: 26px; height: 30px; margin: 0; padding: 0; border: 1px solid var(--bevel-line-2); background: var(--bevel-ground); color: var(--bevel-muted); cursor: pointer; }
.clay-share-step:hover { color: var(--bevel-ink); border-color: var(--bevel-faint); }
.clay-share-step svg { display: block; width: 6px; height: 10px; fill: currentColor; }
.clay-share-editor { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.clay-share-editor-head { display: flex; align-items: center; gap: 12px; min-height: 28px; }
.clay-share-tabs { display: flex; gap: 2px; margin-left: 4px; }
.clay-share-tab { margin: 0 0 -1px; padding: 6px 8px 5px; border: 0; border-bottom: 2px solid transparent; background: none; color: var(--bevel-muted); font: 500 11px/1.4 var(--bevel-font-mono); letter-spacing: .08em; text-transform: uppercase; cursor: pointer; }
.clay-share-tab[aria-selected="true"] { color: var(--bevel-ink); border-bottom-color: var(--bevel-brass); }
.clay-share-editor-head .clay-seo-derived { margin-left: auto; }
.clay-share-modenote { margin: -2px 0 0; }

/* The design control without a picker: two arrows, the design name and its place in the list. */
.clay-share-flip { display: grid; grid-template-columns: 44px minmax(0, 1fr) 44px; align-items: center; }
.clay-share-flip .clay-share-step { width: 44px; height: 44px; border: 2px solid; border-color: var(--bevel-edge-hi) var(--bevel-edge-lo) var(--bevel-edge-lo) var(--bevel-edge-hi); background: var(--bevel-face); color: var(--bevel-ink); }
.clay-share-flip .clay-share-step:hover { background: color-mix(in srgb, var(--bevel-face), var(--bevel-edge-hi) 45%); }
.clay-share-flip .clay-share-step:active { border-color: var(--bevel-edge-lo) var(--bevel-edge-hi) var(--bevel-edge-hi) var(--bevel-edge-lo); }
.clay-share-flip .clay-share-step:focus-visible { outline: 2px solid var(--bevel-brass); outline-offset: 2px; }
.clay-share-flip .clay-share-step svg { width: 9px; height: 15px; }
.clay-share-flip-mid { display: flex; flex-direction: column; align-items: center; gap: 7px; min-width: 0; padding: 0 10px; }
.clay-share-flip-name { display: flex; align-items: baseline; justify-content: center; gap: 8px; max-width: 100%; font: 600 14px/1.2 var(--bevel-font-sans); }
.clay-share-flip-name .clay-share-tag { margin-left: 0; font-weight: 400; }
.clay-share-marks { display: flex; gap: 4px; }
.clay-share-marks i { display: block; width: 5px; height: 5px; background: var(--bevel-line-3); }
.clay-share-marks i[data-on] { background: var(--bevel-brass); }
.clay-share-edit { align-self: flex-start; }

@container (max-width: 680px) {
  .clay-share-sheet .clay-seo-bar { gap: 10px; }
  .clay-share-sheet .clay-seo-heading { flex: 1 1 auto; min-width: 0; font-size: 17px; }
  .clay-share-sheet .clay-seo-actions { flex: none; }
  .clay-share-sheet .clay-menu-btn { min-height: 44px; padding: 0 12px; font-size: 14px; }
  .clay-share-sheet .clay-menu-btn svg { width: 14px; height: 14px; }
  .clay-share-sheet .clay-seo-grid { gap: 0; }
  .clay-share-sheet .clay-share-col { gap: 10px; padding-bottom: 16px; }
  .clay-share-sheet :is(.clay-seo-fields, .clay-share-editor) { padding-top: 14px; border-top: 1px solid var(--bevel-line-2); }
  .clay-share-sheet .clay-seo-input, .clay-share-sheet textarea.clay-seo-input.is-short { min-height: 44px; }
  .clay-share-sheet .clay-seo-more > summary { box-sizing: border-box; min-height: 44px; font-size: 14px; }
  .clay-share-sheet :is(.clay-seo-note, .clay-share-sync, .clay-share-unavailable, .clay-share-photo-meta) { font-size: 13px; }
  .clay-share-sheet .clay-seo-derived { display: inline-flex; align-items: center; min-height: 44px; font-size: 13.5px; }
  .clay-share-sheet .clay-share-sync { align-items: center; gap: 0 10px; }
  .clay-share-sheet .clay-share-unavailable svg { translate: 0 3px; }
  .clay-share-sheet .clay-share-mode { flex: 1 1 0; min-width: max-content; height: 44px; padding: 0 6px; font-size: 13.5px; }
  .clay-share-sheet :is(.clay-og, .clay-share-progress, .clay-share-alert) { max-width: none; }
  .clay-share-sheet .clay-share-progress { margin-top: -11px; }
  .clay-share-sheet .clay-share-alert { font-size: 13.5px; }
  .clay-share-sheet .clay-share-alert-actions { flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .clay-share-sheet .clay-share-photo { display: grid; grid-template-columns: 60px minmax(0, 1fr); align-items: center; gap: 8px 12px; }
  .clay-share-sheet :is(.clay-share-photo-thumb, .clay-share-photo-empty) { width: 60px; height: 40px; }
  .clay-share-sheet .clay-share-photo-name { font-size: 14px; }
  .clay-share-sheet .clay-share-photo-actions { grid-column: 1 / -1; flex-wrap: wrap; gap: 8px 12px; }
  .clay-share-sheet .clay-share-editor { gap: 0; }
  .clay-share-sheet .clay-share-editor-head { justify-content: space-between; min-height: 44px; }
  .clay-share-sheet .clay-share-editor-head .clay-seo-derived { margin-left: 0; }
  .clay-share-sheet .clay-share-tabs { margin: 0; gap: 0; border-bottom: 1px solid var(--bevel-line-2); }
  .clay-share-sheet .clay-share-tab { min-width: 64px; height: 44px; padding: 0 12px; font-size: 12px; }
  .clay-share-sheet .clay-share-editor > .clay-seo-note { margin-top: 10px; }
}
.clay-share-label { font-size: 12.5px; font-weight: 500; color: var(--bevel-ink-2); white-space: nowrap; }
.clay-share-frame { display: block; }
.clay-og-image:not(.is-share) .clay-share-frame { display: none; }
.clay-og-image.is-share > img { display: none; }
.clay-share-code { box-sizing: border-box; width: 100%; min-height: 300px; margin: 0; padding: 8px 10px; border: 1px solid var(--bevel-line-2); background: var(--bevel-ground); color: var(--bevel-ink); font: 400 12px/1.6 var(--bevel-font-mono); tab-size: 2; resize: vertical; white-space: pre; overflow: auto; }
.clay-share-code:focus-visible { outline: 2px solid var(--bevel-brass); outline-offset: 1px; border-color: var(--bevel-brass); }
.clay-share-sheet [hidden] { display: none !important; }
@container (max-width: 680px) {
  .clay-share-sheet .clay-share-col { order: -1; }
  .clay-share-sheet .clay-share-code { min-height: 330px; font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
}`,Et=e=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" focusable="false"><path d="'+e+'"/></svg>',At=e=>'<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false"><path d="'+e+'"/></svg>',Ie={check:Et("m5 12 4 4L19 6"),upload:Et("M8.5 18H6a4 4 0 0 1 0-8c0-3.5 2.5-6 6-6s6 2.5 6 6a4 4 0 0 1 0 8h-2.5M12 21v-9m-3 3 3-3 3 3"),spinner:Et("M12 3a9 9 0 1 1-9 9"),info:Et("M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7.75v.85M10.3 11.15H12v5.1M10.3 16.25h3.4"),code:At("M69.12,94.15,28.5,128l40.62,33.85a8,8,0,1,1-10.24,12.29l-48-40a8,8,0,0,1,0-12.29l48-40a8,8,0,0,1,10.24,12.3Zm176,27.7-48-40a8,8,0,1,0-10.24,12.3L227.5,128l-40.62,33.85a8,8,0,1,0,10.24,12.29l48-40a8,8,0,0,0,0-12.29ZM162.73,32.48a8,8,0,0,0-10.25,4.79l-64,176a8,8,0,0,0,4.79,10.26A8.14,8.14,0,0,0,96,224a8,8,0,0,0,7.52-5.27l64-176A8,8,0,0,0,162.73,32.48Z"),image:At("M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,16V158.75l-26.07-26.06a16,16,0,0,0-22.63,0l-20,20-44-44a16,16,0,0,0-22.62,0L40,149.37V56ZM40,172l52-52,80,80H40Zm176,28H194.63l-36-36,20-20L216,181.38V200ZM144,100a12,12,0,1,1,12,12A12,12,0,0,1,144,100Z"),warning:At("M236.8,188.09,149.35,36.22h0a24.76,24.76,0,0,0-42.7,0L19.2,188.09a23.51,23.51,0,0,0,0,23.72A24.35,24.35,0,0,0,40.55,224h174.9a24.35,24.35,0,0,0,21.33-12.19A23.51,23.51,0,0,0,236.8,188.09ZM222.93,203.8a8.5,8.5,0,0,1-7.48,4.2H40.55a8.5,8.5,0,0,1-7.48-4.2,7.59,7.59,0,0,1,0-7.72L120.52,44.21a8.75,8.75,0,0,1,15,0l87.45,151.87A7.59,7.59,0,0,1,222.93,203.8ZM120,144V104a8,8,0,0,1,16,0v40a8,8,0,0,1-16,0Zm20,36a12,12,0,1,1-12-12A12,12,0,0,1,140,180Z"),pencil:At("M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM92.69,208H48V163.31l88-88L180.69,120ZM192,108.68,147.31,64l24-24L216,84.68Z"),prev:'<svg viewBox="0 0 6 10" aria-hidden="true" focusable="false"><rect x="4" width="2" height="2"/><rect x="2" y="2" width="2" height="2"/><rect y="4" width="2" height="2"/><rect x="2" y="6" width="2" height="2"/><rect x="4" y="8" width="2" height="2"/></svg>',next:'<svg viewBox="0 0 6 10" aria-hidden="true" focusable="false"><rect width="2" height="2"/><rect x="2" y="2" width="2" height="2"/><rect x="4" y="4" width="2" height="2"/><rect x="2" y="6" width="2" height="2"/><rect y="8" width="2" height="2"/></svg>'};var Jo=150;function L(e,t,n){let o=document.createElement(e);return t&&(o.className=t),n!=null&&(o.textContent=n),o}function ye(e,t){let n=L("button",e,t);return n.type="button",n}function Kn(e,t,n){return e.innerHTML=t,e.append(L("span",null,n)),e}var Xn=e=>y.names[e]||e;function eo({column:e,head:t,ogCard:n,box:o,cardSize:a,imageField:p,fields:u,prepare:f,onChange:w}){let m=Ln(document),W=En(!!Dt(document)),F=Ot(document)?"upload":m&&m.disabled?"none":"share",J=m&&!yt.includes(m.name)?[m.name,...yt]:yt,D=new Map(m?[[m.name,m.draft]]:[]),se=(()=>{let l=location.pathname.split("/").pop()||"";try{return decodeURIComponent(l)}catch{return l}})(),K=location.host,v=F,S=m?m.name:W,j=!!m,P=null,T=!0,Z=!1,Q="css",R=null,O="",V=!1,$=!1,ge=null,ve=0,ce=null,ne=null,Ne=l=>D.get(l)??nt(l),i=()=>Ne(S),s=L("div","clay-share-modes is-fill");s.setAttribute("role","radiogroup"),s.setAttribute("aria-label",y.modes);let c=new Map;for(let[l,I]of[["share",y.modeShare],["upload",y.modeUpload],["none",y.modeNone]]){let A=ye("clay-share-mode");A.setAttribute("role","radio"),A.dataset.mode=l,A.append(L("span",null,I)),A.addEventListener("click",()=>qe(l)),c.set(l,A),s.append(A)}s.addEventListener("keydown",l=>{if(l.key!=="ArrowLeft"&&l.key!=="ArrowRight")return;let I=[...c.keys()].filter(ee=>ee!=="share"||P!==!1),A=I[(I.indexOf(v)+(l.key==="ArrowRight"?1:I.length-1))%I.length];l.preventDefault(),qe(A),c.get(A).focus()});let d=L("p","clay-share-unavailable");d.innerHTML=Ie.info,d.append(L("span",null,y.noExtension));let g=L("div","clay-share-progress");g.setAttribute("role","progressbar"),g.setAttribute("aria-label",y.busyLabel);let C=L("div","clay-share-alert");C.setAttribute("role","alert");let N=L("p","clay-share-alert-title",y.failTitle),B=L("p"),Y=L("div","clay-share-alert-actions"),E=L("div");E.append(N,B,Y),C.innerHTML=Ie.warning,C.append(E);let G=L("div","clay-share-flip"),oe=ye("clay-share-step");oe.innerHTML=Ie.prev,oe.setAttribute("aria-label",y.previousDesign);let M=ye("clay-share-step");M.innerHTML=Ie.next,M.setAttribute("aria-label",y.nextDesign);let q=L("div","clay-share-flip-mid");q.setAttribute("aria-live","polite");let de=L("span","clay-share-flip-name"),Te=L("span","clay-share-choose-name"),pe=L("span","clay-share-tag");de.append(Te,pe);let Se=L("span","clay-share-marks");Se.setAttribute("aria-hidden","true");for(let l=0;l<J.length;l++)Se.append(L("i"));q.append(de,Se),G.append(oe,q,M);let X=L("p","clay-share-sync"),_=ye("clay-seo-derived",y.syncWithPage);X.append(L("span",null,y.noteHeadlineChanged),_);let ae=L("p","clay-seo-note"),be=L("div","clay-share-photo"),De=L("img","clay-share-photo-thumb");De.alt="";let Je=L("span","clay-share-photo-empty");Je.innerHTML=Ie.image;let rt=L("span","clay-share-photo-copy"),it=L("span","clay-share-photo-name"),lt=L("span","clay-share-photo-meta");rt.append(it,lt);let Fe=L("span","clay-share-photo-actions"),Pe=Kn(ye("clay-menu-btn clay-menu-btn-small"),Ie.upload,y.photoUpload),Ce=ye("clay-menu-btn clay-menu-btn-small",y.photoReplace),Ke=ye("clay-menu-btn clay-menu-btn-small",y.photoRemove),re=L("input");re.type="file",re.accept="image/jpeg,image/png,image/webp",re.hidden=!0,re.tabIndex=-1,Fe.append(Pe,Ce,Ke,re),be.append(De,Je,rt,Fe);let we=L("p","clay-seo-note"),xe=Kn(ye("clay-menu-btn clay-menu-btn-small clay-share-edit"),Ie.code,y.editCode);xe.setAttribute("aria-pressed","false");let Re=L("div","clay-share-editor");Re.hidden=!0;let Be=L("div","clay-share-editor-head"),r=ye("clay-seo-derived");Be.append(L("span","clay-share-label",y.editorHeading),r);let h=L("div","clay-share-tabs");h.setAttribute("role","tablist");let b=new Map;for(let[l,I]of[["html",y.tabHtml],["css",y.tabCss]]){let A=ye("clay-share-tab",I);A.setAttribute("role","tab"),A.addEventListener("click",()=>{Q=l,st()}),b.set(l,A),h.append(A)}let x=L("textarea","clay-share-code");x.spellcheck=!1,x.setAttribute("autocapitalize","off"),x.setAttribute("autocomplete","off"),x.setAttribute("aria-label",y.editorHeading),Re.append(Be,h,x,L("p","clay-seo-note",y.editorNote)),u.after(Re),e.classList.add("clay-share-col"),t.after(s,d,p),n.after(g,C,G,X,ae,be,we,xe);let H=Qn(o,{title:y.modeShare});function ie(){if(ge==null)try{ge=Yt(Jt({flushUndo:!1,authored:!1}))}catch{ge="<!DOCTYPE html>"+document.documentElement.outerHTML}return ge}let he=()=>p.querySelector("input");function Le(){return v==="upload"?!!he()?.value.trim()&&at(document).length>0:v==="none"&&P===!1?Ye(document).length>0:P!==!0?!1:v==="share"?F!=="share"?!0:j&&(!m||m.name!==S||!vt(m.draft,i())):v==="none"?F!=="none"||at(document).length>0:!1}function _e(){if(!(P!==!0||v==="upload"))return v==="share"}let He=()=>v==="upload";function je(l){let I=[],A=z=>{for(let fe of z)I.push({meta:fe,parent:fe.parentNode,next:fe.nextSibling}),fe.remove()},ee=(z,fe)=>{let Ue=le(l),bo=Ue?Ue.nextSibling:null,xo=Ue?Ue.parentNode:null;Rn(l,z,{disabled:fe}),I.push({card:le(l),before:Ue,parent:xo,marker:bo})},U=z=>{let fe=le(l);I.push({toggled:fe,was:fe.hasAttribute("disabled")}),Hn(l,z)};if(Le())if(v==="upload")A(at(l));else if(v==="share"){let z=le(l),fe=!!m&&!!z&&m.name===S&&vt(m.draft,i());j&&!fe?ee(i(),!1):z&&U(!1),A(Ye(l))}else P===!1?A(Ye(l)):(le(l)?U(!0):ee(nt(W),!0),A(at(l)),A(Ye(l)));return()=>{for(let z of I.reverse())z.meta?z.parent.insertBefore(z.meta,z.next&&z.next.parentNode===z.parent?z.next:null):z.toggled?z.toggled.toggleAttribute("disabled",z.was):z.before?z.card.replaceWith(z.before):z.card.remove()}}function me(){Me(),Xe(),w()}function qe(l){!T||l===v||l==="share"&&P===!1||(v=l,v!=="share"&&ct(),me())}function ke(l){if(!T)return;let I=J.indexOf(S);S=J[(I+l+J.length)%J.length],j=!0,O="",Z&&st(),me()}function Ge(l){D.set(S,l),j=!0,me()}function st(){let l=qt(i());x.value=l[Q];for(let[I,A]of b)A.setAttribute("aria-selected",String(I===Q));r.textContent=y.resetTo(Xn(S)),r.hidden=!nt(S)}function ct(){Z=!1,Re.hidden=!0,u.hidden=!1,xe.setAttribute("aria-pressed","false")}function Xe(){clearTimeout(ve),!($||v!=="share"||P===!1)&&(ve=setTimeout(async()=>{let l=await H.update({saved:ie(),draft:j?i():null,prepare:f,fileName:se,site:K});!l||$||(ne=l.plan,fo())},Jo))}function fo(){let l=H.headline();if(!l||!T)return;let I=S,A=ne&&ne.fields?ne.fields.title:"",ee="",U=!1;l.style.cursor="text",l.addEventListener("click",()=>{!T||l.isContentEditable||(ee=l.textContent,U=!1,l.setAttribute("contenteditable","plaintext-only"),l.isContentEditable||l.setAttribute("contenteditable","true"),l.style.outline="4px solid #B08A3E",l.focus())}),l.addEventListener("keydown",z=>{z.key!=="Enter"&&z.key!=="Escape"||(z.preventDefault(),z.key==="Escape"&&(U=!0,l.textContent=ee),l.blur())}),l.addEventListener("blur",()=>{if(!l.isContentEditable||(l.removeAttribute("contenteditable"),l.style.outline="",!T||U||I!==S))return;let z=l.textContent.replace(/\s+/g," ").trim(),fe=Pt(i()),Ue=!z||fe==null&&z===A?null:z;if(Ue===fe){l.textContent=ee;return}Ge(wt(i(),Ue))})}function uo(){let l=v==="share"&&P===!0&&!Le()?R:null,I=l?l.status:"",A=t.lastElementChild;if(A.className="clay-share-status",A.removeAttribute("data-tone"),v==="share"&&P!==!1?I==="pending"?(A.dataset.tone="busy",A.innerHTML=Ie.spinner,A.append(y.headBusy)):I==="failed"?(A.dataset.tone="bad",A.innerHTML=Ie.warning,A.append(y.headFailed)):A.textContent=j?y.headLarge:y.headDefault:v==="none"&&(A.textContent=y.headSummary),g.hidden=I!=="pending",C.hidden=I!=="failed",I==="failed"){let ee=l.reason||"other";if(B.textContent=(y.failReason[ee]||y.failReason.other)+" "+y.failTail,Y.replaceChildren(),ee==="photo-missing"&&_t(i())){let U=ye("clay-menu-btn clay-menu-btn-small",y.photoReplace);U.disabled=!T||V,U.addEventListener("click",()=>re.click()),Y.append(U)}else if(ee==="empty-card"||ee==="render-failed"||ee==="render-timeout"){let U=ye("clay-menu-btn clay-menu-btn-small",y.editCode);U.disabled=!T,U.addEventListener("click",()=>$t(!0)),Y.append(U)}Y.hidden=!Y.children.length}return I}function Me(){if($)return;let l=v==="share"&&P!==!1;for(let[U,z]of c)z.setAttribute("aria-checked",String(U===v)),z.tabIndex=U===v?0:-1,U==="share"&&P===!1?z.setAttribute("aria-disabled","true"):z.removeAttribute("aria-disabled"),z.disabled=!T&&U!==v;d.hidden=P!==!1,p.hidden=v!=="upload",o.classList.toggle("is-share",l),l&&(o.hidden=!1),v==="none"&&(o.hidden=!0),a.hidden=v!=="upload";let I=uo();G.hidden=!l,Te.textContent=Xn(S),pe.textContent=j?In(S,i())?y.tagEdited:"":y.tagDefault,pe.hidden=!pe.textContent,[...Se.children].forEach((U,z)=>U.toggleAttribute("data-on",J[z]===S)),oe.disabled=M.disabled=!T;let A=l?Pt(i()):null;X.hidden=A==null,_.disabled=!T,ae.hidden=!l||A!=null,l&&(ae.textContent=I==="pending"?y.noteBusy:R&&R.status==="on-export"&&!Le()?y.noteOnExport:j?y.noteHeadline:y.noteDefault);let ee=l&&_t(i());if(be.hidden=!ee,ee){let U=Mn(i());De.hidden=!U,U&&(De.src=U),Je.hidden=!!U,it.textContent=U?y.photoUploaded:y.photoNone,lt.textContent=O||(U?y.photoNote:y.photoNoneNote),Pe.hidden=!!U,Ce.hidden=Ke.hidden=!U,Pe.disabled=Ce.disabled=Ke.disabled=!T||V}we.hidden=v==="share",we.textContent=v==="none"?y.noteNone:m||j?y.noteUpload:"",we.textContent||(we.hidden=!0),xe.hidden=!l,xe.disabled=!T,x.readOnly=!T,r.disabled=!T}function $t(l=!Z){if(!(l&&(!T||v!=="share"))){if(!l){ct();return}Z=!0,st(),Re.hidden=!1,u.hidden=!0,xe.setAttribute("aria-pressed","true"),x.focus()}}oe.addEventListener("click",()=>ke(-1)),M.addEventListener("click",()=>ke(1)),_.addEventListener("click",()=>Ge(wt(i(),null))),xe.addEventListener("click",()=>$t()),x.addEventListener("input",()=>{let l=qt(i());l[Q]=x.value,D.set(S,Nn(i(),l)),j=!0,Me(),Xe(),w()}),r.addEventListener("click",()=>{D.set(S,nt(S)),st(),j=!0,me()}),Pe.addEventListener("click",()=>re.click()),Ce.addEventListener("click",()=>re.click()),Ke.addEventListener("click",()=>{O="",Ge(kt(i(),""))}),re.addEventListener("change",async()=>{let l=re.files&&re.files[0];if(re.value="",!l||!T||V)return;let I=S;V=!0,O="",Me();let A=await Jn(l);if(V=!1,!($||!T)){if(!A.ok){S===I&&(O=y.photoFailed[A.code]||y.photoFailed.other),Me();return}D.set(I,kt(Ne(I),A.url)),j=!0,me()}}),$n().then(({shareImage:l})=>{$||(P=l,!P&&v==="share"&&(v="upload",ct()),P&&(ce=Yn(I=>{R=I,Me()})),Me(),Xe(),w())});function mo(l){l!==T&&(T=l,l||ct(),Me(),Xe())}function go(){$=!0,clearTimeout(ve),ce&&ce(),H.destroy()}return Me(),Xe(),{refresh:()=>{Me(),Xe()},changed:Le,write:je,largeImage:_e,usesImageField:He,setEditing:mo,destroy:go}}var to="reopen-seo",Ko="SEO and social sharing",Xo="SEO settings",no="SEO settings applied",co=/^[a-z][a-z0-9+.-]*:/i,ea="This site is hidden from search engines in your account settings, so this page stays hidden whatever you choose here.",ta="Uploaded images are public to anyone with the link.",na="Paste the address of an image on the web.",oa={title:{label:"Title",kind:"text",full:!0,count:60},description:{label:"Description",kind:"textarea",full:!0,count:160},ogTitle:{label:"Preview title",note:"Open Graph",kind:"text"},ogDescription:{label:"Preview description",note:"Open Graph",kind:"textarea",short:!0},ogImage:{label:"Preview image",note:"Open Graph",kind:"text",full:!0},canonical:{label:"Canonical URL",kind:"text"},lang:{label:"Language",kind:"text"},ogImageAlt:{label:"Image alt text",kind:"text"},siteName:{label:"Site name",kind:"text"},twitterSite:{label:"Social handle",kind:"text",placeholder:"@yourname"},index:{label:"Show in search results",kind:"checkbox"},follow:{label:"Let search engines follow links",kind:"checkbox"}},aa=["title","description","ogTitle","ogDescription","ogImage"],ra=["canonical","lang","ogImageAlt","siteName","twitterSite"],ia=["index","follow"],oo=`.clay-seo { box-sizing: border-box; width: 100%; border-bottom: 1px solid var(--bevel-line-3); background: var(--bevel-surface); box-shadow: var(--clay-sheet-shadow); font-size: 13px; line-height: 1.45; container-type: inline-size; animation: clay-seo-in .2s ease-out; position: relative; z-index: 2147482001; grid-column: 1 / -1; flex: 0 0 100%; max-height: 85vh; max-height: 85dvh; overflow-y: auto; overscroll-behavior: contain; }
@keyframes clay-seo-in { from { margin-top: -40px; opacity: 0; } to { margin-top: 0; opacity: 1; } }
.clay-seo-inner { max-width: 1120px; margin: 0 auto; padding: 14px 20px 18px; }
.clay-seo-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 10px; margin-bottom: 12px; border-bottom: 1px solid var(--bevel-line-2); }
.clay-seo-heading { margin: 0; font: 500 19px/1.15 var(--bevel-font-serif); letter-spacing: -.01em; }
.clay-seo-actions { display: flex; gap: 8px; }
.clay-seo-grid { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(260px, .9fr); gap: 22px; align-items: start; }
.clay-seo-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 12px; }
.clay-seo-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.clay-seo-field.is-full { grid-column: 1 / -1; }
.clay-seo-label-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 12.5px; font-weight: 500; color: var(--bevel-ink-2); }
.clay-seo-label-row label span { font-weight: 400; color: var(--bevel-muted); }
.clay-seo-field:has([aria-invalid="true"]) .clay-seo-label-row { color: var(--bevel-ox); }
.clay-seo-aside { display: inline-flex; align-items: baseline; gap: 10px; }
.clay-seo-count { font: 500 11px/1 var(--bevel-font-mono); color: var(--bevel-muted); font-variant-numeric: tabular-nums; }
.clay-seo-count[data-over] { color: var(--bevel-ox); }
.clay-seo-derived { padding: 0; border: 0; background: none; color: var(--bevel-brass); font: 500 12px/1.3 var(--bevel-font-sans); text-decoration: underline; text-decoration-color: var(--bevel-line-3); text-underline-offset: 2px; cursor: pointer; }
.clay-seo-input { box-sizing: border-box; width: 100%; min-height: 32px; padding: 6px 9px; border: 1px solid var(--bevel-line-2); background: var(--bevel-ground); color: var(--bevel-ink); font: 400 13px/1.45 var(--bevel-font-sans); }
textarea.clay-seo-input { min-height: 52px; resize: none; overflow: hidden; }
textarea.clay-seo-input.is-short { min-height: 32px; }
.clay-seo-input::placeholder { color: var(--bevel-faint); opacity: 1; }
.clay-seo-input:hover { border-color: var(--bevel-faint); }
.clay-seo-input:focus-visible { outline: 2px solid var(--bevel-brass); outline-offset: 1px; border-color: var(--bevel-brass); }
.clay-seo-input[aria-invalid="true"] { border-color: var(--bevel-ox); background: color-mix(in srgb, var(--bevel-ox-soft) 40%, var(--bevel-ground)); }
.clay-seo-error { margin: 0; font-size: 12px; font-weight: 500; color: var(--bevel-ox); }
.clay-seo-upload { display: flex; gap: 8px; }
.clay-seo-upload .clay-seo-input { flex: 1; min-width: 0; }
.clay-seo-note { margin: 0; font-size: 12px; color: var(--bevel-muted); }
.clay-seo-more { grid-column: 1 / -1; border: 1px solid var(--bevel-line-2); background: var(--bevel-surface); }
.clay-seo-more > summary { position: relative; display: flex; align-items: center; gap: 9px; padding: 6px 10px 6px 8px; list-style: none; font-size: 12.5px; font-weight: 500; cursor: pointer; user-select: none; }
.clay-seo-more > summary::-webkit-details-marker { display: none; }
.clay-seo-more > summary::before { content: ""; box-sizing: border-box; width: 20px; height: 20px; border: 2px solid; border-color: var(--bevel-edge-hi) var(--bevel-edge-lo) var(--bevel-edge-lo) var(--bevel-edge-hi); background: var(--bevel-face); }
.clay-seo-more > summary::after { content: ""; position: absolute; left: 15px; top: 50%; width: 5px; height: 5px; border-right: 1.5px solid var(--bevel-ink); border-bottom: 1.5px solid var(--bevel-ink); transform: translateY(-50%) rotate(-45deg); }
.clay-seo-more[open] > summary { border-bottom: 1px solid var(--bevel-line); }
.clay-seo-more[open] > summary::before { background: var(--bevel-face-in); border-color: var(--bevel-edge-in) var(--bevel-edge-in-hi) var(--bevel-edge-in-hi) var(--bevel-edge-in); }
.clay-seo-more[open] > summary::after { transform: translate(1px, -65%) rotate(45deg); }
.clay-seo-more-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 12px; padding: 10px; background: var(--bevel-sunk); }
.clay-seo-checks { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px 18px; }
.clay-seo-check { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; }
.clay-seo-check input { appearance: none; -webkit-appearance: none; position: relative; box-sizing: border-box; flex: none; width: 16px; height: 16px; margin: 0; border: 2px solid; border-color: var(--bevel-edge-hi) var(--bevel-edge-lo) var(--bevel-edge-lo) var(--bevel-edge-hi); background: var(--bevel-face); cursor: pointer; }
.clay-seo-check input:checked { background: var(--bevel-face-in); border-color: var(--bevel-edge-in) var(--bevel-edge-in-hi) var(--bevel-edge-in-hi) var(--bevel-edge-in); }
.clay-seo-check input:checked::after { content: ""; position: absolute; left: 3px; top: 0; width: 4px; height: 8px; border-right: 1.8px solid var(--bevel-ink); border-bottom: 1.8px solid var(--bevel-ink); transform: rotate(42deg); }
.clay-seo-check input:focus-visible { outline: 2px solid var(--bevel-brass); outline-offset: 2px; }
.clay-seo-preview { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.clay-seo-preview-head { display: flex; justify-content: space-between; align-items: baseline; font-size: 12.5px; font-weight: 500; color: var(--bevel-ink-2); }
.clay-seo-preview-head span { font: 400 11px/1 var(--bevel-font-mono); color: var(--bevel-muted); }
.clay-og { border: 1px solid var(--bevel-line-2); background: var(--bevel-ground); overflow: hidden; }
.clay-og-image { position: relative; display: flex; align-items: flex-end; aspect-ratio: 1.91 / 1; max-height: 160px; width: 100%; padding: 10px 12px; box-sizing: border-box; overflow: hidden; background: var(--og-image, var(--bevel-brass-soft)); border-bottom: 1px solid var(--bevel-line-2); }
.clay-og-image[hidden] { display: none; }
.clay-og-image span { position: relative; font: 500 10.5px/1.3 var(--bevel-font-mono); padding: 2px 7px; border: 1px solid var(--bevel-line-2); background: var(--bevel-surface); color: var(--bevel-ink); }
.clay-og-body { display: flex; flex-direction: column; gap: 2px; padding: 9px 12px 11px; }
.clay-og-host { font: 400 11px/1.3 var(--bevel-font-mono); color: var(--bevel-muted); }
.clay-og-title { font: 600 14px/1.3 var(--bevel-font-sans); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.clay-og-desc { font-size: 12.5px; line-height: 1.4; color: var(--bevel-ink-2); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.clay-seo-cardsize { margin: 0; font: 400 12px/1.4 var(--bevel-font-sans); color: var(--bevel-muted); }

@container (max-width: 680px) {
  .clay-seo-inner { padding: 12px 14px 16px; }
  .clay-seo-grid, .clay-seo-fields, .clay-seo-more-grid { grid-template-columns: 1fr; }
  .clay-seo-input { font-size: 16px; min-height: 40px; }
  textarea.clay-seo-input { min-height: 96px; }
  textarea.clay-seo-input.is-short { min-height: 40px; }
  .clay-seo-check { font-size: 15px; }
}
.clay-og-image img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.clay-seo-check > .clay-seo-check { display: inline-block; }
.clay-seo-conflict { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; color: var(--bevel-muted); }
.clay-seo-conflict[hidden] { display: none; }
.clay-seo-conflict p { margin: 0; flex-basis: 100%; }
.clay-seo-title-mode { margin: 0; font-size: 12px; color: var(--bevel-muted); }
@media (pointer: coarse), (max-width: 680px) { .clay-seo .clay-menu-btn { min-height: 40px; } .clay-seo :is(input, textarea, select) { font-size: 16px; } }
@media (prefers-reduced-motion: reduce) { .clay-seo { animation: none; transition: none; } }`,la='.clay-seo[part~="dock"] { --bevel-ground: var(--bevel-surface); }',ue=e=>e==null?"":String(e);function k(e,t,n){let o=document.createElement(e);return t&&(o.className=t),n!=null&&(o.textContent=n),o}var Wt=e=>{try{return new URL(e)}catch{return null}},po=e=>!!e&&(e.protocol==="http:"||e.protocol==="https:"),sa=e=>{let t=e.hostname.toLowerCase();return t==="localhost"||t.endsWith(".localhost")||t==="127.0.0.1"};function ao(e){let t=ue(e).trim();if(!t)return"";let n=Wt(t);return!n||!po(n)?"Enter a full http: or https: address.":sa(n)?"A localhost address cannot be a canonical URL.":""}function ro(e,t){let n=ue(e).trim();if(!n)return"";if(co.test(n)){let o=Wt(n);return!o||!po(o)?"Use an http: or https: image address.":""}if(t)try{new URL(n,t)}catch{return"Use an http: or https: image address."}return""}function ca(){try{let e=new URL(location.href);return e.origin+e.pathname}catch{return""}}function io(){return document.querySelectorAll("article[data-blockeditor]").length===1}var lo="\uFFFC",so=e=>[{t:"heading",level:1,parent:null,c:e}];function da(e){if(e&&!e.isDestroyed){let p=e.state.doc;for(let u=0;u<p.childCount;u++){let f=p.child(u);if(f.type.name!=="heading"||f.attrs.level!==1||(f.attrs.parent??null)!==null)continue;let w="";return f.forEach(m=>{w+=m.isText?m.text:m.type.name==="hard_break"?lo:""}),so(w)}return[]}let t=document.querySelector("article[data-blockeditor]"),n=t&&[...t.children].find(p=>p.tagName==="H1");if(!n)return[];let o="",a=p=>{for(let u of p.childNodes)u.nodeType===3?o+=u.data:u.tagName==="BR"?o+=lo:a(u)};return a(n),so(o)}function pa(){let e=window.clay&&window.clay.blockeditor&&window.clay.blockeditor.view;return an(da(e))}function ha(e){let t=Wt(ue(e).trim());return t?t.hostname:""}function fa(e,t){return typeof t=="boolean"?e==="index"?t?"Shown in search":"Hidden from search":e==="follow"?t?"Links followed":"Links not followed":t?"Yes":"No":ue(t).trim()||"(empty)"}function ho(){!document.documentElement.hasAttribute("autosave")&&typeof window.clay?.save=="function"&&window.clay.save()}var ua=e=>({...e});function Vt(){let e=Nt(document).values;return Oe.test(ue(e.ogImage).trim())&&(e.ogImage=""),e}function ma(e,t){tn(no,"success",{actions:[{label:"Undo",onClick:()=>{nn(no),t?.(),ft(document,ua(e)),ho()}}]})}function er({returnFocus:e}={}){if(document.querySelector('clay-editor-ui[data-clay-ui="seo"]'))return;let t=Vt(),n=e??sn(),o=new Map,a=new Map,p=new Map,u=new Set,f=!1,w=null,m=!1,W="",F=null,J=Xt({id:"seo",isPending:()=>!f&&(Object.keys(_()).length>0||!!F?.changed())}),D=k("div","clay-seo clay-share-sheet");D.setAttribute("clay","editor-ui"),D.setAttribute("role","region"),D.setAttribute("aria-labelledby","clay-seo-heading");let se=k("button","clay-seo-derived","Use the first heading");se.type="button",se.hidden=!0;let K=k("button","clay-seo-upload-button clay-menu-btn","Upload image");K.type="button";let v=k("input","clay-seo-file");v.type="file",v.accept="image/*",v.hidden=!0,v.tabIndex=-1;let S=k("p","clay-seo-note",ta);S.hidden=!0;let j=k("p","clay-seo-note",na),P=k("div","clay-seo-upload"),T=k("p","clay-seo-note");T.hidden=!0;let Z=k("p","clay-seo-cardsize clay-seo-note"),Q=k("img");Q.alt="";let R=k("div","clay-og-image");R.hidden=!0,R.append(Q);let O=k("span","clay-og-host"),V=k("span","clay-og-title"),$=k("span","clay-og-desc"),ge=k("div","clay-og-body");ge.append(O,V,$);let ve=k("div","clay-og");ve.append(R,ge);let ce=k("span"),ne=k("div","clay-seo-preview-head");ne.append("Link preview",ce);let Ne=k("div","clay-seo-preview");Ne.append(ne,ve,Z);let i=k("div","clay-seo-fields"),s=new Map;function c(r){let h=oa[r],b=`clay-seo-${r}`,x=k("div","clay-seo-field");h.full&&x.classList.add("is-full");let H=k(h.kind==="checkbox"?"input":h.kind==="textarea"?"textarea":"input",h.kind==="checkbox"?"clay-seo-check":"clay-seo-input");h.kind==="checkbox"?(H.type="checkbox",H.checked=t[r]!==!1):(h.kind!=="textarea"&&(H.type="text"),h.short&&(H.rows=1,H.classList.add("is-short")),H.value=ue(t[r])),h.placeholder&&(H.placeholder=h.placeholder),H.id=b,H.dataset.key=r,window.clay&&window.clay.unsent&&H.setAttribute("unsent",`seo-${r}`),o.set(r,H);let ie=k("p","clay-seo-error");ie.hidden=!0,a.set(r,ie);let he=k("div","clay-seo-conflict");he.hidden=!0;let Le=k("p"),_e=k("span","clay-seo-theirs");Le.append("Changed elsewhere: ",_e);let He=k("button","clay-menu-btn clay-menu-btn-small clay-seo-theirs-button","Use theirs");He.type="button";let je=k("button","clay-menu-btn clay-menu-btn-small clay-seo-mine-button","Keep mine");if(je.type="button",he.append(Le,He,je),p.set(r,{row:he,theirs:_e}),He.addEventListener("click",()=>{let ke=Vt()[r];h.kind==="checkbox"?H.checked=ke!==!1:H.value=ue(ke),u.add(r),he.hidden=!0,X()}),je.addEventListener("click",()=>{u.add(r),he.hidden=!0}),h.kind==="checkbox"){let ke=k("label","clay-seo-check");return ke.append(H,h.label),x.append(ke,ie,he),x}let me=k("div","clay-seo-label-row"),qe=k("label");if(qe.htmlFor=b,qe.append(h.label),h.note&&qe.append(" ",k("span",null,`(${h.note})`)),me.append(qe),h.count){let ke=k("span","clay-seo-count");s.set(r,{el:ke,max:h.count});let Ge=k("span","clay-seo-aside");r==="title"&&Ge.append(se),Ge.append(ke),me.append(Ge)}return x.append(me),r==="ogImage"?(P.append(H,K,v),x.append(P,j,S)):x.append(H),x.append(ie,he),x}for(let r of aa)i.append(c(r));let d=k("details","clay-seo-more");d.append(k("summary",null,"More search and social fields"));let g=k("div","clay-seo-more-grid");for(let r of ra)g.append(c(r));let C=k("div","clay-seo-checks");for(let r of ia)C.append(c(r));C.append(T),g.append(C),d.append(g),i.append(d);let N=k("button","clay-seo-edit clay-menu-btn","Edit these settings");N.type="button";let B=k("button","clay-seo-cancel clay-menu-btn","Cancel");B.type="button";let Y=k("button","clay-seo-apply clay-menu-btn clay-menu-btn-primary","Done");Y.type="button";let E=k("div","clay-seo-actions");E.append(N,B,Y);let G=k("h2","clay-seo-heading",Ko);G.id="clay-seo-heading";let oe=k("div","clay-seo-bar");oe.append(G,E);let M=k("div","clay-seo-grid");M.append(i,Ne),F=eo({column:Ne,head:ne,ogCard:ve,box:R,cardSize:Z,imageField:o.get("ogImage").closest(".clay-seo-field"),fields:i,prepare:r=>{let h=_();for(let b of Object.keys(ae(h)))delete h[b];Object.keys(h).length&&ft(r,h)},onChange:()=>{X(),J.changed()}});let q=k("div","clay-seo-inner");q.append(oe,M),D.append(q);let de=r=>{let h=o.get(r);return h.type==="checkbox"?h.checked:h.value};function Te(){let r=ue(de("canonical")).trim();return r&&!ao(r)?r:ca()}function pe(){let r=ue(de("ogImage")).trim();if(!r||ro(r,Te()))return"";if(co.test(r))return r;try{return new URL(r,Te()||location.href).href}catch{return""}}function Se(){for(let r of o.values()){if(r.localName!=="textarea"||!r.isConnected)continue;let h=!r.value&&r.placeholder;h&&(r.value=r.placeholder),r.style.height="auto",r.style.height=`${r.scrollHeight+r.offsetHeight-r.clientHeight}px`,h&&(r.value="")}}function X(){let r=ue(de("title")).trim(),h=ue(de("description")).trim();o.get("ogTitle").placeholder=r,o.get("ogDescription").placeholder=h,Se();for(let[H,ie]of s){let he=ue(de(H)).trim().length;ie.el.textContent=`${he} / ${ie.max}`,he>ie.max?ie.el.dataset.over="":delete ie.el.dataset.over}let b=pe();b?(Q.src=b,Q.hidden=!1):(Q.removeAttribute("src"),Q.hidden=!0),R.hidden=Q.hidden,V.textContent=ue(de("ogTitle")).trim()||r||"Untitled page";let x=ue(de("ogDescription")).trim()||h;$.textContent=x,$.hidden=!x,O.textContent=ha(de("canonical"))||location.host||"",ce.textContent=b?"Large image card \xB7 1.91:1":"Summary card",Z.textContent=b?"Shared links show the large image.":"Add an image for the large card.",se.hidden=!(io()&&pn.titleMode.read(document)==="custom"),F?.refresh()}function _(){let r={};for(let[h,b]of o){let x=b.type==="checkbox"?b.checked:b.value;x!==t[h]&&(r[h]=x)}return F&&!F.usesImageField()&&delete r.ogImage,r}function ae(r){let h={};if("canonical"in r){let b=ao(r.canonical);b&&(h.canonical=b)}if("ogImage"in r){let b=ro(r.ogImage,Te());b&&(h.ogImage=b)}return h}function be(r){let h=Vt(),b={};for(let x of Object.keys(r))u.has(x)||h[x]!==t[x]&&h[x]!==r[x]&&(b[x]=h[x]);return b}function De(r){for(let h of Object.keys(r)){let b=o.get(h);if(b&&d.contains(b)){d.open=!0;return}}}function Je(r){De(r);for(let[h,b]of a){let x=r[h]||"";b.textContent=x,b.hidden=!x,x?o.get(h)?.setAttribute("aria-invalid","true"):o.get(h)?.removeAttribute("aria-invalid")}}function rt(r){De(r);for(let[h,b]of p){let x=r[h],H=x!==void 0;b.row.hidden=!H,b.theirs.textContent=H?fa(h,x):""}}function it(){if(!(window.clay&&window.clay.mode==="edit")){Ce();return}let r=_(),b=io()?W||("title"in r?"custom":""):"";for(let me of p.values())me.row.hidden=!0;Je({});let x=!!F?.changed();if(!Object.keys(r).length&&!b&&!x){Ce();return}let H=ae(r);if(Object.keys(H).length){Je(H);return}let ie=be(r);if(Object.keys(ie).length){rt(ie);return}let he=b?{...r,titleMode:b}:r,Le=x?F.largeImage():void 0,_e=null,He=()=>{x&&(_e=F.write(document)),ft(document,he,{largeImage:Le})},je=window.clay&&window.clay.undo;if(je&&typeof je.commit=="function")je.commit(Xo,He);else{let me=Nt(document).values;He(),ma(me,_e)}Ce(),ho()}function lt(){let r=!!(window.clay&&window.clay.mode==="edit");K.hidden=!m||!r,j.hidden=m||!r,S.hidden=!m||!r||!/(^|\.)hyperclay\.com$/i.test(location.hostname)}function Fe(){let r=!!(window.clay&&window.clay.mode==="edit");for(let h of o.values())h.type==="checkbox"?h.disabled=!r:h.readOnly=!r;N.hidden=r,B.hidden=!r,lt(),F?.setEditing(r)}function Pe(){f||(Fe(),m||re())}function Ce(){f||(f=!0,J.dispose(),F?.destroy(),document.removeEventListener("clay:modechange",Pe),xe&&xe.disconnect(),we.remove(),w?.remove(),n&&n.isConnected&&typeof n.focus=="function"&&n.focus())}async function Ke(){let r;try{r=await fetch(location.href,{method:"HEAD"})}catch{return}if(f||!D.isConnected)return;let h=r&&r.headers&&typeof r.headers.get=="function"?r.headers.get("x-robots-tag"):"";!h||!/noindex/i.test(h)||(T.textContent=ea,T.hidden=!1)}async function re(){if(typeof(window.clay&&window.clay.upload)!="function")return;let h=null;try{h=await dt()}catch{h=null}f||!D.isConnected||(m=!!(h&&Array.isArray(h.extensions)&&h.extensions.includes("upload")),Fe())}M.addEventListener("input",()=>{X(),J.changed()}),o.get("title").addEventListener("input",()=>{W=""}),se.addEventListener("click",()=>{W="derived",o.get("title").value=pa(),X()}),K.addEventListener("click",()=>v.click()),v.addEventListener("change",async()=>{let r=v.files&&v.files[0];if(!r)return;let h=window.clay&&window.clay.upload;if(typeof h!="function")return;K.disabled=!0;let b;try{b=await h(r)}catch{b=null}if(K.disabled=!1,f||!D.isConnected)return;let x=b&&b.ok&&Array.isArray(b.uploads)?b.uploads[0]:null;!x||!x.url||(o.get("ogImage").value=x.url,X())}),Y.addEventListener("click",it),B.addEventListener("click",Ce),N.addEventListener("click",async()=>{let r=window.clay;if(!r||typeof r.setMode!="function")return;let h=r.storage&&r.storage.session;h&&h.set(to,!0);let b;try{b=await r.setMode("edit")}catch{b=null}if(f||!!b&&b.ok!==!1&&!!b.reloading)return;h&&h.remove(to);let H=on(b);H&&(window.clay?.menu?.note||window.clay?.toast)?.(H,"error"),b&&b.ok!==!1&&Fe()});let we=document.createElement("style");we.id="clay-seo-vars",we.setAttribute("clay","editor-ui"),document.head.append(we);let xe=null;function Re(){we.textContent=`:root { --clay-seo-height: ${Math.ceil(D.getBoundingClientRect().height)}px; }`}D.addEventListener("keydown",r=>{r.key==="Escape"&&(r.preventDefault(),Ce())}),document.addEventListener("clay:modechange",Pe);let Be=ln();Be&&D.setAttribute("part","dock"),Kt(D,{x:0,y:0,width:innerWidth,height:Math.min(200,innerHeight)},rn),Be&&D.style.removeProperty("--bevel-surface"),w=en({name:"seo",content:D,css:Be?[Ct,oo,Qt,Be,la]:[Ct,oo,Qt],before:document.body.firstChild}),Re(),typeof ResizeObserver=="function"&&(xe=new ResizeObserver(()=>{Se(),Re()}),xe.observe(D)),X(),Fe(),o.get("title").focus(),Ke(),re()}export{er as open};
