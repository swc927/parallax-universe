import { aquariumView } from './aquarium.js';
import { swimmerKinds } from './tank-life.js';
import { marineLog, oceans, serial } from './marine-log.js';
import { CHALLENGER, BASIN, STOPS, zone } from './trench.js';
import { pairView } from './pair-view.js';
import { oceanWorld } from './ocean.js';
import { reefView } from './reef.js';
import { lifeLedger } from './life-ledger.js';
import { fieldLife } from './field-life.js';
import { habitatView } from './habitat.js';
import { conditions, cycleWeather } from './atmosphere.js';
import { arsenal, plasmaSound, silenceImpacts } from './arsenal.js';
import { planetfall } from './planetfall.js';
import { recovery } from './recovery.js';
import { contactFrame, intersectsWorld, throughView } from './entry.js';
import { systemView } from './overview.js';
import { beamControl } from './beam.js';
import { planetView, surfaceFrame, offsetFrame, relativeFrame } from './globe.js';
import { lights } from './shiplight.js';
import { nextStop, transfer, flightTime } from './transfers.js';
import { eras, eraMenu } from './eras.js';
import { coursePanel, passingField, systemOf } from './navigation.js';
import { localPilot } from './lowflight.js';
import { cockpit } from './cockpit.js';
import { skyGuide } from './companions.js';
import { landingGear } from './gear.js';
import { drive, orbitSpeed, ORBIT_RATE } from './drive.js';
import { inspectionRoom } from './inspection.js';
import * as T from 'three';
import { catalog, LY } from './catalog.js';
import {
  animateSystem,
  simulationDate,
  transitField,
  spaceScene,
  compose,
  V,
  bodies,
  lightAt,
  clamp,
  distLabel,
  pi,
  tex,
} from './space.js';
import { makeCraft, ships } from './craft.js';
import { icon, badge } from './icons.js';
import { siteScene } from './land.js';

const $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s));
const button = (a, s, i = '', css = 'glass') =>
  '<button class="pill ' + css + '" data-a="' + a + '">' + (i ? icon(i) : '') + s + '</button>';
const row = (s, v) => '<div class="detail"><div>' + s + '</div><span>' + v + '</span></div>';
const keys = (s) =>
  s
    .split(' ')
    .map((s) => '<kbd>' + s + '</kbd>')
    .join('');
const hints = (s) =>
  s.map(([k, d]) => '<span>' + (k === 'Mouse' ? icon('mouse') : keys(k)) + d + '</span>').join('');
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
let renderer;
try {
  renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  $('#loading small').textContent =
    'WebGL 2 is unavailable. Enable hardware acceleration and reopen.';
  throw e;
}
renderer.domElement.id = 'viewport';
document.body.prepend(renderer.domElement);
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.setPixelRatio(Math.min(1.55, devicePixelRatio));
const cam = new T.PerspectiveCamera(54, innerWidth / innerHeight, 0.1, 300000);
cam.rotation.order = 'YXZ';
$('#loading small').textContent = 'Building the star field';
const shipLights = lights(),
  aimBeam = beamControl($('#hud'), () => {
    capture.releaseView();
    if (ocean) ocean.target = null;
    if (flying() && !first && !globe.active) pitch = pitch < -0.55 ? -0.19 : -0.98;
  });
const guns = arsenal(
  $('#hud'),
  reduce,
  (kind) => {
    if (sound && ctx && !document.hidden) plasmaSound(ctx, kind);
  },
  notice,
  () => {
    // When looking straight down, raise the local camera for the approaching flight.
    if (site && pitch < -0.23) pitch = -0.12;
  },
);
const globe = planetView(renderer);
const overview = systemView(
  renderer,
  (b) => {
    closeMap();
    depart(b);
  },
  closeMap,
  reduce,
);
let ocean = null,
  plunge = false,
  crossing = 0;
let origin,
  base,
  localPilotView = false,
  climbTime = 0;
function openMap() {
  if (site || transition || boot || mod || overview.active) return;
  resetKeys();
  $('#hud').hidden = true;
  $('#notice').style.opacity = 0;
  overview.open(pos, dest, ships[model][4], performance.now());
}
function closeMap() {
  if (!overview.active) return;
  overview.close();
  resetKeys();
  zoom = 1;
  $('#hud').hidden = hide;
  last = 0;
  readAt = -1000;
}
const scene = spaceScene(),
  fleet = [],
  key = new T.DirectionalLight(0xfff2d9, 3.2),
  fill = new T.DirectionalLight(0xe4f5ff, 1.24);
fill.position.set(2, 1, 2);
scene.add(key, fill, new T.HemisphereLight(0xaed3ff, 0x445776, 0.84));
const streaks = transitField();
scene.add(streaks);
const course = coursePanel(),
  passing = passingField(scene);
let era = eras[0];
const flying = () => !!site?.local.active;
const siteName = (b) => (b.i === 0 ? era.name : b.site);

const envMap = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType });
const probe = new T.CubeCamera(0.1, 300000, envMap);
const pos = V(),
  vel = V(),
  held = new Set(),
  stick = V();
let dest = bodies.earth,
  site,
  model = 0,
  ship,
  mod = '',
  transition = null,
  orbit = false,
  first = false,
  hide = false,
  yaw = 0,
  pitch = 0,
  drag = null,
  boost = 1,
  zoom = 1,
  sim = 0,
  travelTime = 0,
  probeAt = -10,
  timer,
  ctx,
  hum,
  amp,
  sound = false;
const journal = (() => {
  try {
    return JSON.parse(localStorage.getItem('parallax-1')) || {};
  } catch {
    return {};
  }
})();
function record(id, status = 1) {
  journal[id] = Math.max(journal[id] || 0, status);
  try {
    localStorage.setItem('parallax-1', JSON.stringify(journal));
  } catch {}
}
function notice(s) {
  clearTimeout(timer);
  $('#notice').textContent = s;
  $('#notice').style.opacity = 1;
  timer = setTimeout(() => ($('#notice').style.opacity = 0), 2300);
}
const controls = { x: 0, y: 0, z: 0 };
let guided = null,
  forwardTime = 0,
  canAssist = true,
  searchlight = false;
let diving = false,
  throughAt = 0,
  settleTime = 0;
const suggested = () => course.lock || nextStop(dest, bodies);
function stopTransfer() {
  if (!guided) return;
  guided = null;
  vel.setScalar(0);
  cruise = burn = false;
  document.body.classList.remove('guiding');
  forwardTime = 0;
  canAssist = false;
  refresh();
}
function depart(target, mode = 'pilot') {
  if (site || transition || !target) return;
  if (mod) closePanel();
  if (orbit) orbitToggle();
  if (guided) stopTransfer();
  if (diving) disengage();
  const distance = pos.distanceTo(target.pos);
  if (
    distance <
    target.r *
      (target.id === 'sgr'
        ? 8
        : target.id === 'saturn'
          ? 4.9
          : target.deep
            ? 3.6
            : target.star
              ? 3.3
              : 2.75)
  ) {
    dest = target;
    record(target.id);
    course.lock = null;
    vel.setScalar(0);
    heading(dest.pos.clone().sub(pos));
    refresh();
    return notice('Already at ' + target.name + ' · O to orbit');
  }
  vel.setScalar(0);
  course.lock = target;
  guided = transfer(dest, target, pos, ships[model][4], catalog);
  guided.mode = mode;
  guided.startView = cam.quaternion.clone();
  cruise = mode === 'pilot';
  zoom = 1;
  forwardTime = 0;
  document.body.classList.add('guiding');
  refresh();
}
function updatePilot() {
  const route = $('#route'),
    name = $('#route-name'),
    time = $('#route-time');
  const target = suggested();
  const timeLeft = guided
    ? guided.remaining
    : flightTime(pos.distanceTo(target.pos), ships[model][4]);
  name.textContent = guided ? 'Brake' : 'Fly to ' + target.name;
  time.textContent = (guided ? '' : '≈ ') + Math.ceil(timeLeft) + ' s';
  route.style.setProperty('--progress', (guided ? guided.fraction * 100 : 0) + '%');
  route.title = guided
    ? 'Stop guided flight (P or Space)'
    : 'Fly to ' + target.name + ' (P) · G to choose a destination';
  route.dataset.to = target.id;
  route.setAttribute('aria-pressed', String(!!guided));
  if (diving) {
    name.textContent = 'Brake';
    route.title = 'Stop surface approach (Space)';
    route.dataset.to = dest.id;
    route.setAttribute('aria-pressed', 'true');
    time.textContent = 'Surface';
    $('#bearing small').textContent = 'Descending';
    return;
  }
  if (guided) {
    $('#bearing').title = 'Following ' + target.name + ' · Space to brake';
    $('#bearing').setAttribute('aria-label', 'Following ' + target.name);
    $('#bearing small').textContent =
      guided.fraction < 0.16 ? 'Departing' : guided.fraction > 0.73 ? 'Approach' : 'In transit';
  }
}
let inspection,
  cabin,
  cruise = false,
  burn = false;
function disengage() {
  if (diving) {
    if (course.lock === dest) course.lock = null;
    guns.enable(!transition && !guided && !site);
  }
  diving = false;
  throughAt = 0;
  cruise = burn = false;
  cabin?.reset();
}
function brake() {
  plunge = false;
  if (ocean) {
    if (ocean.transfer) {
      ocean.transfer = 0;
      $('#waterline').style.opacity = 0;
    }
    ocean.target = ocean.visit = null;
    ocean.drive.brake();
  }
  if (globe.active) globe.stop();
  stopTransfer();
  site?.local.stop();
  disengage();
  if (orbit) orbitToggle();
  vel.setScalar(0);
}
function gearChange(multiplier) {
  if (flying() || globe.active) {
    const loc = site.local;
    loc.power = clamp(loc.power * multiplier, 0.25, 2);
    notice('Local flight speed ×' + loc.power);
    return;
  }
  boost = clamp(boost * multiplier, 0.125, 32);
  notice('Flight speed ×' + boost);
}
const gear = [];
const modelFor = (i) => (fleet[i] ??= makeCraft(i));
function deploy(t) {
  const legs = gear[model];
  if (!legs) return;
  legs.visible = t > 0.01;
  legs.scale.y = Math.max(0.005, t);
}
function inspect() {
  if (transition || boot) return;
  closePanel();
  inspection ??= inspectionRoom(renderer, modelFor, choose, closePanel);
  $('#hud').hidden = true;
  $('#notice').style.opacity = 0;
  mod = 'inspect';
  inspection.open(model);
}
function choose(i) {
  disengage();
  if (ship) ship.removeFromParent();
  model = i;
  ship = modelFor(i);
  ship.name = ships[i][0];
  (site?.env || scene).add(ship);
  $('#badge').innerHTML = badge(i);
  $('#craft strong').textContent = ships[i][0];
  if (site) {
    if (!gear[i]) {
      gear[i] = landingGear(i);
      gear[i].name = 'Landing gear';
      ship.add(gear[i]);
    }
    deploy(1);
    ship.scale.setScalar(1);
    site.setCraft(i, ship);
    if (ocean) {
      ocean.scene.add(ship);
      deploy(0);
    }
    ship.position.copy(site.local.anchor);
    ship.rotation.set(0, site.local.hdg, 0);
    ship.visible = true;
  }
}
function resize() {
  cam.aspect = innerWidth / innerHeight;
  cam.fov = site ? 67 : cam.aspect < 0.95 ? 70 : 54;
  cam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
resize();
window.addEventListener('resize', resize);
function heading(v) {
  v.normalize();
  yaw = Math.atan2(-v.x, -v.z);
  pitch = Math.asin(clamp(v.y, -1, 1));
  cam.rotation.set(pitch, yaw, 0, 'YXZ');
}
function spawn(b) {
  guns.clear();
  stopTransfer();
  canAssist = true;
  forwardTime = 0;
  passing.reset();
  course.lock = null;
  dest = b;
  orbit = false;
  disengage();
  zoom = 1;
  vel.set(0, 0, 0);
  probeAt = -20;
  record(b.id);
  let delta = V(cam.aspect < 0.85 ? -0.28 : -0.45, cam.aspect < 0.85 ? 0.01 : 0.071, 1).normalize();
  if (b.i > 0 && b.i < 9) {
    // Preserve the direction of sunlight and choose a half-lit approach.
    const l = lightAt(b),
      up = V(0, 1, 0);
    delta.crossVectors(l, up).normalize().addScaledVector(l, 0.35).normalize();
    delta.y += 0.16;
    delta.normalize();
  }
  const range =
    b.r *
    (b.i === 6
      ? 5
      : b.id === 'sgr'
        ? 7.6
        : b.deep
          ? 3.4
          : b.star
            ? 3.15
            : cam.aspect < 0.85
              ? 2.76
              : 2.55);
  pos.copy(b.pos).addScaledVector(delta, range);
  heading(delta.clone().negate());
  if (b.i === 0) {
    yaw = pitch = 0;
  } else {
    yaw += cam.aspect < 0.85 ? 0.19 : 0.32;
    pitch += 0.035;
  }
  cam.rotation.set(pitch, yaw, 0, 'YXZ');
  cam.position.set(0, 0, 0);
  refresh();
}
function orbitToggle() {
  stopTransfer();
  disengage();
  orbit = !orbit;
  vel.set(0, 0, 0);
  if (orbit) heading(dest.pos.clone().sub(pos));
  refresh();
}
function refresh() {
  let b = dest;
  const hand = !!(site && !flying() && !first && site.torch);
  aimBeam.show(searchlight || hand, hand && !searchlight);
  document.body.classList.toggle('submerged', !!ocean);
  document.body.classList.toggle('in-trench', !!ocean?.trench);
  $('#trench-link').hidden = !!ocean?.trench || dest.id !== 'earth';
  $('#sea-world').hidden = dest.id === 'earth';
  if (oceans[dest.id] && dest.id !== 'earth') {
    $('#sea-world strong').textContent = dest.name;
    $('#sea-world small').textContent = oceans[dest.id][2] + ' · Imagined ocean';
  }
  $('#section-depth').hidden = !ocean?.trench;
  $('#depth-list').hidden = true;
  $('#depth-open').setAttribute('aria-expanded', 'false');
  $('#ocean-hud').hidden = !ocean;
  guns.enable(
    !ocean && !transition && !guided && !diving && !globe.active && (!site || first || flying()),
  );
  const beam = $('#beam');
  $('#world-tools').prepend(beam);
  beam.setAttribute('aria-pressed', String(searchlight));
  beam.querySelector('span').textContent = searchlight ? 'Beam on' : 'Beam';
  beam.title = 'Underbody searchlight (T aboard or F2)';
  if (!site) updatePilot();
  $('#credit').textContent =
    b.id === 'orion'
      ? 'Orion · NASA, ESA, M. Robberto (Space Telescope Science Institute/ESA) and the Hubble Space Telescope Orion Treasury Project Team'
      : b.id === 'andromeda'
        ? 'GALEX · NASA/JPL/California Institute of Technology'
        : '';
  document.body.classList.toggle('landed', !!site);
  document.body.classList.toggle('seated', first);
  document.body.classList.toggle('flying', flying());
  $('#eras').hidden = b.id !== 'earth' || !!guided;
  $('#low').hidden = !site;
  $('#low').textContent = flying() ? 'Land here' : 'Fly here';
  $('[data-a=camera]').setAttribute(
    'aria-label',
    flying() ? 'Switch flight view' : site ? 'Board the spacecraft' : 'Enter the cockpit',
  );
  $('[data-a=camera]').title = flying()
    ? 'Switch flight view (C)'
    : site
      ? 'Board the spacecraft (C)'
      : 'Enter the cockpit (C)';
  $('#world').textContent = b.name;
  $('#world').classList.toggle('long', b.name.length > 7);
  $('#sector').textContent = site
    ? flying()
      ? 'Local flight'
      : b.giant
        ? 'Cloud station'
        : 'On foot'
    : b.group;
  $('#class').textContent = site
    ? site.regionName || siteName(b) + (b.i === 0 ? ' · ' + era.dates : ' · Simulation')
    : b.type;
  $('#unit').textContent = flying() ? 'Above ground' : b.deep ? 'Range' : 'Altitude';
  $('#actions').innerHTML = site
    ? button('low', flying() ? 'Land here' : 'Fly here', flying() ? 'land' : 'nav', 'primary') +
      (flying() ? button('seat', 'Cockpit', 'cam') : button('seat', 'Board', 'ufo')) +
      button('lift', 'To orbit', 'lift') +
      (flying() ? button('home', 'To pad') : button('return', 'To ship'))
    : (b.site
        ? button('land', 'Land', 'land', 'primary')
        : button('info', 'Discover', 'info', 'primary')) +
      button('orbit', orbit ? 'Stop orbit' : 'Orbit', 'orbit', orbit ? 'active glass' : 'glass');
  if (guided) {
    $('#unit').textContent = 'To arrival';
    $('#world').textContent = guided.to.name;
    $('#world').classList.toggle('long', guided.to.name.length > 7);
    $('#sector').textContent = 'Guided flight';
    $('#class').textContent = systemOf(guided.to);
    $('#actions').innerHTML =
      button('brake', 'Brake', 'nav', 'primary') + button('travel', 'Jump', 'orbit');
  }
  if (!first) $('#actions').append(beam);
  if (site && !first)
    $('#actions').insertAdjacentHTML(
      'beforeend',
      '<button class="glass pill" id="habitat-open" data-a="habitat" title="Walk inside the ship (Shift + H)">Habitat <b id="aboard-count">' +
        ledger.occupants.length +
        '</b></button>',
    );
  $('#trench-entry')?.remove();
  $('#ocean-entry')?.remove();
  $('#reef-inline')?.remove();
  $('#era-inline')?.remove();
  if (b.i !== 0 && oceans[b.id] && !guided)
    $('#telemetry').insertAdjacentHTML(
      'beforeend',
      '<button id="ocean-entry" data-a="ocean" class="glass" title="Explore an imagined ocean (Shift + O)">Ocean flight · Simulation</button>',
    );
  if (b.i === 0 && !guided)
    $('#telemetry').insertAdjacentHTML(
      'beforeend',
      '<button class="glass" data-a="eras" id="era-inline">' +
        icon('book') +
        'Earth eras · ' +
        (site ? era.zh : '地球時代') +
        '</button><button id="reef-inline" data-a="reef" class="glass" title="Explore the coral reef (Shift + U)">Reef dive</button><button id="ocean-entry" data-a="ocean" class="glass" title="Pilot your ship underwater (Shift + O)">Ocean flight</button><button id="trench-entry" class="glass" data-a="trench" title="Dive to Challenger Deep (Shift + M)">Mariana Trench</button>',
    );
  $('#hints').innerHTML = hints(
    flying()
      ? [
          ['W A S D', 'Fly'],
          ['Q E', 'Down / up'],
          ['B', 'Land'],
          ['C', 'View'],
          ['Space', 'Brake'],
        ]
      : site
        ? [
            ['W A S D', 'Walk'],
            ['Mouse', 'Look'],
            ['Shift', 'Run'],
            ['T', 'Torch'],
            ['C', 'Board'],
            ['B', 'Fly here'],
          ]
        : [
            ['W A S D', 'Fly'],
            ['Mouse', 'Look'],
            ['Shift', 'Boost'],
            ['Q E', 'Down / up'],
            ['C', 'Cockpit'],
          ],
  );
  $('#aim').style.display = site || first ? 'block' : 'none';
  $('#tag').hidden = !!site;
  if (site) {
    const weatherButton = $('#air-mode');
    weatherButton.hidden = b.weather === 'Vacuum' || !flying();
    weatherButton.innerHTML = icon('storm') + conditions(site) + ' <kbd>Y</kbd>';
    weatherButton.classList.toggle('active', site.weather);
    $('#site').innerHTML =
      '<small id="clock"></small><input id="phase" aria-label="Local time" type="range" min="0" max="999" value="' +
      site.phase * 1000 +
      '"><button data-a="cycle">' +
      (site.auto ? 'Pause cycle' : 'Run cycle') +
      '</button>' +
      (b.weather === 'Vacuum'
        ? '<small>Airless · No wind</small>'
        : '<button class="' +
          (site.weather ? 'active' : '') +
          '" title="Change weather (Y)" data-a="weather">' +
          icon('storm') +
          conditions(site) +
          '</button>') +
      button('torch', site.torch ? 'Light on' : 'Torch', 'sun', site.torch ? 'active' : '') +
      (b.i === 0
        ? ''
        : '<button class="' +
          (site.wildlife.visible ? 'active' : '') +
          '" data-a="life" title="' +
          site.species +
          ' · Imagined species and explorers">Imagined life ' +
          (site.wildlife.visible ? 'on' : 'off') +
          '</button>');
    $('#phase').oninput = (e) => {
      site.phase = Number(e.target.value) / 1000;
      site.auto = false;
      $('[data-a=cycle]').textContent = 'Run cycle';
    };
  }
}
function timeName(v) {
  const m = Math.floor(v * 1440);
  return [Math.floor(m / 60), m % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
function resetKeys() {
  guns.cancel();
  climbTime = settleTime = 0;
  disengage();
  held.clear();
  stick.setScalar(0);
  drag = null;
  $('#stick b').style.transform = 'none';
}
function closePanel() {
  if (mod === 'inspect') {
    inspection.close();
    $('#hud').hidden = hide;
  }
  mod = '';
  $('#modal').hidden = true;
  resetKeys();
  $$('nav button').forEach((b) => b.classList.toggle('active', b.dataset.a === 'fly'));
}
// Local terrain runs in metres near a tangent origin. Carry the tangent
// heading into spherical flight, and rebase at a remote descent to preserve
// sub-metre precision on every world, including the largest gas giants.
function locationNow() {
  const { x, z } = site.local.anchor;
  if (ocean) {
    const { offset, position } = ocean.drive;
    return offsetFrame(dest, origin, x + offset.x + position.x, z + offset.z + position.z, yaw);
  }
  return offsetFrame(dest, origin, x, z, site.local.hdg);
}
function coordinateLabel(p) {
  return (
    Math.abs(p.lat).toFixed(3) +
    '° ' +
    (p.lat < 0 ? 'S' : 'N') +
    '   ' +
    Math.abs(p.lon).toFixed(3) +
    '° ' +
    (p.lon < 0 ? 'W' : 'E')
  );
}
function loadRegion(region) {
  capture.reset(site);
  const { phase, auto, weather, snow, torch } = site;
  const power = site.local.power;
  shipLights.detach();
  site.dispose();
  origin = region || base;
  site = siteScene(dest, ship, era.id, region);
  Object.assign(site, { phase, auto, weather, snow, torch });
  site.local = localPilot(site);
  site.field = fieldLife(site, origin, ledger);
  site.local.power = power;
  site.env.environmentIntensity = 0.35;
  choose(model);
}
function togglePlanet() {
  if (!site || transition || mod || boot) return;
  capture.reset(site);
  guns.enable(false);
  aimBeam.show(searchlight);
  resetKeys();
  shipLights.detach();
  if (!globe.active) {
    const frame = locationNow();
    endDive(true);
    guns.enable(false);
    site.local.stop();
    localPilotView = first;
    if (hide) $('#hud').hidden = hide = false;
    $('#notice').style.opacity = 0;
    globe.open(dest, frame, site.phase, base);
    return;
  }
  const location = globe.close();
  const offset = relativeFrame(dest, origin, location);
  const home = relativeFrame(dest, base, location);
  const lastPos = locationNow();
  const phase = (site.phase + (location.lon - lastPos.lon) / 360 + 2) % 1;
  let projected = offset;
  if (Math.hypot(home.x, home.z) < 5000) {
    if (origin !== base) loadRegion(null);
    projected = home;
  } else if (Math.hypot(offset.x, offset.z) > 5000 || origin === base) {
    loadRegion({ lat: location.lat, lon: location.lon, heading: 0 });
    projected = relativeFrame(dest, origin, location);
  }
  site.phase = phase;
  first = localPilotView;
  const { x, z } = projected;
  site.prepare(x, z);
  const pilot = site.local;
  pilot.hdg = yaw = projected.yaw;
  pitch = -0.32;
  pilot.start();
  // Start above local obstructions, including when crossing a district.
  pilot.altitude = pilot.height = 26;
  pilot.anchor.set(
    x,
    Math.max(dest.i === 0 || site.openWater ? -1.15 : -Infinity, site.H(x, z)) +
      0.61 +
      site.clearance(x, z) +
      26,
    z,
  );
  if (dest.giant) pilot.anchor.y = 26.61;
  ship.visible = !first;
  readAt = -1000;
  refresh();
  notice(
    (site.isWater?.(x, z) ? 'Over water · Hold Q to dive' : site.regionName || siteName(dest)) +
      ' · ' +
      coordinateLabel(location),
  );
}

function overWater() {
  if (!flying() || ocean || !oceans[dest.id]) return false;
  const { x, z } = site.local.anchor;
  return site.isWater(x, z);
}
// The reef and Challenger Deep are separate destinations. A ship
// already in the water can transfer through the blue without relaunching.
$('#depth-list').innerHTML = STOPS.map(
  ([name, depth]) =>
    '<button data-depth="' +
    depth +
    '" id="depth-' +
    depth +
    '"><i></i>' +
    name +
    '<small>' +
    depth.toLocaleString('en-US') +
    ' m</small></button>',
).join('');
function diveTo(goal) {
  if (!ocean?.trench) return;
  resetKeys();
  $('#depth-list').hidden = true;
  $('#depth-open').setAttribute('aria-expanded', 'false');
  ocean.target = ocean.kind = null;
  ocean.drive.goDepth(goal);
  ocean.resume = goal;
  pitch = -0.28;
  instruments();
}
function trenchLaunch() {
  if (dest.id !== 'earth' || guided || transition) return;
  if (mod) closePanel();
  if (globe.active) togglePlanet();
  if (ocean?.trench) return diveTo(CHALLENGER);
  if (site?.tractor.busy) return notice('Finish the lift first');
  if (ocean) {
    if (ocean.transfer) return;
    resetKeys();
    ocean.drive.brake();
    ocean.target = null;
    ocean.transfer = 0.001;
    notice('Transferring to the Mariana Trench');
    return;
  }
  jump(dest, 'land');
  transition.impact = { frame: BASIN, phase: 0.45 };
  transition.ocean = transition.trench = true;
  $('#arrival').textContent = 'Mariana Trench';
  $('#travel').textContent = 'Descending to Challenger Deep';
}
function startPassage() {
  const depth = ocean.drive.depth;
  endDive();
  loadRegion({ ...BASIN, passage: true, trench: true });
  site.local.start();
  site.phase = 0.45;
  site.local.anchor.set(0, -1.53, 0);
  yaw = site.local.hdg = 0;
  enterOcean();
  ocean.drive.position.y = -Math.max(1, depth);
  wash();
}
function oceanLaunch() {
  if (!oceans[dest.id] || guided || transition) return;
  if (mod) closePanel();
  if (globe.active) togglePlanet();
  if (ocean) return;
  if (site?.tractor.busy) return notice('Finish the lift first');
  if (overWater()) {
    plunge = true;
    notice('Diving · Space to brake');
    return;
  }
  seaRoute(dest.id);
}
function seaRoute(key, visitor) {
  const trench = key === 'trench' || !!visitor?.at.trench;
  const b = bodies[key === 'trench' ? 'earth' : key];
  if (!b || !oceans[b.id]) return;
  if (visitor?.at.era) era = eras.find((e) => e.id === visitor.at.era) || era;
  const [lat, lon, title] = oceans[b.id];
  const frame = visitor
    ? offsetFrame(b, visitor.at, 0, 10)
    : trench
      ? BASIN
      : { lat, lon, heading: 0 };
  jump(b, 'land');
  transition.impact = { frame, phase: 0.45 };
  transition.ocean = true;
  transition.trench = trench;
  transition.visit = visitor?.id;
  $('#arrival').textContent = trench ? 'Mariana Trench' : b.name + ' · ' + title;
  $('#travel').textContent = b.i === 0 ? 'Descending to the ocean' : 'Imagined ocean · ' + b.name;
}
function splash() {
  const { x, z } = site.local.anchor;
  site.impact({ kind: 'water', point: V(x, -1.15, z) });
}
let foamAge = 1;
function wash() {
  if (!reduce) foamAge = 0;
}
function enterOcean() {
  plunge = false;
  crossing = settleTime = 0;
  capture.reset(site);
  guns.clear();
  shipLights.detach();
  const here = locationNow();
  const seed =
    origin.passage && Math.hypot(site.local.anchor.x, site.local.anchor.z) < 0.5
      ? 1
      : 1 + Math.abs(Math.round(here.lat * 1013 + here.lon * 1807));
  const closeToBasin =
    dest.i === 0 && Math.hypot(here.lat - BASIN.lat, here.lon - BASIN.lon) < 0.015;
  const frame = offsetFrame(dest, origin, site.local.anchor.x, site.local.anchor.z);
  ocean = oceanWorld(site.local.velocity, seed, !!origin.trench || closeToBasin, {
    body: dest,
    frame,
    era: era.id,
    log: marine,
    notify: notice,
    reduced: reduce,
    chosen(id) {
      lastFish = id;
    },
    arrived(a) {
      if (a) follow(a);
    },
  });
  if (ocean.trench) {
    ocean.aimRevision = aimBeam.revision;
    ocean.previousAim = { ...aimBeam.vector };
    ocean.drive.goDepth(CHALLENGER);
    ocean.resume = CHALLENGER;
  }
  const guest = origin.visit && marine.released.find((a) => a.id === origin.visit);
  if (guest) {
    ocean.visit = guest.id;
    delete origin.visit;
    if (ocean.trench) ocean.drive.goDepth(Math.max(4, guest.at.depth));
  }
  $('#notice').style.opacity = 0;
  $('#notice').textContent = '';
  site.local.stop();
  ocean.scene.add(ship);
  deploy(0);
  pitch = ocean.trench ? -0.28 : -0.12;
  readAt = -1000;
  refresh();
}
function endDive(rise = false) {
  plunge = false;
  crossing = 0;
  if (!ocean) return;
  if (ocean.transfer) $('#waterline').style.opacity = 0;
  const { drive } = ocean;
  if (ocean.previousAim && ocean.aimRevision === aimBeam.revision)
    aimBeam.pointAt(ocean.previousAim, 0);
  const location = locationNow();
  let x = site.local.anchor.x + drive.position.x + drive.offset.x;
  let z = site.local.anchor.z + drive.position.z + drive.offset.z;
  shipLights.detach();
  site.env.add(ship);
  ocean.dispose();
  ocean = null;
  if (rise) {
    // Resume in the same local water where possible. For long passages,
    // project the endpoint and place a new patch around the surfacing ship.
    if (Math.hypot(x, z) > 5000 || !site.isWater(x, z) || site.clearance(x, z) > 0.1) {
      loadRegion({ lat: location.lat, lon: location.lon, heading: 0, passage: true });
      const projected = relativeFrame(dest, origin, location);
      yaw = projected.yaw;
      x = projected.x;
      z = projected.z;
    }
    site.prepare(x, z);
    const pilot = site.local;
    pilot.start();
    pilot.altitude = 3.8;
    pilot.height = 0.1;
    pilot.hdg = yaw;
    pitch = -0.17;
    pilot.velocity.copy(drive.velocity);
    pilot.velocity.y = 0;
    pilot.anchor.set(x, -0.92, z);
    splash();
    wash();
    notice('Surfaced · Q to dive again · G for planet view');
  }
  readAt = -1000;
  refresh();
}
function follow(a) {
  resetKeys();
  ocean.drive.brake();
  ocean.target = a;
  if (ocean.trench) {
    ocean.aimRevision = aimBeam.revision;
    if (!a) pitch = -0.28;
  }
  ocean.kind = a?.kind || null;
  instruments();
}
function instruments() {
  const { drive: d, target, kind } = ocean;
  const a = target || ocean.nearest(kind) || ocean.nearest();
  if (ocean.trench) {
    const floor = d.depth + d.clearance;
    const bottom = d.onBed;
    const steering = d.goal !== null || d.ascending;
    const fmt = (x) => Math.round(x).toLocaleString('en-US') + ' m';
    const layer = zone(d.depth);
    $('#depth-zone').textContent = bottom && floor > 10934.95 ? 'Challenger Deep' : layer + ' zone';
    $('#depth-course').textContent = bottom
      ? 'Seafloor · ' + fmt(floor)
      : steering
        ? d.ascending
          ? 'Surfacing'
          : (d.goal > d.depth ? 'Descending' : 'Rising') + ' · ' + fmt(d.goal)
        : (d.depth >= 1000 ? 'No sunlight' : 'Mariana Trench') + ' · ' + fmt(d.depth);
    $('#depth-progress').style.transform = 'scaleX(' + d.depth / CHALLENGER + ')';
    $('#depth-hold').textContent = steering
      ? 'Hold'
      : bottom
        ? 'Rise 10 m'
        : ocean.resume !== CHALLENGER && Math.abs(d.depth - ocean.resume) > 1
          ? 'Resume'
          : 'Dive to floor';
    $('#depth-hold').classList.toggle('steering', steering);
    $('#sea-contact').classList.toggle('in-light', !!a && a.exposure > 0.04);
    $('#sea-shine').hidden = d.depth < 65;
  } else {
    $('#sea-shine').hidden = !a || a.small;
    $('#sea-contact').classList.toggle('in-light', !!a && a.exposure > 0.04);
    $('#trench-link').classList.toggle('near-bed', d.clearance < 3);
  }
  const transport = ocean.transport;
  const busy = transport.busy;
  const pair = a?.encounter?.pair;
  $('#sea-pair').hidden = busy || !pair;
  if (pair && !busy) {
    $('#pair-stage').textContent = pair.label;
    $('#pair-names').textContent = pair.a.name + '  ×  ' + pair.b.name;
    $('#pair-move').textContent = pair.verb;
    $('#pair-gap').textContent = pair.gap.toFixed(1) + ' m apart';
    $('#pair-watch').textContent = ocean.watch ? 'Ship view' : 'Watch pair';
    $('#pair-watch').setAttribute('aria-pressed', String(!!ocean.watch));
    $('#pair-swap').title = 'Select ' + a.encounter.other.name;
  }
  $('#sea-contact').hidden = !a || busy;
  $('#sea-absorb').hidden = $('#sea-all').hidden = !a || busy;
  $('#sea-cancel').hidden = !busy;
  $('#sea-cancel').textContent = transport.progress + ' Cancel';
  $('#sea-aquarium').disabled = busy;
  $('#sea-aquarium b').textContent = marine.aboard.length;
  $('#sea-all b').textContent = busy ? '' : transport.nearby().length;
  $('#sea-camera').textContent = first ? 'Exterior' : 'Cockpit';
  $('#sea-beam').setAttribute('aria-pressed', String(searchlight));
  $('#sea-rise').textContent = d.ascending ? 'Rising…' : 'Surface';
  $('#sea-depth').textContent = d.depth.toFixed(1) + ' m';
  $('#sea-floor').textContent = d.clearance.toFixed(1) + ' m';
  $('#sea-speed').textContent = d.speed.toFixed(1) + ' m/s';
  $('#sea-trip').textContent =
    d.range >= 1000 ? (d.range / 1000).toFixed(2) + ' km' : Math.floor(d.range) + ' m';
  if (!a || busy) return;
  const range = a.position.distanceTo(d.position);
  $('#sea-name').textContent = a.name + (a.id ? ' · ' + serial(a.id) : '');
  $('#sea-range').textContent = range.toFixed(1) + ' m';
  $('#sea-response').textContent = a.reaction;
  $('#sea-contact').classList.toggle('reacting', a.alert > 0.3);
  $('#sea-follow').textContent = target ? 'Stop' : 'Follow';
  $('#sea-follow').setAttribute('aria-pressed', String(!!target));
  const angle = Math.atan2(a.position.x - d.position.x, d.position.z - a.position.z) + yaw;
  $('#sea-arrow').style.transform = 'rotate(' + angle + 'rad)';
}
function underwater(dt, fast, turn, rise) {
  if (ocean.transfer) {
    ocean.transfer += dt;
    $('#waterline').style.opacity = T.MathUtils.smoothstep(ocean.transfer, 0.05, 0.65);
    if (ocean.transfer >= 0.65) {
      startPassage();
      $('#waterline').style.opacity = 0;
    }
  }
  const { drive: d } = ocean,
    pilot = site.local;
  const axes = V(
    axis('KeyD', 'KeyA') + stick.x,
    axis('KeyE', 'KeyQ'),
    axis('KeyS', 'KeyW') + stick.z + controls.z - Number(cruise),
  );
  if (held.has('Space')) axes.setScalar(0);
  if (turn || rise || axes.lengthSq()) ocean.target = ocean.visit = null;
  if (ocean.transport.busy) {
    axes.setScalar(0);
    ocean.target = null;
    d.brake();
  }
  if (ocean.visit && d.goal === null && d.depth > 3) {
    const guest = ocean.transport.guests.find((a) => a.id === ocean.visit);
    if (guest) {
      ocean.visit = null;
      follow(guest);
    }
  }
  yaw = d.step(dt, yaw, axes, fast, pilot.power * ships[model][4], ocean.target);
  if (d.surfaced) {
    endDive(true);
    return walk(0, 0);
  }
  pilot.hdg = yaw;
  if (site.auto) site.phase = (site.phase + dt / 330) % 1;
  const solar = (site.phase - 0.25) * 2 * pi;
  // A direct underwater transfer skips the first surface lighting tick.
  site.sun ??= V();
  site.sun.set(-Math.cos(solar), Math.sin(solar), -0.73).normalize();
  const isDeep = ocean.trench && d.depth >= 65;
  // A locked visitor can be illuminated on the shelf as well as at depth.
  // Restore the previous gimbal unless the pilot has adjusted it by hand.
  if (
    ocean.lit &&
    (!searchlight || ocean.target !== ocean.lit || ocean.aimRevision !== aimBeam.revision)
  ) {
    if (ocean.previousAim && ocean.aimRevision === aimBeam.revision)
      aimBeam.pointAt(ocean.previousAim, 0);
    ocean.lit = null;
    if (!ocean.trench) ocean.previousAim = null;
  }
  ocean.local.tracking = !!ocean.lit;
  if ((isDeep || ocean.lit) && ocean.aimRevision === aimBeam.revision) {
    // Automatic aim yields to a manual gimbal change until the next lock.
    if (ocean.target)
      aimBeam.pointAt(
        ocean.target.position
          .clone()
          .sub(d.position)
          .add(V(0, 0.34, 0)),
        yaw,
      );
    else aimBeam.pointAt(V(0, -1, d.clearance < 4 ? -3.9 : -0.97), 0);
  }
  if (ocean.target) {
    const delta = ocean.target.position.clone().sub(d.position);
    pitch = T.MathUtils.damp(
      pitch,
      clamp(Math.atan2(delta.y - (first ? 0.44 : 0.35), Math.hypot(delta.x, delta.z)), -0.92, 0.77),
      3.6,
      dt,
    );
  }
  d.pose(
    ship,
    cam,
    yaw,
    pitch,
    first,
    sim,
    model,
    dt,
    ocean.zoom,
    ocean.target,
    isDeep && searchlight,
  );
  if (searchlight && !first) aimBeam.pitch(pitch);
  const light = shipLights.draw({
    scene: ocean.scene,
    ship,
    index: model,
    dt,
    time: sim,
    power: Math.min(1, 0.12 + d.speed / 13),
    beam: searchlight,
    aim: aimBeam.vector,
    local: ocean.local,
    first,
    boost: fast,
    reduced: reduce,
  });
  ocean.update(dt, sim, yaw, clamp(0.24 + site.sun.y, 0, 1), true, light);
  pairView(ocean, cam, ship, dt, renderer);
  const marker = $('#sea-marker');
  marker.hidden = !ocean.target;
  if (ocean.target) {
    const screen = ocean.target.position.clone();
    screen.y += Math.min(2, ocean.target.length * 0.15);
    screen.project(cam);
    marker.hidden = screen.z > 1 || Math.abs(screen.x) > 0.98 || Math.abs(screen.y) > 0.87;
    marker.style.left = 50 + screen.x * 50 + '%';
    marker.style.top = 50 - screen.y * 50 + '%';
  }
  if (first)
    drawCabin(
      dt,
      {
        ...pilot,
        command: d.command,
        speed: d.speed,
        height: d.depth,
        anchor: pilot.anchor.clone().add(d.position).add(d.offset),
      },
      fast,
      turn,
      rise,
    );
}

function lowToggle() {
  if (!site || transition) return;
  resetKeys();
  const local = site.local;
  if (ocean) {
    ocean.target = null;
    ocean.drive.surface();
    return;
  }
  if (overWater()) return oceanLaunch();
  if (local.active) {
    const issue = local.descend();
    if (issue)
      notice(
        site.isWater(local.anchor.x, local.anchor.z) ? 'Open water · G to find dry land' : issue,
      );
    else notice('Landing · Hold position');
  } else {
    local.start();
    yaw = local.hdg;
    pitch = -0.19;
    notice('Local flight · Q / E for altitude · B to land');
  }
  refresh();
}
function home() {
  endDive();
  guns.clear();
  if (!site) return;
  resetKeys();
  if (site.regionName) {
    const previous = site.phase;
    const longitude = locationNow().lon;
    loadRegion(null);
    site.phase = (previous + (base.lon - longitude) / 360 + 2) % 1;
  }
  site.local.home();
  action(first ? 'front' : 'return');
  refresh();
}
// Selecting the visible disk flies the final leg under thrust. A manual
// pass uses the same swept collision test, even at the fastest boost.
function aimAtSurface(body, ray) {
  if (!body.site || site || transition || guided || mod) return;
  resetKeys();
  brake();
  course.lock = body;
  heading(ray);
  canAssist = false;
  diving = cruise = true;
  refresh();
  notice('Approaching ' + body.name + ' · Space to brake');
}
function enterSurface(b, direction) {
  const impact = contactFrame(b, pos, direction, throughView(cam), lightAt(b));
  course.lock = null;
  dest = b;
  zoom = 1;
  jump(b, 'entry');
  const j = transition;
  j.impact = impact;
  const layer = $('#jump');
  const sky = new T.Color(b.air === '#000000' ? 0x98948d : b.air)
    .lerp(new T.Color(0xe2e3de), 0.55)
    .multiplyScalar(0.05 + 0.92 * Math.max(0, impact.daylight));
  layer.style.setProperty('--entry-light', '#' + sky.getHexString());
  refresh();
}
const descentPanel = $('#descent');
$('#skip-descent').onclick = () => {
  if (transition?.descent) transition.skip = true;
};
function reportDescent(run, u) {
  $('#approach').textContent = run?.phase || 'Leaving orbit';
  $('#altitude').textContent = run ? run.altitude.toFixed(run.altitude < 10 ? 1 : 0) : '—';
  $('#sink').textContent = run ? run.rate.toFixed(run.rate < 10 ? 1 : 0) : '—';
  $('#descent-progress').style.transform = 'scaleX(' + u + ')';
}
function jump(b, kind = 'warp') {
  if (transition) return;
  endDive();
  capture.reset(site);
  guns.enable(false);
  stopTransfer();
  closePanel();
  resetKeys();
  orbit = false;
  const title =
    kind === 'land'
      ? 'Descending to ' + siteName(b)
      : kind === 'lift'
        ? 'Returning to orbit'
        : 'In transit';
  const descent = kind === 'land' || kind === 'entry';
  const tick = performance.now();
  if (descent) {
    $('#jump').classList.add('entry');
    $('#jump').style.setProperty('--entry-light', b.weather === 'Vacuum' ? '#504e51' : '#91a7b8');
    $('#notice').style.opacity = 0;
    document.body.classList.add('entering');
    $('#arrival').textContent = b.name;
    reportDescent(null, 0);
    descentPanel.hidden = hide;
  }
  transition = {
    descent,
    elapsed: 0,
    tick,
    b,
    kind,
    start: performance.now(),
    switched: false,
    duration: descent ? (reduce ? 1600 : 6750) : reduce ? 380 : kind === 'warp' ? 1770 : 2000,
  };
  $('#jump').classList.toggle('transit', kind === 'warp');
  $('#jump').hidden = false;
  $('#jump h2').textContent = b.name;
  $('#travel').textContent = title;
  $('#jump').style.opacity = 0;
}
function advance(now) {
  const j = transition;
  if (j.descent) {
    // Do not lose the descent to a long frame while terrain shaders compile.
    j.elapsed += clamp(now - j.tick, 0, 165);
    j.tick = now;
  }
  const u = j.skip ? 1 : clamp((j.descent ? j.elapsed : now - j.start) / j.duration, 0, 1);
  $('#jump').style.opacity = j.descent
    ? clamp(Math.min((u - 0.05) / 0.073, (0.2 - u) / 0.068), 0, 1)
    : Math.min(1, u * 3.6, (1 - u) * (j.kind === 'warp' ? 3.6 : 2.4));
  $('.track div').style.width = u * 100 + '%';
  if (!j.switched && u >= (j.descent ? 0.125 : 0.46)) {
    j.switched = true;
    shipLights.detach();
    if (site) {
      deploy(0);
      site.dispose();
      site = null;
      scene.add(ship);
    }
    renderer.shadowMap.enabled = j.kind === 'land' || !!j.impact;
    if (renderer.shadowMap.enabled) {
      dest = j.b;
      base = origin = surfaceFrame(dest, era.id);
      let landing,
        region = null;
      if (j.impact) {
        const { frame } = j.impact;
        landing = relativeFrame(dest, base, frame);
        if (j.ocean || dest.giant || Math.hypot(landing.x, landing.z) > 5000) {
          region = origin = { lat: frame.lat, lon: frame.lon, heading: 0 };
          if (j.ocean) region.passage = true;
          if (j.trench) region.trench = true;
          if (j.visit) region.visit = j.visit;
          landing = relativeFrame(dest, origin, frame);
        }
      }
      site = siteScene(dest, ship, era.id, region);
      site.local = localPilot(site);
      site.field = fieldLife(site, origin, ledger);
      choose(model);
      record(dest.id, 2);
      if (j.impact) site.phase = j.impact.phase;
      yaw = landing?.yaw ?? (dest.i === 0 && era.id !== 'lake' ? 0 : 0.15);
      pitch = -0.2;
      j.run = planetfall(
        site,
        landing?.x ?? 0,
        landing?.z ?? 0,
        yaw,
        !!j.impact,
        reduce,
        (j.duration * 0.875) / 1000,
      );
      readAt = -1000;
      vel.setScalar(0);
      site.env.environmentIntensity = 0.35;
      cam.far = 3600;
      cam.near = 0.045;
      cam.fov = 67;
      cam.updateProjectionMatrix();
      refresh();
    } else {
      cam.far = 300000;
      cam.near = 0.1;
      resize();
      spawn(j.b);
    }
  }
  if (u >= 1) {
    if (j.run) ({ yaw, pitch } = j.run.finish(first));
    transition = null;
    $('#jump').hidden = true;
    if (j.run) {
      descentPanel.hidden = true;
      $('#jump').classList.remove('entry');
      document.body.classList.remove('entering');
      notice(
        j.run.touchdown
          ? 'Touchdown · ' + (site.regionName || siteName(dest)) + ' · B to fly'
          : j.run.water
            ? j.ocean
              ? 'Ocean flight · Diving'
              : 'Hovering over water · Hold Q or press B to dive'
            : 'Uneven terrain · Hovering',
      );
    }
    refresh();
    resetKeys();
    if (j.ocean) plunge = true;
  }
  return u;
}
function sonar() {
  if (!ctx) {
    ctx = new AudioContext();
    amp = ctx.createGain();
    amp.gain.value = 0;
    amp.connect(ctx.destination);
    hum = ctx.createOscillator();
    hum.frequency.value = 55;
    hum.connect(amp);
    hum.start();
    const aux = ctx.createOscillator();
    aux.frequency.value = 56.2;
    aux.connect(amp);
    aux.start();
  }
  ctx.resume();
  sound = !sound;
  if (!sound) silenceImpacts();
  audioIcon();
}
// Brief mechanical button click through the opt-in cabin audio path.
let switchNoise;
function clickSound() {
  if (!sound || !ctx || document.hidden) return;
  if (!switchNoise) {
    const length = Math.floor(ctx.sampleRate * 0.048);
    switchNoise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = switchNoise.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      const detent = Math.exp(-t * 365) + (t > 0.015 ? 0.45 * Math.exp(-340 * (t - 0.015)) : 0);
      data[i] = (Math.random() - 0.5) * 0.17 * detent;
    }
  }
  const src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1650;
  filter.Q.value = 1.2;
  src.buffer = switchNoise;
  src.connect(filter).connect(ctx.destination);
  src.onended = () => {
    src.disconnect();
    filter.disconnect();
  };
  src.start();
}
function audioIcon() {
  const el = $('[data-a=audio]');
  el.innerHTML = icon(sound ? 'sound' : 'silent');
  el.title = sound ? 'Mute cabin sound' : 'Enable cabin sound';
  el.classList.toggle('active', sound);
}
function label(s) {
  return s.replace(/ (km|AU|ly)(\/s)?$/, ' <em>$1$2</em>');
}
function radar() {
  const c = $('#radar').getContext('2d');
  c.clearRect(0, 0, 300, 300);
  c.save();
  c.translate(150, 150);
  c.fillStyle = 'rgba(5,17,32,.58)';
  c.strokeStyle = '#bbf5ff66';
  c.lineWidth = 1.7;
  function circle(r) {
    c.beginPath();
    c.arc(0, 0, r, 0, 2 * pi);
    c.stroke();
  }
  circle(141);
  c.fill();
  c.strokeStyle = '#b3d9ff3d';
  circle(124);
  circle(83);
  circle(42);
  for (let i = 0; i < 72; i++) {
    c.rotate(pi / 36);
    c.strokeStyle = i % 9 ? '#b3d9ff66' : '#e4ffff';
    c.beginPath();
    c.moveTo(0, 134);
    c.lineTo(0, i % 9 ? 130 : 122);
    c.stroke();
  }
  c.setLineDash([4, 7]);
  c.beginPath();
  c.moveTo(0, -120);
  c.lineTo(0, 120);
  c.moveTo(-120, 0);
  c.lineTo(120, 0);
  c.strokeStyle = '#b2f4ff55';
  c.stroke();
  c.setLineDash([]);
  let g = c.createRadialGradient(0, 0, 0, 0, 0, 125);
  g.addColorStop(0, '#75f2df45');
  g.addColorStop(1, '#75f2df05');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, 0);
  c.arc(0, 0, 124, -2.2, -0.94);
  c.fill();
  const q = cam.quaternion.clone().invert();
  for (const b of catalog) {
    if (b.group !== dest.group && b !== dest) continue;
    const v = b.pos.clone().sub(pos).applyQuaternion(q),
      a = Math.atan2(v.x, -v.z),
      r = clamp(24 + Math.log10(1 + v.length() / dest.r) * 16, 32, 114);
    c.save();
    c.translate(sin(a) * r, -cos(a) * r);
    c.fillStyle = b === dest ? '#78ffee' : b.star ? '#ffd492' : '#d7e8ff';
    c.shadowColor = c.fillStyle;
    c.shadowBlur = 9;
    c.beginPath();
    c.arc(0, 0, b === dest ? 6 : 3.6, 0, 2 * pi);
    c.fill();
    c.restore();
  }
  c.fillStyle = '#8dffef';
  c.beginPath();
  c.moveTo(0, -15);
  c.lineTo(10, 11);
  c.lineTo(0, 6);
  c.lineTo(-10, 11);
  c.fill();
  c.restore();
}
const { sin, cos } = Math;
const skyRates = [
  [300, '5 min/s'],
  [1800, '30 min/s'],
  [21600, '6 hr/s'],
  [1, '1×'],
  [0, 'Paused'],
];
let rate = reduce ? 3 : 0;
function showTime() {
  const date = simulationDate(),
    text = date.toISOString();
  $('#skyRate').textContent = skyRates[rate][1];
  $('#skyRate').parentElement.title = 'Change sky speed (Y) · ' + text.slice(0, 10) + ' UTC';
  $('#skyTime').textContent = 'SIM ' + text.slice(11, 16) + ' UTC';
}
function telemetry() {
  if (ocean) return instruments();
  if (site) {
    const hint = flying() && $('#hints span:nth-child(3)')?.lastChild;
    if (hint && hint.nodeType === 3) hint.data = overWater() ? 'Dive' : 'Land';
    const legend = overWater() ? 'Dive here' : flying() ? 'Land here' : 'Fly here';
    for (const el of $$('#actions [data-a=low],#low')) {
      const text = el.lastChild;
      if (text?.nodeType === 3 && text.data !== legend) text.data = legend;
    }
    const { anchor, padDistance } = site.local;
    const craftPosition = locationNow();
    const where =
      !first && !flying() ? offsetFrame(dest, origin, site.eye.x, site.eye.z, yaw) : craftPosition;
    $('#coordinates').textContent = coordinateLabel(where);
    const delta = relativeFrame(dest, base, craftPosition);
    const distance = Math.hypot(delta.x, delta.z);
    const homeLabel =
      distance > 999
        ? (distance / 1000).toFixed(2) + ' km from pad'
        : Math.round(distance) + ' m from pad';
    $('#from-pad').textContent =
      homeLabel +
      (dest.giant ? ' · Nearest ' + Math.round(padDistance(anchor.x, anchor.z)) + ' m' : '');
    if (flying()) {
      const loc = site.local;
      $('#alt').textContent = (loc.height || 0).toFixed(1) + ' m';
      $('#speed').textContent = loc.speed.toFixed(1) + ' m/s';
    }
    $('#clock').textContent = 'Local ' + timeName(site.phase);
    $('#phase').value = site.phase * 1000;
    return;
  }
  course.draw(cam, pos, vel, orbit);
  updatePilot();
  showTime();
  $('#alt').innerHTML = label(
    distLabel(Math.max(0, pos.distanceTo(dest.pos) - (dest.deep ? 0 : dest.r))),
  );
  $('#speed').innerHTML = label(distLabel(orbit ? orbitSpeed(pos, dest) : vel.length()) + '/s');
  radar();
  const tag = $('#tag');
  tag.hidden = true;
  if (guided) {
    $('#alt').innerHTML = label(
      distLabel(Math.max(0, pos.distanceTo(guided.to.pos) - guided.to.r)),
    );
    return;
  }
  for (const b of catalog) {
    if (b === dest || b.group !== dest.group) continue;
    const v = b.pos.clone().sub(pos),
      d = v.length();
    v.setLength(1000).project(cam);
    const x = (v.x + 1) * 0.5,
      y = (1 - v.y) * 0.5;
    if (
      dest.pos
        .clone()
        .sub(pos)
        .distanceTo(v.clone().unproject(cam).setLength(pos.distanceTo(dest.pos))) <
        dest.r * 1.1 &&
      d > pos.distanceTo(dest.pos)
    )
      continue;
    if (v.z > 1 || x < 0.24 || x > 0.82 || y < 0.15 || y > 0.69 || (x < 0.63 && y > 0.49)) continue;
    if (first && (y > 0.535 || y < 0.21 || x > 0.76)) continue;
    tag.style.left = x * 100 + '%';
    tag.style.top = y * 100 + '%';
    tag.innerHTML =
      '<b></b><div>' + b.name + '<small>' + distLabel(d) + '</small></div>' + icon('arrow');
    tag.dataset.to = b.id;
    tag.title = 'Fly to ' + b.name;
    tag.hidden = false;
    break;
  }
}
function numberVisited() {
  return catalog.filter((b) => journal[b.id]).length;
}
function panel(a) {
  if (mod === a) {
    closePanel();
    return;
  }
  mod = a;
  $('#notice').style.opacity = 0;
  resetKeys();
  $('#modal').hidden = false;
  $$('nav button').forEach((el) => el.classList.toggle('active', el.dataset.a === a));
  const titles = {
    course: 'Course planner',
    eras: 'Earth eras',
    atlas: 'Star atlas',
    hangar: 'Hangar',
    log: 'Logbook',
    info: dest.name,
    help: 'Flight manual',
  };
  let sub = 'PARALLAX',
    html = '';
  if (a === 'atlas' || a === 'course') {
    sub = numberVisited() + ' / ' + catalog.length + ' visited';
    html =
      '<input type="search" placeholder="Find a planet, star or galaxy" aria-label="Search destinations"><div class="filters">' +
      ['All', 'Solar System', 'Nearby stars', 'Deep sky']
        .map(
          (s, i) =>
            '<button data-filter="' +
            s +
            '" class="' +
            (i === 0 ? 'active' : '') +
            '">' +
            s +
            '</button>',
        )
        .join('') +
      '</div><div id="grid"></div><p>Choose a destination to travel. Select your current location to reset the approach.</p>';
  }
  if (a === 'eras') {
    sub = 'Earth · Explore through time';
    html =
      (dest.id === 'earth'
        ? '<button data-a="reef" id="reef-entry">Dive into the reef <span>Indo-Pacific · Shift + U</span></button><button data-a="ocean" class="ocean-link">Ocean flight <span>Take the ship underwater · Shift + O</span></button><button class="ocean-link" data-a="trench">Mariana Trench <span>10,935 m · Shift + M</span></button>'
        : '') + eraMenu(era.id);
  }
  if (a === 'course') {
    const current = suggested();
    sub = 'Guidance · ' + current.name;
    html =
      '<div class="planner">' +
      button('guide', 'Fly to ' + current.name, 'nav', 'primary') +
      button('align', 'Face ' + current.name, 'nav') +
      button('travel', 'Jump to ' + current.name, 'orbit') +
      (course.lock ? button('release', 'Clear lock') : '') +
      '</div><p>Select a destination, then press P or the Fly to button for guided flight. Hold W to follow a locked course manually. Steer to take over or press Space to stop. Jump skips the journey.</p>' +
      html.split('<p>Choose a destination')[0];
  }
  if (a === 'hangar') {
    sub = 'Craft selection';
    html =
      '<div class="models">' +
      ships
        .map(
          ([s, k, c, d, m], i) =>
            '<button class="model ' +
            (model === i ? 'selected' : '') +
            '" data-model="' +
            i +
            '"><div>' +
            badge(i) +
            '<small>' +
            k +
            ' · ' +
            m +
            '× speed</small><strong>' +
            s +
            '</strong><p>' +
            d +
            '</p><span style="color:' +
            c +
            '">' +
            (model === i ? 'In use' : 'Pilot ' + s) +
            '</span></div></button>',
        )
        .join('') +
      '</div><div class="inspect-row">' +
      button('inspect', 'Inspect in 3D', 'cam') +
      '<kbd>X</kbd></div>';
  }
  if (a === 'log') {
    const list = catalog.filter((b) => journal[b.id]);
    sub = list.length + ' visited · ' + list.filter((b) => journal[b.id] === 2).length + ' landed';
    html =
      '<p>Saved in this browser when local storage is available.</p>' +
      capture.log() +
      '<button data-a="habitat" id="visit">Visit habitat ' +
      icon('arrow') +
      '</button>' +
      '<button data-a="aquarium" id="aq-log">Aquarium · ' +
      marine.aboard.length +
      ' aboard · ' +
      marine.released.length +
      ' released ' +
      icon('arrow') +
      '</button>' +
      fieldLog() +
      list
        .map((b) =>
          row(
            '<b>' +
              b.name +
              '</b><small>' +
              (journal[b.id] === 2 ? 'Landed' : 'Visited') +
              ' · ' +
              b.group +
              '</small>',
            '<button data-go="' + b.id + '">Revisit ' + icon('arrow') + '</button>',
          ),
        )
        .join('') +
      button('atlas', 'Explore more', 'orbit', 'primary');
  }
  if (a === 'info') {
    const b = dest;
    sub = b.group + ' · ' + b.type;
    html =
      '<p>' +
      b.note +
      '</p>' +
      row(
        b.deep ? 'Approx. distance from Sun' : 'Mean radius' + (b.i >= 10 ? ' (approx.)' : ''),
        b.deep ? distLabel(b.pos.length()) : distLabel(b.r),
      ) +
      (b.site
        ? row('Landing site', b.site) +
          row('Conditions', b.weather) +
          row('Life', b.i === 0 ? 'Confirmed on Earth' : 'No confirmed detection')
        : '') +
      '<p>' +
      (b.giant ? 'The platform is fictional. There is no solid ground to stand on here. ' : '') +
      (b.i >= 10
        ? 'Distant views are artistic models. '
        : skyGuide(b.id) +
          'Simulated sky on ' +
          simulationDate().toISOString().slice(0, 10) +
          '. Use Y to change the pace of the sky in flight. ') +
      (b.site ? 'Terrain, weather and local time are simulated.' : '') +
      '</p>' +
      button('atlas', 'Star atlas', 'orbit', 'primary') +
      button('help', 'Controls & sources', 'help');
  }
  if (a === 'help') {
    sub = 'Pilot guide';
    html =
      [
        ['Fly or walk', 'W A S D'],
        ['Look around', 'Drag ← ↑ → ↓'],
        ['Descend / climb', 'Q E'],
        ['Boost / run', 'Shift'],
        ['Speed multiplier', '[ ]'],
        ['Brake / reset view', 'Space R'],
        ['Orbit / cockpit view', 'O C'],
        ['Land / take off', 'L'],
        ['Torch / change local time', 'T N'],
        ['Star atlas / hangar / logbook', 'M H J'],
        ['Hide controls / full screen', 'V F'],
        ['Choose craft', '1 2 3 4 5 6'],
        ['Guided flight / Beam', 'P T'],
        ['System map / back', 'Z'],
        ['Course in space / Planet view on a world', 'G'],
        ['Aim beam / centre', 'K+Arrows K+0'],
        ['Brightness / beam size', ', . Shift+, Shift+.'],
        ['Click to fire / target drones', 'Enter 0'],
        ['Absorb all nearby', 'Shift+T'],
        ['Walk inside the habitat', 'Shift+H'],
        ['Skip descent', 'Space'],
        ['Earth eras', 'U'],
        ['Mariana Trench on Earth', 'Shift+M'],
        ['Aquarium deck', 'Shift+I'],
        ['Ocean flight', 'Shift+O'],
        ['Reef dive on Earth', 'Shift+U'],
        ['Local flight / touch down', 'B'],
        ['Return to landing pad', 'R'],
        ['Inspect the hull', 'X'],
        ['Sky clock in space / weather on the surface', 'Y'],
      ]
        .map(([s, k]) => row(s, keys(k)))
        .join('') +
      '<p>Land with L or fly into a planet. Watch your altitude fall as the gear extends. Press Space to skip. At Earth, choose U → Early Cretaceous and fly low to startle the dinosaurs. Other landable worlds have their own fictional species. Switch Imagined life off to hide them.</p>' +
      '<p>While piloting underwater, click a swimmer or cycle species, then Absorb within 42 m. Absorb all or Shift + T takes every clear contact within 25 m. Cancel reverses a transfer. Open Aquarium or press Shift + I to walk along the glass, select an animal with the brackets and press F to focus. N dims the tank. Choose Oceans to fly to Earth, the Mariana Trench or an imagined ocean on Proxima b or TRAPPIST-1 e. Open Aquarium underwater and select Release one or Release all. The ship follows the first swimmer. When swimmers from different worlds meet, choose Watch pair for a close view. Switch selects the other animal for following or absorption. Bring an alien swimmer to Earth the same way. Oceans also lists tagged animals to revisit. Their life support and responses are fictional.</p>' +
      '<p>Press Shift + H or open J → Visit habitat. Visit People, Wildlife or Cargo. Walk with W A S D, drag to look and press F to focus. Browse with the bracket keys. Park on clear ground or hover below 35 m. Release one or use Release all to send people and wildlife together. Cargo stays aboard. A life-support field protects visitors on foreign worlds. Open J to observe those nearby again. Capture them with the same tractor beam.</p>' +
      '<p>Lift off with B and press T. Absorb all or Shift + T brings aboard every visible, reachable person, animal, loose object and small stone within 60 m in any direction. The number shows how many are in reach. Buildings and hills block the beam. For one subject, click it or choose Next, then One. Press T again before arrival to cancel the whole lift. Open J for animals, passengers and cargo. Drag to leave the tracking view.</p>' +
      '<p>Use T for the craft searchlight or your handheld torch on foot. Brightness and Beam size are independent. Adjust them with the sliders or use comma and period for power. Add Shift for size. In exterior flight near the ground, select Look down to see the pool of light. Click the heading to fold the panel. F2 operates the ship light even on foot.</p><p>Click a local target to fire in flight or from the pilot seat. With the tractor beam on, clicks select objects. Right-click still fires. Hold Enter or Fire to shoot ahead, or hold the right mouse button to aim at a point. In local flight, strike a building to bring it down. Repeated shots widen a crater on land. Aim at a lake or ocean for a water plume. Damage resets when you leave the scene. Select Drones or press 0 for three moving targets. Hold a target bracket to focus your fire. The mint brackets show the assisted lock. Three hits destroy a drone. Press 0 again to recall the group. Travel and landing clear the encounter. The searchlight and cannon operate separately.</p><p>The corner compass names the nearest bearing or your first projected encounter. Its angle is measured from travel, or the nose while stationary. The arrow is relative to your view. Click the bearing to follow it to arrival. Scroll out or press Z to see planets, then select one to fly there. Drag the map to pan. Press G in space to plan a course. Press P or Fly to for an assisted trip, or hold W to follow a lock. When a nearby bearing is within 20° of your nose, holding W engages approach guidance. Steer to take over. Press Space to brake. During assisted flight, Shift shortens travel time. Press T on board for the belly searchlight or use Beam. Aim the ship’s beam with the circular pad or hold K and press an arrow key. K + 0 centres it. On foot T toggles your personal torch and F2 switches the ship’s beam. Passing fragments and research probes exaggerate nearby motion. The sky itself is distant.</p><p>At Earth, use Earth eras or U to land in a historical or prehistoric scene. B flies locally on any landing map. Steer, use Q and E for altitude and B for level ground. Press G or hold E through the top of local flight for a globe view, then select a point or steer with WASD. G again descends there. R returns to the original pad. C switches views in the air. L returns to orbit.</p><p>Press C to take the pilot’s seat. Drag the windshield to steer. On a wide screen, drag the right stick to turn and the left throttle to move forward or reverse. Both spring back on release. Use Align to face your destination, Cruise to hold thrust and Brake or Space to stop. Boost multiplies thrust until you switch it off. The amber arrow points toward your target in the horizontal plane. During local flight it points back to your pad. View returns to the exterior. Press V for a clear view. After landing in the cockpit, Lift takes off and Exit steps outside. Board or C returns you to the seat. Use Left, Front or Right to look around. The surface dial tracks the Sun and your local time.</p><p>Drag the sky to steer. Scroll to change your field of view. Fly into any landable globe or click its visible surface to approach it. Clear land and giant-planet platforms allow automatic touchdown. Over water hold Q or use Dive here to go underwater. Shift + O on Earth starts a dive from open water. Steer with W A S D, descend with Q and rise with E. B resurfaces automatically. Click an animal or choose a species and press Follow. Steer or brake to cancel. Underwater the beam lights the seabed and the weapons stay stowed. Hold Q over level terrain to settle. Choose Mariana Trench or press Shift + M for an accelerated dive. Pick a depth from the zone display. Hold or Space brakes, Q and E give manual control, Shift boosts and B surfaces. T lights the water. Use the flashlight icon next to Follow to track and illuminate one animal. K and the arrow keys take over the aim. Below 1,000 m all daylight is gone. The terrain and animal reactions are simulated. Glow drifters are imagined. The scanner shows relative bearings on a compressed distance scale. Markers start a flight. The atlas offers immediate jumps. On a touch screen, use the joystick and arrow buttons.</p><p>Walk near your ship after touchdown. Use the time slider for a particular light, or run a full cycle in 330 seconds. A torch helps at night. Press Y for surface weather. Earth cycles through clear, rain and snow. Skim land or water at 2–6 m to see the effects of the engines. Airless worlds have no weather. Off-world explorers and alien wildlife are fictional. Toggle Imagined life to hide them.</p><p>Cruise is three times faster out in space and slows near a planet for precision. Hold Shift to boost. In space, use the sky clock or Y to speed up or pause orbital motion independently of the ship. The system starts on 2 January 2027. Planet paths and the Moon use approximate orbits. Other moons use circular paths with illustrative phases. Satellite and station sizes are exaggerated for visibility. Surface clocks are independent. Stars stay visible for navigation.</p><small>Maps & science</small><p><a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener">Solar System Scope</a> · adapted maps under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Ground scans by <a href="https://polyhaven.com/" target="_blank" rel="noopener">Poly Haven</a> · CC0. Astronomy Engine, <a href="https://ssd.jpl.nasa.gov/planets/phys_par.html" target="_blank" rel="noopener">JPL</a> and NASA Science. <a href="https://github.com/swc927/parallax-universe/blob/main/CREDITS.md" target="_blank" rel="noopener">Full credits and viewing notes</a>.</p>';
  }
  const pane = $('.panel');
  pane.innerHTML =
    '<div class="head"><div><small>' +
    sub +
    '</small><h2 id="panelname">' +
    titles[a] +
    '</h2></div><button aria-label="Close" data-a="fly" class="circle glass">' +
    icon('x') +
    '</button></div>' +
    html;
  pane.scrollTop = 0;
  pane.focus({ preventScroll: true });
  if (a === 'atlas' || a === 'course') {
    const input = $('#modal input');
    let group = 'All';
    const show = () => {
      const targets = catalog.filter(
        (b) =>
          (group === 'All' || group === b.group) &&
          (b.name + ' ' + b.type + ' ' + b.group + ' ' + systemOf(b))
            .toLowerCase()
            .includes(input.value.toLowerCase().trim()),
      );
      $('#grid').innerHTML =
        targets
          .map(
            (b) =>
              '<button class="card ' +
              (a === 'course' && course.lock === b ? 'tracked' : '') +
              '" ' +
              (a === 'course' ? 'data-track' : 'data-go') +
              '="' +
              b.id +
              '"><div class="orb" style="--c:' +
              b.air +
              '36;background-image:url(' +
              (window.packed[b.map] || window.packed.stars) +
              ')"></div><div>' +
              b.name +
              '<small>' +
              (dest === b
                ? 'Current location'
                : distLabel(pos.distanceTo(b.pos)) + (journal[b.id] ? ' ✓' : '')) +
              '</small></div></button>',
          )
          .join('') || '<p>No matching destinations.</p>';
    };
    input.oninput = show;
    $$('[data-filter]').forEach(
      (el) =>
        (el.onclick = () => {
          group = el.dataset.filter;
          $$('[data-filter]').forEach((e) => e.classList.toggle('active', e === el));
          show();
        }),
    );
    show();
  }
}
function fieldLog() {
  if (!ledger.field.length) return '';
  const lines = ledger.field.map((r) => {
    const { world, era: period, lat, lon } = r.place;
    const title =
      bodies[world].name +
      (period ? ' · ' + (eras.find((e) => e.id === period)?.name || 'Earth') : '');
    const active = site?.released?.get(r.id);
    const action = active ? '<button data-watch="' + r.id + '">Observe</button>' : '';
    return (
      '<div><div>' +
      r.label +
      ' № ' +
      r.id +
      '<span>' +
      title +
      ' · ' +
      coordinateLabel({ lat, lon }) +
      '</span></div>' +
      action +
      '</div>'
    );
  });
  return (
    '<section id="field-log"><small>Released people and wildlife</small>' +
    lines.join('') +
    '</section>'
  );
}
function leaveHabitat() {
  if (!tour) return;
  tour.dispose();
  tour = null;
  closePanel();
  $('#hud').hidden = hide;
  if (site) ship.visible = !first;
  last = 0;
  readAt = -1000;
  refresh();
}
function openHabitat(id, dive = false, tank = false) {
  if (boot || transition || tour || overview.active || globe.active) return;
  if (ocean?.transfer) return notice('Completing trench transfer');
  if (ocean?.transport.busy) return notice('Wait for the transfer or select Cancel');
  if (ocean && id) return notice('Surface to observe released passengers');
  if (site?.tractor.busy) return notice('Finish the lift or switch off the beam first');
  const stage = id && site?.released?.get(id);
  const subject = id && ledger.field.find((r) => r.id === id);
  if (id && (!stage || !subject)) return notice('Move closer to observe');
  closePanel();
  if (site) site.local.stop();
  capture.reset(site);
  guns.enable(false);
  $('#notice').style.opacity = 0;
  $('#hud').hidden = true;
  mod = 'habitat';
  if (tank) {
    tour = aquariumView({
      renderer,
      craft: ships[model][0],
      log: marine,
      selected: lastFish,
      world: dest.id,
      wet: !!ocean,
      reduced: reduce,
      choose(id) {
        lastFish = id;
      },
      exit: leaveHabitat,
      travel(key, visitor) {
        leaveHabitat();
        seaRoute(key, visitor);
      },
      release(records) {
        resetKeys();
        return ocean.transport.release(records, yaw);
      },
      habitat() {
        leaveHabitat();
        openHabitat();
      },
    });
    return;
  }
  if (dive) {
    tour = reefView({
      renderer,
      exit: leaveHabitat,
      reduced: reduce,
      pilot() {
        leaveHabitat();
        oceanLaunch();
      },
    });
    return;
  }
  const observe = () => {
    searchlight = false;
    shipLights.conceal();
    shipLights.detach();
    guns.clear();
    ship.visible = true;
    if (site) site.torchSettings = null;
  };
  if (stage) observe();
  tour = habitatView({
    renderer,
    model,
    world: dest,
    site: ocean ? null : site,
    ledger,
    selected: lastPassenger,
    reduced: reduce,
    choose(id) {
      lastPassenger = id;
    },
    exit: leaveHabitat,
    observe,
    existing: stage ? { stage, subject } : null,
    aquarium() {
      leaveHabitat();
      openHabitat(null, false, true);
    },
    atlas() {
      leaveHabitat();
      panel('atlas');
    },
  });
}
function action(a) {
  if (transition || boot) return;
  if (diving && ['manual', 'steer', 'orbit', 'cruise', 'align', 'course'].includes(a)) {
    brake();
    if (a === 'cruise') return;
  }
  if (a === 'aquarium') return openHabitat(null, false, true);
  if (ocean && a === 'sea-cancel') {
    ocean.transport.cancel();
    instruments();
    return;
  }
  if (
    ocean?.transport.busy &&
    ['surface', 'dive', 'low', 'trench', 'depths', 'hold', 'follow', 'species'].includes(a)
  )
    return notice('Wait for the transfer or select Cancel');
  if (ocean && (a === 'sea-one' || a === 'sea-all')) {
    resetKeys();
    ocean.visit = null;
    ocean.transport.absorb(a === 'sea-all');
    instruments();
    return;
  }
  if (a === 'trench') return trenchLaunch();
  if (a === 'depths' && ocean?.trench) {
    $('#depth-list').hidden = !$('#depth-list').hidden;
    $('#depth-open').setAttribute('aria-expanded', String(!$('#depth-list').hidden));
    return;
  }
  if (a === 'hold' && ocean?.trench) {
    const d = ocean.drive;
    if (d.goal !== null || d.ascending) {
      brake();
      instruments();
      return;
    }
    return diveTo(
      d.onBed
        ? d.depth - 10
        : ocean.resume !== CHALLENGER && Math.abs(d.depth - ocean.resume) > 1
          ? ocean.resume
          : CHALLENGER,
    );
  }
  if ((a === 'pair-watch' || a === 'pair-swap') && ocean) {
    const animal = ocean.target || ocean.nearest(ocean.kind) || ocean.nearest();
    if (!animal?.encounter) return instruments();
    if (a === 'pair-swap') return follow(animal.encounter.other);
    if (first) action('camera');
    ocean.watch = ocean.watch ? null : {};
    return follow(animal);
  }
  if (a === 'illuminate' && ocean) {
    const animal = ocean.target || ocean.nearest(ocean.kind) || ocean.nearest();
    if (animal) {
      follow(animal);
      if (!ocean.trench) {
        ocean.lit = animal;
        ocean.aimRevision = aimBeam.revision;
        ocean.previousAim ??= { ...aimBeam.vector };
      }
      if (!searchlight) action('beam');
    }
    return;
  }
  if (a === 'ocean') return oceanLaunch();
  if (a === 'surface' || a === 'dive') return lowToggle();
  if (a === 'follow' && ocean) return follow(ocean.target ? null : ocean.nearest(ocean.kind));
  if (a === 'species' && ocean) {
    const present = new Set(ocean.animals.map((a) => a.kind));
    const kinds = [...new Set(['shark', 'whale', 'dolphin', 'turtle', ...present])].filter((k) =>
      present.has(k),
    );
    if (!kinds.length) return;
    const current = ocean.kind || ocean.nearest().kind;
    ocean.kind = kinds[(kinds.indexOf(current) + 1) % kinds.length];
    if (ocean.target) follow(ocean.nearest(ocean.kind));
    instruments();
    return;
  }
  if (a === 'habitat') return openHabitat();
  if (a === 'reef' && dest.id === 'earth' && !guided) return openHabitat(null, true);
  if (a === 'globe' || (a === 'course' && site)) return togglePlanet();
  if (globe.active) {
    if (a === 'globe-home') return globe.home();
    if (a === 'low') return togglePlanet();
    if (!['plus', 'minus', 'beam', 'fullscreen', 'audio', 'brake', 'boost'].includes(a)) {
      if (a === 'seat' || a === 'camera') return notice('Descend for cockpit view');
      togglePlanet();
    }
  }
  if (
    guided &&
    [
      'land',
      'eras',
      'orbit',
      'course',
      'inspect',
      'hangar',
      'align',
      'manual',
      'steer',
      'cruise',
      'next',
    ].includes(a)
  ) {
    stopTransfer();
    if (a === 'land' || a === 'cruise' || a === 'orbit') return;
  }
  if (a === 'guide' && site) return notice('Return to orbit with L before starting a course');
  if (a === 'eras' && dest.i !== 0) return notice('Earth eras are available at Earth');
  if (['atlas', 'hangar', 'log', 'help', 'info', 'course', 'eras'].includes(a)) return panel(a);
  switch (a) {
    case 'overview':
      return openMap();
    case 'bearing':
      if (!guided && !site) return depart(bodies[$('#bearing').dataset.target]);
      return;
    case 'guide':
      if (guided || diving) {
        brake();
        return;
      }
      return depart(suggested());
    case 'beam':
      searchlight = !searchlight;
      refresh();
      if (ocean?.trench) return;
      return notice(
        searchlight
          ? ocean
            ? 'Underwater searchlight on'
            : site && flying()
              ? 'Absorb all within 60 m · Next to focus on one'
              : 'Underbody searchlight on'
          : 'Underbody searchlight off',
      );
    case 'low':
      return lowToggle();
    case 'home':
      return home();
    case 'release':
      course.lock = null;
      closePanel();
      return;
    case 'travel':
      return jump(suggested());
    case 'skyrate':
      if (site) return;
      rate = (rate + 1) % skyRates.length;
      showTime();
      notice(
        'Sky clock · ' + skyRates[rate][1] + ' · ' + simulationDate().toISOString().slice(0, 10),
      );
      return;
    case 'inspect':
      return inspect();
    case 'fly':
      closePanel();
      break;
    case 'audio':
      sonar();
      break;
    case 'fullscreen':
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen)
        document.documentElement.requestFullscreen().catch(() => notice('Full screen unavailable'));
      else notice('Use browser full screen');
      break;
    case 'left':
    case 'right':
      yaw += ((a === 'left' ? 1 : -1) * pi) / 4;
      break;
    case 'front':
      yaw = site.local.hdg;
      pitch = 0.055;
      break;
    case 'day':
      site.phase = site.phase < 0.23 || site.phase > 0.77 ? 0.47 : 0.92;
      site.auto = false;
      refresh();
      break;
    case 'cruise':
      if (!site && course.lock && course.lock !== dest) return depart(course.lock);
      if (orbit) orbitToggle();
      cruise = !cruise;
      if (!cruise) burn = false;
      break;
    case 'boost':
      if (orbit) orbitToggle();
      burn = !burn;
      break;
    case 'steer':
      if (orbit) orbitToggle();
      break;
    case 'manual':
      if (orbit) orbitToggle();
      cruise = false;
      break;
    case 'brake':
      resetKeys();
      brake();
      break;
    case 'align':
      resetKeys();
      brake();
      if (site) {
        yaw = site.local.hdg;
        pitch = -0.15;
        break;
      }
      if (mod === 'course') {
        course.lock ??= suggested();
        closePanel();
      }
      heading((course.lock || dest).pos.clone().sub(pos));
      break;
    case 'plus':
      return gearChange(2);
    case 'minus':
      return gearChange(0.5);
    case 'seat':
    case 'camera':
      if (ocean) ocean.watch = null;
      disengage();
      first = !first;
      if (flying()) {
        refresh();
        break;
      }
      if (site) {
        action(first ? 'front' : 'return');
        refresh();
        notice(first ? 'Seated · Drag to look around' : 'On foot · C to board');
        break;
      }
      notice(first ? 'Pilot seat · Drag to steer · C for outside view' : 'Chase view');
      refresh();
      break;
    case 'orbit':
      if (!site) orbitToggle();
      break;
    case 'land':
      if (!site && dest.site) jump(dest, 'land');
      else if (!site) notice('This object has no landing site');
      break;
    case 'lift':
      if (site) jump(dest, 'lift');
      break;
    case 'next':
      depart(bodies[$('#tag').dataset.to]);
      break;
    case 'return':
      yaw = site.local.exit();
      pitch = -0.12;
      break;
    case 'conditions':
    case 'weather':
      if (!site || dest.weather === 'Vacuum') return;
      cycleWeather(site);
      refresh();
      notice('Weather · ' + conditions(site) + (dest.i === 0 ? ' · Y to change' : ''));
      break;
    case 'cycle':
      site.auto = !site.auto;
      refresh();
      break;
    case 'torch':
      if (first || flying()) return action('beam');
      site.torch = !site.torch;
      refresh();
      break;
    case 'life':
      site.wildlife.visible = !site.wildlife.visible;
      refresh();
      break;
  }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('button');
  if (e.target === $('#modal')) closePanel();
  if (!el || transition) return;
  const { a, go, model: i } = el.dataset;
  if (el.dataset.depth && !ocean?.transport.busy) return diveTo(Number(el.dataset.depth));
  if (el.dataset.watch) return openHabitat(el.dataset.watch);
  if (el.dataset.era) {
    era = eras.find((k) => k.id === el.dataset.era);
    return jump(bodies.earth, 'land');
  }
  if (el.dataset.track) {
    course.lock = bodies[el.dataset.track];
    action('align');
    notice('Locked · ' + course.lock.name);
    return;
  }
  if (a) action(a);
  if (go) jump(bodies[go]);
  if (i != null) {
    choose(+i);
    closePanel();
    notice('Piloting ' + ships[model][0]);
  }
});
window.addEventListener('keydown', (e) => {
  if (tour) return tour.key(e, true);
  if (
    !e.repeat &&
    e.code === 'KeyH' &&
    e.shiftKey &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    (!mod || mod === 'log')
  ) {
    e.preventDefault();
    return openHabitat();
  }
  if (transition?.descent && e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) transition.skip = true;
    return;
  }
  if (
    !overview.active &&
    !mod &&
    !transition &&
    !boot &&
    !$('#beam-controls').hidden &&
    aimBeam.key(e, held)
  )
    return;
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (overview.active) {
    if (!e.repeat) overview.key(e);
    return;
  }
  if (ocean && !mod && e.code === 'Escape' && !$('#depth-list').hidden) {
    $('#depth-list').hidden = true;
    $('#depth-open').setAttribute('aria-expanded', 'false');
    return;
  }
  if (globe.active && !mod && e.code === 'Escape') return togglePlanet();
  if (mod === 'inspect') {
    if (!e.repeat || e.code !== 'KeyX') inspection.key(e);
    return;
  }
  if (e.code === 'Escape') {
    if (!mod && guns.engaged) return guns.toggle();
    if (!mod && (guided || diving)) brake();
    if (hide) {
      hide = false;
      $('#hud').hidden = false;
    }
    return closePanel();
  }
  if (mod === 'hangar' && e.code === 'KeyX') return inspect();
  if (mod || transition || boot) return;
  if (e.code === 'Enter' && e.target.closest?.('#deck button')) return;
  if (guns.active && (e.code === 'Enter' || e.code === 'NumpadEnter')) {
    if (
      e.target.closest?.('button:focus-visible') &&
      e.target.id !== 'fire' &&
      e.target.id !== 'drones'
    )
      return;
    e.preventDefault();
    if (!e.repeat) guns.start('keys');
    return;
  }
  if ((e.code === 'Digit0' || e.code === 'Numpad0') && !held.has('KeyK')) {
    if (!e.repeat && guns.active) guns.toggle();
    return;
  }
  if (e.target.type === 'range' && e.code.startsWith('Arrow')) return;
  if (e.code === 'Space' || e.code === 'F2' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  if (diving && (/^Key[WASDQE]$/.test(e.code) || e.code.startsWith('Arrow'))) brake();
  if (globe.active && e.code === 'KeyQ') return togglePlanet();
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) cruise = false;
  held.add(e.code);
  if (e.code === 'KeyW') {
    forwardTime = 0;
    canAssist = true;
  }
  if (
    [
      'KeyS',
      'KeyA',
      'KeyD',
      'KeyQ',
      'KeyE',
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
    ].includes(e.code)
  ) {
    canAssist = false;
    stopTransfer();
  }
  const a = {
    KeyZ: site ? 'globe' : 'overview',
    KeyP: 'guide',
    F2: 'beam',
    KeyB: 'low',
    KeyG: 'course',
    KeyU: e.shiftKey && dest.id === 'earth' ? 'reef' : 'eras',
    KeyX: 'inspect',
    KeyY: globe.active ? null : site ? 'weather' : 'skyrate',
    KeyM: e.shiftKey && dest.id === 'earth' ? 'trench' : 'atlas',
    KeyH: 'hangar',
    KeyJ: 'log',
    KeyF: 'fullscreen',
    KeyC: 'camera',
    KeyL: site ? 'lift' : 'land',
    KeyO: e.shiftKey && oceans[dest.id] ? 'ocean' : 'orbit',
    KeyI: e.shiftKey ? 'aquarium' : 'info',
    Slash: 'help',
  }[e.code];
  if (a) return action(a);
  if (e.code === 'KeyV') {
    disengage();
    $('#hud').hidden = hide = !hide;
    if (hide) notice('V to restore controls');
  }
  if (e.code === 'KeyR') {
    if (globe.active) globe.home();
    else if (site) home();
    else {
      boost = 1;
      $('#notice').style.opacity = 0;
      spawn(dest);
    }
  }
  if (e.code === 'KeyT' && ocean && e.shiftKey) return action('sea-all');
  if (e.code === 'KeyT' && !ocean && e.shiftKey && flying() && searchlight && !globe.active)
    return capture.absorb();
  if (e.code === 'KeyT') action(site && !globe.active && !first && !flying() ? 'torch' : 'beam');
  if (!site && e.code === 'Minus') openMap();
  if (!site && e.code === 'Equal') zoom = clamp(zoom * 1.2, 0.62, 4);
  if (e.code === 'KeyN' && site && !globe.active) action('day');
  if (/^Digit[1-6]$/.test(e.code)) {
    choose(Number(e.code.slice(-1)) - 1);
    notice('Piloting ' + ships[model][0]);
  }
  if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
    gearChange(e.code === 'BracketLeft' ? 0.5 : 2);
  }
  if (e.code === 'Space' && (!site || flying() || globe.active)) brake();
});
window.addEventListener('keyup', (e) => {
  if (tour) return tour.key(e, false);
  held.delete(e.code);
  if (e.code === 'Enter' || e.code === 'NumpadEnter') guns.release('keys');
  if (e.code === 'KeyW') {
    throughAt = 0;
    if (guided?.mode === 'hold') stopTransfer();
  }
});
window.addEventListener('blur', resetKeys);
const canvas = renderer.domElement;
canvas.oncontextmenu = (e) => {
  if (guns.active && !mod) e.preventDefault();
};
canvas.onlostpointercapture = (e) => guns.release(e.pointerId);
canvas.onpointerdown = (e) => {
  if (mod === 'inspect') {
    canvas.setPointerCapture(e.pointerId);
    return inspection.down(e);
  }
  if (mod || transition || boot) return;
  if (e.button === 2 && guns.active) {
    canvas.setPointerCapture(e.pointerId);
    guns.start(e.pointerId, e.clientX, e.clientY);
    e.preventDefault();
    return;
  }
  if (e.button !== 0) return;
  if (e.pointerType === 'touch' && !site && drag && e.pointerId !== drag.id) {
    const gap = Math.hypot(drag.x - e.clientX, drag.y - e.clientY);
    if (gap > 2) {
      drag.pinch = { id: e.pointerId, x: e.clientX, y: e.clientY, gap };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
  }
  canvas.setPointerCapture(e.pointerId);
  if (diving) brake();
  canAssist = false;
  stopTransfer();
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, length: 0 };
  if (orbit) orbitToggle();
};
canvas.onpointermove = (e) => {
  guns.move(e.pointerId, e.clientX, e.clientY);
  if (mod === 'inspect') return inspection.move(e);
  if (drag?.pinch) {
    const pair = drag.pinch;
    const finger = e.pointerId === pair.id ? pair : drag;
    finger.x = e.clientX;
    finger.y = e.clientY;
    const gap = Math.hypot(pair.x - drag.x, pair.y - drag.y);
    if (gap < pair.gap * 0.8) openMap();
    return;
  }
  if (e.pointerId !== drag?.id) return;
  let speed = (0.0039 * ships[model][5]) / zoom;
  drag.length += Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
  if (globe.active) {
    globe.turn(-(e.clientX - drag.x) * 0.006);
    drag.x = e.clientX;
    drag.y = e.clientY;
    return;
  }
  if (drag.length >= 5) {
    capture.releaseView();
    if (ocean) ocean.target = null;
  }
  yaw -= (e.clientX - drag.x) * speed;
  pitch = clamp(pitch - (e.clientY - drag.y) * speed, -1.565, 1.565);
  drag.x = e.clientX;
  drag.y = e.clientY;
};
canvas.onpointerup = canvas.onpointercancel = (e) => {
  guns.release(e.pointerId);
  if (e.button === 2) return;
  if (e.type === 'pointerup' && !drag?.pinch && drag?.id === e.pointerId && drag.length < 5) {
    if (globe.active) globe.click(e.clientX, e.clientY);
    else if (ocean && !mod && !transition) {
      const animal = ocean.pick(cam, e.clientX, e.clientY);
      if (animal) follow(animal);
    } else if (!site && !mod && !transition && !overview.active) {
      const ray = new T.Raycaster();
      ray.setFromCamera(
        new T.Vector2((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight),
        cam,
      );
      const seen = catalog.filter((b) => b.disk && b.group3?.visible);
      const match = ray.intersectObjects(
        seen.map((b) => b.disk),
        false,
      )[0];
      if (match) {
        const b = seen.find((b) => b.disk === match.object);
        if (b && b !== dest) depart(b);
        else if (b?.site) aimAtSurface(b, ray.ray.direction);
      } else guns.tap(e.clientX, e.clientY);
    } else if (site && guns.active && !mod && !transition && e.button === 0) {
      if (searchlight && flying()) {
        if (!capture.pick(e.clientX, e.clientY, cam))
          notice('Aim at nearby life or a loose stone · Next to find one · T to fire by click');
      } else guns.tap(e.clientX, e.clientY);
    }
  }
  drag = null;
  inspection?.up();
};
canvas.onwheel = (e) => {
  if (mod === 'inspect') return inspection.wheel(e);
  if (mod || transition || boot) return;
  e.preventDefault();
  if (globe.active) return globe.zoom(e.deltaY);
  if (ocean) {
    ocean.zoom = clamp(ocean.zoom * Math.exp(e.deltaY * 0.002), 0.55, 2.35);
    return;
  }
  if (!site) {
    const dy = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 240 : 1);
    const next = zoom * Math.exp(-dy * (e.ctrlKey ? 0.016 : 0.0029));
    if (dy > 0 && next < 0.77) return openMap();
    zoom = clamp(next, 0.62, 4);
  }
};
$('#stick').onpointerdown = (e) => {
  e.currentTarget.setPointerCapture(e.pointerId);
  stopTransfer();
  cruise = false;
  joystick(e);
};
function joystick(e) {
  const rect = $('#stick').getBoundingClientRect();
  if (diving) brake();
  stick
    .set(e.clientX - rect.x - rect.width / 2, 0, e.clientY - rect.y - rect.height / 2)
    .divideScalar(35)
    .clampLength(0, 1);
  $('#stick b').style.transform = 'translate(' + stick.x * 31 + 'px,' + stick.z * 31 + 'px)';
}
$('#stick').onpointermove = (e) => {
  if (e.currentTarget.hasPointerCapture(e.pointerId)) joystick(e);
};
$('#stick').onlostpointercapture = () => {
  stick.setScalar(0);
  $('#stick b').style.transform = 'none';
};
$$('[data-key]').forEach((el) => {
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId);
    held.add(el.dataset.key);
  };
  el.onlostpointercapture = () => held.delete(el.dataset.key);
});
const axis = (p, n) => Number(held.has(p)) - Number(held.has(n));
function flight(dt, u) {
  if (throughAt && sim >= throughAt) {
    throughAt = 0;
    if (held.has('KeyW')) canAssist = false;
  }
  if (!transition && dt > 0) animateSystem(dt * skyRates[rate][0], dest, pos);
  const moving = V(
      axis('KeyD', 'KeyA') + stick.x,
      axis('KeyE', 'KeyQ'),
      axis('KeyS', 'KeyW') + stick.z + controls.z - Number(cruise),
    ).clampLength(0, 1),
    fast = burn || held.has('ShiftLeft') || held.has('ShiftRight');
  if (held.has('Space') || throughAt) moving.setScalar(0);
  const turn = axis('ArrowLeft', 'ArrowRight') - controls.x,
    rise = axis('ArrowUp', 'ArrowDown') - controls.y;
  if (orbit && (moving.lengthSq() || turn || rise)) orbitToggle();
  yaw += turn * dt * 1.31;
  pitch = clamp(pitch + rise * dt, -1.555, 1.555);
  if (orbit) {
    const v = pos
      .clone()
      .sub(dest.pos)
      .applyAxisAngle(V(0, 1, 0), ORBIT_RATE * dt);
    pos.copy(dest.pos).add(v);
    heading(v.negate());
  }
  cam.rotation.set(pitch, yaw, 0, 'YXZ');
  cam.fov = (cam.aspect < 0.95 ? 70 : 54) / zoom + (fast && moving.lengthSq() ? 3 : 0);
  if (transition && !reduce) {
    if (transition.kind === 'warp') cam.fov += sin(pi * u) * 23;
    else {
      const f = transition.descent ? clamp(u * 8, 0, 1) : clamp((1 - u) * 1.9, 0, 1);
      const look = new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().lookAt(pos, dest.pos, V(0, 1, 0)),
      );
      cam.quaternion.slerp(look, f);
      cam.fov *= 1 - f * (transition.impact ? 0.14 : 0.63);
    }
  }
  cam.updateProjectionMatrix();
  const forward =
    moving.z < -0.7 && Math.abs(moving.x) + Math.abs(moving.y) < 0.03 && held.has('KeyW');
  if (!guided && !mod && !transition && !orbit && canAssist && forward && !(turn || rise || drag)) {
    forwardTime += dt;
    const target =
      course.lock || (course.current !== dest ? course.current : nextStop(dest, bodies));
    if (target && target !== dest && !intersectsWorld(dest, pos, cam.getWorldDirection(V()))) {
      const angle = cam.getWorldDirection(V()).angleTo(target.pos.clone().sub(pos));
      if ((course.lock && angle < 0.25) || (angle < 0.35 && forwardTime >= 0.82))
        depart(target, 'hold');
    }
  } else forwardTime = 0;
  if (
    guided &&
    (turn ||
      rise ||
      moving.x ||
      moving.y ||
      moving.z > 0 ||
      held.has('Space') ||
      (guided.mode === 'hold' && !held.has('KeyW')))
  )
    stopTransfer();
  let contact;
  if (guided) {
    const courseNow = guided;
    courseNow.advance(dt, pos, vel, lightAt(courseNow.to), fast);
    const to = courseNow.to;
    heading(to.pos.clone().sub(pos));
    const ease = T.MathUtils.smoothstep(courseNow.elapsed, 0, 0.65);
    if (ease < 1) {
      cam.quaternion.slerpQuaternions(courseNow.startView, cam.quaternion.clone(), ease);
      yaw = cam.rotation.y;
      pitch = cam.rotation.x;
    }
    moving.set(0, 0, -1);
    if (courseNow.done) {
      dest = to;
      record(dest.id);
      course.lock = null;
      const continued = courseNow.mode === 'hold' && held.has('KeyW') && dest.site;
      stopTransfer();
      resetKeys();
      if (continued) {
        held.add('KeyW');
        throughAt = sim + 1.4;
      }
      probeAt = -10;
      notice('Arrived · ' + dest.name + (dest.site ? ' · L to land' : ' · O to orbit'));
      moving.setScalar(0);
    }
  } else if (!transition && !orbit) {
    const close = drive({
      position: pos,
      velocity: vel,
      direction: moving.clone().applyQuaternion(cam.quaternion),
      seconds: dt,
      body: dest,
      bodies: catalog,
      multiplier: (fast ? 6 : 1) * ships[model][4] * boost,
      onContact(b, dir) {
        contact = { body: b, direction: dir };
      },
    });
    if (!contact && cruise && dt > 0 && vel.lengthSq() === 0) {
      brake();
      notice('Approach limit · Flight stopped');
    }
    if (close !== dest) {
      dest = close;
      record(close.id);
      refresh();
    }
  }
  compose(scene, pos, dest);
  // The simulation reaches radius exactly. Leave enough render depth for
  // the chase camera to see the hull while the orbital mesh fades out.
  if (dest.site && dest.group3 && pos.distanceTo(dest.pos) < dest.r * 1.004) {
    dest.group3.scale.setScalar(dest.group3.position.length() / 1.004);
  }
  if (contact) enterSurface(contact.body, contact.direction);
  const lightBody = guided && guided.fraction > 0.5 ? guided.to : dest;
  const star =
    lightBody.i === 11 ? bodies.proxima : lightBody.i === 14 ? bodies.trappist : bodies.sun;
  const toSun = star.pos.clone().sub(pos).normalize();
  const planetDirection = lightBody.pos.clone().sub(pos);
  const ratio = lightBody.r / Math.max(1, planetDirection.length());
  planetDirection.normalize();
  const coverage = Math.min(1, ratio * 2.6);
  const shadow =
    lightBody.star || lightBody.deep
      ? 0
      : T.MathUtils.smoothstep(
          planetDirection.dot(toSun),
          Math.sqrt(Math.max(0, 1 - ratio * ratio)) - 0.003,
          Math.sqrt(Math.max(0, 1 - ratio * ratio)) + 0.002,
        );
  if (lightBody.deep) toSun.copy(lightAt(lightBody));
  key.position.copy(toSun).multiplyScalar(10);
  key.intensity = 3.6 * (1 - 0.97 * shadow);
  key.color.set(0xfff4e5);
  const palette = [
    0x9dcaff, 0xe0dcdb, 0xc6bec2, 0xffc77c, 0xff9c78, 0xffcd9c, 0xffdaa5, 0x8cfaff, 0x668bff,
  ];
  fill.color.set(palette[lightBody.i] || 0xc6daff);
  fill.position.copy(planetDirection).multiplyScalar(8);
  fill.intensity = 0.49 + coverage * (0.62 + 0.86 * (1 - shadow));
  scene.environmentIntensity = 1.15 + coverage * 0.66;
  deploy(0);
  ship.visible = !first;
  const s = Math.min(1, cam.aspect * 0.95);
  const warp = transition?.kind === 'warp' && !reduce;
  const intensity = warp
    ? sin(pi * u)
    : !reduce && guided
      ? (0.17 + 0.21 * Number(fast)) * sin(pi * guided.fraction)
      : !reduce && fast
        ? moving.length() * 0.16
        : 0;
  travelTime += dt * (warp ? 1.5 : 0.43);
  const uniforms = streaks.material.uniforms;
  uniforms.power.value = intensity;
  uniforms.time.value = travelTime;
  streaks.visible = false;
  passing.root.visible = false;
  ship.scale.setScalar(s * (1 - intensity * 0.45));
  const z = 8 * zoom;
  ship.position
    .set(-0.57 * s, -1.29 + sin(sim * 1.09) * 0.033 - (cam.aspect < 0.85 ? 0.32 : 0), -z)
    .applyQuaternion(cam.quaternion);
  ship.quaternion
    .copy(cam.quaternion)
    .multiply(
      new T.Quaternion().setFromEuler(
        new T.Euler(
          0.113 + moving.z * 0.09,
          0.23 + sin(sim * 0.2) * 0.09,
          -0.123 - moving.x * 0.205 + sin(sim * 0.7) * 0.02,
        ),
      ),
    );
  const power = warp
    ? 1
    : guided
      ? 0.65 + 0.35 * Math.sin(Math.PI * guided.fraction)
      : orbit
        ? 0.52
        : Math.min(1, Math.max(moving.length() * 0.76, Math.log10(1 + vel.length()) * 0.18));
  if (!boot && (sim - probeAt > (power > 0.05 ? 0.34 : 1.6) || probeAt < 0)) {
    probeAt = sim;
    ship.visible = false;
    shipLights.conceal();
    guns.conceal(true);
    probe.update(renderer, scene);
    guns.conceal(false);
    scene.environment = envMap.texture;
    ship.visible = !first;
  }
  const flow = orbit ? V(0, ORBIT_RATE, 0).cross(pos.clone().sub(dest.pos)) : vel;
  passing.place(flow, dt, sim, reduce, !!transition, ship.position);
  shipLights.draw({
    scene,
    ship,
    index: model,
    dt,
    time: sim,
    power,
    beam: searchlight,
    aim: aimBeam.vector,
    local: null,
    first,
    boost: fast || warp,
    reduced: reduce,
  });
  streaks.visible = intensity > 0.01 && (warp || !!guided);
  if (!transition)
    guns.step({ scene, ship, cam, site: null, catalog, first, dt, color: ships[model][2] });
  renderer.render(scene, cam);
  if (first && !hide) {
    cabin ??= cockpit(renderer, reduce, action, controls, clickSound);
    const local = (course.lock || dest).pos
      .clone()
      .sub(pos)
      .applyAxisAngle(V(0, 1, 0), -yaw);
    cabin.draw({
      dt,
      t: sim,
      model,
      color: ships[model][2],
      world: guided?.to.name || dest.name,
      guided: !!guided,
      remaining: guided?.remaining,
      beam: searchlight,
      canLand: !guided && !!dest.site,
      deep: dest.deep,
      alt: distLabel(
        guided
          ? Math.max(0, pos.distanceTo(guided.to.pos) - guided.to.r)
          : Math.max(0, pos.distanceTo(dest.pos) - (dest.deep ? 0 : dest.r)),
      ),
      speed: distLabel(orbit ? orbitSpeed(pos, dest) : vel.length()) + '/s',
      radar: $('#radar'),
      pitch,
      yaw,
      target: Math.hypot(local.x, local.z) < 0.001 ? 0 : Math.atan2(local.x, -local.z),
      time: simulationDate().toISOString().slice(11, 16),
      rate: skyRates[rate][1],
      drive: guided ? 0.85 + 0.15 * Math.sin(Math.PI * guided.fraction) : moving.length(),
      x: clamp(moving.x - turn, -1, 1),
      z: moving.z,
      stickY: clamp(-rise - moving.y * 0.55 + moving.z * 0.45, -1, 1),
      audio: sound,
      fast,
      cruise,
      orbit,
      gain: boost * (fast ? 6 : 1),
      light: key.position,
      attitude: cam.quaternion,
      map: scene.environment,
    });
  }
}
function localRange({ x, z }) {
  const d = Math.hypot(x, z);
  return d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m';
}
function walk(dt, u) {
  const pilot = site.local;
  const turn = axis('ArrowLeft', 'ArrowRight') - controls.x,
    rise = axis('ArrowUp', 'ArrowDown') - controls.y;
  yaw += turn * dt * 1.3;
  const limit = flying() ? 0.98 : first ? 1.25 : 1.53;
  pitch = clamp(pitch + rise * dt, -limit, limit);
  const fast = held.has('ShiftLeft') || held.has('ShiftRight') || burn;
  if (ocean) return underwater(dt, fast, turn, rise);
  if (transition?.run) {
    const run = transition.run;
    run.pose(
      clamp((u - 0.125) / 0.875, 0, 1),
      ship,
      cam,
      deploy,
      first,
      [0.97, 1.04, 1.07, 1.13, 0.94, 0.88][model],
    );
    reportDescent(run, u);
  } else if (flying()) {
    const axes = V(
      axis('KeyD', 'KeyA') + stick.x,
      axis('KeyE', 'KeyQ'),
      axis('KeyS', 'KeyW') + stick.z + controls.z - Number(cruise),
    );
    if (held.has('Space') || transition) axes.setScalar(0);
    if (plunge && (!overWater() || axes.y > 0)) plunge = false;
    if (plunge) axes.y = -1;
    if (crossing) {
      const old = pilot.anchor.y;
      crossing += dt;
      // Coast across the waterline with the incoming horizontal velocity.
      // Slow in the splash and abort lateral motion at a bank or pier.
      const x = pilot.anchor.x + pilot.velocity.x * dt,
        z = pilot.anchor.z + pilot.velocity.z * dt;
      if (site.isWater(x, z) && site.clearance(x, z) < 1.2) {
        pilot.anchor.x = x;
        pilot.anchor.z = z;
        pilot.velocity.multiplyScalar(Math.exp(-1.8 * dt));
      } else pilot.velocity.setScalar(0);
      pilot.anchor.y -= dt * 3.9;
      pilot.hdg = yaw;
      if (old > -0.55 && pilot.anchor.y <= -0.55) {
        splash();
        wash();
      }
      if (pilot.anchor.y <= -1.53) {
        enterOcean();
        return underwater(0, fast, turn, rise);
      }
    } else {
      pilot.step(dt, yaw, axes, fast, ships[model][4]);
      if (
        !transition &&
        !pilot.settling &&
        pilot.active &&
        axes.y < -0.6 &&
        (overWater() ? pilot.altitude < 1.95 : pilot.height < 1.95)
      ) {
        // The local height includes obstacles near the hull. An offshore
        // rock beside the ship must not make the surface unreachable.
        const blocked = overWater() && site.clearance(pilot.anchor.x, pilot.anchor.z) > 1.2;
        if (overWater() && !site.tractor.busy && !blocked) {
          crossing = 0.001;
          plunge = false;
        } else {
          const previous = settleTime;
          settleTime += dt;
          if (previous < 0.32 && settleTime >= 0.32) {
            plunge = false;
            const issue = blocked
              ? 'Move clear of the obstruction to dive'
              : overWater()
                ? 'Finish the lift before diving'
                : pilot.descend();
            if (issue) notice(issue);
          }
        }
      } else settleTime = 0;
    }
    // A sustained climb leaves the detailed local scene for spherical flight.
    // Tapping the ceiling to level off should keep the local camera.
    if (pilot.altitude >= 144.95 && axes.y > 0.6 && !transition && !mod) {
      if (!climbTime) notice('Keep climbing for Planet view');
      climbTime += dt;
      if (climbTime >= 1) {
        togglePlanet();
        return;
      }
    } else climbTime = 0;
    pilot.pose(ship, cam, pitch, first, deploy, sim);
    if (!flying()) {
      resetKeys();
      action(first ? 'front' : 'return');
      refresh();
      notice('Touchdown');
    }
  } else {
    if (!first) {
      const dir = V(axis('KeyD', 'KeyA') + stick.x, 0, axis('KeyS', 'KeyW') + stick.z)
        .clampLength(0, 1)
        .applyAxisAngle(V(0, 1, 0), yaw);
      const eye = site.eye,
        q = eye.clone().addScaledVector(dir, dt * (fast ? 9 : 3.6));
      if (
        Math.hypot(q.x - pilot.anchor.x, q.z - pilot.anchor.z) > 2.05 &&
        pilot.canStand(q.x, q.z)
      ) {
        eye.x = q.x;
        eye.z = q.z;
      }
      eye.y = T.MathUtils.lerp(eye.y, site.H(eye.x, eye.z) + 1.67, 1 - Math.exp(-dt * 18));
      cam.position.copy(eye);
    } else {
      cam.position.copy(pilot.anchor);
      cam.position.y += [0.97, 1.04, 1.07, 1.13, 0.94, 0.88][model] - 0.61;
    }
    cam.rotation.set(pitch, yaw, 0, 'YXZ');
    ship.position.copy(pilot.anchor);
    ship.rotation.set(0, pilot.hdg, 0, 'YXZ');
    deploy(1);
    if (transition?.kind === 'lift' && !reduce) {
      const s = clamp(u * 2, 0, 1);
      cam.position.y += s * s * 33;
      cam.rotation.x -= (first ? 0.42 : 0.95) * s;
      ship.position.y += s * s * 22;
      deploy(1 - T.MathUtils.smoothstep(s, 0.06, 0.32));
    }
  }
  if (turn || rise) capture.releaseView();
  if (!first && flying() && !transition) capture.frame(cam, ship, site, dt, searchlight, reduce);
  if (searchlight && !first && flying()) aimBeam.pitch(pitch);
  site.torchSettings = first || flying() ? null : aimBeam.vector;
  site.update(dt, sim, cam);
  shipLights.conceal();
  guns.conceal(true);
  site.reflect(renderer, ship);
  guns.conceal(false);
  const projection = shipLights.draw({
    scene: site.env,
    ship,
    index: model,
    dt,
    time: sim,
    power: flying() ? Math.min(1, 0.22 + pilot.speed / 17) : 0,
    beam: searchlight,
    aim: capture.optics(dt),
    local: site,
    first,
    boost: fast,
    reduced: reduce,
  });
  capture.update(
    dt,
    site,
    !transition && flying() && searchlight ? projection : null,
    ship.rotation.y,
  );
  ship.visible = !first;
  if (!transition)
    guns.step({ scene: site.env, ship, cam, site, catalog, first, dt, color: ships[model][2] });
  renderer.render(site.env, cam);
  drawCabin(dt, pilot, fast, turn, rise);
}
function drawCabin(dt, pilot, fast, turn, rise) {
  if (first && !hide) {
    cabin ??= cockpit(renderer, reduce, action, controls, clickSound);
    const homeOffset = relativeFrame(dest, origin, base);
    const local = (
      flying()
        ? V(homeOffset.x - pilot.anchor.x, 0, homeOffset.z - pilot.anchor.z)
        : site.sun.clone()
    ).applyAxisAngle(V(0, 1, 0), -yaw);
    cabin.draw({
      dt,
      t: sim,
      model,
      color: ships[model][2],
      world: dest.name,
      ground: !flying(),
      local: flying(),
      gain: +(pilot.power * (fast ? 32 / 12 : 1)).toFixed(2),
      range: localRange(local),
      alt: (pilot.height || 0).toFixed(1) + ' m',
      speed: pilot.speed.toFixed(1) + ' m/s',
      radar: $('#radar'),
      cruise,
      orbit: false,
      underwater: !!ocean,
      overWater: overWater(),
      condition: ocean ? 'Submerged' : conditions(site),
      site: site.regionName || siteName(dest),
      daylight: site.sun.y > 0,
      phase: site.phase,
      torch: searchlight,
      beam: searchlight,
      auto: site.auto,
      weather: site.weather,
      air: dest.weather !== 'Vacuum',
      pitch,
      yaw,
      target: Math.hypot(local.x, local.z) < 0.001 ? 0 : Math.atan2(local.x, -local.z),
      time: timeName(site.phase),
      rate: site.auto ? 'Cycle' : 'Hold',
      audio: sound,
      drive: pilot.command.length(),
      x: clamp(pilot.command.x - turn, -1, 1),
      z: pilot.command.z,
      stickY: clamp(-rise + pilot.command.z * 0.45, -1, 1),
      fast,
      light: site.sun,
      attitude: cam.quaternion,
      map: ocean?.scene.environment || site.env.environment,
    });
  }
}
let last = 0,
  readAt = -1,
  boot = true;
function frame(now) {
  let dt =
    last && !document.hidden ? Math.min(site ? 0.08 : 0.25, Math.max(0, (now - last) / 1000)) : 0;
  last = now;
  if (tour) {
    dt = Math.min(0.08, dt);
    if (tour.outside) sim += dt;
    tour.frame(dt, sim);
    requestAnimationFrame(frame);
    return;
  }
  if (mod || boot || overview.active) dt = 0;
  sim += dt;
  if (amp) {
    amp.gain.setTargetAtTime(
      sound && !document.hidden ? (transition ? 0.064 : 0.023) : 0,
      ctx.currentTime,
      0.12,
    );
    hum.frequency.setTargetAtTime(
      transition ? 98 : site ? 40 : 54 + clamp((vel.length() / dest.r) * 16, 0, 51),
      ctx.currentTime,
      0.24,
    );
  }
  if (boot) {
    compose(scene, pos, dest);
    if (!tex.earth.image || !tex.clouds.image || !tex.stars.image) {
      requestAnimationFrame(frame);
      return;
    }
    boot = false;
  }
  if (mod === 'inspect') {
    inspection.render();
    requestAnimationFrame(frame);
    return;
  }
  if (overview.active) {
    overview.render(now);
    requestAnimationFrame(frame);
    return;
  }
  if (globe.active) {
    globe.draw({
      dt,
      t: sim,
      model,
      ship,
      shipLights,
      fast: burn || held.has('ShiftLeft') || held.has('ShiftRight'),
      beam: searchlight,
      aim: aimBeam.vector,
      first: false,
      steer: axis('ArrowLeft', 'ArrowRight') - controls.x,
      x: axis('KeyD', 'KeyA') + stick.x,
      z: axis('KeyS', 'KeyW') + stick.z + controls.z - Number(cruise),
      gain: site.local.power,
      brake: held.has('Space'),
    });
    requestAnimationFrame(frame);
    return;
  }
  const u = transition ? advance(now) : 0;
  if (foamAge < 1) {
    foamAge = Math.min(1, foamAge + dt);
    $('#waterline').style.opacity =
      0.83 *
      T.MathUtils.smoothstep(foamAge, 0, 0.24) *
      (1 - T.MathUtils.smoothstep(foamAge, 0.24, 0.94));
  }
  if (site) walk(dt, u);
  else flight(dt, u);
  if (ocean || now - readAt > 90) {
    readAt = now;
    telemetry();
  }
  if (!$('#loading').hidden) $('#loading').hidden = true;
  requestAnimationFrame(frame);
}
$$('i[data-icon]').forEach((e) => (e.outerHTML = icon(e.dataset.icon)));
audioIcon();
let tour = null,
  lastPassenger;
let storage;
try {
  storage = window.localStorage;
} catch {}
const marine = marineLog(swimmerKinds, storage);
let lastFish;
const ledger = lifeLedger(storage);
const capture = recovery(aimBeam, notice, ledger, (id) => {
  lastPassenger = id;
  const count = $('#aboard-count');
  if (count) count.textContent = ledger.occupants.length;
});
choose(0);
spawn(dest);
$('#loading small').textContent = 'Loading Earth orbit';
requestAnimationFrame(frame);
document.addEventListener('visibilitychange', () => {
  last = 0;
  resetKeys();
  if (document.hidden) silenceImpacts();
  if (document.hidden && amp) amp.gain.value = 0;
});
