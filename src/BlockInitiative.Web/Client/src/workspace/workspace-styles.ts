/** Scoped workspace presentation. Host navigation, identity, theme and global
 * CSS remain owned by the embedding Site. Dark/light colors use host tokens. */
export function installWorkspaceStyles(documentRef: Document): void {
    if (documentRef.head.querySelector("style[data-role='encounter-workspace-style']")) return;
    const style = documentRef.createElement("style");
    style.dataset.role = "encounter-workspace-style";
    style.textContent = `
.block-initiative-app.bi-workspace {
  --bi-page: var(--bs-body-bg,#f4f6f5);
  --bi-panel: var(--bs-body-bg,#fff);
  --bi-raised: color-mix(in srgb,var(--bi-panel) 94%,var(--bs-body-color,#17242a) 6%);
  --bi-line: color-mix(in srgb,var(--bs-body-color,#18232a) 19%,transparent);
  --bi-accent:#835c17;--bi-accent-soft:color-mix(in srgb,var(--bi-accent) 12%,var(--bi-panel));
  --bi-party:#176f64;--bi-adversaries:#a44337;--bi-other:#6b549b;
  --bi-health:#2e8058;--bi-low-health:#b04737;
  --bi-border:var(--bi-line);--bi-soft:var(--bi-raised);
  --bi-sticky-top:0px;
  color:var(--bs-body-color,#18232a);
  font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-size:.9rem;line-height:1.45;
}
.block-initiative-app.bi-workspace *,.block-initiative-app.bi-workspace *::before,.block-initiative-app.bi-workspace *::after{box-sizing:border-box}
.block-initiative-app.bi-workspace [hidden]{display:none!important}
.block-initiative-app.bi-workspace input,.block-initiative-app.bi-workspace select,.block-initiative-app.bi-workspace textarea{font:inherit;color:inherit;background:var(--bi-panel);border:1px solid var(--bi-line);border-radius:.35rem;padding:.32rem .45rem}
.block-initiative-app.bi-workspace .btn{display:inline-flex;align-items:center;justify-content:center;font:inherit;font-weight:600;font-size:.8rem;line-height:1.4;padding:.34rem .55rem;color:inherit;border:1px solid var(--bi-line);border-radius:.35rem;background:var(--bi-panel);text-decoration:none;white-space:normal;cursor:pointer}
.block-initiative-app.bi-workspace .btn:hover{background:var(--bi-raised)}
.block-initiative-app.bi-workspace .btn:disabled{opacity:.5;cursor:not-allowed}
.block-initiative-app.bi-workspace .btn-primary{background:var(--bi-accent);color:var(--bi-panel);border-color:var(--bi-accent)}
.block-initiative-app.bi-workspace .btn-outline-danger{color:var(--bi-adversaries)}
.block-initiative-app.bi-workspace .bi-muted{color:var(--bs-secondary-color,#56666e)}
.block-initiative-app.bi-workspace h2,.block-initiative-app.bi-workspace h3,.block-initiative-app.bi-workspace h4,.block-initiative-app.bi-workspace p{margin:0}
/* User-authored names and notes must not dictate the width of a panel. */
.block-initiative-app.bi-workspace{min-width:0;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-grid,.block-initiative-app.bi-workspace .bi-list,.block-initiative-app.bi-workspace .bi-side,.block-initiative-app.bi-workspace .bi-side-body,.block-initiative-app.bi-workspace .bi-group-body,.block-initiative-app.bi-workspace .bi-tactical-group,.block-initiative-app.bi-workspace .bi-field,.block-initiative-app.bi-workspace .bi-other-side,.block-initiative-app.bi-workspace .bi-other-side-blocks{min-width:0}
.block-initiative-app.bi-workspace .bi-field input,.block-initiative-app.bi-workspace .bi-field select,.block-initiative-app.bi-workspace .bi-field textarea{min-width:0;max-width:100%}
.block-initiative-app.bi-workspace .bi-field label{white-space:normal;min-width:0}
.block-initiative-app.bi-workspace .btn,.block-initiative-app.bi-workspace summary{max-width:100%;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-row>*,
.block-initiative-app.bi-workspace .bi-side-head>*,
.block-initiative-app.bi-workspace .bi-other-side-head>*,
.block-initiative-app.bi-workspace .bi-group-head>*{min-width:0}
.block-initiative-app.bi-workspace .bi-side-head,.block-initiative-app.bi-workspace .bi-other-side-head{align-items:center;flex-wrap:wrap}
.block-initiative-app.bi-workspace .bi-side-head>div:first-child{flex:1 1 10rem}
.block-initiative-app.bi-workspace .bi-side-head>.btn{flex:none;white-space:nowrap}
.block-initiative-app.bi-workspace .bi-group-head{flex-wrap:wrap}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-group-head{align-items:start}
.block-initiative-app.bi-workspace .bi-group-head>div:first-child{flex:1 1 11rem}
.block-initiative-app.bi-workspace .bi-group-head input,.block-initiative-app.bi-workspace .bi-group-head select,.block-initiative-app.bi-workspace .bi-group-head .btn{min-height:2.15rem;line-height:1.25}
.block-initiative-app.bi-workspace .bi-group-head .bi-group-name{max-width:22rem;width:100%}
.block-initiative-app.bi-workspace .bi-group-head .bi-badges{flex:1 1 auto;min-width:0;justify-content:flex-end}
.block-initiative-app.bi-workspace .bi-enemy-create-buttons,.block-initiative-app.bi-workspace .bi-enemy-add-actions{min-width:0;max-width:100%}
.block-initiative-app.bi-workspace .bi-enemy-create-buttons .btn,.block-initiative-app.bi-workspace .bi-enemy-add-actions .btn{white-space:normal}
[data-bs-theme="dark"] .block-initiative-app.bi-workspace,.block-initiative-app.bi-workspace[data-bs-theme="dark"]{
  --bi-accent:#e2b968;--bi-party:#7ecac2;--bi-adversaries:#f19c8b;--bi-other:#b8a5e1;--bi-health:#94ceab;--bi-low-health:#e98d80;
}
.block-initiative-app.bi-workspace [data-workspace-side="party"],.block-initiative-app.bi-workspace [data-side="party"]{--bi-side:var(--bi-party)}
.block-initiative-app.bi-workspace [data-workspace-side="adversaries"],.block-initiative-app.bi-workspace [data-side="adversaries"]{--bi-side:var(--bi-adversaries)}
.block-initiative-app.bi-workspace [data-workspace-side="other"],.block-initiative-app.bi-workspace [data-side="other"]{--bi-side:var(--bi-other)}
.block-initiative-app.bi-workspace button:focus-visible,.block-initiative-app.bi-workspace input:focus-visible,.block-initiative-app.bi-workspace select:focus-visible{outline:2px solid var(--bi-accent);outline-offset:2px}
.block-initiative-app.bi-workspace>section>header{gap:.45rem;padding:.2rem 0 .45rem}
.block-initiative-app.bi-workspace>section>header>div:first-child h1{font-weight:730;font-size:1.6rem;letter-spacing:-.025em}
.block-initiative-app.bi-workspace>section>header>div:first-child p{font-size:.86rem}
.block-initiative-app.bi-workspace .bi-guide-control{display:grid;justify-items:start;gap:.45rem;font-size:.82rem}
.block-initiative-app.bi-workspace .bi-guide-control>.bi-guide-body{width:100%;background:var(--bi-panel);border:1px solid var(--bi-line);border-radius:.65rem;padding:.75rem;margin:0}
.block-initiative-app.bi-workspace .bi-guide-control>button[aria-expanded="true"]{background:var(--bi-accent-soft);border-color:var(--bi-accent)}
.block-initiative-app.bi-workspace .bi-additional-sides>.bi-side-body:empty{display:none}
.block-initiative-app.bi-workspace .bi-additional-sides>.bi-side-head:has(+.bi-side-body:empty){border-bottom:0;border-radius:.55rem}
.block-initiative-app.bi-workspace .bi-additional-sides>.bi-side-head strong{color:var(--bi-other)}
.block-initiative-app.bi-workspace .bi-additional-sides .bi-other-sides{margin:0}
.block-initiative-app.bi-workspace .bi-additional-sides .bi-other-side{background:var(--bi-panel)}
.block-initiative-app.bi-running-workspace header>div:first-child>p:not([data-role='host-status']){display:none}
.block-initiative-app.bi-workspace [data-encounter-persistence-bar]{display:flex;align-items:center;flex-wrap:wrap;gap:.55rem;padding:.6rem .8rem;border:1px solid var(--bi-line);border-radius:.55rem;background:var(--bi-panel)}
.block-initiative-app.bi-workspace [data-encounter-persistence-bar] [data-encounter-persistence-status]{font-size:.78rem;flex:1 1 15rem}
.block-initiative-app.bi-workspace [data-encounter-persistence-bar] select{min-width:9rem;width:auto;max-width:min(25rem,100%)}
.block-initiative-app.bi-workspace [data-encounter-persistence-bar] .bi-actions{gap:.35rem}
.block-initiative-app.bi-workspace [data-role='setup']{padding:.85rem;gap:.8rem;grid-template-columns:minmax(0,1fr) minmax(15rem,21%);align-items:start;background:transparent;border:0}
.block-initiative-app.bi-workspace [data-role='setup']>*:not(.bi-setup-order-panel){grid-column:1;min-width:0}
.block-initiative-app.bi-workspace [data-role='setup']>.bi-encounter-context{grid-column:1/-1;grid-row:1}
.block-initiative-app.bi-workspace [data-role='setup']:has(>.bi-encounter-context:not([hidden]))>.bi-setup-order-panel{grid-row:2/span var(--bi-setup-rows,7)}
.block-initiative-app.bi-workspace .bi-encounter-context{background:var(--bi-panel);border:1px solid var(--bi-line);border-radius:.55rem;padding:.6rem .8rem;min-width:0}
.block-initiative-app.bi-workspace .bi-context-bar{display:flex;justify-content:space-between;align-items:center;gap:.6rem;min-width:0}
.block-initiative-app.bi-workspace .bi-context-summary{display:flex;align-items:center;gap:.35rem .75rem;flex-wrap:wrap;min-width:0}
.block-initiative-app.bi-workspace .bi-context-summary>strong{font-size:.84rem;white-space:nowrap}
.block-initiative-app.bi-workspace .bi-context-summary>span{font-size:.78rem;color:var(--bs-secondary-color,currentColor);overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-context-bar>button{flex:none}
.block-initiative-app.bi-workspace .bi-context-body{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:.7rem 1.2rem;border-top:1px solid var(--bi-line);padding-top:.65rem;margin-top:.6rem;align-items:start;min-width:0}
.block-initiative-app.bi-workspace .bi-context-source{display:grid;gap:.45rem;min-width:0}
.block-initiative-app.bi-workspace .bi-context-body .bi-field select{width:100%;min-width:0}
.block-initiative-app.bi-workspace .bi-context-body .bi-muted{font-size:.77rem;overflow-wrap:anywhere}
@media(max-width:1250px){.block-initiative-app.bi-workspace [data-role='setup']>.bi-encounter-context,.block-initiative-app.bi-workspace [data-role='setup']:has(>.bi-encounter-context:not([hidden]))>.bi-setup-order-panel{grid-row:auto!important}}

.block-initiative-app.bi-workspace .bi-setup-order-panel{grid-column:2;grid-row:1/span var(--bi-setup-rows,7);position:sticky;top:var(--bi-sticky-top);align-self:start;min-width:0;background:var(--bi-panel);border:1px solid var(--bi-line);border-radius:.65rem;padding:.85rem}
.block-initiative-app.bi-workspace .bi-setup-order-panel h3{font-size:.95rem;font-weight:700;margin:0 0 .65rem}
.block-initiative-app.bi-workspace .bi-setup-order-panel [data-role='setup-order-body']{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:.6rem;font-size:.82rem}
.block-initiative-app.bi-workspace .bi-setup-order-row{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;overflow-wrap:anywhere;gap:.18rem;padding:.55rem .65rem;border-left:3px solid var(--bi-side,var(--bi-line));background:var(--bi-raised);border-radius:.3rem}
.block-initiative-app.bi-workspace .bi-setup-order-row>strong{color:var(--bi-side,inherit);font-size:.74rem}
.block-initiative-app.bi-workspace .bi-setup-order-row>small{font-size:.74rem}
.block-initiative-app.bi-workspace .bi-setup-start{display:grid;gap:.45rem;margin-top:.85rem;padding-top:.75rem;border-top:1px solid var(--bi-line);font-size:.78rem}
.block-initiative-app.bi-workspace .bi-setup-start button{width:100%;padding:.6rem .45rem}
.block-initiative-app.bi-workspace .bi-initiative-mode-control{display:grid;grid-template-columns:1fr;align-items:start;gap:.55rem;padding:.85rem;background:var(--bi-panel);border-radius:.65rem}
.block-initiative-app.bi-workspace .bi-initiative-mode-control>.bi-field{display:none}
.block-initiative-app.bi-workspace .bi-mode-choices{display:grid;grid-template-columns:1fr 1fr;gap:.65rem}
.block-initiative-app.bi-workspace .bi-mode-choice{text-align:left;display:grid;grid-template-rows:2.2rem auto 1fr auto;gap:.32rem;padding:.7rem .8rem;border:1px solid var(--bi-line);background:var(--bi-raised);border-radius:.55rem;color:inherit;min-width:0}
.block-initiative-app.bi-workspace .bi-mode-choice[aria-pressed="true"]{background:var(--bi-accent-soft);border-color:var(--bi-accent);box-shadow:0 0 0 1px var(--bi-accent)}
.block-initiative-app.bi-workspace .bi-mode-choice>strong{font-size:1rem}
.block-initiative-app.bi-workspace .bi-mode-choice>.bi-muted,.block-initiative-app.bi-workspace [data-initiative-mode-help]{font-size:.82rem}
.block-initiative-app.bi-workspace .bi-mode-choice>small{font-weight:650;font-size:.76rem}
.block-initiative-app.bi-workspace .bi-mode-illustration,.block-initiative-app.bi-workspace .bi-mode-example-side{display:flex;align-items:center;gap:.25rem;min-height:2rem}
.block-initiative-app.bi-workspace .bi-mode-example-side.party{color:var(--bi-party)}
.block-initiative-app.bi-workspace .bi-mode-example-side.adversaries{color:var(--bi-adversaries)}
.block-initiative-app.bi-workspace .bi-mode-example-side.shared-turn{border:1px solid currentColor;border-radius:.35rem;padding:.2rem}
.block-initiative-app.bi-workspace .bi-mode-example-side>span{display:grid;place-items:center;width:1.55rem;height:1.55rem;border:1px solid currentColor;border-radius:.25rem;background:var(--bi-panel);font-size:.82rem;font-weight:700}
.block-initiative-app.bi-workspace .bi-side,.block-initiative-app.bi-workspace .bi-tactical-group{background:var(--bi-panel);border-color:var(--bi-line)}
.block-initiative-app.bi-workspace .bi-side-head{background:var(--bi-raised);border-radius:.55rem .55rem 0 0}
.block-initiative-app.bi-workspace .bi-side-head:has([data-action="add-player"]) strong{color:var(--bi-party)}
.block-initiative-app.bi-workspace .bi-side-head:has([data-action="add-kaiju"]) strong{color:var(--bi-adversaries)}

/* One shared set of tracks aligns the headings and every roster row, including
 * players (whose encounter-local HP is optional). */
.block-initiative-app.bi-workspace .bi-side-body .bi-roster-entry{min-width:0}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-group-body{padding-inline:0!important}
.block-initiative-app.bi-workspace .bi-setup-ac-group{display:grid;position:relative;grid-template-columns:minmax(0,1fr) auto;gap:.35rem;min-width:0;width:100%;align-items:end}
.block-initiative-app.bi-workspace .bi-setup-ac-profiles{position:static;margin:0;min-width:0;align-self:end}
.block-initiative-app.bi-workspace .bi-setup-ac-profiles>summary{font-size:.73rem;font-weight:650;color:var(--bs-link-color,var(--bi-accent));white-space:nowrap}
.block-initiative-app.bi-workspace .bi-setup-ac-profile-fields{position:absolute;left:0;right:auto;top:100%;width:min(16rem,calc(100vw - 4rem));z-index:25;background:var(--bi-panel);border:1px solid var(--bi-accent);border-radius:.4rem;padding:.6rem;display:grid;grid-template-columns:minmax(0,1fr);gap:.4rem;box-shadow:0 .3rem 1rem #0002}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-player-entry,.block-initiative-app.bi-workspace.bi-dense-tracker .bi-player-roster-header,.block-initiative-app.bi-workspace.bi-dense-tracker .bi-enemy-entry,.block-initiative-app.bi-workspace.bi-dense-tracker .bi-enemy-roster-header{
  grid-template-columns:minmax(0,1fr) 4.25rem minmax(12rem,13.25rem) 9.25rem 7rem 4.75rem;gap:.4rem;justify-content:stretch;align-items:center;
}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-player-roster-header>span:last-child{grid-column:6}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-header{align-items:end}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry>.bi-entry-main>button[data-action='remove']{grid-column:6;grid-row:1;justify-self:stretch;width:100%!important}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-initiative-modifier{min-width:0;width:100%}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-initiative-modifier input{width:100%;max-width:100%}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-role='initiative-wrap']{grid-template-columns:3.8rem minmax(0,1fr);justify-self:stretch;width:100%;min-width:0}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-role='initiative-wrap']>input{width:100%;max-width:100%}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-roll-line{display:grid!important;grid-template-columns:minmax(0,1fr) auto;gap:.3rem}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-roll-line select{font-size:.76rem;padding:.28rem .35rem;min-width:0;max-width:100%;width:100%}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-roll-line .btn{padding:.25rem .4rem;font-size:.75rem;white-space:nowrap}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-roll-audit{display:none}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-setup-ac-group{grid-column:4;grid-row:1;min-width:0}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry>[data-combat-setup='standard']{grid-column:5;grid-row:1;min-width:0;width:100%;align-self:center}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-hp-editor{width:100%;min-width:0}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-hp-summary{width:100%;min-width:0;white-space:normal;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-role="name-field"] input,
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-field="modifier"],
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-field="initiative"],
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-roll-line select,
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-role="setup-armor-class"],
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-entry-main>button[data-action="remove"],
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-roll-line .btn,
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-hp-summary,
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-setup-ac-profiles>summary{min-height:2.15rem;line-height:1.25}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-setup-ac-profiles>summary{display:flex;align-items:center;justify-content:center}
@media(min-width:921px){
 .block-initiative-app.bi-workspace.bi-dense-tracker .bi-setup-ac-group>[data-ac-kind="armor-class"]>label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
}

.block-initiative-app.bi-workspace .bi-encounter-workspace {
  display:grid;
  grid-template-columns:minmax(9rem,13%) minmax(0,1fr) minmax(17rem,24%);
  grid-template-areas:"title title advance" "notice notice notice" "nav controls inspector" "nav hint inspector" "nav blocks inspector";
  grid-template-rows:auto auto auto auto 1fr;
  align-items:start;gap:.5rem .75rem;padding:0;border:0;background:transparent;
}
.block-initiative-app.bi-workspace .bi-encounter-workspace>:first-child.bi-row{display:contents}
.block-initiative-app.bi-workspace .bi-workspace-title{grid-area:title;align-self:stretch;padding:.75rem .9rem;border:1px solid var(--bi-line);border-radius:.65rem;background:var(--bi-panel);position:sticky;top:var(--bi-sticky-top);z-index:15;min-width:0;display:grid;gap:.12rem}
.block-initiative-app.bi-workspace .bi-workspace-title>strong{font-size:.78rem;color:var(--bi-accent);text-transform:uppercase;letter-spacing:.07em}
.block-initiative-app.bi-workspace .bi-combat-follow-ups{display:grid;grid-template-columns:auto minmax(0,1fr);gap:.35rem;align-items:start;font-size:.76rem;margin-top:.3rem}
.block-initiative-app.bi-workspace .bi-combat-follow-ups[hidden],.block-initiative-app.bi-workspace .bi-combat-follow-ups [hidden]{display:none!important}
.block-initiative-app.bi-workspace .bi-combat-follow-ups details{min-width:0;margin:0}
.block-initiative-app.bi-workspace .bi-combat-follow-ups [data-role="follow-up-list"],.block-initiative-app.bi-workspace .bi-follow-up-row{display:grid;gap:.3rem;min-width:0;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace [data-role="follow-up-list"]{max-height:13rem;overflow-y:auto}
.block-initiative-app.bi-workspace .bi-follow-up-row{grid-template-columns:minmax(0,1fr) auto auto;border:1px solid var(--bi-line);border-radius:.35rem;padding:.35rem;margin:.25rem 0}
.block-initiative-app.bi-workspace .bi-follow-up-row strong,.block-initiative-app.bi-workspace .bi-follow-up-row small{grid-column:1/-1}
.block-initiative-app.bi-workspace .bi-follow-up-row[data-due="true"]{border-color:var(--bi-accent);background:var(--bi-accent-soft)}
.block-initiative-app.bi-workspace [data-role="follow-up-due"]{grid-column:1/-1;color:var(--bi-accent);font-weight:700;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace [data-role="follow-up-form"]{display:grid;gap:.35rem;margin:.35rem 0;min-width:0}
.block-initiative-app.bi-workspace [data-role="follow-up-form"] input,.block-initiative-app.bi-workspace [data-role="follow-up-form"] select{min-width:0;width:100%}
.block-initiative-app.bi-workspace .bi-workspace-title h3{font-size:1.13rem;font-weight:750;letter-spacing:-.02em}
.block-initiative-app.bi-workspace .bi-workspace-turn-summary{font-size:.79rem}
.block-initiative-app.bi-workspace .bi-encounter-workspace>.bi-actions.bi-primary{grid-area:advance;justify-content:flex-end;flex-wrap:wrap;align-self:stretch;align-items:center;margin:0;padding:.65rem;border:1px solid var(--bi-line);border-radius:.65rem;background:var(--bi-panel);position:sticky;top:var(--bi-sticky-top);z-index:15}
.block-initiative-app.bi-workspace .bi-encounter-workspace>.bi-actions.bi-primary button{flex:1 1 auto}
.block-initiative-app.bi-workspace .bi-encounter-workspace [data-action="next-turn"],.block-initiative-app.bi-workspace [data-role='setup'] [data-action='preview']{background:var(--bi-accent);border-color:var(--bi-accent);color:var(--bi-panel);font-weight:700}
.block-initiative-app.bi-workspace .bi-encounter-workspace>.bi-message{grid-area:notice;margin:0}
.block-initiative-app.bi-workspace .bi-encounter-workspace .bi-runner-view-controls{grid-area:controls;justify-content:flex-end;margin:0;gap:.35rem;min-width:0}
.block-initiative-app.bi-workspace .bi-encounter-workspace>[data-role='reorder-hint']{grid-area:hint;font-size:.75rem;margin:0;padding:0 .2rem}
.block-initiative-app.bi-workspace .bi-encounter-workspace>[data-role='reorder-status']{grid-area:notice}
.block-initiative-app.bi-workspace .bi-encounter-workspace>.bi-sequence{grid-area:nav;display:grid;align-items:start;gap:.4rem;align-content:start;padding:.65rem;border:1px solid var(--bi-line);border-radius:.65rem;background:var(--bi-panel);min-width:0;position:sticky;top:calc(var(--bi-sticky-top) + var(--bi-turn-toolbar-height,6rem));max-height:calc(100dvh - var(--bi-turn-toolbar-height,6rem) - .75rem);overflow-y:auto}
.block-initiative-app.bi-workspace .bi-workspace-nav-heading{font-size:.87rem;margin:0 .1rem .25rem}
.block-initiative-app.bi-workspace .bi-block-jump{border:1px solid var(--bi-line);border-left:3px solid var(--bi-side,var(--bi-line));border-radius:.4rem;text-align:left;padding:.5rem .5rem;display:grid;gap:.16rem;color:inherit;white-space:normal;min-width:0}
.block-initiative-app.bi-workspace .bi-block-jump>strong{font-size:.81rem;font-weight:650}
.block-initiative-app.bi-workspace .bi-block-jump>small{font-size:.73rem;font-weight:500;color:var(--bs-secondary-color,currentColor)}
.block-initiative-app.bi-workspace .bi-block-jump.active{border-color:var(--bi-accent);background:var(--bi-accent-soft)}
.block-initiative-app.bi-workspace .bi-runner-blocks{grid-area:blocks;gap:.6rem;min-width:0}
.block-initiative-app.bi-workspace .bi-runner-block{padding:0;gap:0;background:var(--bi-panel);border:1px solid var(--bi-line);border-radius:.55rem;scroll-margin-top:calc(var(--bi-sticky-top) + var(--bi-turn-toolbar-height,6rem))}
.block-initiative-app.bi-workspace .bi-runner-block.bi-active{border-color:var(--bi-accent);box-shadow:0 0 0 1px var(--bi-accent);border-width:1px}
.block-initiative-app.bi-workspace .bi-runner-block-head{background:var(--bi-raised);border-left:4px solid var(--bi-side,var(--bi-line));border-radius:.5rem .5rem 0 0;padding:.45rem .65rem;gap:.45rem;align-items:center}
.block-initiative-app.bi-workspace .bi-runner-block.bi-active .bi-runner-block-head{background:var(--bi-accent-soft)}
.block-initiative-app.bi-workspace .bi-runner-block-head>div:first-child{display:flex;align-items:baseline;gap:.5rem;min-width:0}
.block-initiative-app.bi-workspace .bi-runner-block-number{font-size:.72rem;opacity:1}
.block-initiative-app.bi-workspace .bi-runner-block-head h4{font-size:.87rem;font-weight:650;color:var(--bi-side,inherit);margin:0}
.block-initiative-app.bi-workspace .bi-runner-block-head .bi-badges{margin-left:auto}
.block-initiative-app.bi-workspace .bi-runner-block-head .bi-badge{font-size:.7rem;border-color:var(--bi-line)}
.block-initiative-app.bi-workspace .bi-workspace-block-status{font-size:.72rem;color:var(--bs-secondary-color,currentColor);font-weight:650}
.block-initiative-app.bi-workspace .bi-workspace-block-status[data-workspace-state="active"]{color:var(--bi-accent)}
.block-initiative-app.bi-workspace .bi-runner-members{display:grid;grid-template-columns:1fr;gap:0;align-items:start}
.block-initiative-app.bi-workspace .bi-workspace-column-head,.block-initiative-app.bi-workspace .bi-runner-member{
  --row-columns:1.4rem 2.6rem minmax(0,1fr) 3.1rem 5.5rem minmax(3.7rem,.42fr) 3.2rem 1.7rem;
  display:grid;grid-template-columns:var(--row-columns);gap:.4rem;align-items:center;
  min-width:0;
}
.block-initiative-app.bi-workspace .bi-workspace-column-head{padding:.2rem .65rem;font-size:.68rem;font-weight:650;text-transform:uppercase;letter-spacing:.025em;color:var(--bs-secondary-color,currentColor)}
/* Keep column labels legible when a large roster scrolls under the turn bar.
 * Leave the roster itself in the page flow so health/condition popovers and
 * drag-and-drop are not clipped by a second scrolling container. */
@media(min-width:851px){
 .block-initiative-app.bi-workspace .bi-workspace-column-head{position:sticky;top:calc(var(--bi-sticky-top) + var(--bi-turn-toolbar-height,6rem));z-index:11;background:var(--bi-panel);border-bottom:1px solid var(--bi-line)}
 .block-initiative-app.bi-workspace .bi-runner-block{scroll-margin-top:calc(var(--bi-sticky-top) + var(--bi-turn-toolbar-height,6rem) + 1.7rem)}
}
.block-initiative-app.bi-workspace .bi-runner-member{border:0;border-top:1px solid var(--bi-line);border-radius:0;padding:.55rem .65rem;min-height:3rem;background:var(--bi-panel);position:relative;overflow:visible}
.block-initiative-app.bi-workspace .bi-runner-member:last-child{border-radius:0 0 .5rem .5rem}
.block-initiative-app.bi-workspace .bi-runner-member.bi-inspected{outline:2px solid var(--bi-other);outline-offset:-2px}
.block-initiative-app.bi-workspace .bi-inspect-combatant[aria-pressed="true"]{color:var(--bi-other);font-weight:700}
.block-initiative-app.bi-workspace .bi-runner-member.bi-acted{opacity:1}
.block-initiative-app.bi-workspace .bi-runner-member.bi-out-of-combat{opacity:.68}
.block-initiative-app.bi-workspace .bi-runner-member>.bi-drag-handle{grid-column:1;grid-row:1;padding:.15rem;min-width:0;text-align:center}
.block-initiative-app.bi-workspace .bi-runner-member>.bi-card-initiative{grid-column:2;grid-row:1;text-align:center;min-width:0;margin:0;justify-items:center;justify-self:stretch;font-variant-numeric:tabular-nums}
.block-initiative-app.bi-workspace .bi-runner-member>.bi-card-initiative strong{font-size:1.05rem}
.block-initiative-app.bi-workspace .bi-runner-member-identity{grid-column:3;grid-row:1;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.12rem .45rem;align-items:center;min-width:0;line-height:1.25}
.block-initiative-app.bi-workspace .bi-runner-member-identity>strong{font-size:.9rem;font-weight:700;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-runner-member-identity>.bi-muted{font-size:.72rem;grid-column:1/-1;grid-row:2;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-inspect-combatant{grid-row:1;grid-column:2;justify-self:end;border:0;background:transparent;color:var(--bs-link-color,var(--bi-side));font-size:.72rem;font-weight:650;padding:.2rem;border-radius:.3rem;white-space:nowrap}
.block-initiative-app.bi-workspace .bi-inspect-combatant[aria-pressed="true"]{color:var(--bi-accent)}
.block-initiative-app.bi-workspace .bi-card-secondary-statline,.block-initiative-app.bi-workspace .bi-card-secondary-right{display:contents}
.block-initiative-app.bi-workspace .bi-card-secondary-statline .bi-card-secondary-left,.block-initiative-app.bi-workspace .bi-card-secondary-statline [data-stat]:not([data-stat="ac"]):not([data-stat="chaos"]){display:none}
.block-initiative-app.bi-workspace .bi-card-secondary-statline [data-stat="ac"]{grid-column:4;grid-row:1;min-width:0;text-align:center}
.block-initiative-app.bi-workspace .bi-card-secondary-statline [data-stat="ac"]>strong{font-size:.96rem}
.block-initiative-app.bi-workspace .bi-card-secondary-statline [data-stat="chaos"]{grid-column:5;grid-row:1;display:grid;text-align:center;min-width:0;overflow-wrap:anywhere;font-size:.71rem;line-height:1.2}.block-initiative-app.bi-workspace .bi-card-secondary-statline [data-stat="chaos"]>strong{font-size:.79rem}.block-initiative-app.bi-workspace .bi-card-secondary-statline [data-stat="ac"]>span,.block-initiative-app.bi-workspace .bi-card-secondary-health-label{display:none}
.block-initiative-app.bi-workspace .bi-card-secondary-health{grid-column:5;grid-row:1;min-width:0;display:grid;justify-items:stretch;gap:.25rem}
.block-initiative-app.bi-workspace .bi-card-secondary-health .bi-hp-editor{width:100%;min-width:0}
.block-initiative-app.bi-workspace .bi-card-secondary-health .bi-hp-summary{width:100%;min-width:0;padding:.25rem .2rem;font-size:.76rem;background:transparent;border-color:var(--bi-line);white-space:normal;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-card-secondary-health.bi-has-health-bar::after{content:"";height:.26rem;border-radius:4px;background:linear-gradient(to right,var(--bi-health) var(--bi-hp-fraction),var(--bi-raised) var(--bi-hp-fraction))}
.block-initiative-app.bi-workspace .bi-card-secondary-health.bi-low-health::after{background:linear-gradient(to right,var(--bi-low-health) var(--bi-hp-fraction),var(--bi-raised) var(--bi-hp-fraction))}
.block-initiative-app.bi-workspace .bi-card-condition-summary{grid-column:6;grid-row:1;display:flex;flex-wrap:wrap;gap:.18rem;min-width:0}
.block-initiative-app.bi-workspace .bi-card-condition-chip{font-size:.73rem;overflow-wrap:anywhere;white-space:normal;cursor:pointer}
.block-initiative-app.bi-workspace .bi-quick-condition-add{min-width:1.45rem;font:inherit;font-weight:650;padding:.04rem .28rem;border:1px solid var(--bi-line);border-radius:.3rem;background:var(--bi-panel);color:var(--bs-secondary-color,#56666e);cursor:pointer}
.block-initiative-app.bi-workspace.bi-stats-hidden .bi-quick-condition-add{display:none}
.block-initiative-app.bi-workspace.bi-stats-hidden .bi-card-condition-chip{pointer-events:none;cursor:default}
.block-initiative-app.bi-workspace .bi-card-condition-chip[data-condition-tone="danger"]{color:var(--bi-adversaries)}
.block-initiative-app.bi-workspace .bi-card-condition-chip[data-condition-tone="warning"]{color:var(--bi-accent)}
.block-initiative-app.bi-workspace .bi-card-condition-chip[data-condition-tone="info"]{color:var(--bi-other)}
.block-initiative-app.bi-workspace .bi-card-condition-chip[data-condition-tone="positive"]{color:var(--bi-party)}
.block-initiative-app.bi-workspace .bi-hp-popover{left:auto;right:0;width:min(19rem,calc(100vw - 2.8rem));min-width:0}
.block-initiative-app.bi-workspace .bi-hp-direct{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)}
.block-initiative-app.bi-workspace .bi-hp-adjust{display:grid;grid-template-columns:minmax(0,.7fr) minmax(0,1fr) minmax(0,.8fr);gap:.35rem;align-items:end}
.block-initiative-app.bi-workspace .bi-hp-adjust .bi-field,.block-initiative-app.bi-workspace .bi-hp-adjust input,.block-initiative-app.bi-workspace .bi-hp-direct .bi-field,.block-initiative-app.bi-workspace .bi-hp-direct input{min-width:0;width:100%;max-width:100%;white-space:normal}
.block-initiative-app.bi-workspace .bi-hp-adjust .btn{width:auto;min-width:0;height:auto;padding:.38rem .35rem;font-size:.8rem;font-weight:700}
.block-initiative-app.bi-workspace .bi-hp-adjust .bi-hp-damage{color:var(--bi-adversaries);border-color:var(--bi-adversaries)}
.block-initiative-app.bi-workspace .bi-hp-adjust .bi-hp-heal{color:var(--bi-party);border-color:var(--bi-party)}

.block-initiative-app.bi-workspace .bi-acted-toggle{grid-column:7;grid-row:1;font-size:.68rem;gap:.2rem;justify-self:center;margin:0;min-width:1.9rem;min-height:1.9rem;justify-content:center;cursor:pointer}
.block-initiative-app.bi-workspace .bi-acted-toggle input{width:1.05rem!important;height:1.05rem;accent-color:var(--bi-health);cursor:pointer;margin:0}
.block-initiative-app.bi-workspace .bi-acted-toggle>span{position:absolute;clip:rect(0,0,0,0);overflow:hidden;width:1px;height:1px;white-space:nowrap}
.block-initiative-app.bi-workspace .bi-card-context-wrap{grid-column:8;grid-row:1;justify-self:end;align-self:center}
.block-initiative-app.bi-workspace .bi-card-context-trigger{min-width:1.6rem;padding:.2rem}
.block-initiative-app.bi-workspace .bi-card-condition-summary button:disabled{opacity:1}
.block-initiative-app.bi-workspace .bi-runner-member>[data-card-slot="quick-stats"],.block-initiative-app.bi-workspace .bi-runner-member>[data-card-slot="state"]{display:none!important}
.block-initiative-app.bi-workspace .bi-runner-block-note{font-size:.74rem;padding:.5rem .65rem;border-top:1px solid var(--bi-line)}
.block-initiative-app.bi-workspace .bi-standard-workspace .bi-runner-block{border-radius:0;border-width:0;box-shadow:none}
.block-initiative-app.bi-workspace .bi-standard-workspace .bi-runner-block-head,.block-initiative-app.bi-workspace .bi-standard-workspace .bi-runner-block-note{display:none}
.block-initiative-app.bi-workspace .bi-standard-workspace .bi-runner-blocks{gap:0;border:1px solid var(--bi-line);border-radius:.55rem;background:var(--bi-panel)}
.block-initiative-app.bi-workspace .bi-standard-workspace .bi-runner-block.bi-active .bi-runner-member{background:var(--bi-accent-soft);box-shadow:inset 4px 0 var(--bi-accent);border-top-color:var(--bi-accent);border-bottom:1px solid var(--bi-accent)}
.block-initiative-app.bi-workspace .bi-standard-workspace .bi-runner-member-identity{border-left:2px solid var(--bi-side,var(--bi-line));padding-left:.35rem}
.block-initiative-app.bi-workspace .bi-drop-indicator{background:var(--bi-accent);opacity:1;min-height:4px;margin:0 .25rem;z-index:2}
.block-initiative-app.bi-workspace .bi-combatant-inspector{grid-area:inspector;position:sticky;top:calc(var(--bi-sticky-top) + var(--bi-turn-toolbar-height,6rem));min-width:0;background:var(--bi-panel);border:1px solid var(--bi-line);border-radius:.65rem;padding:.85rem;scroll-margin-top:6rem}
.block-initiative-app.bi-workspace .bi-inspector-toolbar{background:var(--bi-panel);padding-bottom:.4rem}
.block-initiative-app.bi-workspace [data-role="inspector-navigation"]{display:flex;flex-wrap:wrap;gap:.25rem;margin:0 0 .35rem}
.block-initiative-app.bi-workspace [data-role="inspector-navigation"][hidden]{display:none!important}
.block-initiative-app.bi-workspace [data-role="inspector-navigation"] button{font-size:.72rem;padding:.22rem .36rem;white-space:normal;line-height:1.2}
.block-initiative-app.bi-workspace [data-role="inspector-summary"],.block-initiative-app.bi-workspace .bi-reference-section,.block-initiative-app.bi-workspace .bi-reference-pools{scroll-margin-top:5rem}
.block-initiative-app.bi-workspace .bi-inspector-header{display:flex;align-items:center;justify-content:space-between;gap:.3rem;margin:0 0 .75rem;padding:0 0 .55rem;border-bottom:1px solid var(--bi-line)}
.block-initiative-app.bi-workspace .bi-combatant-inspector h3{font-size:1rem;margin:0;font-weight:700;min-width:0;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-encounter-workspace.bi-inspector-expanded{grid-template-areas:"title title advance" "notice notice notice" "nav controls controls" "nav hint hint" "nav blocks blocks" "inspector inspector inspector"}
.block-initiative-app.bi-workspace .bi-inspector-expanded .bi-combatant-inspector{position:static}
.block-initiative-app.bi-workspace .bi-combatant-inspector [data-role="inspector-summary"]{display:grid;gap:.65rem;min-width:0}
.block-initiative-app.bi-workspace .bi-inspector-metrics:not([hidden]){display:grid;gap:.65rem;min-width:0}
.block-initiative-app.bi-workspace .bi-encounter-notebook{min-width:0;font-size:.8rem;border:1px solid var(--bi-line);border-radius:.45rem;padding:.35rem .5rem;background:var(--bi-panel)}
.block-initiative-app.bi-workspace .bi-encounter-notebook>summary{cursor:pointer;overflow-wrap:anywhere;font-weight:600}
.block-initiative-app.bi-workspace .bi-notebook-body{display:grid;gap:.55rem;max-height:11rem;overflow:auto;padding:.5rem 0;overscroll-behavior:contain}
.block-initiative-app.bi-workspace .bi-notebook-body label{display:grid;gap:.2rem;min-width:0}
.block-initiative-app.bi-workspace .bi-notebook-body textarea,.block-initiative-app.bi-workspace .bi-notebook-body input{width:100%;min-width:0}
.block-initiative-app.bi-workspace .bi-notebook-counter,.block-initiative-app.bi-workspace .bi-notebook-counter-form{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(3rem,5rem) auto auto;gap:.3rem;align-items:center}
.block-initiative-app.bi-workspace .bi-notebook-counter>span{overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-notebook-counter-form{grid-template-columns:minmax(0,1fr) minmax(3rem,5rem) auto}
.block-initiative-app.bi-workspace .bi-notebook-counter-form small{grid-column:1/-1}
.block-initiative-app.bi-workspace .bi-inspector-name{font-size:1.12rem;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-inspector-health,.block-initiative-app.bi-workspace .bi-inspector-condition{display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;padding:.55rem 0;border-top:1px solid var(--bi-line);border-bottom:1px solid var(--bi-line);font-size:.8rem}
.block-initiative-app.bi-workspace .bi-inspector-health>strong{font-size:1rem;margin-left:auto}
.block-initiative-app.bi-workspace .bi-inspector-health>button,.block-initiative-app.bi-workspace .bi-inspector-condition>button{margin-left:auto}
.block-initiative-app.bi-workspace .bi-inspector-condition{align-items:flex-start}
.block-initiative-app.bi-workspace .bi-inspector-section-label{font-size:.8rem}
.block-initiative-app.bi-workspace .bi-inspector-ac{display:grid;grid-template-columns:repeat(auto-fit,minmax(3rem,1fr));gap:.35rem}
.block-initiative-app.bi-workspace .bi-inspector-ac>div{display:grid;text-align:center;gap:.2rem;min-height:3.1rem;align-content:center;border:1px solid var(--bi-line);background:var(--bi-raised);border-radius:.4rem;padding:.3rem .15rem}
.block-initiative-app.bi-workspace .bi-inspector-ac>div>strong{font-size:1.05rem}
.block-initiative-app.bi-workspace .bi-inspector-ac>div>small{font-size:.69rem;line-height:1.2}
.block-initiative-app.bi-workspace .bi-inspector-details{display:grid;grid-template-columns:minmax(0,1fr);gap:.55rem;min-width:0;margin-top:.55rem;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-inspector-details [data-card-slot],.block-initiative-app.bi-workspace .bi-inspector-details [data-card-state],.block-initiative-app.bi-workspace .bi-area-list,.block-initiative-app.bi-workspace .bi-area-row{min-width:0;max-width:100%;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-area-list{grid-template-columns:minmax(0,1fr)}
.block-initiative-app.bi-workspace .bi-inspector-details [data-card-state="procedure"]{display:grid;grid-template-columns:minmax(0,1fr);gap:.4rem}
.block-initiative-app.bi-workspace .bi-inspector-details [data-card-state="procedure"]>small{display:block;color:var(--bs-secondary-color,#56666e)}
.block-initiative-app.bi-workspace .bi-area-row>.bi-row>strong{flex:1 1 8rem;min-width:0;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-area-row>.bi-row>.btn{flex:none}
.block-initiative-app.bi-workspace .bi-inspector-details .bi-combat-controls .bi-field{min-width:0;flex:1 1 6rem}
.block-initiative-app.bi-workspace .bi-inspector-details .bi-combat-controls>.btn{flex:0 1 auto}
.block-initiative-app.bi-workspace .bi-inline-check{white-space:normal;align-items:flex-start;min-width:0}
.block-initiative-app.bi-workspace .bi-inline-check input{flex:none;margin-top:.2rem}
.block-initiative-app.bi-workspace .bi-condition-chip-wrap,.block-initiative-app.bi-workspace .bi-condition-chip,.block-initiative-app.bi-workspace .bi-card-condition-chip,.block-initiative-app.bi-workspace .bi-condition-inline{min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-condition-picker,.block-initiative-app.bi-workspace .bi-condition-menu{min-width:0}
.block-initiative-app.bi-workspace .bi-condition-result{overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-runner-block-head>div:first-child{flex-wrap:wrap}
.block-initiative-app.bi-workspace .bi-inspector-ac>div{min-width:0}
.block-initiative-app.bi-workspace .bi-inspector-health strong{overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-inspector-details .bi-quick-abilities{grid-template-columns:repeat(auto-fit,minmax(8rem,1fr));gap:.3rem}
.block-initiative-app.bi-workspace .bi-inspector-details .bi-quick-ability{grid-template-columns:1.7rem 1.5rem minmax(1.5rem,1fr) minmax(1.5rem,1fr);gap:.12rem}
.block-initiative-app.bi-workspace .bi-inspector-details .bi-quick-stats{border-top:0;padding-top:0}
/* Reference content stays with the selected combatant, and explicit numeric
 * rolls use the same button treatment as other encounter controls. */
 .block-initiative-app.bi-workspace .bi-inline-rule-reference{margin:0;min-width:0}
.block-initiative-app.bi-workspace .bi-inline-rule-body{display:grid;gap:.3rem;min-width:0;overflow-wrap:anywhere;padding:.4rem .3rem;border-left:2px solid var(--bi-line)}
.block-initiative-app.bi-workspace .bi-reference-sections,.block-initiative-app.bi-workspace .bi-readonly-statblock{display:grid;gap:.6rem;min-width:0;margin-top:.45rem}
.block-initiative-app.bi-workspace .bi-reference-section{min-width:0;border-top:1px solid var(--bi-line);padding-top:.45rem}
.block-initiative-app.bi-workspace .bi-reference-section h4,.block-initiative-app.bi-workspace .bi-reference-heading{font-size:.85rem;font-weight:700;margin:.25rem 0 .3rem}
.block-initiative-app.bi-workspace .bi-reference-entry{display:grid;gap:.18rem;margin:0 0 .55rem;font-size:.81rem;overflow-wrap:anywhere;min-width:0}
.block-initiative-app.bi-workspace .bi-reference-entry>strong{color:inherit;font-size:.83rem}
.block-initiative-app.bi-workspace .bi-reference-facts,.block-initiative-app.bi-workspace .bi-reference-rolls{display:flex;align-items:center;flex-wrap:wrap;gap:.25rem .6rem;min-width:0}
.block-initiative-app.bi-workspace .bi-reference-facts>span,.block-initiative-app.bi-workspace .bi-reference-rolls>span{min-width:0;font-size:.8rem;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-reference-roll-mode{display:flex;gap:.45rem;align-items:center;font-size:.76rem;flex-wrap:wrap}
.block-initiative-app.bi-workspace .bi-reference-roll-mode>select,.block-initiative-app.bi-workspace .bi-attack-roll-controls select{width:auto;max-width:100%;font-size:.76rem;padding:.2rem .35rem}
.block-initiative-app.bi-workspace .btn.bi-reference-roll{padding:.15rem .3rem;font-size:.75rem;font-variant-numeric:tabular-nums;color:var(--bi-accent);min-width:0}
.block-initiative-app.bi-workspace .bi-quick-ability>.bi-reference-roll{padding:.1rem;min-width:0;white-space:nowrap}
.block-initiative-app.bi-workspace .bi-reference-roll-result{display:block;min-width:0;font-size:.78rem;overflow-wrap:anywhere;color:var(--bi-accent)}
.block-initiative-app.bi-workspace .bi-reference-roll-result:empty{display:none}
/* A docked inspector scrolls independently on a laptop, keeping initiative
 * and turn controls in view even for a creature with a long reference.
 * Its height must remain stable when switching from a long to a short
 * statblock; shrinking the page can move a clicked control under the mouse. */
@media(min-width:851px){
 .block-initiative-app.bi-workspace .bi-encounter-workspace:not(.bi-inspector-expanded) .bi-combatant-inspector{height:max(10rem,calc(100dvh - var(--bi-sticky-top) - var(--bi-turn-toolbar-height,6rem) - .75rem));overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable}
 .block-initiative-app.bi-workspace .bi-encounter-workspace:not(.bi-inspector-expanded) .bi-inspector-toolbar{position:sticky;top:-.85rem;z-index:3;margin:-.85rem -.85rem .35rem;padding:.85rem .85rem .35rem}
}
 .block-initiative-app.bi-workspace .bi-inspector-condition-references{display:grid;gap:.35rem;min-width:0;flex:1 1 8rem}
.block-initiative-app.bi-workspace .bi-condition-reference{margin:0;min-width:0}
.block-initiative-app.bi-workspace .bi-condition-reference>summary{width:fit-content;max-width:100%;border:1px solid var(--bi-line);border-radius:.35rem;padding:.2rem .4rem;overflow-wrap:anywhere;font-weight:600}
.block-initiative-app.bi-workspace .bi-condition-reference-body{display:grid;gap:.3rem;padding:.35rem 0;overflow-wrap:anywhere;font-size:.79rem}
.block-initiative-app.bi-workspace .bi-reference-pools{display:grid;gap:.35rem;font-size:.8rem}
.block-initiative-app.bi-workspace .bi-reference-pool{display:flex;align-items:center;gap:.25rem;flex-wrap:wrap;padding:.35rem;border:1px solid var(--bi-line);border-radius:.35rem;min-width:0}
.block-initiative-app.bi-workspace .bi-reference-pool>strong{flex-basis:100%;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-reference-pool>output{font-variant-numeric:tabular-nums;font-weight:700;min-width:2.8rem;text-align:center}
.block-initiative-app.bi-workspace .bi-reference-pool>small{flex-basis:100%}
.block-initiative-app.bi-workspace .bi-native-saves{display:grid;gap:.25rem;font-size:.82rem}
.block-initiative-app.bi-workspace .bi-reference-attacks{display:grid;gap:.45rem;padding-left:1.1rem;margin:.35rem 0}
.block-initiative-app.bi-workspace .bi-inspector-details .bi-quick-defenses{overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-inspector-details .bi-combat-grid,.block-initiative-app.bi-workspace .bi-inspector-details .bi-combat-controls{grid-template-columns:repeat(auto-fit,minmax(5rem,1fr))}
.block-initiative-app.bi-workspace .bi-inspector-details ul{padding-left:1.2rem}
.block-initiative-app.bi-workspace .bi-inspector-details .bi-health-row[hidden]{display:none!important}
.block-initiative-app.bi-workspace.bi-stats-hidden .bi-combatant-inspector,.block-initiative-app.bi-workspace.bi-stats-hidden .bi-inspect-combatant{display:none!important}
.block-initiative-app.bi-workspace.bi-stats-hidden .bi-encounter-workspace{grid-template-columns:minmax(9rem,15%) minmax(0,1fr);grid-template-areas:"title advance" "notice notice" "nav controls" "nav hint" "nav blocks"}
.block-initiative-app.bi-workspace [data-role="combatant-procedure"]{display:grid;gap:.4rem;min-width:0;grid-column:1/-1;margin:.1rem 0 .3rem;padding:.6rem;background:var(--bi-raised);border:1px solid var(--bi-line);border-radius:.45rem}
.block-initiative-app.bi-workspace [data-role="combatant-procedure"]>label{max-width:16rem}
.block-initiative-app.bi-workspace [data-role="combatant-procedure"][data-selected-type="standard"]{display:flex;align-items:center;flex-wrap:wrap;gap:.4rem .7rem;padding:.4rem .55rem}
.block-initiative-app.bi-workspace [data-role="combatant-procedure"][data-selected-type="standard"]>label{display:flex;gap:.5rem;align-items:center;max-width:none}
.block-initiative-app.bi-workspace [data-role="combatant-procedure"][data-selected-type="standard"]>label select{width:auto;min-width:8rem}
.block-initiative-app.bi-workspace .bi-procedure-hint{color:var(--bs-secondary-color,#56666e)}
.block-initiative-app.bi-workspace .bi-procedure-status:empty{display:none}
.block-initiative-app.bi-workspace [data-role="combatant-procedure"]>.bi-procedure-status:not(:empty){flex-basis:100%}
.block-initiative-app.bi-workspace [data-role="combatant-procedure"]>.bi-combat-grid{grid-template-columns:repeat(auto-fit,minmax(min(12rem,100%),1fr))}
.block-initiative-app.bi-workspace [data-role="combatant-procedure"]>button{justify-self:start}
.block-initiative-app.bi-workspace .bi-roster-entry>details>summary,.block-initiative-app.bi-workspace .bi-inspector-details details>summary,.block-initiative-app.bi-workspace .bi-setup-ac-profiles>summary{display:block;list-style:none;width:max-content;max-width:100%;overflow-wrap:anywhere;background:var(--bi-panel);border:1px solid var(--bi-line);border-radius:.35rem;padding:.3rem .5rem;font-weight:600;font-size:.76rem;color:inherit}
.block-initiative-app.bi-workspace .bi-roster-entry>details>summary::after,.block-initiative-app.bi-workspace .bi-inspector-details details>summary::after,.block-initiative-app.bi-workspace .bi-setup-ac-profiles>summary::after{content:" +";margin-left:.35rem;color:var(--bi-accent)}
.block-initiative-app.bi-workspace details[open]>summary::after{content:" −"}
.block-initiative-app.bi-workspace summary:focus-visible{outline:2px solid var(--bi-accent);outline-offset:2px}
/* Keep the reference source and its lazy-loaded disclosure together, outside
 * the primary roster grid so they cannot shift the name or numeric inputs. */
.block-initiative-app.bi-workspace .bi-roster-reference{grid-column:1/-1;display:grid;grid-template-columns:fit-content(9rem) minmax(0,1fr);align-items:start;gap:.4rem .65rem;min-width:0}
.block-initiative-app.bi-workspace .bi-roster-reference:not(:has(>:not([hidden]))){display:none}
.block-initiative-app.bi-workspace .bi-roster-reference>[data-role="selected-statblock-source"]{grid-column:1;grid-row:1;min-width:0;padding-top:.35rem;overflow-wrap:anywhere}
.block-initiative-app.bi-workspace .bi-roster-reference>.bi-scaled-statblock{grid-column:2;grid-row:1;width:100%;min-width:0;max-width:100%}
.block-initiative-app.bi-workspace .bi-roster-reference details{margin:0;min-width:0}
.block-initiative-app.bi-workspace .bi-roster-reference [data-open-saved-reference],.block-initiative-app.bi-workspace .bi-roster-reference summary{display:flex;align-items:center;list-style:none;width:max-content;max-width:100%;overflow-wrap:anywhere;background:var(--bi-panel);border:1px solid var(--bi-line);border-radius:.35rem;padding:.3rem .5rem;font:inherit;font-weight:600;font-size:.76rem;line-height:1.45;color:inherit;cursor:pointer}
.block-initiative-app.bi-workspace .bi-roster-reference [data-open-saved-reference]::after,.block-initiative-app.bi-workspace .bi-roster-reference summary::after{content:" +";margin-left:.35rem;color:var(--bi-accent)}
.block-initiative-app.bi-workspace .bi-roster-reference details[open]>summary::after{content:" −"}
.block-initiative-app.bi-workspace .bi-roster-reference [data-open-saved-reference]:hover,.block-initiative-app.bi-workspace .bi-roster-reference summary:hover{background:var(--bi-raised)}
.block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry>.bi-template-actions{grid-row:auto}
.block-initiative-app.bi-workspace .bi-inspector-details button:not(.btn),.block-initiative-app.bi-workspace .bi-template-actions button:not(.btn){font:inherit;font-size:.78rem;border:1px solid var(--bi-line);border-radius:.35rem;background:var(--bi-panel);color:inherit;padding:.3rem .5rem}
.block-initiative-app.bi-workspace [data-role="combatant-procedure"] [hidden],.block-initiative-app.bi-workspace [data-action="add-kaiju"][hidden],.block-initiative-app.bi-workspace [data-side-action="add-kaiju-block"][hidden],.block-initiative-app.bi-workspace [data-field="block-type"][hidden],.block-initiative-app.bi-workspace [data-role="legacy-block-type"][hidden]{display:none!important}
.block-initiative-app.bi-workspace .bi-inspector-details [data-card-state="procedure"] input{min-width:0}
.block-initiative-app.bi-workspace .bi-inspector-details [data-card-state="kaiju"] input,.block-initiative-app.bi-workspace .bi-inspector-details [data-card-state="legendary"] input{min-width:0}
@media(max-width:1250px){
  .block-initiative-app.bi-workspace .bi-encounter-workspace.bi-inspector-expanded{grid-template-areas:"title advance" "notice notice" "nav nav" "controls controls" "hint hint" "blocks blocks" "inspector inspector"}
  .block-initiative-app.bi-workspace.bi-stats-hidden .bi-encounter-workspace{grid-template-columns:minmax(0,1fr) minmax(12rem,28%);grid-template-areas:"title advance" "notice notice" "nav nav" "controls controls" "hint hint" "blocks blocks"}
  .block-initiative-app.bi-workspace [data-role='setup']{grid-template-columns:minmax(0,1fr)}
  .block-initiative-app.bi-workspace .bi-setup-order-panel{grid-column:1;grid-row:auto;position:static}
  .block-initiative-app.bi-workspace .bi-encounter-workspace{grid-template-columns:minmax(0,1fr) minmax(16rem,28%);grid-template-areas:"title advance" "notice notice" "nav nav" "controls inspector" "hint inspector" "blocks inspector"}
  .block-initiative-app.bi-workspace .bi-encounter-workspace>.bi-sequence{position:static;max-height:none;display:flex;overflow-x:auto;flex-wrap:nowrap;align-items:stretch}
  .block-initiative-app.bi-workspace .bi-workspace-nav-heading{align-self:center;white-space:nowrap}
  .block-initiative-app.bi-workspace .bi-block-jump{flex:1 0 9rem}
}
@media(max-width:920px){
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-player-entry,.block-initiative-app.bi-workspace.bi-dense-tracker .bi-enemy-entry{grid-template-columns: minmax(4rem,4.5rem) minmax(0,1fr) auto;align-items:end;gap:.5rem .4rem}
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-role="name-field"]{grid-column:1/3;grid-row:1;min-width:0}
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry>.bi-entry-main>button[data-action="remove"]{grid-column:3;grid-row:1;justify-self:end;width:auto!important}
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-initiative-modifier{grid-column:1;grid-row:2;width:100%;justify-self:start;min-width:0}
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-role="initiative-wrap"]{grid-column:2/-1;grid-row:2;display:grid!important;grid-template-columns:3.8rem minmax(0,1fr);justify-self:stretch}
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-role="initiative-wrap"]>label{grid-column:1/-1;grid-row:1}
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-role="initiative-wrap"]>input{grid-column:1;grid-row:2}
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-roll-line{grid-column:2;grid-row:2;max-width:100%}
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-setup-ac-group{grid-column:1/3;grid-row:3;max-width:14rem;align-self:end}
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry>[data-combat-setup='standard']{grid-column:3;grid-row:3;align-self:end;min-width:0;width:100%;max-width:8rem}
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-header{display:none}
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-role='initiative-wrap']>label,
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-initiative-modifier label,
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-role="name-field"]>label{position:static!important;width:auto!important;height:auto!important;margin:0!important;overflow:visible!important;clip:auto!important;white-space:normal!important}
  .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry>.bi-template-actions{grid-column:1/-1;grid-row:auto}
}
@media(max-width:420px){
 .block-initiative-app.bi-workspace.bi-dense-tracker .bi-player-entry,.block-initiative-app.bi-workspace.bi-dense-tracker .bi-enemy-entry{grid-template-columns:minmax(3.6rem,4rem) minmax(0,1fr) auto}
 .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry [data-role="initiative-wrap"]{grid-template-columns:minmax(2.75rem,3.25rem) minmax(0,1fr)}
 .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-roll-line select{padding-inline:.16rem;font-size:.72rem}
 .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-roll-line .btn{padding-inline:.22rem}
 .block-initiative-app.bi-workspace .bi-side-head>div:first-child{flex-basis:8rem}
}
@media(max-width:360px){
 .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry .bi-setup-ac-group{grid-column:1/-1;max-width:12rem}
 .block-initiative-app.bi-workspace.bi-dense-tracker .bi-roster-entry>[data-combat-setup="standard"]{grid-column:1/-1;grid-row:4;justify-self:end;max-width:8rem}
}
@media(max-width:850px){
  .block-initiative-app.bi-workspace .bi-encounter-workspace.bi-inspector-expanded{grid-template-areas:"title" "advance" "notice" "nav" "controls" "hint" "blocks" "inspector"}
  .block-initiative-app.bi-workspace [data-action="expand-inspector"]{display:none}
  .block-initiative-app.bi-workspace.bi-stats-hidden .bi-encounter-workspace{grid-template-columns:minmax(0,1fr);grid-template-areas:"title" "advance" "notice" "nav" "controls" "hint" "blocks"}
  .block-initiative-app.bi-workspace .bi-encounter-workspace{grid-template-columns:minmax(0,1fr);grid-template-areas:"title" "advance" "notice" "nav" "controls" "hint" "blocks" "inspector"}
  /* Two independently sticky rows overlap when the title wraps on mobile.
   * Keep turn buttons sticky and let the variable-height title scroll normally. */
  .block-initiative-app.bi-workspace .bi-encounter-workspace>.bi-actions.bi-primary{position:sticky;top:var(--bi-sticky-top)}
  .block-initiative-app.bi-workspace .bi-combatant-inspector{position:static;scroll-margin-top:4rem}
  .block-initiative-app.bi-workspace .bi-workspace-title{position:static}
}
@media(max-width:600px){
  .block-initiative-app.bi-workspace .bi-mode-choices{grid-template-columns:1fr}
  .block-initiative-app.bi-workspace [data-role='setup']{padding:.2rem}
  .block-initiative-app.bi-workspace .bi-workspace-column-head,.block-initiative-app.bi-workspace .bi-runner-member{--row-columns:1.1rem 1.75rem minmax(0,1fr) 3.8rem 2.5rem 1.45rem;gap:.26rem;padding-inline:.4rem}
  .block-initiative-app.bi-workspace .bi-workspace-column-head [data-column="3"],.block-initiative-app.bi-workspace .bi-workspace-column-head [data-column="5"],.block-initiative-app.bi-workspace .bi-runner-member [data-stat="ac"]{display:none}
  .block-initiative-app.bi-workspace .bi-card-secondary-health{grid-column:4}
  .block-initiative-app.bi-workspace .bi-runner-member-identity{grid-template-columns:minmax(0,1fr)}
  .block-initiative-app.bi-workspace .bi-inspect-combatant{grid-row:auto;grid-column:1;justify-self:start}
  .block-initiative-app.bi-workspace .bi-runner-member-identity>.bi-muted{grid-row:auto}
  .block-initiative-app.bi-workspace .bi-acted-toggle{grid-column:5}
  .block-initiative-app.bi-workspace .bi-card-context-wrap{grid-column:6}
  .block-initiative-app.bi-workspace .bi-card-condition-summary{grid-column:3/-1;grid-row:2}
  .block-initiative-app.bi-workspace .bi-encounter-workspace>.bi-sequence{flex-wrap:wrap;overflow:visible}
  .block-initiative-app.bi-workspace .bi-workspace-nav-heading{flex-basis:100%}
  .block-initiative-app.bi-workspace .bi-block-jump{flex:1 1 8rem;min-width:0}
  /* Anchor HP to the complete row on tiny screens, not its narrow HP cell. */
  .block-initiative-app.bi-workspace .bi-card-secondary-health .bi-hp-editor{position:static}
  .block-initiative-app.bi-workspace .bi-card-secondary-health .bi-hp-popover{right:.4rem;top:calc(100% + .3rem);width:min(19rem,calc(100vw - 2.8rem))}
  .block-initiative-app.bi-workspace .bi-runner-block-head>.bi-badges{display:none}
}
`;
    documentRef.head.append(style);
}
