import{b as rn}from"./c-HAWFNBYG.js";import{a as cn}from"./c-AQYCG7QW.js";import{c as zt}from"./c-LNOLEWLM.js";import{b as ln,k as sn}from"./c-VVA72NS2.js";import{a as an}from"./c-KWC3MP7U.js";import{b as en}from"./c-X27M7AB4.js";import{c as tn,e as nn}from"./c-SILMIB74.js";import{c as Xt}from"./c-PKCCHJ5X.js";import{a as on}from"./c-MN2Q6R3W.js";import{e as pt}from"./c-CDVG3A3Y.js";import"./c-RQPRX2Y4.js";import"./c-P7KNDG34.js";import{d as Ct}from"./c-2NCRZVBR.js";import"./c-7VRRDAPW.js";import"./c-VSIR3TYZ.js";import{m as Jt,v as Kt}from"./c-QTW5G2ER.js";import"./c-EB5Z5W4D.js";import"./c-JFCPW33M.js";import"./c-F3Z6NZPW.js";import"./c-2YYDMLNZ.js";import"./c-SSC4T5IR.js";import"./c-MEW6OJZ2.js";import"./c-WRBKEJD4.js";import"./c-VHNSBD2M.js";var ko=/^[a-z][a-z0-9+.-]*:/i,Eo=["noindex","nofollow"],Ao=["ogTitle","ogDescription","ogImage","ogImageAlt","siteName"],ee=e=>e==null?"":String(e),Ve=e=>ee(e).trim()!=="",tt=e=>e.head||e.querySelector("head"),We=(e,t,n)=>Array.from(tt(e).querySelectorAll("meta")).filter(o=>ee(o.getAttribute(t)).trim().toLowerCase()===n),Tt=(e,t)=>Array.from(tt(e).querySelectorAll("link")).filter(n=>ee(n.getAttribute("rel")).trim().toLowerCase().split(/\s+/).includes(t)),Lt=e=>Array.from(tt(e).querySelectorAll("title")),Mt=e=>We(e,"name","robots"),ze=e=>e.remove();function ft(e,t,n){let o=e.createElement("meta");return o.setAttribute(t,n),tt(e).appendChild(o),o}function So(e,t){let n=e.createElement("link");return n.setAttribute("rel",t),tt(e).appendChild(n),n}function jt(e,t,n,o){(We(e,t,n)[0]||ft(e,t,n)).setAttribute("content",o)}function Qe(e,t,{trim:n=!1}={}){let o=a=>We(a,e,t);return{find:o,read(a){let p=o(a)[0];return p?ee(p.getAttribute("content")):""},write(a,p){let u=o(a),f=ee(p);if(!Ve(f)){u.forEach(ze);return}(u[0]||ft(a,e,t)).setAttribute("content",n?f.trim():f),u.slice(1).forEach(ze)}}}var pn=e=>ee(e.getAttribute("content")).split(",").map(t=>t.trim()).filter(Boolean);function Co(e,t){let n=Mt(e),o=(n[0]?pn(n[0]):[]).filter(f=>!Eo.includes(f.toLowerCase())),a=[];t.index===!1&&a.push("noindex"),t.follow===!1&&a.push("nofollow");let p=a.concat(o);if(!p.length){n.forEach(ze);return}(n[0]||ft(e,"name","robots")).setAttribute("content",p.join(", ")),n.slice(1).forEach(ze)}function dn(e){let t=e==="noindex"?"index":"follow",n=t==="index"?"follow":"index";return{find:Mt,read(o){let a=Mt(o)[0];return a?!pn(a).some(p=>p.toLowerCase()===e):!0},write(o,a){let p={index:!0,follow:!0};p[t]=!!a,p[n]=Ee[n].read(o),Co(o,p)}}}var zo={find:Lt,read(e){let t=Lt(e)[0];return t?ee(t.textContent):""},write(e,t){let n=Lt(e),o=ee(t);if(!Ve(o)){n.forEach(ze);return}let a=n[0]||e.createElement("title");n.length||tt(e).appendChild(a),a.textContent=o,n.slice(1).forEach(ze)}},To={find(e){let t=e.documentElement;return t&&t.hasAttribute("lang")?[t]:[]},read(e){let t=e.documentElement;return t&&t.hasAttribute("lang")?ee(t.getAttribute("lang")):""},write(e,t){let n=e.documentElement;if(!n)return;let o=ee(t);if(!Ve(o)){n.removeAttribute("lang");return}n.setAttribute("lang",o.trim())}},Lo={find:e=>Tt(e,"canonical"),read(e){let t=Tt(e,"canonical")[0];return t?ee(t.getAttribute("href")):""},write(e,t){let n=Tt(e,"canonical"),o=ee(t);if(!Ve(o)){n.forEach(ze);return}(n[0]||So(e,"canonical")).setAttribute("href",o.trim()),n.slice(1).forEach(ze)}},ht="clay-seo-title-mode",jo={find:e=>We(e,"name",ht),read(e){return We(e,"name",ht).some(n=>ee(n.getAttribute("content")).trim().toLowerCase()==="custom")?"custom":"derived"},write(e,t){let n=We(e,"name",ht);if(ee(t).trim().toLowerCase()!=="custom"){n.forEach(ze);return}(n[0]||ft(e,"name",ht)).setAttribute("content","custom"),n.slice(1).forEach(ze)}},Ee={title:zo,description:Qe("name","description"),lang:To,canonical:Lo,index:dn("noindex"),follow:dn("nofollow"),ogTitle:Qe("property","og:title"),ogDescription:Qe("property","og:description"),ogImage:Qe("property","og:image",{trim:!0}),ogImageAlt:Qe("property","og:image:alt"),siteName:Qe("property","og:site_name"),twitterSite:Qe("name","twitter:site"),titleMode:jo},hn=Object.fromEntries(Object.keys(Ee).map(e=>[e,{read:Ee[e].read,write:Ee[e].write}]));function fn(e){let t=e.hostname.toLowerCase();return t==="localhost"||t.endsWith(".localhost")||t==="127.0.0.1"}function It(e){try{return new URL(e)}catch{return null}}function Nt(e){return e.protocol==="http:"||e.protocol==="https:"}function un(e){let t=e.location&&e.location.href||e.URL||e.baseURI||"",n=It(t);return!n||!Nt(n)||fn(n)?"":n.origin+n.pathname}function mn(e){let t=ee(e).trim();if(!t)return"";let n=It(t);return!n||!Nt(n)?"Enter a full http: or https: address.":fn(n)?"A localhost address cannot be a canonical URL.":""}function Mo(e,t){let n=ee(e).trim();if(!n)return"";if(ko.test(n)){let o=It(n);return!o||!Nt(o)?"Use an http: or https: image address.":""}if(t)try{new URL(n,t)}catch{return"Use an http: or https: image address."}return""}function gn(e,t){let n=("canonical"in t?ee(t.canonical).trim():Ee.canonical.read(e)).trim();return n&&!mn(n)?n:""}function Io(e,t,n){let o=Ao.some(f=>f in t&&Ve(t[f])),a="canonical"in t&&Ve(t.canonical);if(!o&&!a&&!("ogImage"in t)&&typeof n!="boolean")return;if(o||a){We(e,"property","og:type").length||jt(e,"property","og:type","website");let f=gn(e,t)||un(e);f&&jt(e,"property","og:url",f)}let p="ogImage"in t?t.ogImage:Ee.ogImage.read(e),u=typeof n=="boolean"?n:Ve(p);jt(e,"name","twitter:card",u?"summary_large_image":"summary")}function Rt(e){let t={},n={};for(let o of Object.keys(Ee)){let a=Ee[o];t[o]=a.read(e),n[o]=a.find(e).length>0}return{values:t,present:n}}function ut(e,t,{largeImage:n}={}){let o=t||{},a=Object.keys(Ee).filter(k=>k in o),p={};if(a.includes("canonical")){let k=mn(o.canonical);k&&(p.canonical=k)}if(a.includes("ogImage")){let k=gn(e,o)||un(e),m=Mo(o.ogImage,k);m&&(p.ogImage=m)}if(Object.keys(p).length)return{normalized:[],errors:p};let u=[],f=new Set;for(let k of a){let m=Ee[k].find;m(e).length>1&&!f.has(m)&&(f.add(m),u.push(k))}for(let k of a)Ee[k].write(e,o[k]);return Io(e,o,n),{normalized:u,errors:{}}}var y={modes:"Preview image",modeShare:"Template",modeUpload:"Upload image",modeNone:"None",names:{"split-folio":"Split Folio",scoreboard:"Scoreboard","index-card":"Index Card",specimen:"Specimen","leaf-frame":"Leaf Frame","dot-ribbon":"Dot Ribbon",bookplate:"Bookplate"},tagDefault:"Default",tagEdited:"Edited",previousDesign:"Previous design",nextDesign:"Next design",headDefault:"Default design",headLarge:"Large image card \xB7 1.91:1",headSummary:"Summary card",headBusy:"Making image\u2026",headFailed:"Image failed",noteDefault:"Links show this default design until you pick one.",noteHeadline:"Click the headline to change it.",noteHeadlineChanged:"Headline changed for the share image only.",syncWithPage:"Sync with page",noteBusy:"Links keep the last image until the new one is ready.",busyLabel:"Making the share image",noteOnExport:"The image is made when this file is exported.",noteUpload:"Your own image is used instead of the share image. The design is kept if you switch back.",noteNone:"Shared links show the title and description with no image.",noExtension:"This host can't make share images. Hyperclay and Hyperclay Desktop can.",photoNote:"Only used in the share image, never added to the page.",photoNone:"No photo",photoNoneNote:"The page's own image is used. Without one the card shows text only.",photoUpload:"Upload photo",photoReplace:"Replace",photoRemove:"Remove",photoUploaded:"Card photo",photoFailed:{"too-large":"The photo is larger than 10 MB.","unsupported-type":"The photo must be a JPEG, PNG or WebP image.",other:"The photo could not be uploaded. Try again."},editCode:"Edit HTML and CSS",editorHeading:"Card HTML and CSS",tabHtml:"HTML",tabCss:"CSS",resetTo:e=>`Reset to ${e}`,editorNote:"Changes show in the preview as you type. The title and description fields come back when you close the editor.",failTitle:"The share image could not be made.",failTail:"Links keep showing the last image that worked.",failReason:{"render-timeout":"The image took too long to make.","render-failed":"Something in the card stopped the image from being made.","too-large":"The image came out too large to store.","photo-missing":"The card photo is missing or is not an image.","empty-card":"The card's HTML and CSS made an empty card.","image-deleted":"The share image was deleted from this file's uploads.",other:"The host could not make it."}};var No=/([^/])\.(?:html?|htmlclay|hyperclay)$/i;var bn=e=>String(e).replace(No,"$1");var Ro=/[\t\n\f\r ]+/g,Ho=/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g,yn=new Set(["SCRIPT","STYLE","TEMPLATE","NOSCRIPT","TITLE","DESC"]),Oo=new Set(["not","has","nth-child","nth-last-child","nth-of-type","nth-last-of-type","first-child","last-child","first-of-type","last-of-type","only-child","only-of-type","root"]),Te={field:["share-image-field","share-field"],text:["share-image-text","share-text"],count:["share-image-count-items","share-count"],src:["share-image-src","share-src"]},Uo=Object.values(Te).flat(),Do=["title","description","image","site"],De=/^\/_\/uploads\/[^?#]+\/share-image-[0-9a-f]{8,64}\.png$/;function Ut(e){let t=String(e??"").trim();return t.startsWith("/_/uploads/")&&!t.startsWith("//")||/^data:image\//i.test(t)}function $e(e){return String(e??"").replace(Ro," ").replace(Ho,"")}function Fo(e){let t=0;for(let n of String(e))t+=1;return t}function Po(e){let t=Fo(e);return t<45?"sm":t<=90?"md":"lg"}function Ye(e){return String(e.tagName||e.nodeName||"").toUpperCase()}function Ot(e){let t="",n=o=>{for(let a=o.firstChild;a;a=a.nextSibling)a.nodeType===3?t+=a.data:a.nodeType===1&&Ye(a)==="BR"?t+=" ":a.nodeType===1&&!yn.has(Ye(a))&&n(a)};return n(e),$e(t)}function gt(e){let t=String(e??"").trim();if(!t)return"empty selector";let n=null,o=0;for(let a=0;a<t.length;a++){let p=t[a];if(n){p==="\\"?a++:p===n&&(n=null);continue}if(p==='"'||p==="'"){n=p;continue}if(p==="["){o++;continue}if(p==="]"){o--;continue}if(!o&&p===":"){if(t[a+1]===":")return"pseudo-elements are not allowed";let u=/^[a-zA-Z-]+/.exec(t.slice(a+1)),f=u?u[0].toLowerCase():"";if(!Oo.has(f))return":"+f+" is not in the share-image selector subset";if(f==="has"&&/^\(\s*[>+~]/.test(t.slice(a+4)))return":has() with a leading combinator is not in the share-image selector subset"}}return null}function at(e){return e.filter(t=>!(t.closest&&t.closest("template")))}function Ht(e,t){if(gt(t))return null;try{return at(Array.from(e.querySelectorAll(t)))}catch{return null}}function mt(e,t,n){for(let o of at(Array.from(e.querySelectorAll("head meta"))))if(String(o.getAttribute(t)||"").trim().toLowerCase()===n)return $e(o.getAttribute("content"));return""}function xn(e,t){for(let n of at(Array.from(e.querySelectorAll(t))).filter(o=>!o.closest("[hidden]"))){let o=Ot(n);if(o)return o}return""}function se(e){let t=e.head||e.querySelector("head");if(!t)return null;for(let n=t.firstElementChild;n;n=n.nextElementSibling)if(Ye(n)==="TEMPLATE"&&n.hasAttribute("share-image"))return n;return null}function Dt(e){for(let t of at(Array.from(e.querySelectorAll("head meta")))){if(String(t.getAttribute("property")||"").trim().toLowerCase()!=="og:image")continue;let n=$e(t.getAttribute("content"));if(n&&!De.test(n))return n}return""}function Ft(e,t=Ut){for(let n of at(Array.from(e.querySelectorAll("body img[src]"))).filter(o=>!o.closest("[hidden]"))){let o=String(n.getAttribute("src")||"").trim();if(o&&!De.test(o)&&t(o))return o}return""}function Bo(e,{fileName:t="",site:n="",imageAllowed:o=Ut}={}){let a=bn(t),p=mt(e,"property","og:title")||xn(e,"body h1")||$e((e.querySelector("head title")||e.querySelector("title"))?.textContent)||xn(e,"body h2")||$e(a),u=mt(e,"property","og:description")||mt(e,"name","description"),f=mt(e,"property","og:site_name")||$e(n);return{title:p,description:u,image:Ft(e,o),site:f}}function vn(e){return e.content||e}function _o(e){for(let[t,n]of Object.entries(Te))for(let o of n)if(e.hasAttribute(o))return{kind:t,attr:o,value:e.getAttribute(o)};return null}function Go(e){let t=vn(e);return Array.from(t.querySelectorAll(Uo.map(n=>"["+n+"]").join(","))).filter(n=>{let o=n.closest?n.closest("template"):null;return!o||o===e})}function wn(e,t){let n=new Map;return o=>(n.has(o)||n.set(o,t&&t[o]?se(e("<!doctype html><html><head>"+t[o]+"</head><body></body></html>")):null),n.get(o))}function kn(e){for(let t=e.firstChild;t;t=t.nextSibling){if(t.nodeType!==1)continue;if(Ye(t)==="H1")return t;if(Ye(t)==="TEMPLATE")continue;let n=kn(t);if(n)return n}return null}function qo(e,t,n){let o=kn(vn(e));if(!o)return null;let a=new Map(t.map((f,k)=>[f,n[k]])),p="",u=f=>{let k=a.get(f);if(k){!k.hidden&&"text"in k&&(p+=k.text);return}for(let m=f.firstChild;m;m=m.nextSibling)m.nodeType===3?p+=m.data:m.nodeType===1&&Ye(m)==="BR"?p+=" ":m.nodeType===1&&!yn.has(Ye(m))&&u(m)};return u(o),$e(p)}function En(e,t={}){let n=t.template||se(e),o=t.imageAllowed||Ut,a=Dt(e);if(a)return{mode:"hand-set",image:a};let p=n?String(n.getAttribute("share-image")||"").trim().toLowerCase():"";if(n&&n.hasAttribute("disabled"))return{mode:"none",starter:p};let u=Bo(e,{...t,imageAllowed:o}),f=n?p:u.image?"split-folio":"leaf-frame",k=n||(t.starterTemplate?t.starterTemplate(f):null),m=[],V=[],F=!1,$=!1,D=k?Go(k):null;(D||[]).forEach((M,L)=>{let P=Ot(M),{kind:z,attr:Y,value:U}=_o(M),q="";if(z==="field"){let I=String(U).trim().toLowerCase();if(Do.includes(I)||V.push({i:L,attr:Y,value:I,reason:"unknown field"}),q=u[I]||"",I==="image"){F=!0,q||($=!0),m.push({i:L,kind:z,field:I,src:q,hidden:!q});return}}else if(z==="text"){let I=Ht(e,U);I||V.push({i:L,attr:Y,value:U,reason:gt(U)||"invalid selector"}),q=I&&I.length?Ot(I[0]):""}else if(z==="count"){let I=Ht(e,U);I||V.push({i:L,attr:Y,value:U,reason:gt(U)||"invalid selector"}),q=I&&I.length?String(I.length):""}else{let I=Ht(e,U);I||V.push({i:L,attr:Y,value:U,reason:gt(U)||"invalid selector"});let G=I&&I.length?String(I[0].getAttribute("src")||"").trim():"";G&&!o(G)&&V.push({i:L,attr:Y,value:G,reason:"image is not on this host"});let oe=G&&o(G)?G:"";m.push({i:L,kind:z,src:oe,hidden:!oe});return}let te=q||P;m.push({i:L,kind:z,text:te,hidden:!te})});let ce=k?qo(k,D,m):null,J={"data-title-size":Po(ce??u.title)};F&&$&&(J["data-missing-image"]="");let v=!!(k&&k.hasAttribute("inherit-styles"));return{mode:n?"card":"default",starter:f,fields:u,slots:m,hostAttrs:J,inherit:v,problems:V}}var An=["split-folio","scoreboard","index-card","specimen","leaf-frame","dot-ribbon","bookplate"],bt={"split-folio":`<template share-image="split-folio">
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
    <span class="site" share-image-field="site"></span>
    <div class="main">
      <h1 share-image-field="title" dir="auto"></h1>
      <p share-image-field="description" dir="auto"></p>
    </div>
  </div>
  <div class="art"><img share-image-field="image" alt=""></div>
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
      <span class="site" share-image-field="site" dir="auto"></span>
    </div>
    <div class="upper">
      <h1 share-image-field="title" dir="auto"></h1>
      <p share-image-field="description" dir="auto"></p>
    </div>
    <div class="counts">
      <div class="stat">
        <b class="num" share-image-count-items="[item]:not([data-done]), [data-item]:not([data-done])"></b>
        <span class="lbl" share-image-text="[data-label-active]" dir="auto">Active</span>
      </div>
      <div class="stat">
        <b class="num" share-image-count-items="[item][data-done], [data-item][data-done]"></b>
        <span class="lbl" share-image-text="[data-label-done]" dir="auto">Completed</span>
      </div>
      <div class="stat">
        <b class="num" share-image-text="[data-stat-extra]"></b>
        <span class="lbl" share-image-text="[data-label-extra]" dir="auto">Total</span>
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
        <span share-image-field="site" dir="auto"></span>
        <span share-image-text="[data-ref]" dir="auto">INDEX // HTML</span>
      </div>
      <div class="body">
        <h1 share-image-field="title" dir="auto"></h1>
        <p share-image-field="description" dir="auto"></p>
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
    .cell:has(> [share-image-count-items][hidden]) { display: none; }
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
      <span class="cell" share-image-field="site"></span>
      <span class="cell"><span share-image-count-items="main li"></span> items</span>
      <span class="cell"><span class="swatch"></span></span>
    </div>
    <div class="main">
      <h1 share-image-field="title" dir="auto"></h1>
      <p share-image-field="description" dir="auto"></p>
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
      <h1 share-image-field="title" dir="auto"></h1>
      <p share-image-field="description" dir="auto"></p>
      <span class="site" share-image-field="site"></span>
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
  <span class="site" share-image-field="site"></span>
  <div class="main"><h1 share-image-field="title" dir="auto"></h1><p share-image-field="description" dir="auto"></p></div>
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
    <h1 share-image-field="title" dir="auto"></h1>
    <p share-image-field="description" dir="auto"></p>
    <span class="site" share-image-field="site"></span>
  </div>
</template>`};function Sn(e){return e?"split-folio":"leaf-frame"}var vt=An,xt=Object.values(Te).flat(),Ln=Te.field[0],Zo=e=>Te.field.some(t=>e.hasAttribute(t)),Qo=/\[(\s*)share-(field|text|count|src)(?![\w-])/g,jn=["og:image","twitter:image"],Mn=["og:image:width","og:image:height","og:image:type"];function Ae(e){let t=document.createElement("template");t.innerHTML=String(e||"").trim();let n=t.content.firstElementChild;return n&&n.localName==="template"&&n.hasAttribute("share-image")?n:null}var Vo=e=>String(e.getAttribute("share-image")||"").trim().toLowerCase(),ot=e=>bt[e]||"";function Wo(e){for(let[t,n]of Object.values(Te))for(let o of e.querySelectorAll("["+n+"]"))o.hasAttribute(t)||o.setAttribute(t,o.getAttribute(n)),o.removeAttribute(n);for(let t of e.querySelectorAll("style"))t.textContent=t.textContent.replace(Qo,(n,o,a)=>"["+o+Te[a][0])}function In(e=document){let t=se(e);if(!t)return null;let n=t.cloneNode(!0);return n.removeAttribute("disabled"),Wo(n.content),{name:Vo(t),draft:n.outerHTML,disabled:t.hasAttribute("disabled")}}function Cn(e){let t=e.cloneNode(!0),n=a=>{let p=[...a.attributes].map(u=>[u.name,u.value]).sort(([u],[f])=>u<f?-1:u>f?1:0);for(let[u]of p)a.removeAttribute(u);for(let[u,f]of p)a.setAttribute(u,f)},o=a=>{for(let p of a.querySelectorAll("*"))n(p),p.localName==="template"&&o(p.content)};return n(t),o(t.content),t.outerHTML.replace(/\s+/g," ").replace(/>\s+</g,"><").trim()}function wt(e,t){let n=Ae(e),o=Ae(t);return!!n&&!!o&&Cn(n)===Cn(o)}function Nn(e,t){let n=Ae(e);return n?(t(n.content),n.outerHTML):e}function Pt(e){for(let t of e.children){if(t.localName==="h1")return t;if(t.localName==="template")continue;let n=Pt(t);if(n)return n}return null}var $o=e=>xt.some(t=>e.hasAttribute(t));function Bt(e){let t=Ae(e),n=t&&Pt(t.content);return n&&!$o(n)?n.textContent:null}function kt(e,t){return Nn(e,n=>{let o=Pt(n);if(o)if(t==null){for(let a of xt)o.removeAttribute(a);o.setAttribute(Ln,"title"),o.textContent=""}else{for(let a of xt)o.removeAttribute(a);o.textContent=t}})}var zn=e=>!xt.some(t=>e.hasAttribute(t)),Yo=/\/share-photo-[0-9a-f]{16}\.(?:jpg|png)$/;function _t(e){if(!e)return null;let t=[...e.querySelectorAll("img")];return t.find(n=>Te.field.some(o=>String(n.getAttribute(o)||"").trim().toLowerCase()==="image"))||t.find(n=>zn(n)&&Yo.test(n.getAttribute("src")||""))||t.find(zn)||null}var Gt=e=>!!_t(Ae(e)?.content);function Rn(e){let t=_t(Ae(e)?.content);return t&&!Zo(t)&&t.getAttribute("src")||""}function Et(e,t){return Nn(e,n=>{let o=_t(n);if(o)if(t){for(let a of Te.field)o.removeAttribute(a);o.setAttribute("src",t)}else o.setAttribute(Ln,"image"),o.removeAttribute("src")})}function Hn(e,t){let n=ot(e);return!!n&&!wt(Et(kt(t,null),""),n)}function Tn(e){let t=String(e).replace(/^\s*\n/,"").replace(/\s+$/,"").split(`
`),n=t.filter(a=>a.trim()).map(a=>a.match(/^ */)[0].length),o=n.length?Math.min(...n):0;return t.map(a=>a.slice(o)).join(`
`)}function qt(e){let t=Ae(e);if(!t)return{html:"",css:""};let n=[...t.content.children].find(a=>a.localName==="style"),o=n?n.textContent:"";return n&&n.remove(),{html:Tn(t.innerHTML),css:Tn(o)}}function On(e,{html:t,css:n}){let o=Ae(e);if(!o)return e;if(o.innerHTML=`
`+t+`
`,String(n).trim()){let a=document.createElement("style");a.textContent=`
`+n+`
`,o.content.prepend(a)}return o.outerHTML}function Un(e,t,{disabled:n=!1}={}){let o=Ae(t);if(!o||!e.head)return!1;let a=e.importNode(o,!0);a.toggleAttribute("disabled",n);let p=se(e);return p?p.replaceWith(a):e.head.append(a),!0}function Dn(e,t){let n=se(e);return n?(n.toggleAttribute("disabled",t),!0):!1}var nt=e=>String(e.getAttribute("property")||e.getAttribute("name")||"").trim().toLowerCase(),yt=e=>String(e.getAttribute("content")||"").trim(),Fn=e=>e.head?[...e.head.children].filter(t=>t.localName==="meta"):[];function it(e){let t=Fn(e),n=t.some(o=>nt(o)==="og:image"&&De.test(yt(o)));return t.filter(o=>jn.includes(nt(o))&&De.test(yt(o))||n&&Mn.includes(nt(o)))}function Je(e){let t=Fn(e),n=a=>yt(a)&&!De.test(yt(a)),o=t.some(a=>nt(a)==="og:image"&&n(a));return t.filter(a=>jn.includes(nt(a))&&n(a)||o&&Mn.includes(nt(a)))}function Pn(e){for(let t of e)t.remove();return e.length}var Jo=["fonts.googleapis.com","fonts.gstatic.com","fonts.bunny.net"];function Zt(e,t=Jo){let n=e.defaultView,o={"#ffffff":"#F6F7F9","#000000":"#0B0C13"},a=new Set(["serif","sans-serif","monospace","cursive","fantasy","system-ui","ui-serif","ui-sans-serif","ui-monospace","ui-rounded","emoji","math","fangsong"]),p="*,*::before,*::after{box-sizing:border-box}[hidden]{display:none !important}",u=null,f=r=>n.getComputedStyle(r);function k(r){let s=/rgba?\(([^)]+)\)/.exec(r||"");if(!s)return null;let c=s[1].split(/[ ,\/]+/).filter(Boolean).map(Number);return{r:c[0],g:c[1],b:c[2],a:c.length>3?c[3]:1}}let m=r=>"#"+[r.r,r.g,r.b].map(s=>Math.round(s).toString(16).padStart(2,"0")).join(""),V=r=>(r/=255,r<=.03928?r/12.92:Math.pow((r+.055)/1.055,2.4)),F=r=>.2126*V(r.r)+.7152*V(r.g)+.0722*V(r.b),$=(r,s)=>{let c=F(r),d=F(s);return(Math.max(c,d)+.05)/(Math.min(c,d)+.05)},D=(r,s,c)=>({r:r.r+(s.r-r.r)*c,g:r.g+(s.g-r.g)*c,b:r.b+(s.b-r.b)*c,a:1});function ce(r,s,c){if($(r,s)>=c)return r;let d=F(s)>.4?{r:11,g:12,b:19}:{r:246,g:247,b:249};for(let g=.1;g<=1.0001;g+=.1){let S=D(r,d,g);if($(S,s)>=c)return S}return d}let J=r=>o[r.toLowerCase()]||r;function v(){if(u)return u;let r=e.createElement("iframe");r.setAttribute("style","position:absolute;width:0;height:0;border:0;visibility:hidden"),e.documentElement.appendChild(r);let s=r.contentDocument;s.open(),s.write('<!doctype html><html><body><h1>x</h1><code>x</code><a href="#">x</a><button>x</button></body></html>'),s.close();let c=(d,g)=>r.contentWindow.getComputedStyle(s.querySelector(d)).getPropertyValue(g);return u={h1:c("h1","font-family"),body:c("body","font-family"),mono:c("code","font-family"),color:c("body","color"),link:c("a","color"),buttonBg:c("button","background-color")},r.remove(),u}function M(r){for(let s of e.querySelectorAll(r))if(!s.closest("template")&&!s.closest("[hidden]"))return s;return null}function L(){let r=new Set,s=S=>{for(let R of S){if(R.cssRules&&!R.selectorText)try{s(R.cssRules)}catch{}if(R.styleSheet)try{s(R.styleSheet.cssRules)}catch{}if(R.selectorText&&/(^|,)\s*(:root|html)\s*(,|$)/i.test(R.selectorText))for(let B=0;B<R.style.length;B++)R.style[B].startsWith("--")&&r.add(R.style[B])}};for(let S of e.styleSheets)try{s(S.cssRules)}catch{}let c=e.documentElement.style;for(let S=0;S<c.length;S++)c[S].startsWith("--")&&r.add(c[S]);let d=f(e.documentElement),g={};for(let S of r)g[S]=d.getPropertyValue(S).trim();return g}function P(r){let s=[],c="",d=null;for(let g of r){if(d){g===d?d=null:c+=g;continue}if(g==='"'||g==="'"){d=g;continue}if(g===","){s.push(c.trim()),c="";continue}c+=g}return c.trim()&&s.push(c.trim()),s.filter(Boolean)}function z(r){let s=e.createElement("canvas").getContext("2d"),c="mmmmmmmmmmlli1WQ@#";return["monospace","serif","sans-serif"].some(d=>{s.font="72px "+d;let g=s.measureText(c).width;return s.font='72px "'+r+'", '+d,s.measureText(c).width!==g})}function Y(r){let s=new Map;for(let d of e.fonts){let g=d.family.replace(/^["']|["']$/g,"");s.set(g,s.get(g)||d.status==="loaded")}let c=P(r).filter(d=>a.has(d.toLowerCase())||(s.has(d)?s.get(d):z(d)));return c.some(d=>!a.has(d.toLowerCase()))?c.map(d=>a.has(d.toLowerCase())?d:'"'+d+'"').join(", "):""}function U(r){let s=e.createElement("i");if(s.style.color=r,!s.style.color)return null;e.documentElement.appendChild(s);let c=k(f(s).color);return s.remove(),c}async function q(){await Promise.race([e.fonts.ready,new Promise(d=>n.setTimeout(d,3e3))]);let r=v(),s=[],c=d=>{let g=e.createElement(d);return g.textContent="x",g.setAttribute("style","position:absolute;left:-9999px;top:0"),(e.body||e.documentElement).appendChild(g),s.push(g),g};try{let d={},g=M("body h1")||c("h1"),S=M("body code, body pre, body kbd, body samp")||c("code"),R=e.body||e.documentElement,B=_=>f(_).getPropertyValue("font-family"),W=B(g),w=B(R),Q=B(S),ae=(_,ie)=>{let be=Y(ie);be&&(d[_]=be)};W!==r.h1&&W!==r.body?ae("--share-page-font-heading",W):w!==r.body&&ae("--share-page-font-heading",w),w!==r.body&&ae("--share-page-font-body",w),Q!==r.mono&&ae("--share-page-font-mono",Q);let j=k(f(R).backgroundColor);(!j||j.a===0)&&(j=k(f(e.documentElement).backgroundColor));let Z=j&&j.a>0,pe=k(f(R).color),Le=Z?j:{r:255,g:255,b:255};Z&&(d["--share-page-bg"]=J(m(j))),(Z||f(R).color!==r.color)&&pe&&(d["--share-page-text"]=J(m(ce(pe,Le,4.5))));let he=L(),Se=Object.keys(he).find(_=>/accent|primary|brand|highlight/i.test(_)&&U(he[_])),K=Se?U(he[Se]):null;if(!K){let _=M("body a[href]");if(_){let ie=f(_).color;ie!==r.link&&ie!==f(R).color&&(K=k(ie))}}if(!K){let _=M("body button");if(_){let ie=f(_).backgroundColor,be=k(ie);be&&be.a>0&&ie!==r.buttonBg&&(K=be)}}K&&(d["--share-page-accent"]=J(m(ce(K,Le,3))));for(let _ of Object.keys(he))_.startsWith("--share-page-")&&he[_]&&(d[_]=he[_]);return{look:d,rootVars:he}}finally{for(let d of s)d.remove()}}function te(r,s){return r.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g,(c,d,g)=>{try{return'url("'+new URL(g,s).href+'")'}catch{return c}})}function I(r){try{return t.includes(new URL(r).hostname)}catch{return!1}}function G(r,s){let c=d=>{let g;try{g=d.cssRules}catch{d.href&&I(d.href)&&s(d.href);return}let S=d.href||e.baseURI;for(let R of Array.from(g)){if(R.type===n.CSSRule.IMPORT_RULE){R.styleSheet&&c(R.styleSheet);continue}r(R,S)}};for(let d of Array.from(e.styleSheets))d.ownerNode&&d.ownerNode.closest&&d.ownerNode.closest("template")||c(d)}function oe(){let r=[],s=[];return G((c,d)=>{c.type===n.CSSRule.FONT_FACE_RULE&&s.push(te(c.cssText,d))},c=>r.push('@import url("'+c+'");')),r.concat(s).join(`
`)}function ve(){let r=[],s=[];return G((c,d)=>{c.type===n.CSSRule.FONT_FACE_RULE||c.type===n.CSSRule.NAMESPACE_RULE||c.type===n.CSSRule.CHARSET_RULE||s.push(te(c.cssText,d))},c=>r.push('@import url("'+c+'") layer(inherited);')),r.concat(`@layer inherited {
`+s.join(`
`).replace(/!\s*important/gi,"")+`
}`).join(`
`)}function de(){let r=s=>{let c;try{c=s.cssRules}catch{return}for(let d=c.length-1;d>=0;d--){let g=c[d];if(g.type!==n.CSSRule.FONT_FACE_RULE){if(g.type===n.CSSRule.IMPORT_RULE&&g.styleSheet){r(g.styleSheet);continue}s.deleteRule(d)}}};for(let s of Array.from(e.styleSheets))r(s);for(let s of[e.documentElement,e.body])if(s)for(let c of Array.from(s.attributes))c.name!=="lang"&&c.name!=="dir"&&s.removeAttribute(c.name);e.querySelectorAll("base").forEach(s=>s.remove()),e.body&&e.body.replaceChildren()}function ne({templateInner:r,plan:s,look:c={},rootVars:d={},inherit:g=""}){let S=e.createElement("div"),R=Object.entries(c).map(([j,Z])=>j+":"+Z).join(";");S.setAttribute("style","position:absolute;left:0;top:0;width:1200px;height:630px;box-sizing:border-box;overflow:hidden;"+R);for(let[j,Z]of Object.entries(s.hostAttrs||{}))S.setAttribute(j,Z);let B=S.attachShadow({mode:"open"}),W=e.createElement("style");W.textContent=p,B.appendChild(W);let w=Object.entries(d).map(([j,Z])=>j+":"+Z).join(";");if(w){let j=e.createElement("style");j.textContent=":host{"+w+"}",B.appendChild(j)}if(g){let j=e.createElement("style");j.textContent=g,B.appendChild(j)}let Q=e.createElement("template");Q.innerHTML=r,B.appendChild(Q.content.cloneNode(!0));let ae=Array.from(B.querySelectorAll("[share-image-field],[share-image-text],[share-image-count-items],[share-image-src],[share-field],[share-text],[share-count],[share-src]"));for(let j of s.slots||[]){let Z=ae[j.i];if(Z){if(j.hidden){Z.setAttribute("hidden","");continue}"src"in j&&Z.tagName==="IMG"?Z.setAttribute("src",j.src):"text"in j&&(Z.textContent=j.text)}}return(e.body||e.documentElement).appendChild(S),S}async function Re(r,s){let c=Array.from(r.shadowRoot.querySelectorAll("img[src]")),d=new Promise(w=>n.setTimeout(w,s));await Promise.race([Promise.all([e.fonts.ready,...c.map(w=>w.decode().catch(()=>{w.setAttribute("data-broken","")}))]),d]);let g=c.filter(w=>w.hasAttribute("data-broken")||!w.naturalWidth);for(let w of g)w.setAttribute("hidden",""),w.matches('[share-image-field="image"],[share-field="image"]')&&r.setAttribute("data-missing-image","");let S=r.getBoundingClientRect(),R=[];for(let w of r.shadowRoot.querySelectorAll("*")){let Q=w.getBoundingClientRect();Q.width&&(Q.right>S.right+.5||Q.bottom>S.bottom+.5||Q.left<S.left-.5||Q.top<S.top-.5)&&R.push(w.localName+(typeof w.className=="string"&&w.className?"."+w.className.split(/\s+/)[0]:""))}let B=[];for(let w of r.shadowRoot.querySelectorAll("[share-image-field],[share-image-text],[share-field],[share-text]")){if(w.hidden||w.localName==="img")continue;let Q=parseFloat(n.getComputedStyle(w).lineHeight)||parseFloat(n.getComputedStyle(w).fontSize)*1.2;(w.scrollHeight-w.clientHeight>Q/2||w.scrollWidth-w.clientWidth>Q/2)&&B.push(w.getAttribute("share-image-field")||w.getAttribute("share-field")||w.getAttribute("share-image-text")||w.getAttribute("share-text"))}let W=Array.from(e.fonts).filter(w=>w.status==="loaded").map(w=>w.family);return{width:S.width,height:S.height,overflow:R.slice(0,5),clipped:B,brokenImages:g.length,loadedFonts:Array.from(new Set(W))}}return{measure:q,fontFaceCss:oe,collectPageCss:ve,stripToFonts:de,mount:ne,settle:Re}}var Qn=()=>window.location.origin+window.location.pathname,Vn=`<meta http-equiv="Content-Security-Policy" content="script-src 'none'; frame-src 'none'; child-src 'none'; object-src 'none'; media-src 'none'">`,Bn=`position:absolute;left:0;top:0;width:${1200}px;height:${630}px;border:0;margin:0;padding:0;color-scheme:light;`,Wn=e=>new DOMParser().parseFromString(e,"text/html"),_n=wn(Wn,bt),Qt=e=>String(e).replace(/&/g,"&amp;").replace(/"/g,"&quot;");function Xo(e,t,n=null){let o=Wn(e);n&&n(o),Pn(Je(o));for(let a of o.querySelectorAll('meta[http-equiv="refresh" i]'))a.remove();if(t!=null){let a=Ae(t);if(a){let p=o.importNode(a,!0);p.removeAttribute("disabled");let u=se(o);u?u.replaceWith(p):o.head.append(p)}}if(!o.querySelector("base[href]")){let a=o.createElement("base");a.setAttribute("href",Qn()),o.head.prepend(a)}return na(o),o.head.insertAdjacentHTML("afterbegin",Vn),"<!DOCTYPE html>"+o.documentElement.outerHTML}var ea=/prefers-color-scheme\s*:\s*dark/gi,ta=/prefers-color-scheme\s*:\s*light/gi,Gn=e=>e.replace(ea,"prefers-color-scheme: none").replace(ta,"min-width: 0px");function na(e){for(let n of e.querySelectorAll("style"))n.textContent=Gn(n.textContent);for(let n of e.querySelectorAll("[media]"))n.setAttribute("media",Gn(n.getAttribute("media")));let t=e.createElement("style");t.textContent=":root{color-scheme:light only !important}",e.head.append(t)}function qn(e,t){return new Promise(n=>{e.addEventListener("load",()=>n(e.contentDocument),{once:!0}),e.srcdoc=t})}function $n(e,{title:t=""}={}){let n=document.createElement("iframe");n.setAttribute("aria-hidden","true"),n.tabIndex=-1,n.style.cssText=Bn+"position:fixed;left:-20000px;visibility:hidden;pointer-events:none;";let o=document.createElement("iframe");o.className="clay-share-frame",t&&(o.title=t),o.style.cssText=Bn+"transform-origin:0 0;",e.append(o,n);let a=()=>{let F=e.clientWidth;F&&(o.style.transform=`scale(${F/1200})`)},p=typeof ResizeObserver=="function"?new ResizeObserver(a):null;p&&p.observe(e),a();let u=0,f=null;async function k({saved:F,draft:$=null,prepare:D=null,fileName:ce="",site:J=""}){let v=++u,M=await qn(n,Xo(F,$,D));if(v!==u)return null;let L=En(M,{fileName:ce,site:J,starterTemplate:_n});if(L.mode!=="card"&&L.mode!=="default")return{plan:L,host:null};let P=L.mode==="card"?se(M):_n(L.starter);if(!P)return{plan:L,host:null};let z=Zt(M),{look:Y,rootVars:U}=await z.measure(),q=L.inherit?z.collectPageCss():"",te=z.fontFaceCss().replace(/<\/style/gi,"<\\/style");if(v!==u)return null;let I=M.documentElement,G=I.getAttribute("lang"),oe=I.getAttribute("dir"),ve=(G?` lang="${Qt(G)}"`:"")+(oe?` dir="${Qt(oe)}"`:""),de=await qn(o,`<!DOCTYPE html><html${ve}><head>${Vn}<base href="${Qt(Qn())}"><style>:root{color-scheme:light only}</style><style>html,body{margin:0;overflow:hidden;background:transparent}</style><style>${te}</style></head><body></body></html>`);return v!==u?null:(de.__clayGuarded||(de.__clayGuarded=!0,de.addEventListener("click",ne=>{ne.target.closest&&ne.target.closest("a[href], area[href]")&&ne.preventDefault()},!0),de.addEventListener("submit",ne=>ne.preventDefault(),!0)),f=Zt(de).mount({templateInner:P.innerHTML,plan:L,look:Y,rootVars:U,inherit:q}),a(),{plan:L,host:f})}function m(){return f&&f.shadowRoot?f.shadowRoot.querySelector("h1"):null}function V(){u++,p&&p.disconnect(),n.remove(),o.remove(),f=null}return{update:k,headline:m,destroy:V}}var oa="/_/share-image";function Yn(e){let t=Ct();return new URL(oa+(e?`/${e}`:"")+(t?`/${t}`:""),window.location.origin).href}var Jn=()=>({credentials:Ct()?"omit":"same-origin",redirect:"manual"});async function Kn(){let e=null;try{e=await pt()}catch{e=null}let t=e&&Array.isArray(e.extensions)?e.extensions:[];return{shareImage:t.includes("share-image"),upload:t.includes("upload")}}async function aa({signal:e}={}){try{let t=await fetch(Yn(""),{...Jn(),cache:"no-store",headers:{Accept:"application/json","Document-URL":window.location.href},signal:e});if(!t.ok)return null;let n=await t.json();return n&&typeof n.status=="string"?n:null}catch{return null}}function Xn(e,{every:t=2e3,limit:n=3e4}={}){let o=new AbortController,a=Date.now(),p=0,u=async()=>{let f=await aa({signal:o.signal});o.signal.aborted||(e(f),f&&f.status==="pending"&&Date.now()-a+t<=n&&(p=setTimeout(u,t)))};return u(),()=>{o.abort(),clearTimeout(p)}}async function eo(e){let t=new FormData;t.append("file",e);try{let n=await fetch(Yn("photo"),{...Jn(),method:"POST",headers:{"Document-URL":window.location.href},body:t}),o=await n.json().catch(()=>null);return n.ok&&o&&o.ok&&typeof o.url=="string"?{ok:!0,url:o.url}:{ok:!1,code:o&&o.code||"error"}}catch{return{ok:!1,code:"network"}}}var Vt=`.clay-seo-preview { position: relative; }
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
}`,At=e=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" focusable="false"><path d="'+e+'"/></svg>',St=e=>'<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false"><path d="'+e+'"/></svg>',Ne={check:At("m5 12 4 4L19 6"),upload:At("M8.5 18H6a4 4 0 0 1 0-8c0-3.5 2.5-6 6-6s6 2.5 6 6a4 4 0 0 1 0 8h-2.5M12 21v-9m-3 3 3-3 3 3"),spinner:At("M12 3a9 9 0 1 1-9 9"),info:At("M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7.75v.85M10.3 11.15H12v5.1M10.3 16.25h3.4"),code:St("M69.12,94.15,28.5,128l40.62,33.85a8,8,0,1,1-10.24,12.29l-48-40a8,8,0,0,1,0-12.29l48-40a8,8,0,0,1,10.24,12.3Zm176,27.7-48-40a8,8,0,1,0-10.24,12.3L227.5,128l-40.62,33.85a8,8,0,1,0,10.24,12.29l48-40a8,8,0,0,0,0-12.29ZM162.73,32.48a8,8,0,0,0-10.25,4.79l-64,176a8,8,0,0,0,4.79,10.26A8.14,8.14,0,0,0,96,224a8,8,0,0,0,7.52-5.27l64-176A8,8,0,0,0,162.73,32.48Z"),image:St("M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,16V158.75l-26.07-26.06a16,16,0,0,0-22.63,0l-20,20-44-44a16,16,0,0,0-22.62,0L40,149.37V56ZM40,172l52-52,80,80H40Zm176,28H194.63l-36-36,20-20L216,181.38V200ZM144,100a12,12,0,1,1,12,12A12,12,0,0,1,144,100Z"),warning:St("M236.8,188.09,149.35,36.22h0a24.76,24.76,0,0,0-42.7,0L19.2,188.09a23.51,23.51,0,0,0,0,23.72A24.35,24.35,0,0,0,40.55,224h174.9a24.35,24.35,0,0,0,21.33-12.19A23.51,23.51,0,0,0,236.8,188.09ZM222.93,203.8a8.5,8.5,0,0,1-7.48,4.2H40.55a8.5,8.5,0,0,1-7.48-4.2,7.59,7.59,0,0,1,0-7.72L120.52,44.21a8.75,8.75,0,0,1,15,0l87.45,151.87A7.59,7.59,0,0,1,222.93,203.8ZM120,144V104a8,8,0,0,1,16,0v40a8,8,0,0,1-16,0Zm20,36a12,12,0,1,1-12-12A12,12,0,0,1,140,180Z"),pencil:St("M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM92.69,208H48V163.31l88-88L180.69,120ZM192,108.68,147.31,64l24-24L216,84.68Z"),prev:'<svg viewBox="0 0 6 10" aria-hidden="true" focusable="false"><rect x="4" width="2" height="2"/><rect x="2" y="2" width="2" height="2"/><rect y="4" width="2" height="2"/><rect x="2" y="6" width="2" height="2"/><rect x="4" y="8" width="2" height="2"/></svg>',next:'<svg viewBox="0 0 6 10" aria-hidden="true" focusable="false"><rect width="2" height="2"/><rect x="2" y="2" width="2" height="2"/><rect x="4" y="4" width="2" height="2"/><rect x="2" y="6" width="2" height="2"/><rect y="8" width="2" height="2"/></svg>'};var ia=150;function T(e,t,n){let o=document.createElement(e);return t&&(o.className=t),n!=null&&(o.textContent=n),o}function ye(e,t){let n=T("button",e,t);return n.type="button",n}function to(e,t,n){return e.innerHTML=t,e.append(T("span",null,n)),e}var no=e=>y.names[e]||e;function oo({column:e,head:t,ogCard:n,box:o,cardSize:a,imageField:p,fields:u,prepare:f,onChange:k}){let m=In(document),V=Sn(!!Ft(document)),F=Dt(document)?"upload":m&&m.disabled?"none":"share",$=m&&!vt.includes(m.name)?[m.name,...vt]:vt,D=new Map(m?[[m.name,m.draft]]:[]),ce=(()=>{let l=location.pathname.split("/").pop()||"";try{return decodeURIComponent(l)}catch{return l}})(),J=location.host,v=F,M=m?m.name:V,L=!!m,P=null,z=!0,Y=!1,U="css",q=null,te="",I=!1,G=!1,oe=null,ve=0,de=null,ne=null,Re=l=>D.get(l)??ot(l),r=()=>Re(M),s=T("div","clay-share-modes is-fill");s.setAttribute("role","radiogroup"),s.setAttribute("aria-label",y.modes);let c=new Map;for(let[l,N]of[["share",y.modeShare],["upload",y.modeUpload],["none",y.modeNone]]){let A=ye("clay-share-mode");A.setAttribute("role","radio"),A.dataset.mode=l,A.append(T("span",null,N)),A.addEventListener("click",()=>qe(l)),c.set(l,A),s.append(A)}s.addEventListener("keydown",l=>{if(l.key!=="ArrowLeft"&&l.key!=="ArrowRight")return;let N=[...c.keys()].filter(X=>X!=="share"||P!==!1),A=N[(N.indexOf(v)+(l.key==="ArrowRight"?1:N.length-1))%N.length];l.preventDefault(),qe(A),c.get(A).focus()});let d=T("p","clay-share-unavailable");d.innerHTML=Ne.info,d.append(T("span",null,y.noExtension));let g=T("div","clay-share-progress");g.setAttribute("role","progressbar"),g.setAttribute("aria-label",y.busyLabel);let S=T("div","clay-share-alert");S.setAttribute("role","alert");let R=T("p","clay-share-alert-title",y.failTitle),B=T("p"),W=T("div","clay-share-alert-actions"),w=T("div");w.append(R,B,W),S.innerHTML=Ne.warning,S.append(w);let Q=T("div","clay-share-flip"),ae=ye("clay-share-step");ae.innerHTML=Ne.prev,ae.setAttribute("aria-label",y.previousDesign);let j=ye("clay-share-step");j.innerHTML=Ne.next,j.setAttribute("aria-label",y.nextDesign);let Z=T("div","clay-share-flip-mid");Z.setAttribute("aria-live","polite");let pe=T("span","clay-share-flip-name"),Le=T("span","clay-share-choose-name"),he=T("span","clay-share-tag");pe.append(Le,he);let Se=T("span","clay-share-marks");Se.setAttribute("aria-hidden","true");for(let l=0;l<$.length;l++)Se.append(T("i"));Z.append(pe,Se),Q.append(ae,Z,j);let K=T("p","clay-share-sync"),_=ye("clay-seo-derived",y.syncWithPage);K.append(T("span",null,y.noteHeadlineChanged),_);let ie=T("p","clay-seo-note"),be=T("div","clay-share-photo"),Fe=T("img","clay-share-photo-thumb");Fe.alt="";let Ke=T("span","clay-share-photo-empty");Ke.innerHTML=Ne.image;let rt=T("span","clay-share-photo-copy"),lt=T("span","clay-share-photo-name"),st=T("span","clay-share-photo-meta");rt.append(lt,st);let Pe=T("span","clay-share-photo-actions"),Be=to(ye("clay-menu-btn clay-menu-btn-small"),Ne.upload,y.photoUpload),Ce=ye("clay-menu-btn clay-menu-btn-small",y.photoReplace),Xe=ye("clay-menu-btn clay-menu-btn-small",y.photoRemove),re=T("input");re.type="file",re.accept="image/jpeg,image/png,image/webp",re.hidden=!0,re.tabIndex=-1,Pe.append(Be,Ce,Xe,re),be.append(Fe,Ke,rt,Pe);let we=T("p","clay-seo-note"),xe=to(ye("clay-menu-btn clay-menu-btn-small clay-share-edit"),Ne.code,y.editCode);xe.setAttribute("aria-pressed","false");let He=T("div","clay-share-editor");He.hidden=!0;let _e=T("div","clay-share-editor-head"),i=ye("clay-seo-derived");_e.append(T("span","clay-share-label",y.editorHeading),i);let h=T("div","clay-share-tabs");h.setAttribute("role","tablist");let b=new Map;for(let[l,N]of[["html",y.tabHtml],["css",y.tabCss]]){let A=ye("clay-share-tab",N);A.setAttribute("role","tab"),A.addEventListener("click",()=>{U=l,ct()}),b.set(l,A),h.append(A)}let x=T("textarea","clay-share-code");x.spellcheck=!1,x.setAttribute("autocapitalize","off"),x.setAttribute("autocomplete","off"),x.setAttribute("aria-label",y.editorHeading),He.append(_e,h,x,T("p","clay-seo-note",y.editorNote)),u.after(He),e.classList.add("clay-share-col"),t.after(s,d,p),n.after(g,S,Q,K,ie,be,we,xe);let H=$n(o,{title:y.modeShare});function le(){if(oe==null)try{oe=Jt(Kt({flushUndo:!1,authored:!1}))}catch{oe="<!DOCTYPE html>"+document.documentElement.outerHTML}return oe}let fe=()=>p.querySelector("input");function je(){return v==="upload"?!!fe()?.value.trim()&&it(document).length>0:v==="none"&&P===!1?Je(document).length>0:P!==!0?!1:v==="share"?F!=="share"?!0:L&&(!m||m.name!==M||!wt(m.draft,r())):v==="none"?F!=="none"||it(document).length>0:!1}function Ge(){if(!(P!==!0||v==="upload"))return v==="share"}let Oe=()=>v==="upload";function Me(l){let N=[],A=C=>{for(let ue of C)N.push({meta:ue,parent:ue.parentNode,next:ue.nextSibling}),ue.remove()},X=(C,ue)=>{let Ue=se(l),vo=Ue?Ue.nextSibling:null,wo=Ue?Ue.parentNode:null;Un(l,C,{disabled:ue}),N.push({card:se(l),before:Ue,parent:wo,marker:vo})},O=C=>{let ue=se(l);N.push({toggled:ue,was:ue.hasAttribute("disabled")}),Dn(l,C)};if(je())if(v==="upload")A(it(l));else if(v==="share"){let C=se(l),ue=!!m&&!!C&&m.name===M&&wt(m.draft,r());L&&!ue?X(r(),!1):C&&O(!1),A(Je(l))}else P===!1?A(Je(l)):(se(l)?O(!0):X(ot(V),!0),A(it(l)),A(Je(l)));return()=>{for(let C of N.reverse())C.meta?C.parent.insertBefore(C.meta,C.next&&C.next.parentNode===C.parent?C.next:null):C.toggled?C.toggled.toggleAttribute("disabled",C.was):C.before?C.card.replaceWith(C.before):C.card.remove()}}function ge(){Ie(),et(),k()}function qe(l){!z||l===v||l==="share"&&P===!1||(v=l,v!=="share"&&dt(),ge())}function ke(l){if(!z)return;let N=$.indexOf(M);M=$[(N+l+$.length)%$.length],L=!0,te="",Y&&ct(),ge()}function Ze(l){D.set(M,l),L=!0,ge()}function ct(){let l=qt(r());x.value=l[U];for(let[N,A]of b)A.setAttribute("aria-selected",String(N===U));i.textContent=y.resetTo(no(M)),i.hidden=!ot(M)}function dt(){Y=!1,He.hidden=!0,u.hidden=!1,xe.setAttribute("aria-pressed","false")}function et(){clearTimeout(ve),!(G||v!=="share"||P===!1)&&(ve=setTimeout(async()=>{let l=await H.update({saved:le(),draft:L?r():null,prepare:f,fileName:ce,site:J});!l||G||(ne=l.plan,go())},ia))}function go(){let l=H.headline();if(!l||!z)return;let N=M,A=ne&&ne.fields?ne.fields.title:"",X="",O=!1;l.style.cursor="text",l.addEventListener("click",()=>{!z||l.isContentEditable||(X=l.textContent,O=!1,l.setAttribute("contenteditable","plaintext-only"),l.isContentEditable||l.setAttribute("contenteditable","true"),l.style.outline="4px solid #B08A3E",l.focus())}),l.addEventListener("keydown",C=>{C.key!=="Enter"&&C.key!=="Escape"||(C.preventDefault(),C.key==="Escape"&&(O=!0,l.textContent=X),l.blur())}),l.addEventListener("blur",()=>{if(!l.isContentEditable||(l.removeAttribute("contenteditable"),l.style.outline="",!z||O||N!==M))return;let C=l.textContent.replace(/\s+/g," ").trim(),ue=Bt(r()),Ue=!C||ue==null&&C===A?null:C;if(Ue===ue){l.textContent=X;return}Ze(kt(r(),Ue))})}function bo(){let l=v==="share"&&P===!0&&!je()?q:null,N=l?l.status:"",A=t.lastElementChild;if(A.className="clay-share-status",A.removeAttribute("data-tone"),v==="share"&&P!==!1?N==="pending"?(A.dataset.tone="busy",A.innerHTML=Ne.spinner,A.append(y.headBusy)):N==="failed"?(A.dataset.tone="bad",A.innerHTML=Ne.warning,A.append(y.headFailed)):A.textContent=L?y.headLarge:y.headDefault:v==="none"&&(A.textContent=y.headSummary),g.hidden=N!=="pending",S.hidden=N!=="failed",N==="failed"){let X=l.reason||"other";if(B.textContent=(y.failReason[X]||y.failReason.other)+" "+y.failTail,W.replaceChildren(),X==="photo-missing"&&Gt(r())){let O=ye("clay-menu-btn clay-menu-btn-small",y.photoReplace);O.disabled=!z||I,O.addEventListener("click",()=>re.click()),W.append(O)}else if(X==="empty-card"||X==="render-failed"||X==="render-timeout"){let O=ye("clay-menu-btn clay-menu-btn-small",y.editCode);O.disabled=!z,O.addEventListener("click",()=>Yt(!0)),W.append(O)}W.hidden=!W.children.length}return N}function Ie(){if(G)return;let l=v==="share"&&P!==!1;for(let[O,C]of c)C.setAttribute("aria-checked",String(O===v)),C.tabIndex=O===v?0:-1,O==="share"&&P===!1?C.setAttribute("aria-disabled","true"):C.removeAttribute("aria-disabled"),C.disabled=!z&&O!==v;d.hidden=P!==!1,p.hidden=v!=="upload",o.classList.toggle("is-share",l),l&&(o.hidden=!1),v==="none"&&(o.hidden=!0),a.hidden=v!=="upload";let N=bo();Q.hidden=!l,Le.textContent=no(M),he.textContent=L?Hn(M,r())?y.tagEdited:"":y.tagDefault,he.hidden=!he.textContent,[...Se.children].forEach((O,C)=>O.toggleAttribute("data-on",$[C]===M)),ae.disabled=j.disabled=!z;let A=l?Bt(r()):null;K.hidden=A==null,_.disabled=!z,ie.hidden=!l||A!=null,l&&(ie.textContent=N==="pending"?y.noteBusy:q&&q.status==="on-export"&&!je()?y.noteOnExport:L?y.noteHeadline:y.noteDefault);let X=l&&Gt(r());if(be.hidden=!X,X){let O=Rn(r());Fe.hidden=!O,O&&(Fe.src=O),Ke.hidden=!!O,lt.textContent=O?y.photoUploaded:y.photoNone,st.textContent=te||(O?y.photoNote:y.photoNoneNote),Be.hidden=!!O,Ce.hidden=Xe.hidden=!O,Be.disabled=Ce.disabled=Xe.disabled=!z||I}we.hidden=v==="share",we.textContent=v==="none"?y.noteNone:m||L?y.noteUpload:"",we.textContent||(we.hidden=!0),xe.hidden=!l,xe.disabled=!z,x.readOnly=!z,i.disabled=!z}function Yt(l=!Y){if(!(l&&(!z||v!=="share"))){if(!l){dt();return}Y=!0,ct(),He.hidden=!1,u.hidden=!0,xe.setAttribute("aria-pressed","true"),x.focus()}}ae.addEventListener("click",()=>ke(-1)),j.addEventListener("click",()=>ke(1)),_.addEventListener("click",()=>Ze(kt(r(),null))),xe.addEventListener("click",()=>Yt()),x.addEventListener("input",()=>{let l=qt(r());l[U]=x.value,D.set(M,On(r(),l)),L=!0,Ie(),et(),k()}),i.addEventListener("click",()=>{D.set(M,ot(M)),ct(),L=!0,ge()}),Be.addEventListener("click",()=>re.click()),Ce.addEventListener("click",()=>re.click()),Xe.addEventListener("click",()=>{te="",Ze(Et(r(),""))}),re.addEventListener("change",async()=>{let l=re.files&&re.files[0];if(re.value="",!l||!z||I)return;let N=M;I=!0,te="",Ie();let A=await eo(l);if(I=!1,!(G||!z)){if(!A.ok){M===N&&(te=y.photoFailed[A.code]||y.photoFailed.other),Ie();return}D.set(N,Et(Re(N),A.url)),L=!0,ge()}}),Kn().then(({shareImage:l})=>{G||(P=l,!P&&v==="share"&&(v="upload",dt()),P&&(de=Xn(N=>{q=N,Ie()})),Ie(),et(),k())});function xo(l){l!==z&&(z=l,l||dt(),Ie(),et())}function yo(){G=!0,clearTimeout(ve),de&&de(),H.destroy()}return Ie(),et(),{refresh:()=>{Ie(),et()},changed:je,write:Me,largeImage:Ge,usesImageField:Oe,setEditing:xo,destroy:yo}}var ao="reopen-seo",ra="SEO and social sharing",la="SEO settings",io="SEO settings applied",fo=/^[a-z][a-z0-9+.-]*:/i,sa="This site is hidden from search engines in your account settings, so this page stays hidden whatever you choose here.",ca="Uploaded images are public to anyone with the link.",da="Paste the address of an image on the web.",pa={title:{label:"Title",kind:"text",full:!0,count:60},description:{label:"Description",kind:"textarea",full:!0,count:160},ogTitle:{label:"Preview title",note:"Open Graph",kind:"text"},ogDescription:{label:"Preview description",note:"Open Graph",kind:"textarea",short:!0},ogImage:{label:"Preview image",note:"Open Graph",kind:"text",full:!0},canonical:{label:"Canonical URL",kind:"text"},lang:{label:"Language",kind:"text"},ogImageAlt:{label:"Image alt text",kind:"text"},siteName:{label:"Site name",kind:"text"},twitterSite:{label:"Social handle",kind:"text",placeholder:"@yourname"},index:{label:"Show in search results",kind:"checkbox"},follow:{label:"Let search engines follow links",kind:"checkbox"}},ha=["title","description","ogTitle","ogDescription","ogImage"],fa=["canonical","lang","ogImageAlt","siteName","twitterSite"],ua=["index","follow"],ro=`.clay-seo { box-sizing: border-box; width: 100%; border-bottom: 1px solid var(--bevel-line-3); background: var(--bevel-surface); box-shadow: var(--clay-sheet-shadow); font-size: 13px; line-height: 1.45; container-type: inline-size; animation: clay-seo-in .2s ease-out; position: relative; z-index: 2147482001; grid-column: 1 / -1; flex: 0 0 100%; max-height: 85vh; max-height: 85dvh; overflow-y: auto; overscroll-behavior: contain; }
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
@media (prefers-reduced-motion: reduce) { .clay-seo { animation: none; transition: none; } }`,ma='.clay-seo[part~="dock"] { --bevel-ground: var(--bevel-surface); }',me=e=>e==null?"":String(e);function E(e,t,n){let o=document.createElement(e);return t&&(o.className=t),n!=null&&(o.textContent=n),o}var $t=e=>{try{return new URL(e)}catch{return null}},uo=e=>!!e&&(e.protocol==="http:"||e.protocol==="https:"),ga=e=>{let t=e.hostname.toLowerCase();return t==="localhost"||t.endsWith(".localhost")||t==="127.0.0.1"};function lo(e){let t=me(e).trim();if(!t)return"";let n=$t(t);return!n||!uo(n)?"Enter a full http: or https: address.":ga(n)?"A localhost address cannot be a canonical URL.":""}function so(e,t){let n=me(e).trim();if(!n)return"";if(fo.test(n)){let o=$t(n);return!o||!uo(o)?"Use an http: or https: image address.":""}if(t)try{new URL(n,t)}catch{return"Use an http: or https: image address."}return""}function ba(){try{let e=new URL(location.href);return e.origin+e.pathname}catch{return""}}function co(){return document.querySelectorAll("article[data-blockeditor]").length===1}var po="\uFFFC",ho=e=>[{t:"heading",level:1,parent:null,c:e}];function xa(e){if(e&&!e.isDestroyed){let p=e.state.doc;for(let u=0;u<p.childCount;u++){let f=p.child(u);if(f.type.name!=="heading"||f.attrs.level!==1||(f.attrs.parent??null)!==null)continue;let k="";return f.forEach(m=>{k+=m.isText?m.text:m.type.name==="hard_break"?po:""}),ho(k)}return[]}let t=document.querySelector("article[data-blockeditor]"),n=t&&[...t.children].find(p=>p.tagName==="H1");if(!n)return[];let o="",a=p=>{for(let u of p.childNodes)u.nodeType===3?o+=u.data:u.tagName==="BR"?o+=po:a(u)};return a(n),ho(o)}function ya(){let e=window.clay&&window.clay.blockeditor&&window.clay.blockeditor.view;return rn(xa(e))}function va(e){let t=$t(me(e).trim());return t?t.hostname:""}function wa(e,t){return typeof t=="boolean"?e==="index"?t?"Shown in search":"Hidden from search":e==="follow"?t?"Links followed":"Links not followed":t?"Yes":"No":me(t).trim()||"(empty)"}function mo(){!document.documentElement.hasAttribute("autosave")&&typeof window.clay?.save=="function"&&window.clay.save()}var ka=e=>({...e});function Wt(){let e=Rt(document).values;return De.test(me(e.ogImage).trim())&&(e.ogImage=""),e}function Ea(e,t){tn(io,"success",{actions:[{label:"Undo",onClick:()=>{nn(io),t?.(),ut(document,ka(e)),mo()}}]})}function di({returnFocus:e}={}){if(document.querySelector('clay-editor-ui[data-clay-ui="seo"]'))return;let t=Wt(),n=e??cn(),o=new Map,a=new Map,p=new Map,u=new Set,f=!1,k=null,m=!1,V="",F=null,$=on({id:"seo",isPending:()=>!f&&(Object.keys(_()).length>0||!!F?.changed())}),D=E("div","clay-seo clay-share-sheet");D.setAttribute("clay","editor-ui"),D.setAttribute("role","region"),D.setAttribute("aria-labelledby","clay-seo-heading");let ce=E("button","clay-seo-derived","Use the first heading");ce.type="button",ce.hidden=!0;let J=E("button","clay-seo-upload-button clay-menu-btn","Upload image");J.type="button";let v=E("input","clay-seo-file");v.type="file",v.accept="image/*",v.hidden=!0,v.tabIndex=-1;let M=E("p","clay-seo-note",ca);M.hidden=!0;let L=E("p","clay-seo-note",da),P=E("div","clay-seo-upload"),z=E("p","clay-seo-note");z.hidden=!0;let Y=E("p","clay-seo-cardsize clay-seo-note"),U=E("img");U.alt="";let q=E("div","clay-og-image");q.hidden=!0,q.append(U);let te=E("span","clay-og-host"),I=E("span","clay-og-title"),G=E("span","clay-og-desc"),oe=E("div","clay-og-body");oe.append(te,I,G);let ve=E("div","clay-og");ve.append(q,oe);let de=E("span"),ne=E("div","clay-seo-preview-head");ne.append("Link preview",de);let Re=E("div","clay-seo-preview");Re.append(ne,ve,Y);let r=E("div","clay-seo-fields"),s=new Map;function c(i){let h=pa[i],b=`clay-seo-${i}`,x=E("div","clay-seo-field");h.full&&x.classList.add("is-full");let H=E(h.kind==="checkbox"?"input":h.kind==="textarea"?"textarea":"input",h.kind==="checkbox"?"clay-seo-check":"clay-seo-input");h.kind==="checkbox"?(H.type="checkbox",H.checked=t[i]!==!1):(h.kind!=="textarea"&&(H.type="text"),h.short&&(H.rows=1,H.classList.add("is-short")),H.value=me(t[i])),h.placeholder&&(H.placeholder=h.placeholder),H.id=b,H.dataset.key=i,window.clay&&window.clay.unsent&&H.setAttribute("unsent",`seo-${i}`),o.set(i,H);let le=E("p","clay-seo-error");le.hidden=!0,a.set(i,le);let fe=E("div","clay-seo-conflict");fe.hidden=!0;let je=E("p"),Ge=E("span","clay-seo-theirs");je.append("Changed elsewhere: ",Ge);let Oe=E("button","clay-menu-btn clay-menu-btn-small clay-seo-theirs-button","Use theirs");Oe.type="button";let Me=E("button","clay-menu-btn clay-menu-btn-small clay-seo-mine-button","Keep mine");if(Me.type="button",fe.append(je,Oe,Me),p.set(i,{row:fe,theirs:Ge}),Oe.addEventListener("click",()=>{let ke=Wt()[i];h.kind==="checkbox"?H.checked=ke!==!1:H.value=me(ke),u.add(i),fe.hidden=!0,K()}),Me.addEventListener("click",()=>{u.add(i),fe.hidden=!0}),h.kind==="checkbox"){let ke=E("label","clay-seo-check");return ke.append(H,h.label),x.append(ke,le,fe),x}let ge=E("div","clay-seo-label-row"),qe=E("label");if(qe.htmlFor=b,qe.append(h.label),h.note&&qe.append(" ",E("span",null,`(${h.note})`)),ge.append(qe),h.count){let ke=E("span","clay-seo-count");s.set(i,{el:ke,max:h.count});let Ze=E("span","clay-seo-aside");i==="title"&&Ze.append(ce),Ze.append(ke),ge.append(Ze)}return x.append(ge),i==="ogImage"?(P.append(H,J,v),x.append(P,L,M)):x.append(H),x.append(le,fe),x}for(let i of ha)r.append(c(i));let d=E("details","clay-seo-more");d.append(E("summary",null,"More search and social fields"));let g=E("div","clay-seo-more-grid");for(let i of fa)g.append(c(i));let S=E("div","clay-seo-checks");for(let i of ua)S.append(c(i));S.append(z),g.append(S),d.append(g),r.append(d);let R=E("button","clay-seo-edit clay-menu-btn","Edit these settings");R.type="button";let B=E("button","clay-seo-cancel clay-menu-btn","Cancel");B.type="button";let W=E("button","clay-seo-apply clay-menu-btn clay-menu-btn-primary","Done");W.type="button";let w=E("div","clay-seo-actions");w.append(R,B,W);let Q=E("h2","clay-seo-heading",ra);Q.id="clay-seo-heading";let ae=E("div","clay-seo-bar");ae.append(Q,w);let j=E("div","clay-seo-grid");j.append(r,Re),F=oo({column:Re,head:ne,ogCard:ve,box:q,cardSize:Y,imageField:o.get("ogImage").closest(".clay-seo-field"),fields:r,prepare:i=>{let h=_();for(let b of Object.keys(ie(h)))delete h[b];Object.keys(h).length&&ut(i,h)},onChange:()=>{K(),$.changed()}});let Z=E("div","clay-seo-inner");Z.append(ae,j),D.append(Z);let pe=i=>{let h=o.get(i);return h.type==="checkbox"?h.checked:h.value};function Le(){let i=me(pe("canonical")).trim();return i&&!lo(i)?i:ba()}function he(){let i=me(pe("ogImage")).trim();if(!i||so(i,Le()))return"";if(fo.test(i))return i;try{return new URL(i,Le()||location.href).href}catch{return""}}function Se(){for(let i of o.values()){if(i.localName!=="textarea"||!i.isConnected)continue;let h=!i.value&&i.placeholder;h&&(i.value=i.placeholder),i.style.height="auto",i.style.height=`${i.scrollHeight+i.offsetHeight-i.clientHeight}px`,h&&(i.value="")}}function K(){let i=me(pe("title")).trim(),h=me(pe("description")).trim();o.get("ogTitle").placeholder=i,o.get("ogDescription").placeholder=h,Se();for(let[H,le]of s){let fe=me(pe(H)).trim().length;le.el.textContent=`${fe} / ${le.max}`,fe>le.max?le.el.dataset.over="":delete le.el.dataset.over}let b=he();b?(U.src=b,U.hidden=!1):(U.removeAttribute("src"),U.hidden=!0),q.hidden=U.hidden,I.textContent=me(pe("ogTitle")).trim()||i||"Untitled page";let x=me(pe("ogDescription")).trim()||h;G.textContent=x,G.hidden=!x,te.textContent=va(pe("canonical"))||location.host||"",de.textContent=b?"Large image card \xB7 1.91:1":"Summary card",Y.textContent=b?"Shared links show the large image.":"Add an image for the large card.",ce.hidden=!(co()&&hn.titleMode.read(document)==="custom"),F?.refresh()}function _(){let i={};for(let[h,b]of o){let x=b.type==="checkbox"?b.checked:b.value;x!==t[h]&&(i[h]=x)}return F&&!F.usesImageField()&&delete i.ogImage,i}function ie(i){let h={};if("canonical"in i){let b=lo(i.canonical);b&&(h.canonical=b)}if("ogImage"in i){let b=so(i.ogImage,Le());b&&(h.ogImage=b)}return h}function be(i){let h=Wt(),b={};for(let x of Object.keys(i))u.has(x)||h[x]!==t[x]&&h[x]!==i[x]&&(b[x]=h[x]);return b}function Fe(i){for(let h of Object.keys(i)){let b=o.get(h);if(b&&d.contains(b)){d.open=!0;return}}}function Ke(i){Fe(i);for(let[h,b]of a){let x=i[h]||"";b.textContent=x,b.hidden=!x,x?o.get(h)?.setAttribute("aria-invalid","true"):o.get(h)?.removeAttribute("aria-invalid")}}function rt(i){Fe(i);for(let[h,b]of p){let x=i[h],H=x!==void 0;b.row.hidden=!H,b.theirs.textContent=H?wa(h,x):""}}function lt(){if(!(window.clay&&window.clay.mode==="edit")){Ce();return}let i=_(),b=co()?V||("title"in i?"custom":""):"";for(let ge of p.values())ge.row.hidden=!0;Ke({});let x=!!F?.changed();if(!Object.keys(i).length&&!b&&!x){Ce();return}let H=ie(i);if(Object.keys(H).length){Ke(H);return}let le=be(i);if(Object.keys(le).length){rt(le);return}let fe=b?{...i,titleMode:b}:i,je=x?F.largeImage():void 0,Ge=null,Oe=()=>{x&&(Ge=F.write(document)),ut(document,fe,{largeImage:je})},Me=window.clay&&window.clay.undo;if(Me&&typeof Me.commit=="function")Me.commit(la,Oe);else{let ge=Rt(document).values;Oe(),Ea(ge,Ge)}Ce(),mo()}function st(){let i=!!(window.clay&&window.clay.mode==="edit");J.hidden=!m||!i,L.hidden=m||!i,M.hidden=!m||!i||!/(^|\.)hyperclay\.com$/i.test(location.hostname)}function Pe(){let i=!!(window.clay&&window.clay.mode==="edit");for(let h of o.values())h.type==="checkbox"?h.disabled=!i:h.readOnly=!i;R.hidden=i,B.hidden=!i,st(),F?.setEditing(i)}function Be(){f||(Pe(),m||re())}function Ce(){f||(f=!0,$.dispose(),F?.destroy(),document.removeEventListener("clay:modechange",Be),xe&&xe.disconnect(),we.remove(),k?.remove(),n&&n.isConnected&&typeof n.focus=="function"&&n.focus())}async function Xe(){let i;try{i=await fetch(location.href,{method:"HEAD"})}catch{return}if(f||!D.isConnected)return;let h=i&&i.headers&&typeof i.headers.get=="function"?i.headers.get("x-robots-tag"):"";!h||!/noindex/i.test(h)||(z.textContent=sa,z.hidden=!1)}async function re(){if(typeof(window.clay&&window.clay.upload)!="function")return;let h=null;try{h=await pt()}catch{h=null}f||!D.isConnected||(m=!!(h&&Array.isArray(h.extensions)&&h.extensions.includes("upload")),Pe())}j.addEventListener("input",()=>{K(),$.changed()}),o.get("title").addEventListener("input",()=>{V=""}),ce.addEventListener("click",()=>{V="derived",o.get("title").value=ya(),K()}),J.addEventListener("click",()=>v.click()),v.addEventListener("change",async()=>{let i=v.files&&v.files[0];if(!i)return;let h=window.clay&&window.clay.upload;if(typeof h!="function")return;J.disabled=!0;let b;try{b=await h(i)}catch{b=null}if(J.disabled=!1,f||!D.isConnected)return;let x=b&&b.ok&&Array.isArray(b.uploads)?b.uploads[0]:null;!x||!x.url||(o.get("ogImage").value=x.url,K())}),W.addEventListener("click",lt),B.addEventListener("click",Ce),R.addEventListener("click",async()=>{let i=window.clay;if(!i||typeof i.setMode!="function")return;let h=i.storage&&i.storage.session;h&&h.set(ao,!0);let b;try{b=await i.setMode("edit")}catch{b=null}if(f||!!b&&b.ok!==!1&&!!b.reloading)return;h&&h.remove(ao);let H=an(b);H&&(window.clay?.menu?.note||window.clay?.toast)?.(H,"error"),b&&b.ok!==!1&&Pe()});let we=document.createElement("style");we.id="clay-seo-vars",we.setAttribute("clay","editor-ui"),document.head.append(we);let xe=null;function He(){we.textContent=`:root { --clay-seo-height: ${Math.ceil(D.getBoundingClientRect().height)}px; }`}D.addEventListener("keydown",i=>{i.key==="Escape"&&(i.preventDefault(),Ce())}),document.addEventListener("clay:modechange",Be);let _e=sn();_e&&D.setAttribute("part","dock"),Xt(D,{x:0,y:0,width:innerWidth,height:Math.min(200,innerHeight)},ln),_e&&D.style.removeProperty("--bevel-surface"),k=en({name:"seo",content:D,css:_e?[zt,ro,Vt,_e,ma]:[zt,ro,Vt],before:document.body.firstChild}),He(),typeof ResizeObserver=="function"&&(xe=new ResizeObserver(()=>{Se(),He()}),xe.observe(D)),K(),Pe(),o.get("title").focus(),Xe(),re()}export{di as open};
