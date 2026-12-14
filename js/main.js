import { createScene } from './scene.js';


function tileBorder() {
  const c = document.createElement('canvas');
  const n = 9, s = 4;
  c.width = c.height = n * s;
  const g = c.getContext('2d');
  g.fillStyle = '#1f1916';
  g.fillRect(0, 0, c.width, c.height);
  const stones = ['#8e1f1f', '#5e1414', '#b3282a', '#8e1f1f', '#d9a93e', '#e9b44c'];
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const ring = Math.min(x, y, n - 1 - x, n - 1 - y);
      g.fillStyle = ring === 1 ? (rnd() < 0.8 ? '#d9a93e' : '#f6d27a') : stones[Math.floor(rnd() * 4)];
      g.fillRect(x * s + 0.5, y * s + 0.5, s - 1, s - 1);
    }
  }
  document.documentElement.style.setProperty('--tile-border', `url(${c.toDataURL()})`);
}
tileBorder();


const btn = document.querySelector('.menu-btn');
const menu = document.getElementById('menu');
btn.addEventListener('click', () => {
  const open = menu.classList.toggle('open');
  btn.setAttribute('aria-expanded', String(open));
});
menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
  menu.classList.remove('open');
  btn.setAttribute('aria-expanded', 'false');
}));



const PROJECTS = [
  { id: 'mydianoia', num: 'I', place: 'Het tempeleiland', title: 'Mydianoia', tag: 'Eigen project',
    text: 'Een filosofie-quiz website die live staat. Bezoekers beantwoorden vragen en zien welke denkers bij hen passen.',
    tech: 'Web · JavaScript', link: 'https://mydianoia.com', linkText: 'Bekijk live' },
  { id: 'plantpal', num: 'II', place: 'De groene rots', title: 'PlantPal', tag: 'Schoolopdracht · MINOR2',
    text: 'Een app in React Native (Expo) die bijhoudt wanneer je planten water nodig hebben. Met SQLite-database, camera, trillen, geluid en een lichtmeter.',
    tech: 'React Native · Expo · SQLite' },
  { id: 'crud', num: 'III', place: 'Het aquaduct', title: 'Films CRUD-app', tag: 'Schoolopdracht · PROGRAM2',
    text: 'Een webapp in PHP en MySQL om films toe te voegen, te bewerken en te verwijderen, met controle van de invoer.',
    tech: 'PHP · MySQL' },
  { id: 'foodfreaks', num: 'IV', place: 'De stad met de koepel', title: 'GLR Food Freaks', tag: 'Schoolopdracht',
    text: 'Een receptenwebsite in PHP en MySQL met inloggen, registreren, een profiel en recepten beheren.',
    tech: 'PHP · MySQL', link: 'https://github.com/103459/glr-food-freaks', linkText: 'Code op GitHub' },
  { id: 'myths', num: 'V', place: 'Het schip', title: 'Myths and Legends', tag: 'Schoolopdracht · Engels',
    text: 'Een interactieve verhaalwebsite in het Engels, met keuzes, een spiegeltest en animaties.',
    tech: 'HTML · CSS · JavaScript', link: 'https://103459.stu.sd-lab.nl/engels2/Myths%20and%20Legends/', linkText: 'Bekijk live' },
  { id: 'mosaic', num: 'VI', place: 'De generaal', title: 'Mosaic Game (werktitel)', tag: 'Eigen project · in ontwikkeling',
    text: 'Een 3D-game in Godot in de stijl van een Romeins mozaïek. Deze portfoliosite gebruikt dezelfde stijl: de generaal, de arend, de rots en de gebouwen hier zijn de 3D-modellen uit de game.',
    tech: 'Godot' },
];

const card = document.getElementById('project-card');
const markers = document.getElementById('markers');
const list = document.querySelector('.project-list');
let world = null;
let current = null;

function openProject(id) {
  const p = PROJECTS.find((x) => x.id === id);
  if (!p) return;
  current = id;
  card.querySelector('.tag').textContent = `${p.place} · ${p.tag}`;
  card.querySelector('.num').textContent = p.num;
  card.querySelector('.title').textContent = p.title;
  card.querySelector('.text').textContent = p.text;
  card.querySelector('.tech').textContent = p.tech;
  const a = card.querySelector('.link');
  a.hidden = !p.link;
  if (p.link) { a.href = p.link; a.textContent = p.linkText; }
  card.hidden = false;
  document.body.classList.add('exploring');
  world?.focus(id);
}

function closeProject() {
  current = null;
  card.hidden = true;
  document.body.classList.remove('exploring');
  world?.focus(null);
}

PROJECTS.forEach((p) => {
  const b = document.createElement('button');
  b.className = 'chip';
  b.innerHTML = `<span class="c-num">${p.num}</span> ${p.title.replace(' (werktitel)', '')}`;
  b.addEventListener('click', () => openProject(p.id));
  list.appendChild(b);
  const m = document.createElement('button');
  m.className = 'marker';
  m.tabIndex = -1;
  m.dataset.id = p.id;
  m.innerHTML = `<span class="m-num">${p.num}</span><span class="m-name">${p.title.replace(' (werktitel)', '')}</span>`;
  m.addEventListener('click', () => openProject(p.id));
  markers.appendChild(m);
});
card.querySelector('.close').addEventListener('click', closeProject);
card.querySelector('.back').addEventListener('click', closeProject);
card.querySelector('.next').addEventListener('click', () => {
  const i = PROJECTS.findIndex((x) => x.id === current);
  openProject(PROJECTS[(i + 1) % PROJECTS.length].id);
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && current) closeProject(); });

function placeMarkers(pos, view, focus) {

  const show = Math.abs(view - 2) < 0.35;
  markers.classList.toggle('shown', show || !!focus);
  for (const m of markers.children) {
    const p = pos[m.dataset.id];
    const visible = p.on && (!focus || focus === m.dataset.id);
    m.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
    m.classList.toggle('off', !visible);
    m.classList.toggle('active', focus === m.dataset.id);
  }
}

const loader = document.getElementById('loader');
const pct = document.getElementById('loader-pct');
const sections = [...document.querySelectorAll('main section')];

function viewFromScroll() {

  const mid = window.scrollY + window.innerHeight / 2;
  const centres = sections.map((s) => s.offsetTop + s.offsetHeight / 2);
  if (mid <= centres[0]) return 0;
  for (let i = 0; i < centres.length - 1; i++) {
    if (mid < centres[i + 1]) {
      const f = (mid - centres[i]) / (centres[i + 1] - centres[i]);
      const e = Math.min(1, Math.max(0, (f - 0.2) / 0.6));
      return i + e * e * (3 - 2 * e);
    }
  }
  return centres.length - 1;
}

try {
  const scene = await createScene(document.getElementById('scene'), (p) => { pct.textContent = `${Math.round(p * 100)}%`; });
  const update = () => scene.setView(viewFromScroll());
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    scene.setMouse(e.clientX / window.innerWidth - 0.5, 0.5 - e.clientY / window.innerHeight);
  });
  world = scene;
  scene.onFrame(placeMarkers);

  let downAt = null;
  window.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  window.addEventListener('click', (e) => {
    if (e.target.closest('a, button, .card, .nav, footer')) return;
    if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const id = scene.pick(e.clientX, e.clientY);
    if (id) openProject(id);
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.target.closest('a, button, .card, .nav')) return;
    document.body.style.cursor = scene.pick(e.clientX, e.clientY) ? 'pointer' : '';
  });
  update();
  scene.start();
  loader.classList.add('done');
} catch (err) {
  console.error(err);
  loader.querySelector('p').textContent = 'De 3D-scène kan hier niet laden. De tekst staat hieronder.';
  setTimeout(() => loader.classList.add('done'), 1800);
}
