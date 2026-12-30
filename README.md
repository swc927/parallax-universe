# Parallax

**Fly an original UFO from Earth orbit to other worlds, land and explore on foot.** Parallax is a self-contained WebGL 2 experience with 18 destinations, three flyable designs and 11 landing environments.

## Play

[Download Parallax.html](https://github.com/swc927/parallax-universe/raw/refs/heads/main/Parallax.html) and open it in Chrome. If you see source text, use Save Link As on the download link. This portable file is also included in the repository ZIP.

## Build from source

With Node.js 22+ installed, run these commands in the repository directory.

```sh
npm ci
npm run build
```

Open **dist/index.html** in a recent desktop browser with hardware acceleration. That single file contains all code, fonts, maps and attribution. It works offline. The file is about 36 MB and the first render can take a while on software graphics. The only optional connections are the external source links in the manual. Discovered locations are stored locally when the browser permits.

## A moving sky in 1.2.0

* Look for a gold satellite and research station around Earth. The Moon moves relative to Earth, the cloud bands drift, moons circle the outer planets and ice travels around Saturn.
* Click the clock under **Orbit** or press **Y** to cycle between **5 minutes per second**, **30 minutes per second**, **6 hours per second**, **1×** and **Paused**. Pausing the sky leaves the flight controls active. Reduced-motion mode starts at 1×. The clock is simulated UTC.
* Open-space cruise is **3×** the original speed. Near a world it eases down automatically. Hold **Shift** for six times your current speed setting. Press **[** or **]** to halve or double it. The setting carries over between jumps. **R** returns to the arrival view and standard cruise.

## Inspect the fleet

1. Open **Hangar → Inspect in 3D** or press **X** in flight or on the ground. Drag to rotate the vehicle. Scroll or use **+ / −** to inspect the surface and press **R** to reset the view.
2. Switch the preview with **1 / 2 / 3** or the arrow buttons. Look for the panoramic windows and ice-blue lights on Vesper, the amber exhausts on Kestrel and the violet coil assembly on Halo.
3. Choose **Pilot** to take that vehicle into your current location. **Esc** or **X** returns without changing your selection. Try **N** after an Earth landing to see how each vehicle’s lights illuminate the ground at night.

The gunmetal finish uses a generated relief map, variable roughness and reflected light. Each model has its own arrangement of panel seams, vents, lens housings, landing gear and LED cells. The inspection view shares the 3D geometry and materials used in flight.

## Flying

1. Start in Earth orbit. Drag to look, use **W A S D** to move and **Q / E** to descend or ascend. **Shift** boosts speed. **Space** brakes and **R** restores the arrival view. The scanner shows relative bearings with compressed distance.
2. Select **Star atlas** or press **M**. Search for a destination and choose its card. **Orbit** moves the camera and craft around the body. Flight controls immediately return you to manual steering.
3. Use **Hangar** or **1 / 2 / 3** to switch between the balanced Vesper disc, fast Kestrel delta and precision Halo ring. **C** toggles between chase and first-person views in flight.
4. Select **Land** or press **L** for a short approach to a walkable site. Use the slider to choose the simulated local time. **N** switches between day and night and **T** turns on the torch. Weather is selectable where an atmosphere exists. **To ship** resets your position and **Take off** returns to orbit.
5. **J** opens the logbook. **V** hides the controls for photography. **F** toggles full screen. **?** opens the manual. On touch devices, drag to look, steer with the joystick and use the vertical controls in flight.

## What is measured and what is imagined

The initial solar positions and velocities come from Astronomy Engine at **2 January 2027, 12:00 UTC**. Approximate ellipses advance the planets and the Moon as you fly. Planet sizes and distances are in kilometres. Thirteen additional moons follow circular paths with illustrative phases. Their textures, the spacecraft and the exoplanet orbits are illustrative. Satellite models and ring particles are enlarged for visibility. The sky clock is independent of the landing-site clock and pauses during landing visits. The automatic fly-around and fast travel are game controls. Stars, nebulae and galaxies are represented at selected locations. The atlas covers a curated part of the universe.

Orbital views use adapted planetary maps. Each landing leads to one local environment, using Earth-based scanned materials and generated geometry. These are representative sites with accelerated lighting and modelled weather. The four giant planets use fictional observation platforms. Earth has vegetation and birds. Imagined life elsewhere is opt-in. The two exoplanets have unknown surface conditions. Stars, the nebula, galaxy and black hole can be visited in flight.

See [CREDITS.md](CREDITS.md) for asset licences, the seven YouTube references studied, astronomy sources, and the Hubble and GALEX image credits. See [PROJECT_HANDOVER.md](PROJECT_HANDOVER.md) for verification and maintenance.
