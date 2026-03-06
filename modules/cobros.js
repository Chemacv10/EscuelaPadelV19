/* ============================================================
   COBROS.JS — Escuela de Pádel V16
   Gestión de pagos por alumno y mes
   ============================================================ */

let mesVista    = new Date().toISOString().slice(0,7);
let editandoCobId = null;
let cobAlumnoId   = null;
let fichasAbiertas = new Set();

// ── Navegación meses ──────────────────────────────────────────
function mesAnterior() {
  const [y,m] = mesVista.split('-').map(Number);
  const d = new Date(y, m-2, 1);  // m es 1-based, m-2 = mes anterior en 0-based
  mesVista = d.toISOString().slice(0,7);
  renderCobros();
}
function mesSiguiente() {
  const [y,m] = mesVista.split('-').map(Number);
  const d = new Date(y, m, 1);    // m en 0-based = mes siguiente
  mesVista = d.toISOString().slice(0,7);
  renderCobros();
}

function labelMes(mes) {
  const [y,m] = mes.split('-');
  return new Date(parseInt(y), parseInt(m)-1, 1)
    .toLocaleDateString('es-ES',{month:'long',year:'numeric'})
    .replace(/^\w/, c => c.toUpperCase());
}

// ── Migración automática ──────────────────────────────────────
function migrarCobros(db) {
  let cambiado = false;
  (db.cobros||[]).forEach(c => {
    if (c.fecha) {
      const mesReal = c.fecha.slice(0,7);
      if (c.mes !== mesReal) { c.mes = mesReal; cambiado = true; }
    }
  });
  if (cambiado) saveDB(db);
}

// ── Render principal ──────────────────────────────────────────
function renderCobros() {
  const db = loadDB();
  migrarCobros(db);

  document.getElementById('mesLabel').textContent = labelMes(mesVista);

  const fAlumno = (document.getElementById('filtroAlumno').value||'').trim().toLowerCase();
  const fGrupo  = (document.getElementById('filtroGrupo').value||'').trim().toLowerCase();

  // Resumen financiero
  let cobrado = 0, pendiente = 0, totalEsperado = 0;
  db.alumnos.forEach(a => {
    const grupo = getGrupoPorId(db, a.grupoId);
    const cuota = grupo?.cuota || 0;
    totalEsperado += cuota;
    const pagos = (db.cobros||[]).filter(c => c.alumnoId === a.id && c.mes === mesVista);
    const pagado = pagos.reduce((s,c) => s + (c.importe||0), 0);
    if (pagado > 0) cobrado += pagado;
    else if (cuota > 0) pendiente += cuota;
  });

  document.getElementById('cobrado').textContent    = cobrado.toFixed(0)+'€';
  document.getElementById('pendiente').textContent  = pendiente.toFixed(0)+'€';
  document.getElementById('totalMes').textContent   = totalEsperado.toFixed(0)+'€';

  // Agrupar por grupos
  const gruposConAlumnos = db.grupos.filter(g => {
    if (fGrupo && !g.nombre.toLowerCase().includes(fGrupo)) return false;
    return g.alumnos.length > 0;
  });

  // Alumnos sin grupo
  const sinGrupo = db.alumnos.filter(a => !a.grupoId);

  const lista = document.getElementById('listaGrupos');
  lista.innerHTML = '';

  const renderGrupo = (grupo, alumnos) => {
    let alumnosFiltrados = alumnos;
    if (fAlumno) alumnosFiltrados = alumnos.filter(a => a.nombre.toLowerCase().includes(fAlumno));
    if (!alumnosFiltrados.length) return;

    const nPagados   = alumnosFiltrados.filter(a => (db.cobros||[]).some(c => c.alumnoId===a.id && c.mes===mesVista)).length;
    const nPendientes = alumnosFiltrados.length - nPagados;
    const cuota      = grupo?.cuota != null ? `${grupo.cuota}€/mes` : '';
    const id         = grupo?.id || 'sin-grupo';

    const div = document.createElement('div');
    div.style.cssText = 'margin-bottom:16px;';
    div.innerHTML = `
      <div class="grupo-header" onclick="toggleGrupoBody('${id}')"
        style="background:var(--negro);color:#fff;border-radius:var(--radio-sm) var(--radio-sm) 0 0;padding:10px 14px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;">
        <div>
          <span style="font-family:'Plus Jakarta Sans',sans-serif;font-weight:800">${escHtml(grupo?.nombre||'Sin grupo')}</span>
          <span style="font-size:.75rem;opacity:.7;margin-left:8px;">${alumnosFiltrados.length} alumnos · ${nPagados} ✓ · ${nPendientes} ⏳</span>
        </div>
        ${cuota?`<span style="color:var(--verde);font-weight:700">${cuota}</span>`:''}
      </div>
      <div class="grupo-body" id="grupoBody_${id}" style="border:1px solid var(--gris-5);border-top:none;border-radius:0 0 var(--radio-sm) var(--radio-sm);">
        ${alumnosFiltrados.map(a => renderFichaAlumno(db, a)).join('')}
      </div>`;
    lista.appendChild(div);
  };

  gruposConAlumnos.forEach(g => {
    const alumnos = getAlumnosPorGrupo(db, g.id);
    renderGrupo(g, alumnos);
  });

  if (sinGrupo.length) renderGrupo(null, sinGrupo);
}

function toggleGrupoBody(id) {
  const el = document.getElementById(`grupoBody_${id}`);
  if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

function renderFichaAlumno(db, alumno) {
  const cobros  = (db.cobros||[]).filter(c => c.alumnoId === alumno.id);
  const pagoMes = cobros.find(c => c.mes === mesVista);
  const { iniciales, color } = avatarIniciales(alumno.nombre);
  const avHtml = alumno.avatar
    ? `<img src="${escHtml(alumno.avatar)}" style="width:36px;height:36px;border-radius:9px;object-fit:cover;flex-shrink:0;">`
    : `<span class="avatar" style="background:${color};width:36px;height:36px;font-size:.7rem;flex-shrink:0;">${iniciales}</span>`;

  // Badge estado
  let badgeHtml = '', subHtml = '';
  if (pagoMes) {
    const tipos = { mensual:'✓ Pagado', bono:'🎟 Bono', libre:'€ Libre', matricula:'📋 Matrícula' };
    const colors = { mensual:'var(--verde-suave),var(--verde-dark)', bono:'#f3eeff,var(--morado)', libre:'var(--amarillo-l),var(--amarillo)', matricula:'var(--azul-suave),var(--azul)' };
    const [bg,fg] = (colors[pagoMes.tipo]||'var(--gris-5),var(--gris-2)').split(',');
    badgeHtml = `<span class="badge" style="background:${bg};color:${fg}">${tipos[pagoMes.tipo]||'✓'} ${pagoMes.importe?pagoMes.importe+'€':''}</span>`;
    subHtml   = pagoMes.formaPago || '';
  } else {
    const mesesSinPago = cobros.filter(c => !c.mes || c.mes < mesVista).length;
    if (mesesSinPago >= 3) {
      badgeHtml = `<span class="badge" style="background:var(--rojo-light);color:var(--rojo)">⚠️ Tiene meses sin registrar</span>`;
    } else {
      badgeHtml = `<button class="btn btn-sm" style="background:var(--azul-suave);color:var(--azul);font-size:.75rem;" onclick="abrirModalCobro('${alumno.id}')">＋ Registrar</button>`;
    }
  }

  const isOpen = fichasAbiertas.has(alumno.id);
  const historialHtml = isOpen ? renderHistorialAlumno(db, alumno, cobros) : '';

  return `<div style="border-bottom:1px solid var(--gris-5);">
    <div style="display:flex;align-items:center;gap:10px;padding:10px 14px;cursor:pointer;" onclick="toggleFichaAlumno('${alumno.id}')">
      ${avHtml}
      <div style="flex:1;min-width:0;">
        <div style="font-weight:600;font-size:.88rem;">${escHtml(alumno.nombre)}</div>
        <div style="font-size:.75rem;color:var(--gris-3)">${subHtml}</div>
      </div>
      ${badgeHtml}
      <span style="color:var(--gris-4);font-size:.85rem;transition:transform .2s;${isOpen?'transform:rotate(180deg)':''}">▾</span>
    </div>
    ${isOpen ? `<div id="fichaDetalle_${alumno.id}" style="padding:0 14px 12px;border-top:1px solid var(--gris-5);">${historialHtml}</div>` : `<div id="fichaDetalle_${alumno.id}"></div>`}
  </div>`;
}

function renderHistorialAlumno(db, alumno, cobros) {
  const historial = cobros.sort((a,b) => (b.fecha||'').localeCompare(a.fecha||''));
  const tiposIcon = { mensual:'📅', bono:'🎟', libre:'€', matricula:'📋' };
  const rows = historial.map(c => {
    const fecha = c.fecha ? new Date(c.fecha+'T12:00').toLocaleDateString('es-ES',{day:'numeric',month:'short',year:'numeric'}) : '—';
    return `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--gris-5);">
      <span>${tiposIcon[c.tipo]||'💰'}</span>
      <div style="flex:1;">
        <div style="font-size:.82rem;font-weight:500">${fecha}</div>
        <div style="font-size:.72rem;color:var(--gris-3)">${c.formaPago||''} ${c.notas?'· '+c.notas:''}</div>
      </div>
      <span style="font-weight:700;color:var(--verde-dark)">${c.importe!=null?c.importe+'€':'—'}</span>
      <button class="btn btn-secondary btn-sm" onclick="editarCobro('${c.id}','${alumno.id}')" style="padding:4px 8px;">✏️</button>
      <button class="btn btn-danger-ghost btn-sm" onclick="eliminarCobro('${c.id}')" style="padding:4px 8px;">🗑️</button>
    </div>`;
  }).join('') || '<div style="font-size:.8rem;color:var(--gris-3);padding:8px 0;">Sin cobros registrados.</div>';

  return `${rows}
    <button class="btn btn-sm" onclick="abrirModalCobro('${alumno.id}')"
      style="width:100%;margin-top:8px;border:1.5px dashed var(--azul);background:transparent;color:var(--azul);">
      ＋ Registrar nuevo pago
    </button>`;
}

function toggleFichaAlumno(alumnoId) {
  if (fichasAbiertas.has(alumnoId)) fichasAbiertas.delete(alumnoId);
  else { fichasAbiertas.clear(); fichasAbiertas.add(alumnoId); }
  renderCobros();
}

// ── Modal cobro ───────────────────────────────────────────────
function abrirModalCobro(alumnoId, cobId = null) {
  cobAlumnoId   = alumnoId;
  editandoCobId = cobId;
  const db      = loadDB();
  const alumno  = getAlumnoPorId(db, alumnoId);
  const grupo   = alumno ? getGrupoPorId(db, alumno.grupoId) : null;

  document.getElementById('cobModalTitle').textContent = cobId ? 'Editar Pago' : 'Registrar Pago';
  document.getElementById('cobNombreAlumno').textContent = alumno?.nombre || '';

  let cobro = null;
  if (cobId) cobro = (db.cobros||[]).find(c => c.id === cobId);

  // Pre-rellenar
  document.getElementById('cobFecha').value    = cobro?.fecha || new Date().toISOString().slice(0,10);
  document.getElementById('cobImporte').value  = cobro?.importe ?? (grupo?.cuota ?? '');
  document.getElementById('cobFormaPago').value = cobro?.formaPago || 'Efectivo';
  document.getElementById('cobNotas').value    = cobro?.notas || '';
  document.getElementById('cobBonoTotal').value   = cobro?.bonoTotal || '';
  document.getElementById('cobBonoUsadas').value  = cobro?.bonoUsadas || '';

  // Tipo
  const tipo = cobro?.tipo || 'mensual';
  document.querySelectorAll('.tipo-btn').forEach(b => b.classList.toggle('active', b.dataset.tipo === tipo));
  toggleCampoBono(tipo === 'bono');

  document.getElementById('cobModalOverlay').classList.add('open');
  document.getElementById('btnEliminarCobro').style.display = cobId ? 'block' : 'none';
}

function editarCobro(cobId, alumnoId) { abrirModalCobro(alumnoId, cobId); }

function cerrarCobModal() {
  document.getElementById('cobModalOverlay').classList.remove('open');
  editandoCobId = null;
  cobAlumnoId   = null;
}
function cerrarCobModalOverlay(e) {
  if (e.target === document.getElementById('cobModalOverlay')) cerrarCobModal();
}

function selectTipoCobro(tipo) {
  document.querySelectorAll('.tipo-btn').forEach(b => b.classList.toggle('active', b.dataset.tipo === tipo));
  toggleCampoBono(tipo === 'bono');
  // Pre-rellenar importe según tipo
  if (tipo === 'mensual') {
    const db = loadDB();
    const a  = getAlumnoPorId(db, cobAlumnoId);
    const g  = a ? getGrupoPorId(db, a.grupoId) : null;
    if (g?.cuota) document.getElementById('cobImporte').value = g.cuota;
  }
}

function toggleCampoBono(visible) {
  document.getElementById('campoBono').style.display = visible ? 'block' : 'none';
}

function getTipoCobro() {
  const btn = document.querySelector('.tipo-btn.active');
  return btn ? btn.dataset.tipo : 'mensual';
}

function guardarCobro() {
  const tipo      = getTipoCobro();
  const fecha     = document.getElementById('cobFecha').value;
  const importe   = parseFloat(document.getElementById('cobImporte').value) || 0;
  const formaPago = document.getElementById('cobFormaPago').value;
  const notas     = document.getElementById('cobNotas').value.trim();
  const bonoTotal   = parseInt(document.getElementById('cobBonoTotal').value) || undefined;
  const bonoUsadas  = parseInt(document.getElementById('cobBonoUsadas').value) || undefined;

  if (!fecha) { showToast('⚠️ La fecha es obligatoria','toast-error'); return; }

  const mes = fecha.slice(0,7);
  const db  = loadDB();

  // Validar duplicado mensual
  if (tipo === 'mensual' && !editandoCobId) {
    const dup = (db.cobros||[]).find(c => c.alumnoId === cobAlumnoId && c.tipo === 'mensual' && c.mes === mes);
    if (dup) { showToast('⚠️ Ya existe un pago mensual para este alumno en ese mes','toast-error'); return; }
  }

  if (editandoCobId) {
    const cobro = (db.cobros||[]).find(c => c.id === editandoCobId);
    if (!cobro) return;
    Object.assign(cobro, { tipo, fecha, mes, importe, formaPago, notas });
    if (tipo === 'bono') { cobro.bonoTotal = bonoTotal; cobro.bonoUsadas = bonoUsadas; }
  } else {
    const nuevo = { id: generarId('cob'), alumnoId: cobAlumnoId, tipo, fecha, mes, importe, formaPago, notas, creadoEn: new Date().toISOString() };
    if (tipo === 'bono') { nuevo.bonoTotal = bonoTotal; nuevo.bonoUsadas = bonoUsadas; }
    if (!db.cobros) db.cobros = [];
    db.cobros.push(nuevo);
  }

  saveDB(db);
  showToast('✅ Pago guardado');
  cerrarCobModal();
  renderCobros();
}

function eliminarCobro(cobId) {
  confirmar('⚠️ Eliminar pago', '¿Seguro que quieres eliminar este pago?', () => {
    const db = loadDB();
    db.cobros = (db.cobros||[]).filter(c => c.id !== cobId);
    saveDB(db);
    showToast('🗑️ Pago eliminado');
    cerrarCobModal();
    renderCobros();
  });
}

function eliminarCobroDesdeModal() {
  if (!editandoCobId) return;
  eliminarCobro(editandoCobId);
}

// ── Init ──────────────────────────────────────────────────────
renderCobros();
