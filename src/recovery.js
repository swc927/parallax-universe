import { Vector3, MathUtils } from 'three';
// The beam can track an eligible object. Only an explicit command starts a lift.
export function recovery(aim, notice, ledger, collected) {
  const panel = document.createElement('div');
  panel.id = 'recovery';
  panel.hidden = true;
  panel.innerHTML = `
    <div id="subject"><small>Tractor beam</small><b>Searching</b></div>
    <button id="next-subject" title="Track another object within 60 metres">Next</button>
    <button id="absorb" title="Bring the focused object aboard (Shift + T)" aria-keyshortcuts="Shift+T" disabled>Absorb</button>`;
  document.querySelector('#weapons').prepend(panel);
  const next = panel.querySelector('#next-subject'),
    button = panel.querySelector('#absorb');
  const label = panel.querySelector('b'),
    status = panel.querySelector('small');
  let current = null,
    field = null,
    key = null,
    revision = 0,
    heading = 0,
    exposure = 1;
  const midpoint = new Vector3(),
    side = new Vector3(),
    eye = new Vector3();
  let following = false,
    weight = 0,
    subject = null;
  function track(target, select = false) {
    if (!target || !current || field.busy) return;
    if (select) {
      following = true;
      subject = target;
      // Keep the lens on the same side of the lifting column throughout a shot.
      const { x, z } = target.point.clone().sub(current.origin);
      side.set(-z, 0, x);
      if (side.lengthSq() < 0.01) side.set(Math.sin(heading), 0, Math.cos(heading));
      side.normalize();
      if (side.x * Math.sin(heading) + side.z * Math.cos(heading) < 0) side.negate();
    }
    revision = aim.revision;
    key = target.key;
    aim.pointAt(target.point.clone().sub(current.origin), heading);
    button.disabled = field.focus?.key !== key;
    label.textContent = target.label;
  }
  function absorb() {
    if (!current || !field || field.busy) return;
    if (button.disabled || !field.absorb()) return notice('Focus on a nearby object first');
    button.disabled = next.disabled = true;
  }
  next.onclick = () => {
    if (!current || field.busy) return;
    const list = field.targets();
    if (!list.length) return notice('Climb above an animal or loose stone · Range 60 m');
    const i = list.findIndex((o) => o.key === key);
    track(list[(i + 1) % list.length], true);
  };
  button.onclick = absorb;
  return {
    absorb,
    releaseView() {
      following = false;
    },
    reset(site) {
      if (field && site?.tractor === field) field.update(0, site, null);
      panel.hidden = true;
      key = field = current = subject = null;
      following = false;
      weight = 0;
      exposure = 1;
    },
    frame(cam, ship, site, dt, on, reduced) {
      if (reduced || !subject) return;
      const active = following && on && key && revision === aim.revision;
      if (active) {
        const q = field.focus?.key === key ? field.focus : subject;
        const d = ship.position.distanceTo(q.point);
        const span = (7.8 + 0.42 * d) * Math.max(1, 1 / cam.aspect);
        const a = weight ? 1 - Math.exp(-dt * 6) : 1;
        midpoint.lerp(ship.position.clone().lerp(q.point, 0.49), a);
        const desired = midpoint.clone().addScaledVector(side, span);
        desired.y += 2.2 + d * 0.25;
        eye.lerp(desired, a);
      }
      weight = MathUtils.damp(weight, active ? 1 : 0, 6.8, dt);
      if (weight < 0.002 && !active) {
        weight = 0;
        subject = null;
        return;
      }
      const s = MathUtils.smoothstep(weight, 0, 1);
      const from = cam.quaternion.clone();
      cam.position.lerp(eye, s);
      const { x, z } = cam.position;
      const floor = site.b.giant
        ? 0
        : Math.max(site.isWater(x, z) ? -1.15 : -Infinity, site.H(x, z));
      cam.position.y = Math.max(cam.position.y, floor + site.clearance(x, z) + 1.2);
      // In portrait, keep the lift below the flight controls and above the gimbal.
      const inset = 0.125 * (1 - MathUtils.smoothstep(cam.aspect, 0.55, 0.87));
      cam.lookAt(midpoint.x, midpoint.y + inset * cam.position.distanceTo(midpoint), midpoint.z);
      cam.quaternion.slerp(from, 1 - s);
    },
    log() {
      const inventory = new Map();
      for (const r of ledger.aboard) inventory.set(r.label, (inventory.get(r.label) || 0) + 1);
      if (ledger.stones) inventory.set('Stone', ledger.stones);
      const box = document.createElement('div');
      box.id = 'cargo';
      box.innerHTML = '<small>Cargo aboard</small>';
      for (const [name, count] of inventory) {
        const line = document.createElement('span');
        line.textContent = name + ' × ' + count;
        box.append(line);
      }
      if (!inventory.size)
        box.innerHTML =
          '<small>Habitat empty</small><span>Fly above wildlife · T → Next → Absorb</span>';
      return box.outerHTML;
    },
    optics(dt) {
      const target = field?.busy ? 0.195 : key ? 0.3 : 1;
      exposure += (target - exposure) * (1 - Math.exp(-dt * 12));
      return { ...aim.vector, brightness: aim.vector.brightness * exposure };
    },
    pick(x, y, cam) {
      if (!current) return false;
      if (field.busy) return true;
      const scale = innerHeight / (2 * Math.tan((cam.fov * Math.PI) / 360));
      let best,
        score = Infinity;
      for (const q of field.targets()) {
        const p = q.point.clone().project(cam);
        if (p.z < -1 || p.z > 1) continue;
        const dist = Math.hypot(
          (p.x + 1) * innerWidth * 0.5 - x,
          (1 - p.y) * innerHeight * 0.5 - y,
        );
        const radius = Math.max(15, (q.radius * scale) / cam.position.distanceTo(q.point));
        if (dist < radius + 5 && dist / radius < score) {
          best = q;
          score = dist / radius;
        }
      }
      if (best) track(best, true);
      return !!best;
    },
    update(dt, site, beam, yaw) {
      field = site.tractor;
      current = beam;
      heading = yaw;
      if (!beam || aim.revision !== revision) key = null;
      panel.hidden = !beam;
      field.update(dt, site, beam ? { ...beam, key } : null);
      if (!beam) return;
      const aboard = field.takePassenger();
      if (aboard) {
        key = null;
        const record = ledger.collect(aboard.label, aboard.id);
        if (record && aboard.id) site.field.recall(aboard.id);
        if (record) collected(record.id);
        notice(aboard.label + ' aboard · ' + (record ? 'Shift + H for habitat' : 'J for cargo'));
      }
      const list = field.targets();
      if (key && !field.busy) {
        const selected = list.find((o) => o.key === key);
        if (selected) track(selected);
        else key = null;
      }
      const focus = field.focus;
      button.disabled = !focus || field.busy;
      next.disabled = field.busy;
      const line = field.busy
        ? 'Lifting ' + Math.round(100 * field.progress) + '%'
        : focus
          ? 'In focus · ' + Math.round(focus.distance) + ' m'
          : key
            ? 'Tracking'
            : 'Tractor beam';
      const subject =
        focus?.label ||
        (key
          ? list.find((o) => o.key === key)?.label
          : list.length
            ? 'Select target'
            : 'Climb higher');
      if (status.textContent !== line) status.textContent = line;
      if (label.textContent !== subject) label.textContent = subject;
      panel.classList.toggle('lifting', field.busy);
    },
  };
}
