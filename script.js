import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// =========================================================
// CONFIGURAÇÃO E CATÁLOGO DE BLOCOS
// =========================================================
const GRID_SIZE = 32;
const CELL = 1; // tamanho de cada célula em unidades 3D

const CATALOG = {
    // GERADORES (produção em FE/s)
    gen_calor:     { name:'Gerador de Calor',  type:'generator', prod:75.00,    color:0xe74c3c, height:0.8 },
    gen_eolico:    { name:'Gerador Eólico',    type:'generator', prod:150.00,   color:0x3498db, height:1.6 },
    gen_solar:     { name:'Gerador Solar',     type:'generator', prod:17.80,    color:0xf1c40f, height:0.3 },
    gen_solar_adv: { name:'Solar Avançado',    type:'generator', prod:105.60,   color:0xf39c12, height:0.4 },

    // BATERIAS (capacidade FE, transmissão FE/s)
    bat_basica:    { name:'Bateria Básica',    type:'battery', cap:1.6e6,   trans:1.6e3,   color:0x27ae60, height:0.7 },
    bat_avancada:  { name:'Bateria Avançada',  type:'battery', cap:6.4e6,   trans:6.4e3,   color:0x16a085, height:0.9 },
    bat_elite:     { name:'Bateria Elite',     type:'battery', cap:25.6e6,  trans:25.6e3,  color:0x8e44ad, height:1.1 },
    bat_ultimate:  { name:'Bateria Ultimate',  type:'battery', cap:102.4e6, trans:102.4e3, color:0xc0392b, height:1.4 },

    // CABOS (transmissão FE/s)
    cabo_universal:{ name:'Cabo Universal',    type:'cable', trans:3.2e3,    color:0x95a5a6, height:0.15 },
    cabo_avancado: { name:'Cabo Avançado',     type:'cable', trans:51.2e3,   color:0x7f8c8d, height:0.15 },
    cabo_elite:    { name:'Cabo Elite',        type:'cable', trans:409.6e3,  color:0x9b59b6, height:0.15 },
    cabo_ultimate: { name:'Cabo Ultimate',     type:'cable', trans:3.27e6,   color:0xd35400, height:0.15 },

    tool_remove:   { name:'Remover', type:'tool', color:0x000000 }
};

// =========================================================
// LÓGICA 2D - GRID
// =========================================================
class Grid {
    constructor(size) {
        this.size = size;
        // matriz 2D armazenando o id do bloco em cada célula
        this.cells = Array.from({length:size}, () => Array(size).fill(null));
    }
    inBounds(x,z) { return x>=0 && z>=0 && x<this.size && z<this.size; }
    get(x,z)      { return this.inBounds(x,z) ? this.cells[x][z] : null; }
    set(x,z,id)   { if(this.inBounds(x,z)) this.cells[x][z] = id; }
    clear(x,z)    { if(this.inBounds(x,z)) this.cells[x][z] = null; }

    // Itera todas as células ocupadas
    *each() {
        for (let x=0; x<this.size; x++)
            for (let z=0; z<this.size; z++)
                if (this.cells[x][z]) yield { x, z, id:this.cells[x][z] };
    }
}

// =========================================================
// SISTEMA DE ENERGIA
// =========================================================
class EnergySystem {
    constructor(grid) {
        this.grid = grid;
        this.stored = 0;
        this.totalProd = 0;
        this.totalCap = 0;
        this.totalTrans = 0;
    }
    recompute() {
        let prod=0, cap=0, trans=0;
        for (const {id} of this.grid.each()) {
            const def = CATALOG[id]; if (!def) continue;
            if (def.type === 'generator') prod += def.prod;
            else if (def.type === 'battery') { cap += def.cap; trans += def.trans; }
            else if (def.type === 'cable') trans += def.trans;
        }
        this.totalProd = prod;
        this.totalCap = cap;
        this.totalTrans = trans;
    }
    tick(dt) {
        this.stored = Math.min(this.totalCap, this.stored + this.totalProd * dt);
    }
}

// =========================================================
// RENDERIZAÇÃO 3D (Three.js)
// =========================================================
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0e1a);
scene.fog = new THREE.Fog(0x0a0e1a, 40, 90);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth/window.innerHeight, 0.1, 500);
camera.position.set(GRID_SIZE*0.7, GRID_SIZE*0.8, GRID_SIZE*0.9);

const controls = new OrbitControls(camera, canvas);
controls.target.set(GRID_SIZE/2, 0, GRID_SIZE/2);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI/2 - 0.05;
controls.mouseButtons = {
    LEFT: null,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.ROTATE
};

// Iluminação
scene.add(new THREE.AmbientLight(0x6080a0, 0.5));
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(30, 50, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left = -GRID_SIZE;
sun.shadow.camera.right = GRID_SIZE;
sun.shadow.camera.top = GRID_SIZE;
sun.shadow.camera.bottom = -GRID_SIZE;
scene.add(sun);

// Plano do grid (chão)
const floorGeo = new THREE.PlaneGeometry(GRID_SIZE, GRID_SIZE);
const floorMat = new THREE.MeshStandardMaterial({ color:0x1a2030, roughness:0.9, metalness:0.1 });
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.rotation.x = -Math.PI/2;
floor.position.set(GRID_SIZE/2, 0, GRID_SIZE/2);
floor.receiveShadow = true;
scene.add(floor);

// Linhas do grid
const gridHelper = new THREE.GridHelper(GRID_SIZE, GRID_SIZE, 0x3a5070, 0x202838);
gridHelper.position.set(GRID_SIZE/2, 0.01, GRID_SIZE/2);
scene.add(gridHelper);

// Borda do mundo
const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(GRID_SIZE, 0.1, GRID_SIZE));
const edgeMat = new THREE.LineBasicMaterial({ color:0x6db8ff });
const edges = new THREE.LineSegments(edgeGeo, edgeMat);
edges.position.set(GRID_SIZE/2, 0.05, GRID_SIZE/2);
scene.add(edges);

// =========================================================
// FÁBRICA DE MESHES POR TIPO
// =========================================================
function buildMesh(id) {
    const def = CATALOG[id];
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
        color: def.color,
        roughness: 0.4,
        metalness: 0.6,
        emissive: def.color,
        emissiveIntensity: 0.15
    });

    if (def.type === 'cable') {
        const g = new THREE.BoxGeometry(0.9, def.height, 0.9);
        const m = new THREE.Mesh(g, mat);
        m.position.y = def.height/2;
        m.castShadow = m.receiveShadow = true;
        group.add(m);
    }
    else if (def.type === 'battery') {
        const g = new THREE.BoxGeometry(0.85, def.height, 0.85);
        const m = new THREE.Mesh(g, mat);
        m.position.y = def.height/2;
        m.castShadow = m.receiveShadow = true;
        group.add(m);
        // indicador luminoso
        const led = new THREE.Mesh(
            new THREE.BoxGeometry(0.6, 0.05, 0.1),
            new THREE.MeshStandardMaterial({color:0x00ffaa, emissive:0x00ffaa, emissiveIntensity:1.5})
        );
        led.position.set(0, def.height-0.1, 0.43);
        group.add(led);
    }
    else if (def.type === 'generator') {
        if (id === 'gen_eolico') {
            // base
            const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.15,def.height,12), mat);
            base.position.y = def.height/2;
            base.castShadow = true;
            group.add(base);
            // hélices
            const blades = new THREE.Group();
            for (let i=0;i<3;i++){
                const bl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.1),
                    new THREE.MeshStandardMaterial({color:0xeeeeee}));
                bl.position.y = 0.25;
                bl.rotation.z = (i*Math.PI*2)/3;
                bl.position.x = Math.sin((i*Math.PI*2)/3)*0.25;
                bl.position.y = def.height + Math.cos((i*Math.PI*2)/3)*0.25;
                blades.add(bl);
            }
            blades.userData.spin = true;
            group.add(blades);
            group.userData.blades = blades;
        }
        else if (id === 'gen_solar' || id === 'gen_solar_adv') {
            const panel = new THREE.Mesh(
                new THREE.BoxGeometry(0.9, def.height, 0.9),
                new THREE.MeshStandardMaterial({color:def.color, metalness:0.8, roughness:0.2, emissive:def.color, emissiveIntensity:0.3})
            );
            panel.position.y = def.height/2 + 0.1;
            panel.rotation.x = -0.3;
            panel.castShadow = true;
            group.add(panel);
            const stand = new THREE.Mesh(new THREE.BoxGeometry(0.1,0.2,0.1), new THREE.MeshStandardMaterial({color:0x444}));
            stand.position.y = 0.1;
            group.add(stand);
        }
        else { // calor
            const g = new THREE.CylinderGeometry(0.4, 0.4, def.height, 16);
            const m = new THREE.Mesh(g, mat);
            m.position.y = def.height/2;
            m.castShadow = true;
            group.add(m);
            const top = new THREE.Mesh(
                new THREE.SphereGeometry(0.2, 12, 12),
                new THREE.MeshStandardMaterial({color:0xffaa00, emissive:0xff5500, emissiveIntensity:1.2})
            );
            top.position.y = def.height + 0.1;
            group.add(top);
        }
    }
    return group;
}

// =========================================================
// CONTROLE DE BLOCOS NA CENA
// =========================================================
const grid = new Grid(GRID_SIZE);
const energy = new EnergySystem(grid);
const meshMap = new Map(); // "x,z" -> Object3D
const animatedMeshes = []; // para animações (eólico)

function cellKey(x,z) { return `${x},${z}`; }

function gridToWorld(x,z) {
    return { x: x + 0.5, z: z + 0.5 };
}

function place(x, z, id) {
    if (!grid.inBounds(x,z) || grid.get(x,z)) return false;
    grid.set(x,z,id);
    const m = buildMesh(id);
    const w = gridToWorld(x,z);
    m.position.set(w.x, 0, w.z);
    scene.add(m);
    meshMap.set(cellKey(x,z), m);
    if (m.userData.blades) animatedMeshes.push(m);
    energy.recompute();
    updateHUD();
    return true;
}

function remove(x, z) {
    if (!grid.get(x,z)) return false;
    const m = meshMap.get(cellKey(x,z));
    if (m) {
        scene.remove(m);
        const idx = animatedMeshes.indexOf(m);
        if (idx>=0) animatedMeshes.splice(idx,1);
        m.traverse(o=>{ if(o.geometry) o.geometry.dispose(); if(o.material) o.material.dispose(); });
        meshMap.delete(cellKey(x,z));
    }
    grid.clear(x,z);
    energy.recompute();
    updateHUD();
    return true;
}

// =========================================================
// SELEÇÃO E PREVIEW (GHOST)
// =========================================================
let selectedId = null;
let ghost = null;

const palette = document.getElementById('palette');
palette.querySelectorAll('.item').forEach(btn => {
    btn.addEventListener('click', () => {
        palette.querySelectorAll('.item').forEach(b=>b.classList.remove('active'));
        btn.classList.add('active');
        selectedId = btn.dataset.id;
        document.getElementById('selected-name').textContent = CATALOG[selectedId].name;
        rebuildGhost();
    });
});

function rebuildGhost() {
    if (ghost) { scene.remove(ghost); ghost = null; }
    if (!selectedId || selectedId === 'tool_remove') return;
    ghost = buildMesh(selectedId);
    ghost.traverse(o => {
        if (o.material) {
            o.material = o.material.clone();
            o.material.transparent = true;
            o.material.opacity = 0.5;
        }
    });
    scene.add(ghost);
}

// =========================================================
// RAYCAST E INTERAÇÃO COM MOUSE
// =========================================================
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let hoverCell = null;

function updateMouseFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
}

function pickCell() {
    raycaster.setFromCamera(mouse, camera);
    const hit = raycaster.intersectObject(floor)[0];
    if (!hit) return null;
    const x = Math.floor(hit.point.x);
    const z = Math.floor(hit.point.z);
    if (!grid.inBounds(x,z)) return null;
    return { x, z };
}

canvas.addEventListener('mousemove', (ev) => {
    updateMouseFromEvent(ev);
    hoverCell = pickCell();
    if (ghost && hoverCell) {
        const w = gridToWorld(hoverCell.x, hoverCell.z);
        ghost.position.set(w.x, 0, w.z);
        ghost.visible = !grid.get(hoverCell.x, hoverCell.z);
    } else if (ghost) ghost.visible = false;
});

canvas.addEventListener('mousedown', (ev) => {
    if (ev.button !== 0) return; // só botão esquerdo
    updateMouseFromEvent(ev);
    const cell = pickCell();
    if (!cell || !selectedId) return;

    if (selectedId === 'tool_remove') remove(cell.x, cell.z);
    else place(cell.x, cell.z, selectedId);
});

window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
        selectedId = null;
        if (ghost) { scene.remove(ghost); ghost = null; }
        palette.querySelectorAll('.item').forEach(b=>b.classList.remove('active'));
        document.getElementById('selected-name').textContent = 'Nenhum';
    }
});

// =========================================================
// HUD
// =========================================================
function fmt(v) {
    if (v >= 1e6) return (v/1e6).toFixed(2) + ' MFE';
    if (v >= 1e3) return (v/1e3).toFixed(2) + ' KFE';
    return v.toFixed(2) + ' FE';
}
function fmtRate(v) { return fmt(v) + '/s'; }

function updateHUD() {
    document.getElementById('stat-energy').textContent = fmt(energy.stored);
    document.getElementById('stat-prod').textContent = fmtRate(energy.totalProd);
    document.getElementById('stat-cap').textContent = fmt(energy.totalCap);
    document.getElementById('stat-trans').textContent = fmtRate(energy.totalTrans);
}

// =========================================================
// LOOP PRINCIPAL
// =========================================================
let lastTime = performance.now();
function animate() {
    requestAnimationFrame(animate);
    const now = performance.now();
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    // animar hélices dos eólicos
    for (const m of animatedMeshes) {
        if (m.userData.blades) m.userData.blades.rotation.y += dt * 4;
    }

    // tick do sistema de energia
    energy.tick(dt);
    updateHUD();

    controls.update();
    renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth/window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

updateHUD();
animate();
