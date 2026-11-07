/* admin-campana.js — 07-11-2026
   Panel de campaña en el admin: tareas, promociones pagadas, métricas
   semanales de Spotify for Artists y registro de playlists.

   De dónde sale: tablas de fix-17 (campana_tareas, campana_promos,
   metricas_semana, campana_playlists). Todas con RLS solo-admin.

   Qué NO hace: no lee Spotify ni Instagram. Las cifras se ingresan a mano
   desde Spotify for Artists; el panel solo las guarda y las compara contra
   la línea base. Así cada número tiene una fuente y una fecha.

   Se monta con zg-admin-ready, igual que admin-contador. Cliente en
   window.ZignalezAdmin.
*/
let ZA = null, root = null;
const TAB_KEY = 'zg-campana-tab';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => (v === null || v === undefined || v === '') ? '—' : Number(v).toLocaleString('es-CL');
const fecha = v => v ? new Date(v + (String(v).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('es-CL',{day:'2-digit',month:'2-digit'}) : '—';
const intOrNull = v => { const n = parseInt(String(v).replace(/\D/g,''), 10); return Number.isFinite(n) ? n : null; };

const ESTADOS = {pendiente:'Pendiente', en_curso:'En curso', hecha:'Hecha', bloqueada:'Bloqueada', descartada:'Descartada'};
const PROMO_ESTADOS = {borrador:'Borrador', en_revision:'En revisión', activa:'Activa', terminada:'Terminada', rechazada:'Rechazada'};

function estilos(){
  if(document.getElementById('zca-css')) return;
  const s = document.createElement('style');
  s.id = 'zca-css';
  s.textContent = `
    #zg-campana .zca-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 12px}
    #zg-campana .zca-tab{background:none;border:1px solid var(--line,rgba(199,204,209,.14));color:var(--fg-2,#C9C5DA);
      padding:7px 12px;border-radius:4px;font:400 11px/1 var(--font-m,monospace);letter-spacing:.12em;text-transform:uppercase;cursor:pointer}
    #zg-campana .zca-tab[aria-selected="true"]{border-color:var(--uv,#8B3DFF);color:#fff;background:color-mix(in oklab,var(--uv,#8B3DFF) 22%,transparent)}
    #zg-campana .zca-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:12px}
    #zg-campana .zca-kpi{border:1px solid var(--line,rgba(199,204,209,.14));border-radius:4px;padding:10px}
    #zg-campana .zca-kpi .k{font:400 9px/1 var(--font-m,monospace);letter-spacing:.14em;text-transform:uppercase;color:var(--fg-3,#8A86A0)}
    #zg-campana .zca-kpi .v{font:700 22px/1.1 var(--font-m,monospace);margin-top:6px}
    #zg-campana .zca-kpi .d{font-size:11px;color:var(--fg-3,#8A86A0);margin-top:3px}
    #zg-campana .zca-kpi .up{color:#5BD08A} #zg-campana .zca-kpi .down{color:#F07A7A}
    #zg-campana table{width:100%;border-collapse:collapse;font-size:13px}
    #zg-campana th{text-align:left;font:400 9px/1 var(--font-m,monospace);letter-spacing:.14em;text-transform:uppercase;
      color:var(--fg-3,#8A86A0);padding:0 8px 8px 0;white-space:nowrap}
    #zg-campana td{padding:8px 8px 8px 0;border-top:1px solid var(--line,rgba(199,204,209,.14));vertical-align:top}
    #zg-campana td.n{font-family:var(--font-m,monospace);text-align:right;white-space:nowrap}
    #zg-campana .zca-sub{font-size:11px;color:var(--fg-3,#8A86A0);margin-top:3px;line-height:1.4}
    #zg-campana .zca-grupo td{border-top:0;padding-top:16px;font:400 10px/1 var(--font-m,monospace);letter-spacing:.14em;
      text-transform:uppercase;color:var(--uv,#8B3DFF)}
    #zg-campana select,#zg-campana input{background:var(--bg-2,#141218);color:var(--fg,#EDEAF6);border:1px solid var(--line,rgba(199,204,209,.2));
      border-radius:4px;padding:6px 7px;font:inherit;font-size:12px;max-width:100%}
    #zg-campana input.w-n{width:72px;text-align:right}
    #zg-campana .st-hecha{opacity:.55} #zg-campana .st-bloqueada td:first-child{box-shadow:inset 3px 0 0 #F07A7A}
    #zg-campana .st-en_curso td:first-child{box-shadow:inset 3px 0 0 var(--uv,#8B3DFF)}
    #zg-campana .vencida{color:#F07A7A}
    #zg-campana .zca-form{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-top:12px}
    #zg-campana .zca-form label{display:flex;flex-direction:column;gap:4px;font:400 9px/1 var(--font-m,monospace);
      letter-spacing:.12em;text-transform:uppercase;color:var(--fg-3,#8A86A0)}
    #zg-campana .zca-alerta{color:#F0B45A}
    #zg-campana .zca-nota{margin:12px 0 0;font-size:12px;line-height:1.5;color:var(--fg-3,#8A86A0)}
    #zg-campana .zca-chart{width:100%;height:auto;margin:6px 0 4px}
    #zg-campana a{color:var(--uv-2,#B48CFF)}
    @media(max-width:620px){ #zg-campana .ocultable{display:none} #zg-campana .zca-kpi .v{font-size:18px} }`;
  document.head.appendChild(s);
}

function faltaMigracion(err){
  return /PGRST20[25]|does not exist|schema cache|relation/i.test((err && err.message) || '');
}
function errorHtml(err){
  return `<div class="empty">${faltaMigracion(err)
    ? 'Falta aplicar <code>supabase/fix-17-panel-campana.sql</code> en la base.'
    : 'No cargó: ' + esc((err && err.message) || 'error desconocido')}</div>`;
}
function aviso(msg, malo){
  const st = root.querySelector('#zca-status');
  st.textContent = msg; st.classList.remove('hidden');
  st.style.color = malo ? '#F07A7A' : '';
  clearTimeout(aviso.t); aviso.t = setTimeout(() => st.classList.add('hidden'), 3500);
}

/* ── Campaña: tareas + promociones ─────────────────────────────── */
async function pintarCampana(out){
  const [t, p] = await Promise.all([
    ZA.sb.from('campana_tareas').select('*').order('orden'),
    ZA.sb.from('campana_promos').select('*').order('inicio', {ascending:false})
  ]);
  if(t.error) return out.innerHTML = errorHtml(t.error);
  const tareas = t.data || [], hoy = new Date().toISOString().slice(0,10);
  const cuenta = k => tareas.filter(x => x.estado === k).length;
  const vencidas = tareas.filter(x => x.plazo && x.plazo < hoy && !['hecha','descartada'].includes(x.estado)).length;

  let grupo = '', filas = '';
  for(const x of tareas){
    if(x.bloque !== grupo){ grupo = x.bloque; filas += `<tr class="zca-grupo"><td colspan="4">${esc(grupo)}</td></tr>`; }
    const venc = x.plazo && x.plazo < hoy && !['hecha','descartada'].includes(x.estado);
    filas += `<tr class="st-${esc(x.estado)}">
      <td style="white-space:nowrap;font-family:var(--font-m,monospace)">${esc(x.id)}</td>
      <td>${esc(x.tarea)}${x.nota ? `<div class="zca-sub">${esc(x.nota)}</div>` : ''}<div class="zca-sub">${esc(x.rol || '')}</div></td>
      <td class="ocultable ${venc ? 'vencida' : ''}" style="white-space:nowrap">${fecha(x.plazo)}</td>
      <td><select data-tarea="${esc(x.id)}" aria-label="Estado de ${esc(x.id)}">
        ${Object.entries(ESTADOS).map(([k,v]) => `<option value="${k}"${k === x.estado ? ' selected' : ''}>${v}</option>`).join('')}
      </select></td></tr>`;
  }

  const promos = (p.data || []).map(x => `<tr>
      <td>${esc(x.plataforma)}<div class="zca-sub">${esc(x.pieza)}</div></td>
      <td class="n">${x.total_clp != null ? '$' + num(x.total_clp) : '—'}<div class="zca-sub">${x.dias ? x.dias + ' días' : ''} desde ${fecha(x.inicio)}</div></td>
      <td><select data-promo="${esc(x.id)}" aria-label="Estado de la promoción">
        ${Object.entries(PROMO_ESTADOS).map(([k,v]) => `<option value="${k}"${k === x.estado ? ' selected' : ''}>${v}</option>`).join('')}
      </select></td>
      <td class="ocultable"><input data-promo-res="${esc(x.id)}" value="${esc(x.resultado || '')}" placeholder="Resultado" style="width:100%"></td>
    </tr>`).join('');
  const gastado = (p.data || []).filter(x => x.estado !== 'rechazada').reduce((a,x) => a + Number(x.total_clp || 0), 0);

  out.innerHTML = `
    <div class="zca-kpis">
      <div class="zca-kpi"><div class="k">Hechas</div><div class="v">${cuenta('hecha')}/${tareas.length}</div></div>
      <div class="zca-kpi"><div class="k">En curso</div><div class="v">${cuenta('en_curso')}</div></div>
      <div class="zca-kpi"><div class="k">Bloqueadas</div><div class="v ${cuenta('bloqueada') ? 'zca-alerta' : ''}">${cuenta('bloqueada')}</div></div>
      <div class="zca-kpi"><div class="k">Vencidas</div><div class="v ${vencidas ? 'zca-alerta' : ''}">${vencidas}</div></div>
      <div class="zca-kpi"><div class="k">Gasto en promos</div><div class="v">$${num(gastado)}</div><div class="d">CLP con IVA</div></div>
    </div>
    <table><thead><tr><th>ID</th><th>Tarea</th><th class="ocultable">Plazo</th><th>Estado</th></tr></thead><tbody>${filas || '<tr><td colspan="4">Sin tareas.</td></tr>'}</tbody></table>
    <h3 style="margin:20px 0 8px;font-size:14px">Promociones pagadas</h3>
    ${p.error ? errorHtml(p.error) : `<table><thead><tr><th>Dónde</th><th style="text-align:right">Total</th><th>Estado</th><th class="ocultable">Resultado</th></tr></thead>
      <tbody>${promos || '<tr><td colspan="4">Sin promociones.</td></tr>'}</tbody></table>`}
    <form class="zca-form" id="zca-nueva-tarea">
      <label>ID<input name="id" required maxlength="6" style="width:64px" placeholder="D1"></label>
      <label style="flex:1;min-width:180px">Nueva tarea<input name="tarea" required placeholder="Qué hay que hacer"></label>
      <label>Plazo<input name="plazo" type="date"></label>
      <button class="btn ghost sm" type="submit">Agregar</button>
    </form>`;

  out.querySelectorAll('select[data-tarea]').forEach(sel => sel.addEventListener('change', async () => {
    const r = await ZA.sb.from('campana_tareas').update({estado: sel.value, actualizado: new Date().toISOString()}).eq('id', sel.dataset.tarea);
    if(r.error) aviso('No se guardó: ' + r.error.message, true); else { aviso(sel.dataset.tarea + ' → ' + ESTADOS[sel.value]); pintarCampana(out); }
  }));
  out.querySelectorAll('select[data-promo]').forEach(sel => sel.addEventListener('change', async () => {
    const r = await ZA.sb.from('campana_promos').update({estado: sel.value}).eq('id', sel.dataset.promo);
    r.error ? aviso('No se guardó: ' + r.error.message, true) : aviso('Promoción → ' + PROMO_ESTADOS[sel.value]);
  }));
  out.querySelectorAll('input[data-promo-res]').forEach(inp => inp.addEventListener('change', async () => {
    const r = await ZA.sb.from('campana_promos').update({resultado: inp.value.trim() || null}).eq('id', inp.dataset.promoRes);
    r.error ? aviso('No se guardó: ' + r.error.message, true) : aviso('Resultado guardado');
  }));
  out.querySelector('#zca-nueva-tarea').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const r = await ZA.sb.from('campana_tareas').insert({
      id: String(f.get('id')).trim().toUpperCase(), tarea: String(f.get('tarea')).trim(),
      plazo: f.get('plazo') || null, bloque: 'D · Agregadas desde el panel', orden: 900
    });
    if(r.error) aviso('No se agregó: ' + r.error.message, true); else { aviso('Tarea agregada'); pintarCampana(out); }
  });
}

/* ── Métricas: lecturas de Spotify for Artists ─────────────────── */
function grafico(filas){
  if(filas.length < 2) return '<p class="zca-nota">El gráfico aparece desde la segunda lectura.</p>';
  const W = 640, H = 170, P = 28;
  const xs = filas.map((_, i) => P + i * (W - 2*P) / (filas.length - 1));
  const serie = (k, color) => {
    const vals = filas.map(f => f[k]).filter(v => v != null);
    if(vals.length < 2) return '';
    const max = Math.max(...vals) * 1.1, min = 0;
    const pts = filas.map((f, i) => f[k] == null ? null : [xs[i], H - P - (f[k] - min) / (max - min) * (H - 2*P)]).filter(Boolean);
    return `<polyline fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" points="${pts.map(p => p.join(',')).join(' ')}"/>
      ${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${color}"/>`).join('')}`;
  };
  const labels = filas.map((f, i) => `<text x="${xs[i]}" y="${H - 6}" text-anchor="middle" font-size="10" fill="currentColor" opacity=".6">${fecha(f.fecha)}</text>`).join('');
  return `<svg class="zca-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Oyentes y reproducciones por lectura">
      ${serie('reproducciones', '#B48CFF')}${serie('oyentes', '#5BD08A')}${labels}</svg>
    <div class="zca-sub"><span style="color:#5BD08A">●</span> Oyentes &nbsp; <span style="color:#B48CFF">●</span> Reproducciones (cada serie con su propia escala)</div>`;
}

async function pintarMetricas(out){
  const r = await ZA.sb.from('metricas_semana').select('*').order('fecha');
  if(r.error) return out.innerHTML = errorHtml(r.error);
  const filas = r.data || [], base = filas[0], ult = filas[filas.length - 1];
  const delta = (k) => {
    if(!base || !ult || base === ult || base[k] == null || ult[k] == null) return '';
    const d = ult[k] - base[k], pct = base[k] ? Math.round(d / base[k] * 100) : 0;
    return `<div class="d ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${num(d)} (${pct >= 0 ? '+' : ''}${pct}%) vs ${fecha(base.fecha)}</div>`;
  };
  out.innerHTML = `
    <div class="zca-kpis">
      <div class="zca-kpi"><div class="k">Oyentes</div><div class="v">${num(ult && ult.oyentes)}</div>${delta('oyentes')}</div>
      <div class="zca-kpi"><div class="k">Reproducciones</div><div class="v">${num(ult && ult.reproducciones)}</div>${delta('reproducciones')}</div>
      <div class="zca-kpi"><div class="k">Seguidores</div><div class="v">${num(ult && ult.seguidores)}</div>${delta('seguidores')}</div>
    </div>
    ${grafico(filas)}
    <table style="margin-top:10px"><thead><tr><th>Lectura</th><th style="text-align:right">Oyentes</th><th style="text-align:right">Reprod.</th>
      <th style="text-align:right" class="ocultable">Seguid.</th><th class="ocultable">Nota</th></tr></thead>
      <tbody>${filas.slice().reverse().map(f => `<tr><td>${fecha(f.fecha)}<div class="zca-sub">${esc(f.ventana)}</div></td>
        <td class="n">${num(f.oyentes)}</td><td class="n">${num(f.reproducciones)}</td><td class="n ocultable">${num(f.seguidores)}</td>
        <td class="ocultable"><div class="zca-sub">${esc(f.nota || '')}</div></td></tr>`).join('') || '<tr><td colspan="5">Sin lecturas.</td></tr>'}</tbody></table>
    <form class="zca-form" id="zca-nueva-lectura">
      <label>Fecha<input name="fecha" type="date" required value="${new Date().toISOString().slice(0,10)}"></label>
      <label>Oyentes<input name="oyentes" class="w-n" inputmode="numeric" required></label>
      <label>Reprod.<input name="reproducciones" class="w-n" inputmode="numeric" required></label>
      <label>Seguid.<input name="seguidores" class="w-n" inputmode="numeric"></label>
      <label style="flex:1;min-width:140px">Nota<input name="nota" placeholder="Qué pasó esta semana"></label>
      <button class="btn ghost sm" type="submit">Guardar lectura</button>
    </form>
    <p class="zca-nota">Copia las cifras de <strong>Spotify for Artists → Inicio → Últimos 7 días</strong>, siempre la misma ventana,
      para que las lecturas sean comparables. La primera fila es la línea base: 05-11, antes de que ORBITÁNDOTE sumara.
      Si ya hay una lectura con esa fecha, se reemplaza.</p>`;
  out.querySelector('#zca-nueva-lectura').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const fila = { fecha: f.get('fecha'), oyentes: intOrNull(f.get('oyentes')), reproducciones: intOrNull(f.get('reproducciones')),
                   seguidores: intOrNull(f.get('seguidores')), nota: String(f.get('nota') || '').trim() || null };
    const w = await ZA.sb.from('metricas_semana').upsert(fila, {onConflict: 'fecha'});
    if(w.error) aviso('No se guardó: ' + w.error.message, true); else { aviso('Lectura guardada'); pintarMetricas(out); }
  });
}

/* ── Playlists ──────────────────────────────────────────────────── */
async function pintarPlaylists(out){
  const r = await ZA.sb.from('campana_playlists').select('*').order('creada', {ascending:false}).order('titulo');
  if(r.error) return out.innerHTML = errorHtml(r.error);
  const filas = r.data || [];
  const fuera = filas.filter(x => x.puesto != null && (x.puesto < 4 || x.puesto > 8)).length;
  const sinRevisar = filas.filter(x => x.puesto == null).length;
  const escuchas = filas.reduce((a, x) => a + Number(x.escuchas_28d || 0), 0);
  const conDato = filas.filter(x => x.escuchas_28d != null).length;

  out.innerHTML = `
    <div class="zca-kpis">
      <div class="zca-kpi"><div class="k">Playlists</div><div class="v">${filas.length}</div><div class="d">${filas.filter(x => x.publica).length} públicas</div></div>
      <div class="zca-kpi"><div class="k">Escuchas 28 d</div><div class="v">${conDato ? num(escuchas) : '—'}</div><div class="d">${conDato} con dato</div></div>
      <div class="zca-kpi"><div class="k">Fuera de 4–8</div><div class="v ${fuera ? 'zca-alerta' : ''}">${fuera}</div><div class="d">puesto del tema</div></div>
      <div class="zca-kpi"><div class="k">Sin revisar</div><div class="v ${sinRevisar ? 'zca-alerta' : ''}">${sinRevisar}</div></div>
    </div>
    <table><thead><tr><th>Playlist</th><th style="text-align:right">Puesto</th><th style="text-align:right" class="ocultable">Temas</th>
      <th>Pública</th><th style="text-align:right">Esc. 28 d</th></tr></thead>
    <tbody>${filas.map(x => {
      const mal = x.puesto != null && (x.puesto < 4 || x.puesto > 8);
      return `<tr>
        <td><a href="https://open.spotify.com/playlist/${encodeURIComponent(x.spotify_id)}" target="_blank" rel="noopener">${esc(x.titulo)}</a>
          <div class="zca-sub">${esc(x.serie || '')} · ${esc(x.tema_zignalez || '')}${x.nota ? ' · ' + esc(x.nota) : ''}</div></td>
        <td class="n"><input class="w-n ${mal ? 'zca-alerta' : ''}" data-pl="${esc(x.spotify_id)}" data-k="puesto" value="${x.puesto ?? ''}" inputmode="numeric" aria-label="Puesto"></td>
        <td class="n ocultable"><input class="w-n" data-pl="${esc(x.spotify_id)}" data-k="temas" value="${x.temas ?? ''}" inputmode="numeric" aria-label="Temas"></td>
        <td><input type="checkbox" data-pl="${esc(x.spotify_id)}" data-k="publica" ${x.publica ? 'checked' : ''} aria-label="Pública"></td>
        <td class="n"><input class="w-n" data-pl="${esc(x.spotify_id)}" data-k="escuchas_28d" value="${x.escuchas_28d ?? ''}" inputmode="numeric" aria-label="Escuchas 28 días"></td>
      </tr>`; }).join('') || '<tr><td colspan="5">Sin playlists.</td></tr>'}</tbody></table>
    <form class="zca-form" id="zca-nueva-pl">
      <label style="flex:1;min-width:180px">Enlace de Spotify<input name="url" required placeholder="https://open.spotify.com/playlist/…"></label>
      <label style="flex:1;min-width:160px">Título<input name="titulo" required></label>
      <label>Serie<input name="serie" style="width:100px" value="Tendencia"></label>
      <button class="btn ghost sm" type="submit">Agregar</button>
    </form>
    <p class="zca-nota">La regla que funcionó: un solo tema de Zignalez por lista, entre los puestos 4 y 8, y el título igual al de un video en tendencia.
      Las escuchas salen de <strong>Spotify for Artists → tema → Playlists → últimos 28 días</strong>. Los cambios se guardan al salir de cada campo.</p>`;

  out.querySelectorAll('[data-pl]').forEach(inp => inp.addEventListener('change', async () => {
    const k = inp.dataset.k, v = k === 'publica' ? inp.checked : intOrNull(inp.value);
    const w = await ZA.sb.from('campana_playlists').update({[k]: v, actualizado: new Date().toISOString()}).eq('spotify_id', inp.dataset.pl);
    w.error ? aviso('No se guardó: ' + w.error.message, true) : aviso('Guardado');
  }));
  out.querySelector('#zca-nueva-pl').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const m = String(f.get('url')).match(/playlist\/([A-Za-z0-9]{22})/);
    if(!m) return aviso('El enlace no parece una playlist de Spotify', true);
    const w = await ZA.sb.from('campana_playlists').insert({ spotify_id: m[1], titulo: String(f.get('titulo')).trim(),
      serie: String(f.get('serie') || '').trim() || null, tema_zignalez: 'ORBITANDOTE', creada: new Date().toISOString().slice(0,10) });
    if(w.error) aviso('No se agregó: ' + w.error.message, true); else { aviso('Playlist agregada'); pintarPlaylists(out); }
  });
}

/* ── Montaje ────────────────────────────────────────────────────── */
const VISTAS = { campana: ['Campaña', pintarCampana], metricas: ['Métricas', pintarMetricas], playlists: ['Playlists', pintarPlaylists] };

function abrir(clave){
  if(!VISTAS[clave]) clave = 'campana';
  try{ localStorage.setItem(TAB_KEY, clave); }catch(e){}
  root.querySelectorAll('.zca-tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.v === clave)));
  const out = root.querySelector('#zca-out');
  out.innerHTML = '<div class="empty">Cargando…</div>';
  VISTAS[clave][1](out).catch(err => { out.innerHTML = errorHtml(err); });
}

function montar(){
  root = document.getElementById('zg-campana');
  if(!root || root.dataset.listo === '1') return;
  ZA = window.ZignalezAdmin || null;
  if(!ZA || !ZA.sb) return;
  root.dataset.listo = '1';
  estilos();
  let inicial = 'campana';
  try{ inicial = localStorage.getItem(TAB_KEY) || 'campana'; }catch(e){}
  root.innerHTML = `
    <div class="card">
      <div class="head">
        <h2>Campaña · ORBITÁNDOTE</h2>
        <button class="btn ghost sm" id="zca-reload" type="button">Recargar</button>
      </div>
      <div class="zca-tabs" role="tablist">
        ${Object.entries(VISTAS).map(([k,[t]]) => `<button class="zca-tab" role="tab" type="button" data-v="${k}">${t}</button>`).join('')}
      </div>
      <div id="zca-out"></div>
      <div class="status hidden" id="zca-status" role="status" aria-live="polite"></div>
    </div>`;
  root.querySelectorAll('.zca-tab').forEach(b => b.addEventListener('click', () => abrir(b.dataset.v)));
  root.querySelector('#zca-reload').addEventListener('click', () => {
    const sel = root.querySelector('.zca-tab[aria-selected="true"]');
    abrir(sel ? sel.dataset.v : 'campana');
  });
  abrir(inicial);
}

document.addEventListener('zg-admin-ready', montar);
if(document.getElementById('zg-campana') && document.querySelector('#screen-panel.active')) montar();
