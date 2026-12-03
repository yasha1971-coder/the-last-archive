// touch.js - phones and tablets: left thumb walks (virtual stick -> W/A/S/D), right thumb looks (drag -> the same
// mouse deltas the pointer lock gives), on-screen buttons press the same keys as the keyboard (E, M, F fire, Q shield).
// Shown only on a coarse pointer (touch screen) while the game is running; the keyboard and mouse path is unchanged.
export const isTouch = () => matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0 && !matchMedia("(pointer: fine)").matches;

export class TouchControls {
  constructor(game, onPause) {
    this.game = game; const root = this.root = document.createElement("div"); root.id = "touch";
    root.innerHTML = `<div class="t-look"></div><div class="t-stick"><i></i></div>
      <button class="t-btn" data-k="KeyE" style="right:18px;bottom:150px">E</button><button class="t-btn" data-k="KeyF" style="right:92px;bottom:96px">FIRE</button>
      <button class="t-btn" data-k="KeyQ" style="right:18px;bottom:64px">SHIELD</button><button class="t-btn small" data-k="KeyM" style="right:18px;top:64px">M</button>
      <button class="t-btn small" data-pause="1" style="left:18px;top:64px">II</button>`;
    document.body.appendChild(root);
    const key = (code, down) => game.key({ code, preventDefault() {} }, down);
    const grab = (el, id) => { try { el.setPointerCapture(id); } catch (e) { /* capture is a nicety; some browsers refuse it */ } };
    // buttons: hold = key down (fire repeats while held, shield holds), release = key up
    for (const b of root.querySelectorAll(".t-btn")) {
      if (b.dataset.pause) { b.onpointerdown = (e) => { e.preventDefault(); onPause(); }; continue; }
      const k = b.dataset.k; b.onpointerdown = (e) => { e.preventDefault(); b.classList.add("on"); key(k, true); grab(b, e.pointerId); };
      b.onpointerup = b.onpointercancel = () => { b.classList.remove("on"); key(k, false); };
    }
    // stick: direction past 35 % of the radius presses the matching key(s)
    const stick = root.querySelector(".t-stick"), knob = stick.firstElementChild; let sid = null, c0 = null;
    const setDir = (x, y) => { const R = 52, d = Math.hypot(x, y), s = d > R ? R / d : 1; knob.style.transform = `translate(${x * s}px,${y * s}px)`;
      const t = 0.35 * R; key("KeyW", y < -t); key("KeyS", y > t); key("KeyA", x < -t); key("KeyD", x > t); };
    stick.onpointerdown = (e) => { e.preventDefault(); const r = stick.getBoundingClientRect(); c0 = [r.left + r.width / 2, r.top + r.height / 2]; sid = e.pointerId; setDir(e.clientX - c0[0], e.clientY - c0[1]); grab(stick, sid); };
    stick.onpointermove = (e) => { if (e.pointerId === sid && c0) setDir(e.clientX - c0[0], e.clientY - c0[1]); };
    stick.onpointerup = stick.onpointercancel = (e) => { if (e.pointerId !== sid) return; sid = null; setDir(0, 0); };
    // look: drag anywhere on the right part of the screen
    const look = root.querySelector(".t-look"); let lid = null, lp = null;
    look.onpointerdown = (e) => { lp = [e.clientX, e.clientY]; lid = e.pointerId; grab(look, lid); };
    look.onpointermove = (e) => { if (e.pointerId !== lid || !lp) return; game.mouse.dx += (e.clientX - lp[0]) * 1.6; game.mouse.dy += (e.clientY - lp[1]) * 1.6; lp = [e.clientX, e.clientY]; };
    look.onpointerup = look.onpointercancel = (e) => { if (e.pointerId === lid) lid = null; };
    const tick = () => { root.style.display = !game.paused && game.place && !game.noGL ? "block" : "none"; requestAnimationFrame(tick); }; tick();
  }
}

export const TOUCH_CSS = `
#touch{position:fixed;inset:0;z-index:30;display:none;pointer-events:none;touch-action:none;-webkit-user-select:none;user-select:none}
#touch .t-look{position:absolute;right:0;top:0;width:58%;height:100%;pointer-events:auto}
#touch .t-stick{position:absolute;left:28px;bottom:40px;width:132px;height:132px;border-radius:50%;border:2px solid rgba(159,232,255,.45);background:rgba(10,30,50,.25);pointer-events:auto}
#touch .t-stick i{position:absolute;left:41px;top:41px;width:50px;height:50px;border-radius:50%;background:rgba(159,232,255,.55);box-shadow:0 0 14px rgba(159,232,255,.6)}
#touch .t-btn{position:absolute;width:64px;height:64px;border-radius:50%;border:2px solid rgba(159,232,255,.55);background:rgba(10,30,50,.45);color:#e6f6ff;font:600 13px system-ui,sans-serif;letter-spacing:1px;pointer-events:auto}
#touch .t-btn.small{width:46px;height:46px;font-size:12px}
#touch .t-btn.on{background:rgba(63,216,255,.55)}
@media (max-width:900px){
 .panel{min-width:0!important;max-width:100%!important;width:calc(100vw - 20px);box-sizing:border-box;padding:16px!important}
 .panel h1{font-size:28px!important} .panel h2{font-size:20px!important;letter-spacing:3px!important}
 table.bench{display:block;overflow-x:auto;font-size:12px} .bench th,.bench td{padding:6px!important}
 select,input[type=range],input:not([type]){min-width:0!important;max-width:100%}
 #c-view{height:300px!important} #g-map{height:96px!important}
 .btn{font-size:14px!important;padding:10px 14px!important}
}
/* touch play: compact HUD that leaves room for the thumbs (the restore card moves to the top and shrinks) */
@media (pointer:coarse){
 #where{left:76px!important;top:14px!important;font-size:12px!important;max-width:42vw}
 #meters{right:76px!important;top:12px!important;width:min(190px,34vw)!important;font-size:9px!important}
 #meters .meter{margin-bottom:5px} #vitals{left:auto!important;right:96px!important;bottom:6px!important;width:120px!important;font-size:8px!important;opacity:.8}
 #card{top:118px!important;bottom:auto!important;right:8px!important;left:auto!important;width:min(250px,60vw)!important;font-size:10px!important;padding:8px 10px!important}
 #subtitle{bottom:auto!important;top:38%!important;font-size:14px!important;left:6%!important;right:6%!important}
 #hint{top:56%!important;font-size:13px!important}
 #duelcap{font-size:10px!important;top:52px!important}
}
@media (pointer:coarse) and (orientation:landscape){
 #card{top:auto!important;bottom:6px!important;left:calc(50% - 125px)!important;right:auto!important;width:250px!important}
 #vitals{right:auto!important;left:76px!important;top:62px!important;bottom:auto!important}
}
@media (pointer:coarse) and (orientation:portrait){
 #meters{display:none!important} #where{max-width:calc(100vw - 160px)!important}
 #subtitle{top:56%!important} #hint{top:50%!important}
 #touch .t-stick{bottom:28px} #touch [data-k=KeyE]{bottom:170px!important} #touch [data-k=KeyF]{bottom:100px!important} #touch [data-k=KeyQ]{bottom:30px!important}
}`;
