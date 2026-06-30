:root {
  --canvas: #f4efe6;
  --canvas-deep: #e3d5c3;
  --paper: #fffaf3;
  --paper-strong: #ffffff;
  --ink: #29231d;
  --muted: #71675c;
  --line: #d9cdbf;
  --line-strong: #c9b9a7;
  --green: #1f6f5f;
  --green-dark: #155448;
  --green-soft: #e4f0eb;
  --blue: #2f6d8f;
  --shadow: 0 24px 70px rgba(63, 47, 30, 0.12);
  --radius: 24px;
}

* { box-sizing: border-box; }

html { min-height: 100%; background: var(--canvas); }

body {
  min-height: 100vh;
  margin: 0;
  color: var(--ink);
  font-family: Georgia, "Times New Roman", serif;
  background:
    radial-gradient(circle at top left, rgba(255, 255, 255, 0.75), transparent 30%),
    linear-gradient(135deg, var(--canvas), var(--canvas-deep));
}

button, input, textarea, select { font: inherit; }
button, a { -webkit-tap-highlight-color: transparent; }

.site-header {
  position: fixed;
  z-index: 20;
  top: 22px;
  right: 28px;
  width: auto;
  margin: 0;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}

.site-header .study-mark { display: none; }

.study-mark {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  color: inherit;
  text-decoration: none;
}

.study-mark strong, .study-mark small { display: block; }
.study-mark strong { font-family: Georgia, "Times New Roman", serif; font-size: 18px; }
.study-mark small { margin-top: 2px; color: var(--muted); font-size: 12px; }

.mark-icon {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  background: var(--green);
  font-family: Georgia, "Times New Roman", serif;
  font-size: 22px;
  font-weight: 700;
}

.app-shell { width: 100%; min-height: 100vh; display: grid; place-items: center; margin: 0; padding: 48px 24px; }

.preview-banner {
  position: fixed;
  z-index: 30;
  top: 14px;
  left: 50%;
  width: min(760px, calc(100% - 32px));
  padding: 11px 16px;
  border: 1px solid #d1a94e;
  border-radius: 12px;
  color: #5d4513;
  background: #fff3c8;
  text-align: center;
  font-family: Arial, sans-serif;
  font-size: 13px;
  transform: translateX(-50%);
  box-shadow: 0 8px 28px rgba(93, 69, 19, 0.12);
}

.progress-rail { display: none; }
.progress-fill { width: 8%; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--green), #78ad92); transition: width 300ms ease; }

.card {
  width: min(1150px, 100%);
  margin: 0 auto;
  padding: 48px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--paper);
  box-shadow: var(--shadow);
}

.wide-card, .chat-screen { width: min(1150px, 100%); }
.screen { display: none; }
.screen.is-active { display: block; animation: reveal 260ms ease-out; }
@keyframes reveal { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

.eyebrow { margin: 0 0 12px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.14em; font-size: 12px; font-weight: 400; }
h1, h2 { font-family: Georgia, "Times New Roman", serif; }
h1 { max-width: 900px; margin: 0 0 24px; font-size: 42px; line-height: 1.1; letter-spacing: 0; }
h2 { margin: 0; font-size: 28px; }

.section-intro { max-width: 850px; margin: 0; color: var(--muted); font-size: 18px; line-height: 1.7; }
.content-block { display: grid; gap: 14px; margin-top: 26px; }
.card > h1 + .content-block { margin-top: 0; }
.content-block p { margin: 0; }
.lead { font-size: 18px; line-height: 1.75; }

.stack-form, .form-grid, .posttest-form { display: grid; gap: 20px; margin-top: 34px; }
.check-card { display: flex; align-items: flex-start; gap: 14px; padding: 17px 18px; border: 1px solid var(--line); border-radius: 16px; background: rgba(255, 255, 255, 0.58); line-height: 1.48; cursor: pointer; }
.check-card:has(input:checked) { border-color: var(--green); background: var(--green-soft); }
input[type="checkbox"], input[type="radio"] { width: 19px; height: 19px; margin: 2px 0 0; flex: 0 0 auto; accent-color: var(--green); }

.field, .survey-block { margin: 0; padding: 22px; border: 1px solid var(--line); border-radius: 18px; background: rgba(255, 255, 255, 0.55); }
fieldset.field, fieldset.survey-block { min-width: 0; }
.field legend, .survey-block legend, .legend-like, .field-label { padding: 0 5px; font-weight: 750; line-height: 1.45; }
.field-label, .legend-like { display: block; padding: 0; }
.choice-row { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 8px; }
.choice { min-width: 150px; display: flex; align-items: center; gap: 10px; padding: 13px 16px; border: 1px solid var(--line); border-radius: 14px; cursor: pointer; }
.choice:has(input:checked) { border-color: var(--green); background: var(--green-soft); }
.range-field input { width: 100%; margin-top: 20px; accent-color: var(--green); }
.range-ends { display: flex; justify-content: space-between; color: var(--muted); font-size: 13px; }
.hint { display: block; color: var(--muted); font-size: 13px; line-height: 1.5; }

input[type="number"], select {
  width: min(100%, 420px);
  margin-top: 12px;
  padding: 13px 14px;
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  color: var(--ink);
  background: var(--paper-strong);
}

.actions { margin-top: 8px; }
.primary-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 52px;
  padding: 14px 24px;
  border: 0;
  border-radius: 999px;
  color: #fff;
  background: var(--green);
  box-shadow: 0 8px 24px rgba(31, 111, 95, 0.18);
  text-decoration: none;
  font-size: 18px;
  font-weight: 400;
  cursor: pointer;
  transition: transform 160ms ease, background 160ms ease, opacity 160ms ease;
}
.primary-button:hover { transform: translateY(-1px); background: var(--green-dark); }
.primary-button:disabled { opacity: 0.58; cursor: wait; transform: none; }
.compact-button { min-height: 44px; padding: 10px 20px; }
.inline-button { margin-top: 26px; }
.text-button { padding: 8px 0; border: 0; color: var(--muted); background: transparent; text-decoration: underline; text-underline-offset: 4px; cursor: pointer; }
.text-button:hover { color: var(--ink); }
.status-message { min-height: 22px; margin: 16px 0 0; color: #8b3f2a; font-size: 14px; line-height: 1.5; }

.split-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 28px; }
.counter-pill { flex: 0 0 auto; padding: 10px 15px; border: 1px solid #b8d0c6; border-radius: 999px; color: var(--green-dark); background: var(--green-soft); font-weight: 750; }
.chat-panel { margin-top: 26px; padding: 18px; border: 1px solid var(--line); border-radius: 20px; background: rgba(255, 255, 255, 0.62); }
.chat-messages { height: min(50vh, 470px); min-height: 330px; display: flex; flex-direction: column; gap: 11px; padding: 8px; overflow-y: auto; scroll-behavior: smooth; }
.message { max-width: min(74%, 700px); padding: 13px 15px; border-radius: 18px; font-size: 15px; line-height: 1.55; white-space: pre-wrap; }
.message.assistant { align-self: flex-start; border: 1px solid var(--line); border-bottom-left-radius: 6px; background: #fff; }
.message.user { align-self: flex-end; border-bottom-right-radius: 6px; color: #fff; background: var(--blue); }
.message-meta { display: block; margin-top: 6px; font-size: 10px; opacity: 0.62; }
.chat-composer { margin-top: 12px; padding-top: 14px; border-top: 1px solid var(--line); }
.chat-composer textarea { width: 100%; min-height: 88px; resize: vertical; padding: 14px 15px; border: 1px solid var(--line-strong); border-radius: 15px; color: var(--ink); background: #fff; line-height: 1.5; }
.chat-composer textarea:focus, input:focus, select:focus { outline: 3px solid rgba(31, 111, 95, 0.17); border-color: var(--green); }
.composer-footer { display: flex; align-items: center; justify-content: space-between; gap: 18px; margin-top: 10px; }
.typing { width: fit-content; display: flex; gap: 5px; margin: 4px 8px 10px; padding: 12px 15px; border: 1px solid var(--line); border-radius: 16px; background: #fff; }
.typing span { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); animation: bounce 900ms infinite alternate; }
.typing span:nth-child(2) { animation-delay: 180ms; }.typing span:nth-child(3) { animation-delay: 360ms; }
@keyframes bounce { to { opacity: 0.25; transform: translateY(-3px); } }

.decision-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 30px; }
.decision-card { display: flex; align-items: center; gap: 16px; min-height: 112px; padding: 22px; border: 1px solid var(--line); border-radius: 18px; color: var(--ink); background: rgba(255, 255, 255, 0.65); text-align: left; text-decoration: none; cursor: pointer; }
.decision-card:hover { border-color: #91ab9f; background: #fff; transform: translateY(-1px); }
.decision-card.accent { border-color: #a9c8ba; background: var(--green-soft); }
.decision-card strong, .decision-card small { display: block; }.decision-card strong { font-size: 17px; }.decision-card small { margin-top: 5px; color: var(--muted); line-height: 1.4; }
.decision-icon { width: 42px; height: 42px; flex: 0 0 auto; display: grid; place-items: center; border-radius: 50%; color: #fff; background: var(--green); font-size: 20px; }

.posttest-form { gap: 18px; }
.scale-labels { display: flex; justify-content: space-between; gap: 20px; margin: 14px 0 9px; color: var(--muted); font-size: 12px; }
.likert { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; }
.likert label, .mini-likert label { position: relative; }
.likert input, .mini-likert input { position: absolute; opacity: 0; pointer-events: none; }
.likert span, .mini-likert span { min-height: 46px; display: grid; place-items: center; border: 1px solid var(--line); border-radius: 11px; background: #fff; font-weight: 750; cursor: pointer; }
.likert input:checked + span, .mini-likert input:checked + span { border-color: var(--green); color: var(--green-dark); background: var(--green-soft); box-shadow: inset 0 0 0 1px var(--green); }
.likert input:focus-visible + span, .mini-likert input:focus-visible + span { outline: 3px solid rgba(31, 111, 95, 0.2); }
.aias-section h2 { font-size: 25px; }
.aias-item { padding: 19px 0; border-top: 1px solid var(--line); }
.aias-item:first-of-type { margin-top: 16px; }
.aias-item fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
.aias-item legend { padding: 0; font-weight: 650; line-height: 1.5; }
.mini-likert { display: grid; grid-template-columns: repeat(10, 1fr); gap: 6px; margin-top: 12px; }
.mini-likert span { min-height: 40px; font-size: 13px; }
.completion-note { margin: 30px 0 0; color: var(--muted); }
.hidden { display: none !important; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.bot-field { position: absolute !important; left: -10000px !important; width: 1px !important; height: 1px !important; overflow: hidden !important; }

@media (max-width: 720px) {
  .site-header { top: 12px; right: 16px; }
  .app-shell { width: 100%; padding: 54px 12px 24px; }
  .card { padding: 26px 20px; border-radius: 19px; }
  h1 { font-size: 34px; }
  .split-heading { align-items: flex-start; flex-direction: column; gap: 16px; }
  .choice-row, .decision-grid { grid-template-columns: 1fr; display: grid; }
  .choice { min-width: 0; }
  .message { max-width: 88%; }
  .chat-panel { padding: 10px; }
  .chat-messages { min-height: 360px; height: 52vh; }
  .composer-footer { align-items: stretch; flex-direction: column; }
  .composer-footer .hint { display: none; }
  .likert { gap: 5px; }
  .mini-likert { grid-template-columns: repeat(5, 1fr); }
  .scale-labels { font-size: 11px; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { scroll-behavior: auto !important; animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
