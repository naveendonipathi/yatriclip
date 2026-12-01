(() => {
  if (window.__yatriclipWidgetApi) {
    window.__yatriclipWidgetApi.show();
    return;
  }

  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;top:0;left:0;pointer-events:none;';
  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; }
    .box {
      position: fixed;
      pointer-events: auto;
      width: 248px;
      font: 13px/1.4 "Segoe UI", system-ui, sans-serif;
      background: #ffffff;
      color: #12302f;
      border: 1px solid #c6d5d2;
      border-top: 3px solid #f2b632;
      border-radius: 10px;
      box-shadow: 0 8px 24px rgba(10, 32, 31, 0.22);
      overflow: hidden;
      user-select: none;
    }
    .box.mini { width: auto; min-width: 120px; }
    @media (prefers-color-scheme: dark) {
      .box { background: #172827; color: #e6f0ee; border-color: #2f4b49; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5); }
      .bar { background: #0f1c1c; border-bottom-color: #2a4140; }
      button { background: #1e3332; color: #e6f0ee; border-color: #2f4b49; }
      button.primary { background: #5fc2bd; color: #082220; border-color: #5fc2bd; }
      .muted { color: #93aeab; }
    }
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 8px;
      background: #0f5c5a;
      color: #ffffff;
      cursor: grab;
      touch-action: none;
    }
    .bar:active { cursor: grabbing; }
    .bar-title { font-weight: 600; font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bar-btns { display: flex; gap: 4px; flex: none; }
    .bar button {
      border: 0;
      background: rgba(255, 255, 255, 0.16);
      color: #ffffff;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 12px;
      cursor: pointer;
    }
    .bar button:hover { background: rgba(255, 255, 255, 0.28); }
    .body { padding: 8px 10px; display: grid; gap: 7px; }
    .muted { color: #5d7473; font-size: 12px; }
    .lbl { font-weight: 600; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .btns { display: flex; gap: 5px; }
    button {
      font: inherit;
      font-size: 12.5px;
      cursor: pointer;
      border-radius: 6px;
      border: 1px solid #c6d5d2;
      background: #ffffff;
      color: #12302f;
      padding: 5px 8px;
      flex: 1;
    }
    button.primary { background: #0f5c5a; color: #ffffff; border-color: #0f5c5a; flex: 2; white-space: nowrap; }
    button:disabled { opacity: 0.45; cursor: not-allowed; }
    .status { font-size: 11.5px; color: #0f5c5a; font-weight: 600; min-height: 15px; overflow-wrap: anywhere; }
    @media (prefers-color-scheme: dark) { .status { color: #5fc2bd; } }
  `;

  const box = document.createElement('div');
  box.className = 'box';
  shadow.append(style, box);

  let statePayload = { locked: false, active: false, readyCount: 0 };
  let minimized = false;
  let hidden = false;
  let statusMsg = '';
  let statusTimer;
  let pos = null;

  function setStatus(msg) {
    statusMsg = msg;
    const st = box.querySelector('.status');
    if (st) st.textContent = msg;
    clearTimeout(statusTimer);
    if (msg) {
      statusTimer = setTimeout(() => {
        statusMsg = '';
        const sEl = box.querySelector('.status');
        if (sEl) sEl.textContent = '';
      }, 2200);
    }
  }

  function applyPos() {
    if (hidden) { host.style.display = 'none'; return; }
    host.style.display = '';
    const w = box.offsetWidth || (minimized ? 130 : 248);
    const h = box.offsetHeight || (minimized ? 34 : 112);
    const maxX = Math.max(8, window.innerWidth - w - 8);
    const maxY = Math.max(8, window.innerHeight - h - 8);
    if (!pos) pos = { x: maxX - 8, y: maxY - 8 };
    pos.x = Math.min(Math.max(8, pos.x), maxX);
    pos.y = Math.min(Math.max(8, pos.y), maxY);
    box.style.left = pos.x + 'px';
    box.style.top = pos.y + 'px';
  }

  async function copyText(val) {
    try {
      await navigator.clipboard.writeText(val);
      return true;
    } catch {
      return false;
    }
  }

  function makeBtn(label, cls, onClick) {
    const b = document.createElement('button');
    if (cls) b.className = cls;
    b.textContent = label;
    b.addEventListener('click', e => { e.stopPropagation(); onClick(); });
    return b;
  }

  function render() {
    box.className = 'box' + (minimized ? ' mini' : '');
    box.replaceChildren();

    const bar = document.createElement('div');
    bar.className = 'bar';
    const title = document.createElement('span');
    title.className = 'bar-title';
    title.textContent = statePayload.active
      ? 'YatriClip · ' + (statePayload.index + 1) + '/' + statePayload.total
      : 'YatriClip';

    const barBtns = document.createElement('div');
    barBtns.className = 'bar-btns';
    barBtns.append(
      makeBtn(minimized ? '+' : '–', '', () => { minimized = !minimized; render(); }),
      makeBtn('✕', '', () => { hidden = true; applyPos(); })
    );
    bar.append(title, barBtns);

    bar.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = pos ? pos.x : 0;
      const origY = pos ? pos.y : 0;
      const onMove = ev => {
        pos = { x: origX + (ev.clientX - startX), y: origY + (ev.clientY - startY) };
        applyPos();
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (pos) chrome.runtime.sendMessage({ type: 'widget:savePos', pos }).catch(() => {});
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    box.append(bar);
    if (minimized) { applyPos(); return; }

    const body = document.createElement('div');
    body.className = 'body';

    if (statePayload.locked) {
      const msg = document.createElement('div');
      msg.className = 'muted';
      msg.textContent = 'Locked — unlock in the YatriClip side panel.';
      body.append(msg);
    } else if (statePayload.active) {
      const lbl = document.createElement('div');
      lbl.className = 'lbl';
      lbl.textContent = statePayload.label;

      const btns = document.createElement('div');
      btns.className = 'btns';
      const copyBtn = makeBtn('Copy and next', 'primary', async () => {
        const val = statePayload.value;
        const copiedLabel = statePayload.label || 'value';
        if (typeof val !== 'string') return;
        const ok = await copyText(val);
        if (!ok) { setStatus('Copy failed — use the side panel'); return; }
        const res = await chrome.runtime.sendMessage({ type: 'widget:step', action: 'next' });
        if (res) {
          statePayload = res;
          render();
          setStatus(res.done ? 'Copied ' + copiedLabel + ' — all done!' : 'Copied ' + copiedLabel);
        }
      });
      const skipBtn = makeBtn('Skip', '', async () => {
        const res = await chrome.runtime.sendMessage({ type: 'widget:step', action: 'skip' });
        if (res) {
          statePayload = res;
          render();
          if (res.done) setStatus('All fields done!');
        }
      });
      const stopBtn = makeBtn('Stop', '', async () => {
        const res = await chrome.runtime.sendMessage({ type: 'widget:step', action: 'stop' });
        if (res) { statePayload = res; render(); }
      });
      btns.append(copyBtn, skipBtn, stopBtn);

      const st = document.createElement('div');
      st.className = 'status';
      st.textContent = statusMsg;
      body.append(lbl, btns, st);
    } else {
      const info = document.createElement('div');
      info.className = 'muted';
      const count = statePayload.readyCount || 0;
      info.textContent = (statePayload.profileName || 'Default') + ' · ' + count + ' field' + (count === 1 ? '' : 's') + ' ready';

      const startBtn = makeBtn('Step through selected', 'primary', async () => {
        const res = await chrome.runtime.sendMessage({ type: 'widget:step', action: 'start' });
        if (res) {
          statePayload = res;
          render();
          if (res.empty) setStatus('Select or fill fields first');
        }
      });
      if (!count) startBtn.disabled = true;

      const st = document.createElement('div');
      st.className = 'status';
      st.textContent = statusMsg;
      body.append(info, startBtn, st);
    }

    box.append(body);
    applyPos();
  }

  async function refresh() {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'widget:getState' });
      if (res) {
        if (!pos && res.pos) pos = res.pos;
        statePayload = res;
        render();
      }
    } catch { /* extension context invalidated */ }
  }

  window.addEventListener('resize', applyPos);
  chrome.runtime.onMessage.addListener(msg => {
    if (!msg) return;
    if (msg.type === 'yatriclip:widgetRefresh') refresh();
    else if (msg.type === 'yatriclip:widgetRemove') {
      window.removeEventListener('resize', applyPos);
      host.remove();
      delete window.__yatriclipWidgetApi;
    }
  });

  window.__yatriclipWidgetApi = {
    show() {
      hidden = false;
      minimized = false;
      refresh();
    }
  };

  (document.documentElement || document.body).append(host);
  refresh();
})();
