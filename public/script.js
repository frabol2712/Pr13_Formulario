// ---------- Helpers ----------
const $ = id => document.getElementById(id);
const q = sel => document.querySelector(sel);

function showSection(targetId) {
  const section = document.getElementById(targetId);
  if (!section) {
    console.warn("Se intentó abrir sección inexistente:", targetId);
    return;
  }

  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  section.classList.add('active');

  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.querySelector(`.nav-item[data-target="${targetId}"]`)?.classList.add('active');
}


/* Attach nav clicks */
document.querySelectorAll('.nav-item').forEach(n => {
  n.addEventListener('click', () => showSection(n.dataset.target));
});

showSection('alumnos'); // default section

let MIN_APROBATORIA = 70; // default fallback

// ---------- LOADS ----------
async function loadConfig() {
  try {
    const res = await fetch('/api/config');
    const data = await res.json();
    if (data.min_aprobatoria) {
      MIN_APROBATORIA = Number(data.min_aprobatoria);
      if ($('configMinAprob')) $('configMinAprob').value = MIN_APROBATORIA;
    }
  } catch (e) { console.error(e); }
}

async function loadAlumnos(query = '') {
  try {
    const url = query ? `/api/alumnos?q=${encodeURIComponent(query)}` : '/api/alumnos';
    const res = await fetch(url);
    const data = await res.json();
    const tbody = q('#alumnosTable tbody');
    tbody.innerHTML = '';
    data.forEach(a => {
      const nombreCompleto = `${a.nombre}`;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${a.registro}</td>
        <td>${a.nombre}</td>
        <td>${a.apaterno || ''}</td>
        <td>${a.amaterno || ''}</td>
        <td>${a.grupo || ''}</td>
        <td>
          <button class="action-btn action-edit" title="Editar"><i class="fa-solid fa-pen-to-square"></i></button>
          <button class="action-btn action-delete" title="Eliminar" onclick="deleteAlumno(${a.registro})"><i class="fa-solid fa-trash"></i></button>
        </td>
      `;
      tbody.appendChild(tr);
      tr.querySelector('.action-edit').addEventListener('click', () => {
        enableEditAlumno(tr, a);
      });
    });

    // fill dropdowns that need alumnos
    fillAlumnoSelects(data);
  } catch (e) {
    console.error(e);
  }
}

async function loadMaterias(query = '', grupo = '') {
  try {
    let url = '/api/materias?';
    if (query) url += `q=${encodeURIComponent(query)}&`;
    if (grupo) url += `grupo=${encodeURIComponent(grupo)}&`;

    const res = await fetch(url);
    const data = await res.json();
    const tbody = q('#materiasTable tbody');
    tbody.innerHTML = '';
    data.forEach(m => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${m.id_materia}</td>
        <td>${m.materia}</td>
        <td>${m.profesor || ''}</td>
        <td>${m.noAlumnos ?? ''}</td>
        <td>
          <button class="action-btn action-edit" title="Editar"><i class="fa-solid fa-pen-to-square"></i></button>
          <button class="action-btn action-delete" title="Eliminar" onclick="deleteMateria(${m.id_materia})"><i class="fa-solid fa-trash"></i></button>
        </td>
      `;
      tbody.appendChild(tr);
      tr.querySelector('.action-edit').addEventListener('click', () => {
        enableEditMateria(tr, m);
      });
    });

    fillMateriaSelects(data);
  } catch (e) {
    console.error(e);
  }
}

async function loadNotas() {
  try {
    const res = await fetch('/api/notas');
    const data = await res.json();
    const tbody = q('#notasTable tbody');
    tbody.innerHTML = '';

    // We'll need to show materia name and alumno name -> fetch materias & alumnos for mapping
    const [resA, resM] = await Promise.all([fetch('/api/alumnos'), fetch('/api/materias')]);
    const [alumnos, materias] = await Promise.all([resA.json(), resM.json()]);
    const mapAl = new Map(alumnos.map(x => [x.registro, `${x.nombre} ${x.apaterno || ''} ${x.amaterno || ''}`]));
    const mapMat = new Map(materias.map(x => [x.id_materia, x.materia]));

    data.forEach(n => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${n.id_notas}</td>
        <td>${mapMat.get(n.id_materia) || n.id_materia}</td>
        <td>${mapAl.get(n.registro) || n.registro}</td>
        <td class="${n.nota < MIN_APROBATORIA ? 'reprobado' : ''}">${n.nota}</td>
        <td>
          <button class="action-btn action-edit" title="Editar"><i class="fa-solid fa-pen-to-square"></i></button>
          <button class="action-btn action-delete" title="Eliminar" onclick="deleteNota(${n.id_notas})"><i class="fa-solid fa-trash"></i></button>
        </td>
      `;
      tbody.appendChild(tr);
      tr.querySelector('.action-edit').addEventListener('click', () => {
        enableEditNota(tr, n, mapAl, mapMat);
      });
    });

    // fill reporte selects
    fillAlumnoReportSelect(alumnos);
  } catch (e) {
    console.error(e);
  }
}

// ---------- FILL SELECTS ----------
function fillAlumnoSelects(alumnos) {
  // For new note and report
  const selAlumno = $('selAlumno');
  const selAlumnoRep = $('reporteAlumnoSelect');

  [selAlumno, selAlumnoRep].forEach(sel => {
    if (!sel) return;
    sel.innerHTML = '<option value="">-- Selecciona alumno --</option>';
    alumnos.forEach(a => {
      const opt = document.createElement('option');
      opt.value = a.registro;
      opt.textContent = `${a.registro} - ${a.nombre} ${a.apaterno || ''}`;
      sel.appendChild(opt);
    });
  });

  // also populate report detail if selected
  if (selAlumnoRep.value) loadReportFor(selAlumnoRep.value);
}

function fillMateriaSelects(materias) {
  const selMat = $('selMateria');
  const selAssign = $('assignMateriaSel'); // New select for group assignment

  [selMat, selAssign].forEach(s => {
    if (s) s.innerHTML = '<option value="">-- Selecciona materia --</option>';
  });

  materias.forEach(m => {
    const optText = `${m.id_materia} - ${m.materia}`;

    if (selMat) {
      const opt = document.createElement('option');
      opt.value = m.id_materia;
      opt.textContent = optText;
      selMat.appendChild(opt);
    }
    if (selAssign) {
      const opt = document.createElement('option');
      opt.value = m.id_materia;
      opt.textContent = optText;
      selAssign.appendChild(opt);
    }
  });
}

// for reporte select
function fillAlumnoReportSelect(alumnos) {
  const sel = $('selAlumnoReporte');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Selecciona alumno --</option>';
  alumnos.forEach(a => {
    const opt = document.createElement('option');
    opt.value = a.registro;
    opt.textContent = `${a.nombre} ${a.apaterno || ''} ${a.amaterno || ''}`;
    sel.appendChild(opt);
  });
}

// ---------- ACTIONS (CREATE / DELETE) ----------
async function addAlumno() {
  const registro = Number($('reg').value || 0);
  const nombre = $('nombre').value.trim();
  const apaterno = $('apaterno').value.trim();
  const amaterno = $('amaterno').value.trim();
  const grupo = $('grupo').value.trim();
  if (!registro || !nombre) return alert('Registro y nombre son obligatorios');

  const body = { registro, nombre, apaterno, amaterno, grupo };
  await fetch('/api/alumnos', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  // reset inputs
  $('reg').value = ''; $('nombre').value = ''; $('apaterno').value = ''; $('amaterno').value = ''; $('grupo').value = '';
  await refreshAll();
}

async function deleteAlumno(registro) {
  if (!confirm('Eliminar alumno?')) return;
  await fetch(`/api/alumnos/${registro}`, { method: 'DELETE' });
  await refreshAll();
}

async function addMateria() {
  const materia = $('materiaNom').value.trim();
  const profesor = $('profesor').value.trim();
  if (!materia) return alert('Nombre de materia requerido');
  const body = { materia, profesor, noAlumnos: 0 };
  await fetch('/api/materias', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  $('materiaNom').value = ''; $('profesor').value = '';
  await refreshAll();
}

async function deleteMateria(id) {
  if (!confirm('Eliminar materia?')) return;
  await fetch(`/api/materias/${id}`, { method: 'DELETE' });
  await refreshAll();
}

async function addNota() {
  const registro = Number($('selAlumno').value || 0);
  const id_materia = Number($('selMateria').value || 0);
  const nota = Number($('notaValor').value || 0);

  if (!registro || !id_materia) return alert('Selecciona alumno y materia');
  if (nota < 0 || nota > 100) return alert('La nota debe estar entre 0 y 100');

  const body = { registro, id_materia, nota };
  await fetch('/api/notas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  $('notaValor').value = '';
  await refreshAll();
}

async function deleteNota(id) {
  if (!confirm('Eliminar nota?')) return;
  await fetch(`/api/notas/${id}`, { method: 'DELETE' });
  await refreshAll();
}

function enableEditAlumno(tr, alumno) {
  tr.innerHTML = `
    <td><input type="number" id="edit_reg" value="${alumno.registro}" disabled></td>
    <td><input type="text" id="edit_nombre" value="${alumno.nombre}"></td>
    <td><input type="text" id="edit_apaterno" value="${alumno.apaterno || ''}"></td>
    <td><input type="text" id="edit_amaterno" value="${alumno.amaterno || ''}"></td>
    <td><input type="text" id="edit_grupo" value="${alumno.grupo || ''}"></td>
    <td>
      <button class="action-btn action-save" title="Guardar"><i class="fa-solid fa-check"></i></button>
      <button class="action-btn action-cancel" title="Cancelar"><i class="fa-solid fa-xmark"></i></button>
    </td>
  `;

  tr.querySelector('.action-save').addEventListener('click', async () => {
    await updateAlumno(alumno.registro);
  });

  tr.querySelector('.action-cancel').addEventListener('click', () => {
    refreshAll();
  });
}

async function updateAlumno(registro) {
  const body = {
    nombre: $('edit_nombre').value.trim(),
    apaterno: $('edit_apaterno').value.trim(),
    amaterno: $('edit_amaterno').value.trim(),
    grupo: $('edit_grupo').value.trim()
  };

  await fetch(`/api/alumnos/${registro}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  refreshAll();
}


// --------------- EDITAR MATERIA ----------------
function enableEditMateria(tr, materia) {
  tr.innerHTML = `
    <td>${materia.id_materia}</td>
    <td><input type="text" id="edit_materiaNom" value="${materia.materia}"></td>
    <td><input type="text" id="edit_profesor" value="${materia.profesor || ''}"></td>
    <td><input type="number" id="edit_noAlumnos" value ="${materia.noAlumnos ?? ''}"</td>
    <td>
      <button class="action-btn action-save"><i class="fa-solid fa-check"></i></button>
      <button class="action-btn action-cancel"><i class="fa-solid fa-xmark"></i></button>
    </td>
  `;

  tr.querySelector('.action-save').addEventListener('click', async () => {
    await updateMateria(materia.id_materia);
  });

  tr.querySelector('.action-cancel').addEventListener('click', refreshAll);
}

async function updateMateria(id) {
  const body = {
    materia: $('edit_materiaNom').value.trim(),
    profesor: $('edit_profesor').value.trim(),
    noAlumnos: $('edit_noAlumnos').value.trim()
  };

  await fetch(`/api/materias/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  refreshAll();
}


// --------------- EDITAR NOTA ----------------
function enableEditNota(tr, nota, mapAl, mapMat) {
  tr.innerHTML = `
    <td>${nota.id_notas}</td>

    <td>
      <select id="edit_materiaSel">
        ${Array.from(mapMat).map(([id, nombre]) =>
    `<option value="${id}" ${id == nota.id_materia ? 'selected' : ''}>${nombre}</option>`
  ).join('')}
      </select>
    </td>

    <td>
      <select id="edit_alumnoSel">
        ${Array.from(mapAl).map(([reg, nombre]) =>
    `<option value="${reg}" ${reg == nota.registro ? 'selected' : ''}>${nombre}</option>`
  ).join('')}
      </select>
    </td>

    <td><input type="number" id="edit_notaVal" value="${nota.nota}"></td>

    <td>
      <button class="action-btn action-save"><i class="fa-solid fa-check"></i></button>
      <button class="action-btn action-cancel"><i class="fa-solid fa-xmark"></i></button>
    </td>
  `;

  tr.querySelector('.action-save').addEventListener('click', async () => {
    await updateNota(nota.id_notas);
  });

  tr.querySelector('.action-cancel').addEventListener('click', refreshAll);
}

async function updateNota(id) {
  const body = {
    registro: Number($('edit_alumnoSel').value),
    id_materia: Number($('edit_materiaSel').value),
    nota: Number($('edit_notaVal').value)
  };

  if (body.nota < 0 || body.nota > 100) return alert('La nota debe estar entre 0 y 100');

  await fetch(`/api/notas/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  refreshAll();
}

// ---------- REPORTE ----------
async function loadReportFor(registro) {
  if (!registro) {
    // clear report
    $('repRegistro').value = '';
    $('repGrupo').value = '';
    $('repNombre').value = '';
    $('repApellidos').value = '';
    $('promValue').textContent = '--';
    const tbody = q('#reporteTable tbody');
    tbody.innerHTML = '';
    return;
  }
  // get alumno details
  const alRes = await fetch('/api/alumnos');
  const alumnos = await alRes.json();
  const alumno = alumnos.find(a => Number(a.registro) === Number(registro));
  if (alumno) {
    $('repRegistro').value = alumno.registro;
    $('repGrupo').value = alumno.grupo || '';
    $('repNombre').value = alumno.nombre || '';
    $('repApellidos').value = `${alumno.apaterno || ''} ${alumno.amaterno || ''}`;
  } else {
    $('repRegistro').value = '';
    $('repGrupo').value = '';
    $('repNombre').value = '';
    $('repApellidos').value = '';
  }

  // promedio via endpoint
  try {
    const promRes = await fetch(`/api/promedios/${registro}`);
    const promData = await promRes.json();
    const prom = promData.promedio ?? null;
    $('promValue').textContent = prom ? Number(prom).toFixed(2) : '--';
  } catch (e) {
    console.error(e);
    $('promValue').textContent = '--';
  }

  // notas del alumno
  const notasRes = await fetch('/api/notas');
  const notas = await notasRes.json();
  const materiasRes = await fetch('/api/materias');
  const materias = await materiasRes.json();
  const mapAl = new Map(alumnos.map(x => [x.registro, `${x.nombre} ${x.apaterno || ''} ${x.amaterno || ''}`]));
  const mapMat = new Map(materias.map(m => [m.id_materia, m.materia]));

  const tbody = q('#reporteTable tbody');
  tbody.innerHTML = '';
  notas.filter(n => Number(n.registro) === Number(registro)).forEach(n => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${n.id_notas}</td>
      <td>${mapMat.get(n.id_materia) || n.id_materia}</td>
      <td class="${n.nota < MIN_APROBATORIA ? 'reprobado' : ''}">${n.nota}</td>
    `;
    tbody.appendChild(tr);
  });
}

// ---------- REFRESH ----------
async function refreshAll() {
  await loadConfig();
  await Promise.all([loadAlumnos(), loadMaterias(), loadNotas()]);
}

// ---------- EVENTS ----------
document.getElementById('btnAddAlumno').addEventListener('click', addAlumno);
document.getElementById('btnAddMateria').addEventListener('click', addMateria);
document.getElementById('btnAddNota').addEventListener('click', addNota);

document.getElementById('reporteAlumnoSelect')
  .addEventListener('change', (e) => {
    loadReportFor(e.target.value);
  });

document.getElementById('searchAlumno').addEventListener('input', (e) => {
  loadAlumnos(e.target.value);
});

document.getElementById('searchMateria').addEventListener('input', (e) => {
  loadMaterias(e.target.value, $('filterMateriaGrupo').value);
});

document.getElementById('filterMateriaGrupo').addEventListener('input', (e) => {
  loadMaterias($('searchMateria').value, e.target.value);
});

document.getElementById('btnSaveConfig').addEventListener('click', async () => {
  const val = $('configMinAprob').value;
  if (!val) return;
  await fetch('/api/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clave: 'min_aprobatoria', valor: val })
  });
  alert('Configuración guardada');
  await refreshAll();
});

document.getElementById('btnAssignGroup').addEventListener('click', async () => {
  const grupo = $('assignGrupo').value.trim();
  const id_materia = $('assignMateriaSel').value;

  if (!grupo || !id_materia) return alert('Ingresa grupo y selecciona materia');

  if (!confirm(`¿Asignar materia a todos los alumnos del grupo ${grupo}?`)) return;

  try {
    const res = await fetch('/api/asignar-grupo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ grupo, id_materia })
    });
    const data = await res.json();
    if (res.ok) {
      alert(data.message);
      refreshAll();
    } else {
      alert('Error: ' + data.error);
    }
  } catch (e) {
    console.error(e);
    alert('Error al asignar');
  }
});

refreshAll();
