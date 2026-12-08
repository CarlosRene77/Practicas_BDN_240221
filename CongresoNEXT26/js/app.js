/* Congreso NEXT 2026 — Línea de tiempo interactiva
   - Texto (perfil, notas, reflexiones, prompt): localStorage
   - Evidencias y fotos de ponentes (archivos): IndexedDB */
(() => {
  "use strict";
  const DAYS = window.NEXT_DAYS, STATUS = window.NEXT_STATUS, ACTS = window.NEXT_ACTIVITIES, QS = window.NEXT_NOTE_QUESTIONS;
  const KEY = "next2026.timeline.v1";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ALLOWED = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  const MAX_BYTES = 15 * 1024 * 1024;

  /* ---------- Estado de texto ---------- */
  let state = load();
  /* Si el navegador guardó los datos del gafete anterior, se descartan para usar los del archivo. */
  const OLD_PROFILE = { name: "Adrian Rios Gomez", id: "240165" };
  for (const k in OLD_PROFILE) if (state.profile && state.profile[k] === OLD_PROFILE[k]) delete state.profile[k];
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.version === 1) return s; } catch (e) { /* ignorar */ }
    return { version: 1, profile: {}, notes: {}, global: {} };
  }
  let saveTimer;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(state)); toast("Guardado automáticamente"); }
      catch (e) { toast("No se pudo guardar: " + e.message, true); }
    }, 400);
  }

  const DRAFTS = window.NEXT_NOTE_DRAFTS || {};
  const FILE_EV = window.NEXT_FILE_EVIDENCE || {};
  const noteVal = (id, k) => (state.notes[id] || {})[k] ?? (DRAFTS[id] || {})[k] ?? "";

  /* ---------- IndexedDB ---------- */
  const DB_NAME = "next2026-evidencias";
  let dbp;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        const ev = d.createObjectStore("evidencias", { keyPath: "id" });
        ev.createIndex("activityId", "activityId");
        d.createObjectStore("fotos", { keyPath: "activityId" });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode), s = t.objectStore(store);
      const out = fn(s);
      t.oncomplete = () => res(out && "result" in out ? out.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error("Transacción abortada"));
    });
  }
  const evAll = () => tx("evidencias", "readonly", s => s.getAll());
  const evPut = (rec) => tx("evidencias", "readwrite", s => s.put(rec));
  const evDel = (id) => tx("evidencias", "readwrite", s => s.delete(id));
  const fotoAll = () => tx("fotos", "readonly", s => s.getAll());
  const fotoPut = (rec) => tx("fotos", "readwrite", s => s.put(rec));
  const fotoDel = (id) => tx("fotos", "readwrite", s => s.delete(id));

  let evidence = {};   // activityId -> [records]
  let photos = {};     // activityId -> record
  let urls = [];       // object URLs a liberar
  async function refreshStore() {
    const [evs, fts] = await Promise.all([evAll(), fotoAll()]);
    evidence = {}; photos = {};
    evs.sort((a, b) => a.createdAt - b.createdAt).forEach(e => (evidence[e.activityId] ||= []).push(e));
    fts.forEach(f => photos[f.activityId] = f);
  }
  function objURL(blob) { const u = URL.createObjectURL(blob); urls.push(u); return u; }

  /* ---------- Filtros ---------- */
  const filter = { day: "all", status: "all", q: "" };
  const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  function paintFilters() {
    const dayBtns = [{ id: "all", short: "Todos los días" }, ...DAYS]
      .map(d => `<button class="chip${filter.day === d.id ? " on" : ""}" data-day="${d.id}" aria-pressed="${filter.day === d.id}">${esc(d.short)}</button>`).join("");
    $("#dayFilters").innerHTML = dayBtns;
    const stBtns = [["all", "Todos los estados"], ...Object.entries(STATUS).map(([k, v]) => [k, v.label])]
      .map(([k, l]) => `<button class="chip st-${k}${filter.status === k ? " on" : ""}" data-status="${k}" aria-pressed="${filter.status === k}">${esc(l)}</button>`).join("");
    $("#statusFilters").innerHTML = stBtns;
  }
  function visible(a) {
    if (filter.day !== "all" && a.day !== filter.day) return false;
    if (filter.status !== "all" && a.status !== filter.status) return false;
    if (filter.q) {
      const hay = norm([a.title, a.speaker, a.place, a.kind, a.time, STATUS[a.status].label].join(" "));
      if (!norm(filter.q).split(/\s+/).every(w => hay.includes(w))) return false;
    }
    return true;
  }

  /* ---------- Render ---------- */
  const initials = (name) => name.replace(/^(Dra?\.|Mtr[oa]\.|Ing\.|MGTI|I\.S\.C|I\.T\.I\.C\.?|L\.S\.C\.A\.|M\.B\.A\.)\s*/i, "")
    .split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
  const sortKey = (a) => DAYS.findIndex(d => d.id === a.day) * 10000 + Number(a.time.replace(":", ""));

  const MONTHS = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
  const mins = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const fmtGap = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? " " + (m % 60) + " min" : ""}` : `${m} min`);
  const dayParts = (d) => {
    const [, mo, dd] = d.date.split("-");
    return { num: dd, mon: MONTHS[+mo - 1], name: d.label.split(" ")[0] };
  };

  /* Mapa de la semana: una columna por día, una marca por actividad */
  function overview() {
    const sorted = [...ACTS].sort((a, b) => sortKey(a) - sortKey(b));
    $("#overview").innerHTML = DAYS.map(d => {
      const p = dayParts(d), items = sorted.filter(a => a.day === d.id);
      const ok = items.filter(a => a.status === "asisti").length;
      return `<div class="ovday">
        <div class="ovhead"><b>${p.num}</b><span>${p.mon}<br>${esc(p.name)}</span><em>${ok}/${items.length}</em></div>
        <ol class="ovtrack">${items.map(a => `
          <li><button class="ovmark st-${a.status}${a.kind === "Taller" ? " taller" : ""}${visible(a) ? "" : " dim"}" data-jump="${a.id}"
            title="${esc(a.time + " · " + a.title + " — " + STATUS[a.status].label)}">
            <span class="ovtime">${a.time}</span><span class="ovtitle">${esc(a.title)}</span>
          </button></li>`).join("")}</ol>
      </div>`;
    }).join("");
  }

  function render() {
    urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    const sorted = [...ACTS].sort((a, b) => sortKey(a) - sortKey(b));
    const shown = sorted.filter(visible);
    let html = "";
    for (const d of DAYS) {
      const items = shown.filter(a => a.day === d.id);
      if (!items.length) continue;
      const all = ACTS.filter(a => a.day === d.id), ok = all.filter(a => a.status === "asisti").length;
      const places = [...new Set(all.map(a => a.place))];
      const p = dayParts(d);
      let rows = "";
      items.forEach((a, i) => {
        if (i) {
          const g = mins(a.time) - mins(items[i - 1].time);
          rows += `<li class="gap" aria-hidden="true"><span>+${fmtGap(g)}</span></li>`;
        }
        rows += card(a);
      });
      html += `<section class="day" id="day-${d.id}" aria-label="${esc(d.label)}">
        <aside class="daycard">
          <p class="daydate"><b>${p.num}</b><span>${p.mon}<br>${esc(p.name)}</span></p>
          <p class="dayfull">${esc(d.label)}</p>
          <ul class="dayplaces">${places.map(pl => `<li>${pl === "Virtual" ? "🖥" : "📍"} ${esc(pl)}</li>`).join("")}</ul>
          <div class="daymeter" title="${ok} de ${all.length} con asistencia"><i style="width:${Math.round(ok / all.length * 100)}%"></i></div>
          <p class="daycount"><b>${ok}/${all.length}</b> asistidas · ${items.length} de ${all.length} actividades</p>
        </aside>
        <ol class="tickets">${rows}</ol>
      </section>`;
    }
    $("#timeline").innerHTML = html || `<p class="empty">Ninguna actividad coincide con los filtros. <button class="linkbtn" id="clearFilters">Limpiar filtros</button></p>`;
    $("#showing").textContent = `Mostrando ${shown.length} de ${ACTS.length} actividades`;
    overview();
    stats();
  }

  function card(a) {
    const st = STATUS[a.status], evs = evidence[a.id] || [], ph = photos[a.id];
    const notes = Object.fromEntries(QS.map(q => [q.key, noteVal(a.id, q.key)]));
    const filled = QS.filter(q => (notes[q.key] || "").trim()).length;
    const avatar = ph
      ? `<img class="avatar" src="${objURL(ph.blob)}" alt="Fotografía de ${esc(a.speaker)}">`
      : `<span class="avatar ph" aria-hidden="true">${esc(initials(a.speaker))}</span>`;
    const fixed = FILE_EV[a.id] || [];
    const fixedHTML = fixed.map((f, i) => `
        <li class="thumb">
          <button class="thumbopen" data-viewfile="${a.id}|${i}" title="Ver evidencia">
            <img src="${esc(f.src)}" alt="${esc(f.description)}" loading="lazy">
          </button>
          <span class="thumbcap" title="${esc(f.description)}">${esc(f.description)}</span>
        </li>`).join("");
    const total = fixed.length + evs.length;
    const thumbs = total ? `<ul class="thumbs">${fixedHTML}${evs.map(e => `
        <li class="thumb">
          <button class="thumbopen" data-view="${e.id}" title="Ver ${esc(e.name)}">
            ${e.type === "application/pdf" ? `<span class="pdficon">PDF</span>` : `<img src="${objURL(e.blob)}" alt="${esc(e.description || e.name)}" loading="lazy">`}
          </button>
          <span class="thumbcap" title="${esc(e.description)}">${esc(e.description || e.name)}</span>
          <button class="thumbdel noprint" data-del="${e.id}" aria-label="Eliminar evidencia ${esc(e.name)}">✕</button>
        </li>`).join("")}</ul>`
      : `<p class="noev">Esta actividad todavía no tiene evidencias. Puedes agregar una captura o fotografía.</p>`;
    return `
    <li class="ticket st-${a.status}${a.kind === "Taller" ? " is-taller" : ""}" id="act-${a.id}">
      <div class="stub">
        <span class="stubtime">${a.time}</span>
        <span class="stubkind">${esc(a.kind)}</span>
        <span class="stamp st-${a.status}"><b aria-hidden="true">${st.icon}</b> ${esc(st.label)}</span>
      </div>
      <article class="tbody">
        <header class="thead">
          <p class="tmeta">${a.place === "Virtual" ? "🖥" : "📍"} ${esc(a.place)} <span>·</span> ${esc(DAYS.find(d => d.id === a.day).label)} <span>·</span> ${a.time} h</p>
          <h3>${esc(a.title)}</h3>
          <div class="speaker">
            <button class="avatarbtn" data-photo="${a.id}" title="${ph ? "Cambiar" : "Agregar"} fotografía del ponente">${avatar}</button>
            <div><span class="splabel">Ponente</span><strong>${esc(a.speaker)}</strong></div>
          </div>
        </header>

        <section class="evid">
          <div class="evhead">
            <h4>Evidencias <span class="count">${total}</span></h4>
            <button class="btn primary sm noprint" data-upload="${a.id}">＋ Subir evidencia</button>
          </div>
          ${thumbs}
        </section>

        <details class="notes"${filled ? " open" : ""}>
          <summary><span class="sumtitle">Notas personales</span> <span class="muted">(${filled}/${QS.length} respondidas)</span></summary>
          <div class="notegrid">
            ${QS.map((q, i) => `<label><span class="qn">${String(i + 1).padStart(2, "0")}</span>${q.label}<textarea rows="3" data-note="${a.id}" data-q="${q.key}" placeholder="Escribe tus notas…">${esc(notes[q.key] || "")}</textarea></label>`).join("")}
          </div>
        </details>
      </article>
    </li>`;
  }

  function stats() {
    const c = (s) => ACTS.filter(a => a.status === s).length;
    $("#stTotal").textContent = ACTS.length;
    $("#stAsisti").textContent = c("asisti");
    $("#stCerrada").textContent = c("cerrada");
    $("#stFalta").textContent = c("inasistencia");
    $("#stEvid").textContent = Object.values(evidence).reduce((n, l) => n + l.length, 0) + Object.values(FILE_EV).reduce((n, l) => n + l.length, 0);
    const pct = ACTS.length ? Math.round(c("asisti") / ACTS.length * 100) : 0;
    $("#stBar").style.width = pct + "%";
    $("#stPct").textContent = pct + " %";
  }

  function jumpTo(id) {
    let el = document.getElementById("act-" + id);
    if (!el) { filter.day = filter.status = "all"; filter.q = ""; $("#search").value = ""; paintFilters(); render(); el = document.getElementById("act-" + id); }
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  }

  /* ---------- Modal ---------- */
  let onClose = null;
  function openModal(kicker, title, body, foot, closeCb) {
    $("#modalKicker").textContent = kicker; $("#modalTitle").textContent = title;
    $("#modalBody").innerHTML = body; $("#modalFoot").innerHTML = foot;
    onClose = closeCb || null;
    $("#modal").hidden = false; document.body.classList.add("locked");
    ($("#modalBody [autofocus]") || $("#closeModal")).focus();
  }
  function closeModal() {
    $("#modal").hidden = true; document.body.classList.remove("locked");
    if (onClose) { const f = onClose; onClose = null; f(); }
  }

  /* ---------- Subir evidencias ---------- */
  let uploadTarget = null;
  function startUpload(id) { uploadTarget = id; $("#evFile").value = ""; $("#evFile").click(); }

  function reviewFiles(files) {
    const a = ACTS.find(x => x.id === uploadTarget); if (!a) return;
    const ok = [], bad = [];
    [...files].forEach(f => (ALLOWED.includes(f.type) && f.size <= MAX_BYTES ? ok : bad).push(f));
    if (bad.length) toast(`Se omitieron ${bad.length} archivo(s): solo JPG, PNG, WEBP o PDF de hasta 15 MB.`, true);
    if (!ok.length) return;
    const tmp = [];
    const body = `<p class="muted">Se guardarán en: <strong>${esc(a.time)} · ${esc(a.title)}</strong></p>
      <ul class="pending">${ok.map((f, i) => {
        const u = URL.createObjectURL(f); tmp.push(u);
        return `<li>${f.type === "application/pdf" ? `<span class="pdficon big">PDF</span>` : `<img src="${u}" alt="Vista previa de ${esc(f.name)}">`}
          <div><p class="fname">${esc(f.name)} <span class="muted">(${(f.size / 1024).toFixed(0)} KB)</span></p>
          <label>Descripción o comentario<textarea rows="2" data-desc="${i}" ${i === 0 ? "autofocus" : ""} placeholder="p. ej. Captura de la sesión en vivo"></textarea></label></div></li>`;
      }).join("")}</ul>`;
    openModal("Nueva evidencia", `${ok.length} archivo(s) seleccionado(s)`, body,
      `<button class="btn light" data-close>Cancelar</button><button class="btn primary" id="saveEv">Guardar evidencia${ok.length > 1 ? "s" : ""}</button>`,
      () => tmp.forEach(u => URL.revokeObjectURL(u)));
    $("#saveEv").onclick = async () => {
      $("#saveEv").disabled = true;
      try {
        for (let i = 0; i < ok.length; i++) {
          const f = ok[i];
          await evPut({
            id: (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2)),
            activityId: a.id, name: f.name, type: f.type, size: f.size,
            description: $(`[data-desc="${i}"]`).value.trim(), createdAt: Date.now() + i,
            blob: f
          });
        }
        closeModal(); await refreshStore(); render();
        toast(`${ok.length} evidencia(s) guardada(s)`);
        document.getElementById("act-" + a.id)?.scrollIntoView({ block: "nearest" });
      } catch (e) { toast("Error al guardar: " + e.message, true); $("#saveEv").disabled = false; }
    };
  }

  function viewFileEvidence(key) {
    const [id, i] = key.split("|"), f = FILE_EV[id][+i], a = ACTS.find(x => x.id === id);
    openModal(`${a.time} · ${a.speaker}`, f.src.split("/").pop(),
      `<img class="fullimg" src="${esc(f.src)}" alt="${esc(f.description)}"><p>${esc(f.description)}</p>
       <p class="muted small">Archivo del proyecto: ${esc(f.src)}</p>`,
      `<a class="btn light" href="${esc(f.src)}" target="_blank" rel="noopener">Abrir en pestaña</a><button class="btn primary" data-close>Cerrar</button>`);
  }

  function findEv(id) { for (const l of Object.values(evidence)) { const e = l.find(x => x.id === id); if (e) return e; } }

  function viewEvidence(id) {
    const e = findEv(id); if (!e) return;
    const a = ACTS.find(x => x.id === e.activityId), u = URL.createObjectURL(e.blob);
    const media = e.type === "application/pdf"
      ? `<iframe class="pdfview" src="${u}" title="${esc(e.name)}"></iframe>`
      : `<img class="fullimg" src="${u}" alt="${esc(e.description || e.name)}">`;
    openModal(`${a.time} · ${a.speaker}`, e.name,
      `${media}<label>Descripción<textarea rows="2" id="editDesc">${esc(e.description)}</textarea></label>
       <p class="muted small">Cargada el ${new Date(e.createdAt).toLocaleString("es-MX")} · ${(e.size / 1024).toFixed(0)} KB</p>`,
      `<button class="btn danger" id="delEv">Eliminar</button><a class="btn light" href="${u}" download="${esc(e.name)}">Descargar</a><a class="btn light" href="${u}" target="_blank" rel="noopener">Abrir en pestaña</a><button class="btn primary" id="saveDesc">Guardar descripción</button>`,
      () => setTimeout(() => URL.revokeObjectURL(u), 60000));
    $("#saveDesc").onclick = async () => {
      e.description = $("#editDesc").value.trim(); await evPut(e); closeModal(); await refreshStore(); render(); toast("Descripción actualizada");
    };
    $("#delEv").onclick = () => deleteEvidence(id);
  }

  async function deleteEvidence(id) {
    const e = findEv(id); if (!e) return;
    if (!confirm(`¿Eliminar la evidencia "${e.name}"?\nEsta acción no se puede deshacer.`)) return;
    await evDel(id);
    if (!$("#modal").hidden) closeModal();
    await refreshStore(); render(); toast("Evidencia eliminada");
  }

  /* ---------- Fotos de ponentes ---------- */
  let photoTarget = null;
  function photoMenu(id) {
    const a = ACTS.find(x => x.id === id);
    if (!photos[id]) { photoTarget = id; $("#photoFile").value = ""; $("#photoFile").click(); return; }
    openModal("Fotografía del ponente", a.speaker,
      `<img class="fullimg" src="${objURL(photos[id].blob)}" alt="Fotografía de ${esc(a.speaker)}">
       <p class="muted small">Usa solo fotografías verificadas que correspondan a esta persona (p. ej. tomadas por ti en el evento o publicadas oficialmente).</p>`,
      `<button class="btn danger" id="delPhoto">Quitar fotografía</button><button class="btn primary" id="chgPhoto">Cambiar</button>`);
    $("#delPhoto").onclick = async () => { if (!confirm("¿Quitar la fotografía de este ponente?")) return; await fotoDel(id); closeModal(); await refreshStore(); render(); };
    $("#chgPhoto").onclick = () => { closeModal(); photoTarget = id; $("#photoFile").value = ""; $("#photoFile").click(); };
  }

  /* ---------- Exportar / importar ---------- */
  function download(name, content, type) {
    const u = URL.createObjectURL(new Blob([content], { type }));
    const l = document.createElement("a"); l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  }
  const toDataURL = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  const fromDataURL = async (d) => (await fetch(d)).blob();

  async function exportJSON() {
    toast("Preparando respaldo…");
    const [evs, fts] = await Promise.all([evAll(), fotoAll()]);
    const data = {
      app: "next2026-timeline", version: 1, exportedAt: new Date().toISOString(), state,
      activities: ACTS.map(a => ({ ...a, statusLabel: STATUS[a.status].label })),
      evidencias: await Promise.all(evs.map(async e => ({ ...e, blob: undefined, data: await toDataURL(e.blob) }))),
      fotos: await Promise.all(fts.map(async f => ({ activityId: f.activityId, type: f.type, data: await toDataURL(f.blob) })))
    };
    download(`congreso-next-2026-respaldo-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 1), "application/json");
  }
  function exportCSV() {
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["Día", "Hora", "Actividad", "Ponente", "Tipo", "Lugar / modalidad", "Estado", "Evidencias", ...QS.map(x => x.label)];
    const rows = [...ACTS].sort((a, b) => sortKey(a) - sortKey(b)).map(a => [
      DAYS.find(d => d.id === a.day).label, a.time, a.title, a.speaker, a.kind, a.place, STATUS[a.status].label,
      (evidence[a.id] || []).length + (FILE_EV[a.id] || []).length, ...QS.map(x => noteVal(a.id, x.key))]);
    download("congreso-next-2026-actividades.csv", "﻿" + [head, ...rows].map(r => r.map(q).join(",")).join("\r\n"), "text/csv;charset=utf-8");
  }
  async function importJSON(file) {
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== "next2026-timeline" || !data.state) throw new Error("El archivo no es un respaldo de esta línea de tiempo.");
      const nEv = (data.evidencias || []).length;
      if (!confirm(`Se importarán las notas/reflexiones y ${nEv} evidencia(s).\nLas notas actuales se reemplazarán; las evidencias se agregarán (las repetidas se actualizan). ¿Continuar?`)) return;
      state = { version: 1, profile: {}, notes: {}, global: {}, ...data.state };
      localStorage.setItem(KEY, JSON.stringify(state));
      const valid = new Set(ACTS.map(a => a.id));
      for (const e of data.evidencias || []) if (valid.has(e.activityId)) { const { data: d, ...rest } = e; await evPut({ ...rest, blob: await fromDataURL(d) }); }
      for (const f of data.fotos || []) if (valid.has(f.activityId)) await fotoPut({ activityId: f.activityId, type: f.type, blob: await fromDataURL(f.data) });
      fillStatic(); await refreshStore(); render(); toast("Respaldo importado correctamente");
    } catch (e) { toast("No se pudo importar: " + e.message, true); }
  }

  /* ---------- Toast ---------- */
  let tt;
  function toast(msg, err) {
    const t = $("#toast"); t.textContent = msg; t.className = "toast show" + (err ? " err" : "");
    clearTimeout(tt); tt = setTimeout(() => t.className = "toast", err ? 4500 : 1800);
  }

  /* ---------- Campos estáticos (perfil, reflexiones) ---------- */
  function fillStatic() {
    document.querySelectorAll("[data-profile]").forEach(el => el.value = state.profile[el.dataset.profile] ?? el.defaultValue);
    document.querySelectorAll("[data-global]").forEach(el => el.value = (state.global[el.dataset.global] || "").trim() ? state.global[el.dataset.global] : ((window.NEXT_GLOBAL_DEFAULTS || {})[el.dataset.global] || ""));
  }

  /* ---------- Eventos ---------- */
  document.addEventListener("click", (ev) => {
    const t = ev.target.closest("button,[data-close]"); if (!t) return;
    if (t.dataset.jump) jumpTo(t.dataset.jump);
    else if (t.dataset.day) { filter.day = t.dataset.day; paintFilters(); render(); }
    else if (t.dataset.status) { filter.status = t.dataset.status; paintFilters(); render(); }
    else if (t.dataset.upload) startUpload(t.dataset.upload);
    else if (t.dataset.view) viewEvidence(t.dataset.view);
    else if (t.dataset.viewfile) viewFileEvidence(t.dataset.viewfile);
    else if (t.dataset.del) deleteEvidence(t.dataset.del);
    else if (t.dataset.photo) photoMenu(t.dataset.photo);
    else if (t.hasAttribute("data-close") || t.id === "closeModal") closeModal();
    else if (t.id === "clearFilters") { filter.day = filter.status = "all"; filter.q = ""; $("#search").value = ""; paintFilters(); render(); }
  });
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });

  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.note) {
      (state.notes[el.dataset.note] ||= {})[el.dataset.q] = el.value; persist();
      const card = el.closest(".notes"), n = QS.filter(q => noteVal(el.dataset.note, q.key).trim()).length;
      card.querySelector("summary .muted").textContent = `(${n}/${QS.length} respondidas)`;
    } else if (el.dataset.profile) { state.profile[el.dataset.profile] = el.value; persist(); }
    else if (el.dataset.global) { state.global[el.dataset.global] = el.value; persist(); }
    else if (el.id === "search") { filter.q = el.value.trim(); render(); }
  });

  $("#evFile").addEventListener("change", (e) => { if (e.target.files.length) reviewFiles(e.target.files); });
  $("#photoFile").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f || !photoTarget) return;
    if (!ALLOWED.slice(0, 3).includes(f.type)) return toast("La fotografía debe ser JPG, PNG o WEBP", true);
    await fotoPut({ activityId: photoTarget, type: f.type, blob: f }); await refreshStore(); render(); toast("Fotografía guardada");
  });
  $("#exportBtn").onclick = () => exportJSON().catch(e => toast("Error al exportar: " + e.message, true));
  $("#exportCsvBtn").onclick = exportCSV;
  $("#importBtn").onclick = () => { $("#importFile").value = ""; $("#importFile").click(); };
  $("#importFile").addEventListener("change", (e) => e.target.files[0] && importJSON(e.target.files[0]));
  $("#printBtn").onclick = () => {
    document.querySelectorAll("details.notes").forEach(d => d.open = true);
    window.print();
  };

  /* ---------- Inicio ---------- */
  fillStatic(); paintFilters(); render();
  refreshStore().then(render).catch(e => toast("IndexedDB no disponible: las evidencias no se podrán guardar (" + e.message + ")", true));
})();
