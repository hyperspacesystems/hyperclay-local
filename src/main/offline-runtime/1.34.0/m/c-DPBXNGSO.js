import{b as J}from"./c-BQDG2UEH.js";var Be=`@layer clay-menu-safety {
  .clay-menu-dock [hidden], .clay-menu-spots[hidden], .clay-menu-dock[hidden] { display: none !important; }
  .clay-menu :focus-visible:not(.clay-menu-edit) { outline: 2px solid var(--bevel-brass) !important; outline-offset: -2px !important; }
  @media (pointer: coarse), (max-width: 680px) {
    /* A dismissible row's message and Dismiss sit inline on one line; their reach comes from MENU_TOUCH's pseudo-elements. */
    .clay-menu-goo, .clay-menu-list [part~="step"], .clay-menu-list [role^="menuitem"]:not(.clay-menu-row > *) { min-width: 44px !important; min-height: 44px !important; }
  }
  @media (prefers-reduced-motion: reduce) {
    .clay-menu-dock *, .clay-menu-dock *::before, .clay-menu-dock *::after { transition: none !important; animation: none !important; }
  }
  @media (forced-colors: active) {
    .clay-menu-list { border: 1px solid CanvasText !important; }
    .clay-menu :focus-visible:not(.clay-menu-edit) { outline-color: Highlight !important; }
  }
}
`,Te={light:[255,252,246],dark:[26,29,44],mutedLight:[107,89,66],mutedDark:[163,169,194]},fe=`.clay-menu-dock, .clay-menu-spots, .clay-seo {
  --bevel-font-sans: var(--clay-menu-font, system-ui, -apple-system, "Segoe UI", sans-serif);
  --bevel-font-serif: Newsreader, Georgia, "Times New Roman", serif;
  --bevel-font-mono: var(--clay-menu-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  --bevel-ground: light-dark(#FDF8F0, #0B0C13);
  --bevel-surface: var(--clay-menu-bg, light-dark(#FFFCF6, #1A1D2C));
  --bevel-sunk: var(--clay-menu-hover-bg, light-dark(#F4ECDF, #22263A));
  --bevel-ink: var(--clay-menu-text, light-dark(#2B241B, #ECEAF2));
  --bevel-ink-2: var(--clay-menu-muted, light-dark(#4A4033, #C9CDE0));
  --bevel-muted: var(--clay-menu-muted, light-dark(#6B5942, #A3A9C2));
  --bevel-faint: light-dark(#9A8A70, #6A7090);
  --bevel-line: var(--clay-menu-hr, light-dark(#E8DCC6, #2C3149));
  --bevel-line-2: var(--clay-menu-border, light-dark(#D8C8AF, #3A4058));
  --bevel-line-3: var(--clay-menu-border, light-dark(#C4B192, #4A536F));
  --bevel-brass: var(--clay-menu-accent, light-dark(#8F6310, #D9A445));
  --bevel-brass-soft: light-dark(#F0E4CC, #3A2F17);
  --bevel-ox: light-dark(#A83A2C, #FF6B79);
  --bevel-ox-soft: light-dark(#F6DED6, #3A2226);
  --bevel-teal: light-dark(#256056, #4E9C8C);
  --bevel-teal-soft: light-dark(#DCEBE7, #17332E);
  --bevel-face: light-dark(#F1E7D4, #2A2F48);
  --bevel-edge-hi: light-dark(#FFF9ED, #454C6C);
  --bevel-edge-lo: light-dark(#D6C3A5, #171B2C);
  --bevel-face-in: light-dark(#E3D0B3, #20253B);
  --bevel-edge-in: light-dark(#B89F7B, #12152A);
  --bevel-edge-in-hi: light-dark(#F0E1C9, #4D587A);
  --bevel-knob: light-dark(#FCF8F1, #5A6286);
  --bevel-knob-hi: light-dark(#FFF9ED, #7A83A8);
  --clay-shadow: 0 1px 2px light-dark(rgb(43 36 27 / .07), rgb(0 0 0 / .35)), 0 10px 28px -10px light-dark(rgb(43 36 27 / .32), rgb(0 0 0 / .7));
  --clay-sheet-shadow: 0 16px 30px -22px light-dark(rgb(43 36 27 / .45), rgb(0 0 0 / .85));
  color-scheme: inherit;
  font-family: var(--clay-menu-font, var(--bevel-font-sans));
  color: var(--clay-menu-text, var(--bevel-ink));
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}

.clay-menu-dock { display: flex; align-items: center; gap: 6px; font-size: 13px; line-height: 1.4; }
.clay-menu-dock[data-embedded] { position: relative; display: inline-flex; }
.clay-menu-dock[hidden], .clay-menu-spots[hidden], .clay-menu-dock [hidden], .clay-seo [hidden] { display: none !important; }

.clay-menu { box-sizing: border-box; display: inline-flex; align-items: center; gap: 2px; user-select: none; -webkit-user-select: none; }

`,xe=`.clay-menu-goo { position: relative; display: inline-grid; place-items: center; box-sizing: border-box; margin: 0; padding: 0; cursor: pointer; }
.clay-menu-goo svg { display: block; }
.clay-menu-dot { position: absolute; top: -1px; right: -2px; width: 8px; height: 8px; border-radius: 50%; background: var(--bevel-brass); box-shadow: 0 0 0 2px var(--bevel-surface); }

.clay-menu :focus-visible, .clay-roster:focus-visible { outline: 2px solid var(--bevel-brass); outline-offset: 2px; }
.clay-menu-edit:focus-visible { outline: none; }
.clay-menu-edit:focus-visible .clay-menu-track { outline: 2px solid var(--bevel-brass); outline-offset: 2px; }

`,ge=`/* Popovers: the menu, the people panel, the status note. Below the dock, above it in a bottom corner. */
.clay-menu-list, .clay-people, .clay-menu-note { position: absolute; z-index: 1; top: calc(100% + 8px); right: 0; box-sizing: border-box; margin: 0; color: var(--bevel-ink); text-align: left; }
.clay-people, .clay-menu-note { border: 1px solid var(--bevel-line-2); background: var(--bevel-surface); box-shadow: var(--clay-shadow); }

.clay-menu-list { width: max-content; max-width: calc(100vw - 24px); max-height: calc(100dvh - 72px); overflow-y: auto; overscroll-behavior: contain; }
.clay-menu-list[popover] { position: fixed; inset: auto; margin: 0; }
.clay-menu-list [role^="menuitem"] { box-sizing: border-box; display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; margin: 0; border: 0; border-radius: var(--clay-menu-item-radius, 0px); background: none; text-align: left; text-decoration: none; cursor: pointer; }
.clay-menu-list [role^="menuitem"].clay-menu-nested { justify-content: flex-start; gap: 7px; width: calc(100% - 18px); min-height: 29px; margin: 2px 4px 4px 14px; padding: 5px 9px; border: 1px solid var(--clay-menu-hr, var(--bevel-line)); border-radius: max(3px, var(--clay-menu-item-radius, 0px)); background: color-mix(in srgb, var(--clay-menu-hover-bg, var(--bevel-sunk)) 58%, var(--clay-menu-bg, var(--bevel-surface))); color: var(--clay-menu-muted, var(--bevel-ink-2)); }
.clay-menu-list [role^="menuitem"].clay-menu-nested::after { content: "\u203A"; margin-left: auto; font-size: 13px; line-height: 1; opacity: .55; }
.clay-menu-list [role^="menuitem"].clay-menu-nested:hover:not([aria-disabled="true"]), .clay-menu-list [role^="menuitem"].clay-menu-nested:focus-visible { border-color: var(--clay-menu-border, var(--bevel-line-2)); color: var(--clay-menu-text, var(--bevel-ink)); }
.clay-menu-nested-icon { display: block; width: 14px; height: 14px; flex: none; fill: currentColor; opacity: .78; }
.clay-menu-list [role^="menuitem"]:hover:not([aria-disabled="true"]), .clay-menu-list [role^="menuitem"]:focus-visible { outline: none; background: var(--clay-menu-hover-bg, var(--bevel-sunk)); }
.clay-menu-list [role^="menuitem"][aria-disabled="true"] { cursor: default; opacity: var(--clay-menu-disabled, .45); }
.clay-menu-pair { display: flex; flex-wrap: wrap; gap: 12px; padding: 3px 9px; }
.clay-menu-list .clay-menu-pair [role="menuitem"] { flex: none; width: auto; justify-content: flex-start; gap: 9px; }
.clay-menu-list kbd { flex: none; white-space: nowrap; }
/* The message and a small Dismiss pinned cleanly at the right end of one flex line. */
.clay-menu-row { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 9px; border-radius: var(--clay-menu-item-radius, 0px); }
.clay-menu-row:has(> [part~="item"]:hover, > [part~="item"]:focus-visible) { background: var(--clay-menu-hover-bg, var(--bevel-sunk)); }
.clay-menu-list .clay-menu-row > [part~="item"], .clay-menu-list .clay-menu-row > [part~="item"]:is(:hover, :focus-visible) { display: inline; width: auto; min-height: 0; padding: 0; background: none; }
.clay-menu-list .clay-menu-row > [part~="item"]::before { content: ""; position: absolute; inset: 0; }
.clay-menu-list .clay-menu-row > [part~="dismiss"], .clay-menu-list .clay-menu-row > [part~="dismiss"]:is(:hover, :focus-visible) { position: relative; z-index: 1; display: inline-flex; align-items: center; flex: none; width: auto; min-height: 0; margin-left: 6px; padding: 0; background: none; white-space: nowrap; }
.clay-menu-list .clay-menu-row > [part~="dismiss"]::after { content: ""; position: absolute; inset: -6px -6px; }
.clay-menu-row [part~="dismiss-label"] { display: inline-block; padding: 2px 7px; border-radius: 4px; background: var(--clay-menu-hover-bg, var(--bevel-sunk)); color: var(--clay-menu-muted, var(--bevel-ink-2)); font: 500 11px/1.3 var(--clay-menu-font, var(--bevel-font-sans)); }
.clay-menu-row > [part~="dismiss"]:hover [part~="dismiss-label"], .clay-menu-row > [part~="dismiss"]:focus-visible [part~="dismiss-label"] { color: var(--clay-menu-text, var(--bevel-ink)); }
.clay-menu-upgrade { display: inline-flex; align-items: center; gap: 8px; }
.clay-menu-upgrade::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--bevel-brass); }
.clay-menu-toggle .clay-menu-track { flex: none; }
.clay-menu-version { box-sizing: border-box; margin: 0; padding: 7px 9px; }

.clay-menu-note { z-index: 2; width: max-content; max-width: 264px; padding: 8px 12px; font-size: 13px; line-height: 1.45; }

.clay-menu-stepper { display: flex; align-items: center; gap: 2px; padding: 0 2px 0 9px; font: 400 13px/1.35 var(--bevel-font-sans); color: var(--bevel-ink); }
.clay-menu-stepper-label { flex: 1; margin-right: 12px; white-space: nowrap; }
.clay-menu-stepper-value { min-width: 5.5em; text-align: center; white-space: nowrap; font-variant-numeric: tabular-nums; }
.clay-menu-list .clay-menu-stepper [role="menuitem"] { flex: none; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; width: 36px; min-height: 36px; padding: 0; color: var(--bevel-ink); }
.clay-menu-stepper svg { display: block; width: 16px; height: 16px; fill: currentColor; }
/* A choice: its label over a track of options, the chosen one raised out of the track. */
.clay-menu-choice { display: grid; gap: 6px; padding: 6px 9px 8px; }
.clay-menu-choice-label { font-weight: 500; line-height: 1.3; color: var(--clay-menu-text, var(--bevel-ink)); }
.clay-menu-choices { display: flex; flex-wrap: wrap; gap: 2px; padding: 2px; border-radius: calc(var(--clay-menu-item-radius, 0px) + 2px); background: var(--clay-menu-hover-bg, var(--bevel-sunk)); }
.clay-menu-list .clay-menu-choices [role="menuitemradio"] { flex: 1 1 auto; justify-content: center; width: auto; min-height: 26px; padding: 0 8px; font: inherit; font-weight: 500; line-height: 1.2; white-space: nowrap; color: var(--clay-menu-muted, var(--bevel-ink-2)); }
.clay-menu-list .clay-menu-choices [role="menuitemradio"]:hover:not([aria-checked="true"]) { background: none; color: var(--clay-menu-text, var(--bevel-ink)); }
.clay-menu-list .clay-menu-choices [role="menuitemradio"][aria-checked="true"] { background: var(--clay-menu-bg, var(--bevel-surface)); color: var(--clay-menu-text, var(--bevel-ink)); box-shadow: 0 0 0 1px var(--clay-menu-hr, var(--bevel-line)); }
.clay-menu-list .clay-menu-choices [role="menuitemradio"]:focus-visible { outline: 2px solid var(--bevel-brass); outline-offset: 1px; }

`,Ie=fe+xe+ge,He=`/* The dock: the roster (when a page opts in) and the capsule, fixed in one corner. */
.clay-menu-dock { position: fixed; z-index: 2147482000; top: max(12px, env(safe-area-inset-top)); right: max(12px, env(safe-area-inset-right)); }
.clay-menu-dock[data-corner$="left"] { right: auto; left: max(12px, env(safe-area-inset-left)); flex-direction: row-reverse; }
.clay-menu-dock[data-corner^="bottom"] { top: auto; bottom: max(12px, env(safe-area-inset-bottom)); }
.clay-menu-dock[data-corner$="left"] :is(.clay-menu-list, .clay-people, .clay-menu-note) { right: auto; left: 0; }
.clay-menu-dock[data-corner^="bottom"] :is(.clay-menu-list, .clay-people, .clay-menu-note) { top: auto; bottom: calc(100% + 8px); }
`,Me=`.clay-menu { height: 34px; padding: 0 4px 0 2px; border: 1px solid var(--clay-menu-border, var(--bevel-line-3)); border-radius: var(--clay-menu-button-radius, 0px); background: var(--clay-menu-bg, var(--bevel-surface)); box-shadow: var(--clay-shadow); }
.clay-menu-goo { width: 30px; height: 30px; min-height: 0; border-radius: var(--clay-menu-button-radius, 0px); border: 2px solid transparent; background: none; color: var(--clay-menu-text, var(--bevel-ink)); }
.clay-menu-goo::before { content: ""; position: absolute; inset: -8px -8px -8px -4px; }
.clay-menu-goo svg { width: 18px; height: 18px; }
.clay-menu-goo svg[fill="currentColor"] { width: 21px; height: auto; fill: currentColor; }
.clay-menu-goo:hover svg { translate: 0 -1px; }
.clay-menu-goo:active, .clay-menu-goo[aria-expanded="true"] { background: var(--clay-menu-hover-bg, var(--bevel-face-in)); border-color: var(--bevel-edge-in) var(--bevel-edge-in-hi) var(--bevel-edge-in-hi) var(--bevel-edge-in); }
.clay-menu-goo:active svg, .clay-menu-goo[aria-expanded="true"] svg { translate: 1px 1px; }
.clay-menu-list { min-width: 284px; padding: 6px; border: 1px solid var(--clay-menu-border, var(--bevel-line-2)); border-radius: var(--clay-menu-radius, 0px); background: var(--clay-menu-bg, var(--bevel-surface)); box-shadow: var(--clay-shadow); }
.clay-menu-list [role^="menuitem"] { min-height: 32px; padding: 5px 9px; font: 400 13px/1.35 var(--clay-menu-font, var(--bevel-font-sans)); color: var(--clay-menu-text, var(--bevel-ink)); }
.clay-menu-list [role^="menuitem"].clay-menu-nested { min-height: 29px; padding: 5px 9px; color: var(--clay-menu-muted, var(--bevel-ink-2)); }
.clay-menu-list .clay-menu-pair [role="menuitem"] { min-height: 26px; padding: 2px 4px 2px 7px; border: 1px solid var(--clay-menu-border, var(--bevel-line)); }
.clay-menu-list kbd { font: 500 11px/1 var(--clay-menu-font-mono, var(--bevel-font-mono)); padding: 3px 5px; border: 1px solid var(--clay-menu-border, var(--bevel-line-2)); background: var(--clay-menu-hover-bg, var(--bevel-sunk)); color: var(--clay-menu-muted, var(--bevel-muted)); }
.clay-menu-list [part~="quiet"] { font-size: 12px; color: var(--clay-menu-muted, var(--bevel-muted)); }
.clay-menu-sep { height: 1px; margin: 4px 2px; background: var(--clay-menu-hr, var(--bevel-line)); }
.clay-menu-version { font: 400 13px/1.35 var(--clay-menu-font, var(--bevel-font-sans)); color: var(--clay-menu-text, var(--bevel-ink)); }
`,ze=`@media (pointer: coarse), (max-width: 680px) {
  /* A phone menu fits the screen and never scrolls sideways: a little wider than on a desktop, long
     labels wrap, and the shortcut keys a phone cannot press are hidden (David, Nov 11). The floating
     theme pill folds into the menu's Theme: row so the dock never overflows the viewport. */
  .clay-variants { display: none !important; }
  .clay-menu-list { min-width: min(300px, calc(100vw - 16px)) !important; max-width: calc(100vw - 16px) !important; overflow-x: hidden !important; }
  .clay-menu-list [role^="menuitem"], .clay-menu-list .clay-menu-version { white-space: normal; overflow-wrap: anywhere; }
  .clay-menu-list kbd { display: none !important; }
  .clay-menu-list .clay-menu-row { box-sizing: border-box; min-height: 44px; padding: 11px 9px; }
  /* Dismiss sits inline after the message's last word, so its reach never goes up or left into the
     message's own text: a taller label plus reach to the right and down makes the 44px. */
  .clay-menu-row [part~="dismiss-label"] { padding: 7px 12px; font-size: 13px; }
  .clay-menu-list .clay-menu-row > [part~="dismiss"]::after { inset: -2px -10px -11px 0; }
  .clay-menu-list [role^="menuitem"] { min-height: 44px; font-size: 15px; }
  .clay-menu-list .clay-menu-version { display: flex; align-items: center; min-height: 44px; font-size: 15px; }
  .clay-menu-list .clay-menu-pair [role="menuitem"] { min-height: 44px; }
  .clay-menu-list .clay-menu-stepper [role="menuitem"] { width: 44px; min-height: 44px; }
  :is(.clay-menu-dock, .clay-seo) :is(input, textarea, select) { font-size: 16px; }
  .clay-seo-input, .clay-people-input { min-height: 40px; }
  .clay-menu-btn { min-height: 40px; }
}
@media (prefers-reduced-motion: reduce) {
  .clay-menu-track, .clay-menu-thumb { transition: none; }
}
`;var Q='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6M10 3h4l1.5 3 3.5-.5 2 4-2 2.5 2 2.5-2 4-3.5-.5-1.5 3h-4l-1.5-3-3.5.5-2-4 2-2.5-2-2.5 2-4 3.5.5Z"/></svg>';var ee="1",E=8,we="Dismiss",ke='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" aria-hidden="true" focusable="false"><path d="M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z"/></svg>',Ae='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" aria-hidden="true" focusable="false"><path d="M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z"/></svg>',Ee='<svg xmlns="http://www.w3.org/2000/svg" class="clay-menu-nested-icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false"><path d="M213.66,66.34l-40-40A8,8,0,0,0,168,24H88A16,16,0,0,0,72,40V56H56A16,16,0,0,0,40,72V216a16,16,0,0,0,16,16H168a16,16,0,0,0,16-16V200h16a16,16,0,0,0,16-16V72A8,8,0,0,0,213.66,66.34ZM168,216H56V72h76.69L168,107.31v84.53c0,.06,0,.11,0,.16s0,.1,0,.16V216Zm32-32H184V104a8,8,0,0,0-2.34-5.66l-40-40A8,8,0,0,0,136,56H88V40h76.69L200,75.31Zm-56-32a8,8,0,0,1-8,8H88a8,8,0,0,1,0-16h48A8,8,0,0,1,144,152Zm0,32a8,8,0,0,1-8,8H88a8,8,0,0,1,0-16h48A8,8,0,0,1,144,184Z"/></svg>',Ce='<span class="clay-menu-track" aria-hidden="true"><span class="clay-menu-thumb"></span></span>',Se=6e3,Le=0;function Fe(){let f=document.querySelectorAll("[clay-menu-slot]");return f.length>1&&console.warn("[clay] This page has more than one clay-menu-slot. The menu uses the first."),f[0]||null}function De(){let f=document.querySelector("style[clay-menu-skin]");return f?f.getAttribute("clay-menu-skin")!==ee?(console.warn(`[clay] This runtime reads clay-menu-skin="${ee}". The menu keeps its default look.`),null):f.textContent:null}function $e({capsuleStart:f="",sections:_=[null],icon:te=Q,label:O="Clay menu"}={}){let ne=new Set(_.flat().filter(Boolean)),g=Fe(),w=!!g,ae=w?De():null,u=document.createElement("div");u.className="clay-menu-dock",u.setAttribute("clay","editor-ui"),u.setAttribute("part","dock"),w&&(u.dataset.embedded=""),u.dataset.corner="top-right",u.innerHTML='<div class="clay-menu" part="capsule" clay="editor-ui">'+f+`<button type="button" class="clay-menu-goo" part="button" aria-haspopup="menu" aria-expanded="false" aria-label="${O}">${te}</button></div><div class="clay-menu-list" part="list" role="menu" aria-label="${O}" hidden></div><div class="clay-menu-note" part="note" role="status" hidden></div>`;let le=u.querySelector(".clay-menu"),d=u.querySelector(".clay-menu-goo"),i=u.querySelector(".clay-menu-list"),L=u.querySelector(".clay-menu-note"),m=new Map,$=[],s=d,I=null;if(w){let e=g.querySelector("template[clay-menu-icon]");e&&d.replaceChildren(e.content.cloneNode(!0));let t=g.getAttribute("clay-menu-label");t&&(d.setAttribute("aria-label",t),d.title=t,i.setAttribute("aria-label",t))}let C=w&&typeof i.showPopover=="function";C&&i.setAttribute("popover","manual");function j(){let e=s.getBoundingClientRect(),t=I?I.getBoundingClientRect():e,n=e.width?e:t,{offsetWidth:l,offsetHeight:a}=i,o=Math.max(E,Math.min(n.right-l,window.innerWidth-l-E)),r=t.bottom+E,b=r+a>window.innerHeight-E?Math.max(E,t.top-a-E):r;i.style.left=`${Math.round(o)}px`,i.style.top=`${Math.round(b)}px`}let H=()=>u.getRootNode().activeElement||null,y=()=>!i.hidden;function U(e){i.hidden=!e,s.setAttribute("aria-expanded",e?"true":"false"),C&&(e?(i.showPopover(),j()):i.matches(":popover-open")&&i.hidePopover())}let M=()=>[...i.querySelectorAll('[role^="menuitem"]:not([aria-disabled="true"])')];function S(e){let t=M();t.length&&t[(e+t.length)%t.length].focus()}function h(){y()&&U(!1)}function F(){if(!y()){for(let e of $)e();D(),U(!0)}}function z(e){let t=e.href&&!e.disabled,n=document.createElement(t?"a":"button");t?(n.href=e.href,n.target="_blank",n.rel="noopener"):n.type="button";let l=["item"];if(e.quiet&&l.push("quiet"),e.nested&&l.push("nested"),n.setAttribute("role","menuitem"),n.setAttribute("part",l.join(" ")),e.nested&&n.classList.add("clay-menu-nested"),n.dataset.menuId=e.id,e.badge&&e.id==="upgrade"){let a=document.createElement("span");a.className="clay-menu-upgrade",a.textContent=e.label,n.append(a)}else if(e.nested){n.insertAdjacentHTML("beforeend",Ee);let a=document.createElement("span");a.textContent=e.label,n.append(a)}else n.textContent=e.label;if(e.keys){let a=document.createElement("kbd");a.textContent=e.keys,n.append(a)}return e.toggle&&(n.setAttribute("role","menuitemcheckbox"),n.setAttribute("aria-checked",e.checked?"true":"false"),n.classList.add("clay-menu-toggle"),n.insertAdjacentHTML("beforeend",Ce)),e.disabled&&n.setAttribute("aria-disabled","true"),n.addEventListener("click",()=>{e.disabled||(!e.toggle&&!e.keepOpen&&h(),e.run&&e.run({anchor:s}))}),n}function oe(e){if(e.text){let t=document.createElement("p");return t.className="clay-menu-version",t.setAttribute("part","text"),t.dataset.menuId=e.id,t.textContent=e.label,t}if(e.pair){let t=document.createElement("div");t.className="clay-menu-pair",t.dataset.menuId=e.id;for(let n of e.pair)t.append(z(n));return t}return e.stepper?ce(e):e.choice?re(e):e.dismiss?se(e):z(e)}function re(e){let t=document.createElement("div");t.className="clay-menu-choice",t.setAttribute("part","choice"),t.setAttribute("role","group"),t.dataset.menuId=e.id;let n=document.createElement("span");n.className="clay-menu-choice-label",n.setAttribute("part","choice-label"),n.id=`clay-menu-choice-${++Le}`,n.textContent=e.label,t.setAttribute("aria-labelledby",n.id);let l=document.createElement("div");l.className="clay-menu-choices",l.setAttribute("part","choices");for(let a of e.choice.options){let o=document.createElement("button");o.type="button",o.setAttribute("role","menuitemradio"),o.setAttribute("part","choice-option"),o.setAttribute("aria-checked",a.value===e.choice.value?"true":"false"),o.dataset.menuId=`${e.id}.${a.value}`,o.dataset.value=a.value,o.textContent=a.label,o.addEventListener("click",()=>ie(e.id,a.value)),l.append(o)}return t.append(n,l),t}function ie(e,t){let n=m.get(e);if(!n?.choice||n.choice.value===t)return;n.choice.value=t;let l=[...i.querySelectorAll(".clay-menu-choice")].find(a=>a.dataset.menuId===e);for(let a of l?l.querySelectorAll('[role="menuitemradio"]'):[])a.setAttribute("aria-checked",a.dataset.value===t?"true":"false");n.choice.choose?.(t)}function se(e){let t=document.createElement("div");t.className="clay-menu-row",t.dataset.menuId=e.id;let n=document.createElement("button");n.type="button",n.setAttribute("role","menuitem"),n.setAttribute("part","dismiss"),n.dataset.menuId=`${e.id}.dismiss`,n.title=e.dismiss.label;let l=document.createElement("span");return l.setAttribute("part","dismiss-label"),l.textContent=we,n.append(l),n.addEventListener("click",async()=>{n.disabled=!0;let a;try{a=await e.dismiss.run?.()}catch(o){console.warn("[clay] A menu item could not be removed.",o),n.disabled=!1,G("That didn't work. Try again.");return}if(a===!1){n.disabled=!1;return}Z(e.id)}),t.append(z(e),n),t}function ce(e){let{label:t,value:n,prevLabel:l,nextLabel:a}=e.stepper,o=document.createElement("div");o.className="clay-menu-stepper",o.setAttribute("part","stepper"),o.dataset.menuId=e.id;let r=document.createElement("span");r.className="clay-menu-stepper-label",r.textContent=t;let b=document.createElement("span");b.className="clay-menu-stepper-value",b.setAttribute("aria-live","polite"),b.textContent=n;let N=(k,q,R)=>{let p=document.createElement("button");return p.type="button",p.setAttribute("role","menuitem"),p.setAttribute("part","step"),p.setAttribute("aria-label",R),p.dataset.menuId=`${e.id}.${k}`,p.innerHTML=q,p.addEventListener("click",()=>m.get(e.id)?.stepper?.[k]?.()),p};return o.append(r,N("prev",ke,l),b,N("next",Ae,a)),o}function V(e,t){let n=e.replace(/^(?:clay|dom)\./,"");return t.has(e)||t.has(n)||e==="dom.appreciation"&&t.has("thanks")||e==="clay.previous"&&(t.has("new")||t.has("duplicate"))}function ue(e){let t=(g?.getAttribute("clay-menu-allow")??document.documentElement?.getAttribute("clay-menu-allow")??"").trim();if(t){let l=new Set(t.split(/[\s,]+/).filter(Boolean));return V(e,l)}let n=(g?.getAttribute("clay-menu-deny")??document.documentElement?.getAttribute("clay-menu-deny")??"").trim();if(n){let l=new Set(n.split(/[\s,]+/).filter(Boolean));return!V(e,l)}return!0}function de(){let e=o=>o.filter(r=>r&&ue(r.id)),t=o=>e([...m.values()].filter(r=>r.section===o)),n=[...m.keys()].filter(o=>!ne.has(o)&&!m.get(o).section),l=_.map(o=>e((o||n).map(r=>m.get(r)))),a=l.length>2?1:0;return l[a]=[...l[a]||[],...t("start")],[...l,t("end")].filter(o=>o.length)}function D(){let e=H(),t=e&&i.contains(e)?e.dataset.menuId:null;i.textContent="",de().forEach((a,o)=>{if(o){let r=document.createElement("div");r.className="clay-menu-sep",r.setAttribute("role","separator"),r.setAttribute("part","separator"),i.append(r)}for(let r of a)i.append(oe(r))});let n=d.querySelector(".clay-menu-dot"),l=[...m.values()].some(a=>a.badge);if(l&&!n){let a=document.createElement("span");a.className="clay-menu-dot",a.setAttribute("aria-hidden","true"),d.append(a)}else!l&&n&&n.remove();if(t){let a=M().find(o=>o.dataset.menuId===t);a?a.focus():S(0)}}let P=({id:e,label:t,run:n,badge:l,keys:a,disabled:o,href:r,keepOpen:b})=>({id:e,href:typeof r=="string"?r:"",label:String(t??""),run:typeof n=="function"?n:null,badge:!!l,keys:a?String(a):"",disabled:!!o,keepOpen:!!b});function pe({id:e,label:t,run:n,badge:l,keys:a,disabled:o,text:r,pair:b,href:N,section:k,quiet:q,nested:R,dismiss:p,toggle:ye,checked:he,keepOpen:ve,stepper:v,choice:A}={}){if(!e)return null;let c=P({id:e,label:t,run:n,badge:l,keys:a,disabled:o,href:N,keepOpen:ve});if((k==="start"||k==="end")&&(c.section=k),q&&(c.quiet=!0),R&&(c.nested=!0),v){c.stepper={label:String(v.label??""),value:String(v.value??""),prev:typeof v.prev=="function"?v.prev:null,next:typeof v.next=="function"?v.next:null,prevLabel:String(v.prevLabel||"Previous"),nextLabel:String(v.nextLabel||"Next")};let B=[...i.querySelectorAll(".clay-menu-stepper")].find(T=>T.dataset.menuId===e)?.querySelector(".clay-menu-stepper-value"),x=m.get(e);if(x?.stepper&&["label","prevLabel","nextLabel"].every(T=>x.stepper[T]===c.stepper[T])&&x.section===c.section&&x.quiet===c.quiet&&B)return m.set(e,c),B.textContent=c.stepper.value,e}if(A){let B=(Array.isArray(A.options)?A.options:[]).map(x=>({value:String(x?.value??""),label:String(x?.label??x?.value??"")}));c.choice={value:String(A.value??""),options:B,choose:typeof A.choose=="function"?A.choose:null}}return r&&(c.text=!0),Array.isArray(b)&&(c.pair=b.map(P)),ye&&(c.toggle=!0,c.checked=!!he),p&&(c.dismiss={label:String(p.label||"Dismiss"),run:typeof p.run=="function"?p.run:null}),m.set(e,c),D(),e}function Z(e){m.delete(e)&&D()}function G(e){if(e){if(s!==d){import("./c-REKMGJUK.js").then(t=>t.default(e)).catch(()=>{});return}L.textContent=e,L.hidden=!1,clearTimeout(W),W=setTimeout(()=>{L.hidden=!0,L.textContent=""},Se)}}let W=0;d.addEventListener("click",()=>{y()?h():F()}),document.addEventListener("click",e=>{let t=e.composedPath();y()&&!t.includes(u)&&!t.includes(s)&&h()});function K(e){y()?h():(F(),e.detail===0&&S(0))}function me(e,{below:t=null}={}){h(),s!==d&&(s.removeEventListener("click",K),s.setAttribute("aria-expanded","false")),s=e||d,I=e?t:null,le.hidden=s!==d,s!==d&&(!C&&typeof i.showPopover=="function"&&(i.setAttribute("popover","manual"),C=!0),Y(),s.setAttribute("aria-haspopup","menu"),s.setAttribute("aria-expanded","false"),s.addEventListener("click",K))}let X=!1;function Y(){X||(X=!0,window.addEventListener("resize",h),window.addEventListener("scroll",()=>{C&&y()&&j()},{capture:!0,passive:!0}))}u.addEventListener("keydown",e=>{if(e.key==="Escape"){if(!y())return;e.preventDefault(),h(),s.focus();return}if(e.target===d&&(e.key==="Enter"||e.key===" ")){e.preventDefault(),y()?h():(F(),S(0));return}if(!y())return;if(e.key==="Enter"&&i.contains(e.target)){e.preventDefault(),e.target.click();return}let t=H();if((e.key==="ArrowLeft"||e.key==="ArrowRight")&&t?.getAttribute("role")==="menuitemradio"){let a=[...t.parentElement.querySelectorAll('[role="menuitemradio"]')];e.preventDefault(),a[(a.indexOf(t)+(e.key==="ArrowRight"?1:-1)+a.length)%a.length].focus();return}let n=M();if(!n.length)return;let l=n.indexOf(t);e.key==="ArrowDown"?(e.preventDefault(),S(l<0?0:l+1)):e.key==="ArrowUp"&&(e.preventDefault(),S(l<0?n.length-1:l-1))});function be(e){let t=J({name:"menu",content:u,css:e,parent:g||document.body,attributes:{"clay-mode-toggle":""}});return w&&Y(),t}return{root:u,goo:d,list:i,slot:g,embedded:w,skin:ae,items:m,addItem:pe,removeItem:Z,render:D,open:F,close:h,isOpen:y,note:G,beforeOpen:$,focusedEl:H,mount:be,attach:me,opener:()=>s}}export{Be as a,Te as b,fe as c,xe as d,ge as e,Ie as f,He as g,Me as h,ze as i,Ce as j,De as k,$e as l};
