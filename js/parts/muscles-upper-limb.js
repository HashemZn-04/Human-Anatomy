// L2 · Shoulder, arm and forearm muscles, tendons and ligaments (structures in data/muscles-upper-limb.json).
// Authored on the LEFT side and mirrored by ctx.bilateral().
import { L, V, lerp } from '../rig/landmarks.js';
import { patch, around, sweep, belly } from '../rig/geo.js';

export default function build({ bilateral }) {
  // Deltoid: a fan from the clavicle, acromion and scapular spine converging on the deltoid tuberosity.
  bilateral('deltoid', patch(around(V(0.192, 1.475, -0.016), L.deltoidTuberosity, u => -50 + 115 * u, u => 220 - 95 * u),
    { inset: 0.004, thick: (u, v) => 0.016 * (1 - 0.5 * u), nu: 30, nv: 22, taperU: 0.12 }), 'muscle');
  // Biceps brachii: superficial on the front of the arm, tendon into the radial tuberosity.
  bilateral('biceps_brachii', patch(around(V(0.2, 1.36, -0.02), V(0.243, 1.1, -0.026), u => -38 + 20 * u, u => 38 - 20 * u, { u0: 0.02, u1: 0.98 }),
    { inset: 0.004, thick: u => 0.024 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.7, nu: 26, nv: 12 }), 'muscle');
  bilateral('distal_biceps_tendon', sweep([V(0.24, 1.135, 0.012), V(0.248, 1.1, 0.0), lerp(L.radialTuberosity, V(0.254, 1.08, -0.01), 0.5)], { radius: 0.0035, flat: 0.6 }), 'tendon');
}
