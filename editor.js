/* 稿梭编辑台：模型保存内容，DOM 仅负责展示和输入，不解析外部 HTML。 */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const core = globalThis.GaosuoCore;
  const W = 1280, H = 720, MiB = 1024 * 1024;
  const kinds = { title: "标题", text: "正文", image: "图片" };
  const geometry = ["x", "y", "w", "h"];
  const canvas = $("canvas"), preview = $("preview");
  let deck, saved, page = 0, selected = null, fileName, origin = "示例稿件";
  let draft = null, gesture = null, previewPage = 0, messageTimer, fileTicket = 0, generation = 0;
  let past = [], future = [];
  const slide = () => deck.slides[page];
  const card = () => slide().cards.find(c => c.id === selected);
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const pageTitle = (s) => s.cards.find(c => c.kind === "title" && c.text.trim())?.text.trim().split(/[\r\n]/)[0] || "无标题页面";
  const label = (c) => (c.kind === "image" ? c.alt : c.text).trim() || "无" + kinds[c.kind] + "内容";
  const brief = (s) => s.length > 80 ? s.slice(0, 79) + "…" : s;
  const el = (tag, cls) => { const node = document.createElement(tag); if (cls) node.className = cls; return node; };
  const btn = (cls) => { const node = el("button", cls); node.type = "button"; return node; };
  function icon(name) {
    const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), use = document.createElementNS(ns, "use");
    use.setAttribute("href", "#i-" + name); svg.setAttribute("aria-hidden", "true"); svg.append(use); return svg;
  }
  function message(text, error = false) {
    const box = $("message"); clearTimeout(messageTimer); box.textContent = text; box.classList.toggle("error", error); box.hidden = false;
    messageTimer = setTimeout(() => { box.hidden = true; }, error ? 14000 : 6000);
  }
  function xywh(node, c) { geometry.forEach(k => node.style.setProperty("--" + k, c[k])); }
  function place(node, c) {
    node.style.left = c.x / W * 100 + "%"; node.style.top = c.y / H * 100 + "%";
    node.style.width = c.w / W * 100 + "%"; node.style.height = c.h / H * 100 + "%";
  }
  const paintCache = new WeakMap();
  function paint(surface, s, interactive = false) {
    // Reuse painted nodes, including the focused card, when just one card changes.
    const cache = paintCache.get(surface) || new Map(), next = new Map();
    surface.dataset.slide = s.id;
    s.cards.forEach((c, idx) => {
      let entry = cache.get(c.id), node = entry?.node;
      if (!node || node.dataset.kind !== c.kind) {
        node = el("article"); node.dataset.card = c.id; node.dataset.kind = c.kind;
        node.append(el(c.kind === "image" ? "img" : c.kind === "title" ? "h2" : "p"));
        if (interactive) { node.dataset.cardId = c.id; node.tabIndex = 0; node.setAttribute("role", "button"); }
        entry = null;
      }
      if (entry?.model !== c) {
        const content = node.firstElementChild; xywh(node, c);
        if (c.kind === "image") {
          if (entry?.model.src !== c.src) { content.draggable = false; content.decoding = "async"; content.src = c.src; }
          content.alt = c.alt; content.style.objectPosition = c.fx + "% " + c.fy + "%";
        } else { content.textContent = c.text; }
        if (interactive) node.setAttribute("aria-label", kinds[c.kind] + "：" + brief(label(c)));
      }
      if (interactive) node.setAttribute("aria-pressed", String(selected === c.id));
      if (surface.children[idx] !== node) surface.insertBefore(node, surface.children[idx] || null);
      next.set(c.id, {model:c, node});
    });
    for (const [id, old] of cache) if (next.get(id)?.node !== old.node) old.node.remove();
    paintCache.set(surface, next);
  }
  function stageCard(id = selected) { return paintCache.get(canvas)?.get(id)?.node; }
  function buildThumb(s) {
    const button = btn("page-item"); button.dataset.slideId = s.id;
    const frame = el("div", "mini-page"), caption = el("div", "mini-caption"); frame.setAttribute("aria-hidden", "true");
    caption.append(el("span", "mini-no"), el("span", "mini-title")); button.append(frame, caption); return button;
  }
  function renderPages() {
    const root = $("slides");
    if (root.children.length !== deck.slides.length || deck.slides.some((s, i) => root.children[i]?.dataset.slideId !== s.id)) root.replaceChildren(...deck.slides.map(buildThumb));
    deck.slides.forEach((s, i) => {
      const node = root.children[i], title = brief(pageTitle(s));
      if (node._model !== s) {
        node._model = s; paint(node.firstElementChild, s); node.querySelector(".mini-no").textContent = String(i + 1).padStart(2, "0");
        node.querySelector(".mini-title").textContent = title; node.setAttribute("aria-label", "第 " + (i+1) + " 页：" + title); node.title = title;
      }
      if (i === page) node.setAttribute("aria-current", "page"); else node.removeAttribute("aria-current");
    });
    $("page-count").textContent = deck.slides.length; $("page-heading").textContent = brief(pageTitle(slide()));
    $("page-position").textContent = (page+1) + " / " + deck.slides.length; $("page-index").textContent = "第 " + (page+1) + " 页";
    $("previous").disabled = page === 0; $("next").disabled = page === deck.slides.length-1;
  }
  function renderLayers() {
    const root = $("layers"), nodes = new Map(Array.from(root.children, n => [n.dataset.layerId,n]));
    const cards = slide().cards;
    if (!cards.length) { const none = el("p", "field-note"); none.textContent = "此页没有卡片。"; root.replaceChildren(none); }
    else {
      [...cards].reverse().forEach((c, idx) => {
        const node = nodes.get(c.id) || btn("layer-item"); nodes.delete(c.id);
        if (!node.dataset.layerId || node.dataset.kind !== c.kind) { node.dataset.layerId = c.id; node.dataset.kind = c.kind; node.replaceChildren(icon(c.kind), el("span")); }
        node.lastElementChild.textContent = brief(label(c)); node.title = kinds[c.kind] + "（" + c.id + "）"; node.setAttribute("aria-pressed", String(c.id === selected));
        if (root.children[idx] !== node) root.insertBefore(node, root.children[idx] || null);
      });
      for (const node of nodes.values()) node.remove();
    }
    const i = cards.findIndex(c => c.id === selected); $("layer-up").disabled = i < 0 || i === cards.length-1; $("layer-down").disabled = i <= 0;
  }
  function bounds(c, key) {
    return {x:[0,W-c.w], y:[0,H-c.h], w:[1,W-c.x], h:[1,H-c.y], fx:[0,100], fy:[0,100]}[key];
  }
  function renderInspector() {
    const c = card(); $("properties").hidden = !c; $("empty-inspector").hidden = !!c; $("kind-badge").textContent = c ? kinds[c.kind] : "未选择";
    if (c) {
      const isImage = c.kind === "image"; $("text-properties").hidden = isImage; $("image-properties").hidden = !isImage;
      for (const k of geometry) { const [lo,hi] = bounds(c,k); $("field-"+k).min = lo; $("field-"+k).max = hi; }
      for (const k of geometry.concat(isImage ? ["fx","fy","alt"] : ["text"])) {
        const f = $("field-"+k); if (f !== draft?.node && f.value !== String(c[k])) f.value = c[k];
      }
      if (isImage) { $("value-fx").textContent = c.fx + "%"; $("value-fy").textContent = c.fy + "%"; }
    }
    renderLayers(); observeTextFit();
  }
  function renderSelection() {
    const c = card(); let box = canvas.querySelector(".selection-box");
    if (!c || draft?.direct) { box?.remove(); return; }
    if (!box) { box = el("div", "selection-box"); const handle = btn(""); handle.id = "resize-handle"; handle.tabIndex = -1; handle.title = "拖动调整大小，也可使用宽度和高度输入框"; handle.setAttribute("aria-label", "拖动调整卡片大小"); box.append(handle); canvas.append(box); }
    place(box, c);
  }
  function dirty() { return !!deck && (deck !== saved || (draft && draft.node.value !== draft.initial) || !!gesture?.moved); }
  function status() {
    const changed = !!dirty(); $("dirty-state").textContent = changed ? "未保存" : origin; $("dirty-state").classList.toggle("dirty", changed);
    $("undo").disabled = !past.length && !draft; $("redo").disabled = !future.length || !!draft;
    $("canvas-tip").textContent = draft?.direct ? "Ctrl + Enter 确认，Esc 取消" : selected ? "方向键微移，Shift + 方向键移动 10 像素" : "点击卡片选择，双击编辑文字";
  }
  function render() {
    $("file-name").textContent = fileName; $("file-name").title = fileName; document.title = deck.title + " · 稿梭";
    renderPages(); paint(canvas, slide(), true); renderSelection(); renderInspector(); status();
  }
  // Immutable revisions share unchanged cards (notably embedded image strings).
  // Keep at most 50 undo actions and bound distinct replaced image data retained by history.
  function snapshot(cost = 0) { return {deck,page,selected,cost}; }
  function candidate(cards) { const slides = deck.slides.slice(); slides[page] = {...slide(), cards}; return {...deck, slides}; }
  function apply(next, imageCost = 0) {
    core.validateDeck(next); past.push(snapshot(imageCost)); let total = past.reduce((n,s) => n+s.cost, 0);
    while (past.length > 50 || (past.length > 1 && total > 32*MiB)) total -= past.shift().cost;
    deck = next; future = [];
  }
  function updatedCard(patch) {
    const c = card(); if (!c || Object.keys(patch).every(k => c[k] === patch[k])) return null;
    return candidate(slide().cards.map(item => item === c ? {...c, ...patch} : item));
  }
  function editCard(patch) { const next = updatedCard(patch); if (!next) return; apply(next, patch.src ? card().src.length + patch.src.length : 0); }
  function history(redo) {
    if (!settle()) return; const from = redo ? future : past, to = redo ? past : future; if (!from.length) return;
    const target = from.pop(); to.push(snapshot(target.cost)); ({deck,page,selected} = target); render();
  }
  function select(id, focus = false) {
    if (!settle()) return false; selected = id; paint(canvas, slide(), true); renderSelection(); renderInspector(); status();
    if (focus && selected) stageCard()?.focus({preventScroll:true}); return true;
  }
  function go(index) {
    if (!settle() || index < 0 || index >= deck.slides.length || index === page) return;
    page = index; selected = null; render(); $("slides").children[page].scrollIntoView({block:"nearest",inline:"nearest"});
  }
  function reorder(delta) {
    if (!settle()) return; const cards = [...slide().cards], i = cards.findIndex(c => c.id === selected), j = i + delta;
    if (i<0 || j<0 || j>=cards.length) return; [cards[i],cards[j]] = [cards[j],cards[i]]; apply(candidate(cards)); render();
  }

  function closeDraft(d) {
    draft = null; if (d.direct) d.node.remove();
  }
  function cancelDraft() {
    if (!draft) return; const d = draft; closeDraft(d); if (d.key === "fx" || d.key === "fy") stageCard().firstElementChild.style.objectPosition = card().fx + "% " + card().fy + "%"; render(); if (d.direct) stageCard()?.focus({preventScroll:true});
  }
  function commitDraft() {
    if (!draft) return true; const d = draft, c = card();
    if (!c || c.id !== d.cardId) return false;
    try {
      const key = d.key; let value = d.node.value;
      // Only commit changed input; untouched multiline text retains original CR values.
      if (value !== d.initial) {
        if (geometry.includes(key) || key === "fx" || key === "fy") {
          const [lo,hi] = bounds(c,key); if (!/^[0-9]+$/.test(value) || Number(value)<lo || Number(value)>hi) throw Error("请输入 " + lo + " 到 " + hi + " 之间的整数；按 Esc 可取消。");
          value = Number(value);
        }
        editCard({[key]:value});
      }
      closeDraft(d); render(); return true;
    } catch (err) {
      message("未应用修改：" + err.message, true); queueMicrotask(() => { if (draft === d) d.node.focus({preventScroll:true}); }); return false;
    }
  }
  function settle() { if (gesture) finishGesture(false); return commitDraft(); }
  function startDirect() {
    if (!settle()) return; const c = card(); if (!c || c.kind === "image") return;
    const node = el("textarea"); node.id = "direct-text"; node.setAttribute("aria-label", "就地编辑" + kinds[c.kind]); node.maxLength = 32768; node.spellcheck = false; node.value = c.text;
    place(node,c); const s = getComputedStyle(stageCard().firstElementChild);
    for (const k of ["fontFamily","fontSize","fontWeight","letterSpacing","lineHeight","color"]) node.style[k] = s[k];
    draft = {key:"text",cardId:c.id,node,direct:true,initial:node.value}; canvas.append(node); renderSelection(); node.focus({preventScroll:true}); node.select(); status();
    node.addEventListener("input", status); node.addEventListener("blur", () => { if (draft?.node === node) commitDraft(); });
  }
  function fieldInput(node) {
    const c = card(); if (!c) return; const key = node.id.slice(6);
    if (draft && draft.node !== node && !commitDraft()) return;
    if (!draft) {
      // HTML textarea and single-line input normalize CR/LF. Keep the original if visually unchanged.
      const initial = key === "text" ? c.text.replace(/\r\n?/g, "\n") : key === "alt" ? c.alt.replace(/[\r\n]/g, "") : String(c[key]);
      draft = {key,cardId:c.id,node,direct:false,initial};
    }
    if (key === "fx" || key === "fy") {
      $("value-"+key).textContent = node.value + "%";
      stageCard().firstElementChild.style.objectPosition = $("field-fx").value + "% " + $("field-fy").value + "%";
    }
    status();
  }
  function dragStart(e) {
    if (!e.isPrimary || e.button !== 0 || e.target.closest("#direct-text")) return;
    const resize = !!e.target.closest("#resize-handle"), target = resize ? stageCard() : e.target.closest("[data-card-id]");
    if (!target) { select(null); return; }
    if (!select(target.dataset.cardId, true)) return;
    const c = card(), rect = canvas.getBoundingClientRect();
    gesture = {pointer:e.pointerId, resize, startX:e.clientX, startY:e.clientY, scaleX:W/rect.width, scaleY:H/rect.height, c, target, moved:false, patch:null};
    // Capture only when motion begins: let an ordinary double-click target the original card.
    if (resize) e.preventDefault();
  }
  function dragMove(e) {
    const g = gesture; if (!g || e.pointerId !== g.pointer) return;
    const dx = e.clientX-g.startX, dy = e.clientY-g.startY; if (!g.moved && Math.hypot(dx,dy)<3) return;
    if (!g.moved) { g.moved = true; try { canvas.setPointerCapture(g.pointer); } catch { /* Global pointer events still end the gesture. */ } }
    const c = g.c; g.patch = g.resize ? {w:clamp(Math.round(c.w+dx*g.scaleX),1,W-c.x), h:clamp(Math.round(c.h+dy*g.scaleY),1,H-c.y)} : {x:clamp(Math.round(c.x+dx*g.scaleX),0,W-c.w),y:clamp(Math.round(c.y+dy*g.scaleY),0,H-c.h)};
    const shown = {...c,...g.patch}; xywh(g.target,shown); place(canvas.querySelector(".selection-box"),shown);
    for (const k of Object.keys(g.patch)) $("field-"+k).value = shown[k]; status();
  }
  function finishGesture(commit) {
    if (!gesture) return; const g = gesture; gesture = null;
    if (canvas.hasPointerCapture(g.pointer)) canvas.releasePointerCapture(g.pointer);
    if (!g.moved) return; xywh(g.target,g.c);
    if (commit && g.patch) editCard(g.patch); render();
  }
  function previewAt(i) {
    previewPage = clamp(i,0,deck.slides.length-1); paint($("preview-canvas"),deck.slides[previewPage]);
    $("preview-prev").disabled = previewPage === 0; $("preview-next").disabled = previewPage === deck.slides.length-1;
    $("preview-position").textContent = (previewPage+1) + " / " + deck.slides.length;
  }
  function openPreview() { if (!settle()) return; preview.showModal(); previewAt(page); $("close-preview").focus(); }
  function safeName(raw) {
    const name = raw.replace(/\.html?$/i, "").replace(/[<>:"/\\|?*\u0000-\u001f]/g,"_").trim().replace(/[. ]+$/, "");
    return (name.slice(0,120) || "稿件") + ".html";
  }
  function saveAs() {
    if (!settle()) return;
    try {
      const html = core.serializeDeck(deck), url = URL.createObjectURL(new Blob([html], {type:"text/html;charset=utf-8"}));
      const a = el("a"); a.href = url; a.download = safeName(fileName); document.body.append(a);
      try { a.click(); } finally { a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
      saved = deck; origin = "已发起下载"; status(); message("已发起 HTML 下载。请在浏览器下载记录中确认文件已保存。");
    } catch (err) { message("未能另存稿件：" + err.message, true); }
  }
  async function loadFile(file) {
    const ticket = ++fileTicket;
    try {
      // At most 3 UTF-8 bytes per UTF-16 unit. Core separately enforces its character budget.
      if (!file.size || file.size > 96*MiB+3) throw Error("文件为空或过大；请使用符合 V1 约定的 HTML。");
      let text; try { text = new TextDecoder("utf-8", {fatal:true}).decode(await file.arrayBuffer()); } catch { throw Error("请使用 UTF-8 编码的本地 HTML 文件。"); }
      if (ticket !== fileTicket) return; const incoming = core.parseDeck(text);
      if (dirty() && !window.confirm("当前稿件有未保存的修改。放弃这些修改并打开新稿件？")) { message("已取消打开，当前稿件保持不变。"); return; }
      if (gesture) finishGesture(false); if (draft) closeDraft(draft); preview.open && preview.close();
      ++generation; deck = saved = incoming; past = []; future = []; page = 0; selected = null; fileName = file.name; origin = "本地文件";
      render(); $("inspector-scroll").scrollTop = 0; $("slides").scrollTop = 0; $("slides").scrollLeft = 0; message("已打开 “" + fileName + "”，共 " + deck.slides.length + " 页。");
    } catch (err) { if (ticket === fileTicket) message("未打开稿件，当前内容未变。" + err.message, true); }
  }
  async function replaceFile(file) {
    if (!settle()) return; const c = card(); if (c?.kind !== "image") { message("请先选择图片卡片。",true); return; }
    const gen = generation, id = c.id, token = ++fileTicket;
    try {
      if (!file.size || file.size > 4*MiB) throw Error("请选择不超过 4 MiB 的 PNG、JPEG 或 WebP 单帧图片。");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const mime = bytes[0]===137 && bytes[1]===80 ? "image/png" : bytes[0]===255 && bytes[1]===216 ? "image/jpeg" : bytes[0]===82 && bytes[1]===73 ? "image/webp" : null;
      if (!mime) throw Error("仅支持 PNG、JPEG 或 WebP；不会读取外链或 SVG。");
      let binary = ""; for (let i=0; i<bytes.length; i+=0x8000) binary += String.fromCharCode(...bytes.subarray(i, i+0x8000));
      const src = "data:" + mime + ";base64," + btoa(binary);
      if (token !== fileTicket || gen !== generation || id !== selected) return;
      const next = updatedCard({src}); if (!next) { message("图片与原图相同。"); return; }
      core.validateDeck(next); const image = new Image(); image.src = src;
      try { await image.decode(); } catch { throw Error("浏览器无法解码此图片，请另选有效文件。"); }
      if (token !== fileTicket || gen !== generation || id !== selected) return;
      // Merge into the latest live card, preserving intervening edits and image description.
      if (!settle()) return; editCard({src}); render(); message("已替换图片；图框、焦点和说明保持不变。");
    } catch (err) { if (token === fileTicket) message("未替换图片：" + err.message, true); }
  }
  function keys(e) {
    if (e.isComposing || e.keyCode === 229) return;
    const k = e.key, mod = e.ctrlKey || e.metaKey, editing = e.target.matches?.("input,textarea,[contenteditable=true]");
    if (preview.open) {
      if (["ArrowRight","ArrowDown","PageDown","ArrowLeft","ArrowUp","PageUp","Home","End"].includes(k)) {
        e.preventDefault(); previewAt(k === "Home" ? 0 : k === "End" ? deck.slides.length-1 : previewPage+(["ArrowRight","ArrowDown","PageDown"].includes(k) ? 1 : -1));
      } return;
    }
    if (mod && !e.altKey && k.toLowerCase() === "s") { e.preventDefault(); saveAs(); return; }
    if (mod && !e.altKey && k.toLowerCase() === "o") { e.preventDefault(); if (settle()) $("open-file").click(); return; }
    if (k === "Escape" && (draft || gesture)) { e.preventDefault(); if (draft) cancelDraft(); else finishGesture(false); return; }
    if (editing) {
      if (k === "Enter" && (mod || e.target.type === "number")) { e.preventDefault(); const direct = draft?.direct; if (commitDraft() && direct) stageCard()?.focus({preventScroll:true}); }
      return; // Browser-native text undo, selection, IME and cursor navigation.
    }
    if (mod && !e.altKey && ["z","y"].includes(k.toLowerCase())) { e.preventDefault(); history(k.toLowerCase()==="y" || e.shiftKey); return; }
    if (!mod && !e.altKey && (k === "PageDown" || k === "PageUp")) { e.preventDefault(); go(page + (k === "PageDown" ? 1 : -1)); return; }
    const target = e.target.closest?.("#canvas [data-card-id]"); if (!target || mod || e.altKey) return;
    if (k === " " || k === "Enter" || k === "F2") {
      e.preventDefault(); select(target.dataset.cardId,true); if (k !== " ") { if (card().kind !== "image") startDirect(); else $("replace-file").click(); } return;
    }
    if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(k)) {
      e.preventDefault(); if (!select(target.dataset.cardId)) return; const c=card(), step=e.shiftKey?10:1;
      editCard({x:clamp(c.x+(k==="ArrowLeft"?-step:k==="ArrowRight"?step:0),0,W-c.w),y:clamp(c.y+(k==="ArrowUp"?-step:k==="ArrowDown"?step:0),0,H-c.h)}); render();
    }
  }

  function observeTextFit() {
    const c = card(), n = stageCard(); const warn = $("overflow-warning");
    warn.hidden = !c || c.kind === "image" || !n || n.scrollHeight <= n.clientHeight + 1;
  }
  function init() {
    if (!core || !globalThis.GAOSUO_DEMO) throw Error("请完整解压离线包，并将所有程序文件放在同一目录。");
    deck = typeof structuredClone === "function" ? structuredClone(globalThis.GAOSUO_DEMO) : JSON.parse(JSON.stringify(globalThis.GAOSUO_DEMO));
    core.validateDeck(deck); saved = deck; fileName = safeName(deck.title);
    const style = el("style"); style.textContent = "@layer slideFormat {" + core.DECK_CSS + "}"; document.head.append(style);
    const warning = el("p", "field-note overflow-warning"); warning.id = "overflow-warning"; warning.hidden = true; warning.textContent = "文字超出图框，请拉高图框或精简文字。"; $("text-properties").append(warning);
    $("open").onclick = () => { if (settle()) $("open-file").click(); };
    $("open-file").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) loadFile(f); };
    $("replace-file").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) replaceFile(f); };
    $("replace-image").onclick = () => { if (settle()) $("replace-file").click(); };
    $("save-as").onclick = saveAs; $("undo").onclick = () => history(false); $("redo").onclick = () => history(true);
    $("previous").onclick = () => go(page-1); $("next").onclick = () => go(page+1);
    $("slides").onclick = (e) => { const n = e.target.closest("[data-slide-id]"); if (n) go(deck.slides.findIndex(s => s.id === n.dataset.slideId)); };
    $("layers").onclick = (e) => { const n = e.target.closest("[data-layer-id]"); if (n) select(n.dataset.layerId); };
    $("layer-up").onclick = () => reorder(1); $("layer-down").onclick = () => reorder(-1);
    $("edit-text").onclick = startDirect; $("show-preview").onclick = openPreview; $("close-preview").onclick = () => preview.close();
    $("preview-prev").onclick = () => previewAt(previewPage-1); $("preview-next").onclick = () => previewAt(previewPage+1);
    $("properties").addEventListener("input", e => { if (e.target.matches("input,textarea")) fieldInput(e.target); });
    $("properties").addEventListener("change", e => { if (e.target.matches("input,textarea")) { if (!draft) fieldInput(e.target); commitDraft(); } });
    $("properties").addEventListener("focusout", e => { if (draft?.node === e.target) commitDraft(); });
    canvas.addEventListener("pointerdown", dragStart); window.addEventListener("pointermove", dragMove);
    window.addEventListener("pointerup", e => { if (gesture?.pointer === e.pointerId) finishGesture(true); });
    window.addEventListener("pointercancel", e => { if (gesture?.pointer === e.pointerId) finishGesture(false); });
    canvas.addEventListener("lostpointercapture", e => { if (gesture?.pointer === e.pointerId) finishGesture(false); });
    window.addEventListener("blur", () => finishGesture(false));
    canvas.addEventListener("dblclick", e => { const n = e.target.closest("[data-card-id]"); if (n && n.dataset.kind !== "image" && select(n.dataset.cardId)) startDirect(); });
    document.addEventListener("keydown", keys); window.addEventListener("beforeunload", e => { if (dirty()) { e.preventDefault(); e.returnValue = ""; } });
    new ResizeObserver(() => {
      $("zoom").textContent = "适应窗口　" + Math.round(canvas.clientWidth/W*100) + "%"; observeTextFit();
      if (draft?.direct) { const css = getComputedStyle(stageCard().firstElementChild); for (const k of ["fontSize","lineHeight","letterSpacing"]) draft.node.style[k] = css[k]; }
    }).observe(canvas);
    render();
  }
  try { init(); } catch (err) {
    $("file-name").textContent = "无法启动"; $("dirty-state").textContent = "加载失败";
    document.querySelectorAll("button").forEach(b => b.disabled = true); message("无法启动编辑器：" + err.message,true);
  }
})();
