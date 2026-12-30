# Parallax

**Fly six spacecraft, explore 18 destinations and take off again from 11 landable worlds.** Choose an Earth era, pilot over the landscape, find a clearing and walk outside. Parallax runs offline with WebGL 2.

## Play

[Download Parallax.html](https://github.com/swc927/parallax-universe/raw/refs/heads/main/Parallax.html) and open it in Chrome. If you see source text, use Save Link As on the download link. This portable file is also included in the repository ZIP.

## Try a flight · 1.4.0

1. Start in Earth orbit and press **5** for the Peregrine spaceplane. Hold **W** to fly past fragments and survey craft. Tap **Space** to brake. The upper-right guide shows the system, object, range and angle from your course. A nearest bearing may be off your path. The arrow points relative to your view.
2. Click that guide or press **G**. Choose a target to face it and keep it on the guide. **Clear lock** restores automatic bearings. Open **G** again and use **Jump** for long distances. **O** starts an orbit. Look for sunlight across the oceans and cloud shadows near the terminator.
3. At Earth, choose **Earth eras** or **U**. Visit the modern lakeshore or an Early Cretaceous lake with a feathered Yutyrannus, a group of Psittacosaurus and flying Confuciusornis. Compare one imagined waterfront across Eastern Han (東漢), Tang (唐朝), Northern Song (北宋), Ming (明朝), Qing (清朝) and modern China (當代中國). Use **N** at ground level to see the buildings at night.
4. On any landing map press **B** or select **Fly here** to lift off locally. Drag to steer. **W A S D** move, **Q / E** descend or climb, **Shift** boosts, **[ / ]** adjust thrust, and **Space** brakes. **C** changes camera. Press **B** again over clear ground for an assisted touchdown. **R** returns to the original pad. **L** goes to orbit.
5. Use **H** for the hangar and **X** to inspect a ship. The fleet includes **1** Vesper disc, **2** Kestrel delta, **3** Halo ring, **4** Aurora tri-rotor, **5** Peregrine spaceplane and **6** Nomad hauler. Each has its own finish, lighting and speed.

## Build from source

With Node.js 22+ installed, run these commands in the repository directory.

```sh
npm ci
npm run build
```

Open **dist/index.html** in a recent desktop browser with hardware acceleration. That single file contains all code, fonts, maps and attribution. It works offline. The file is about 39 MB and the first render can take a while on software graphics. The only optional connections are the external source links in the manual. Discovered locations are stored locally when the browser permits.

## Sit in the cockpit

1. Select **Cockpit** beside the sky clock or press **C**. Switch UFOs with **1–6**. The six craft share three canopy designs with model-specific lighting. The instruments read the same flight state as the exterior display.
2. Drag the sky to steer. On wide screens, drag the **left throttle** up or down for forward or reverse thrust. Drag the **right stick** to turn and pitch. Release either grip to centre it. Keyboard and touch steering also work.
3. Try **Align** to stop and face your current world. Use **−** twice to select ×0.25 for a slow approach. **Cruise** keeps thrust on while you steer. **Boost** toggles sixfold thrust. **Brake** or **Space** stops the ship and cancels automatic orbit and cruise. **Orbit** circles the current world. **Atlas** opens travel destinations.
4. The centre display shows altitude or range, speed, flight mode, multiplier and radar. The amber pointer shows your target bearing or, in local flight, the direction to your starting pad. Heading is relative to the simulation axes. The overhead switches change the vehicle, sky clock, panel brightness and cabin sound, or open Help. **View** or **C** returns to the outside camera. For a clear view from the seat, **V** hides or restores the instruments and canopy.
5. **Land** runs the assisted descent. If seated, you arrive inside the parked craft. Look around, try **Lamp**, switch day or night, run the time cycle and toggle weather where available. **Exit** lets you walk outside. **Board** or **C** takes you back to the seat. **Lift** takes off. Arriving from the outside camera still starts on foot.

The cockpits and controls are original fictional designs. Narrow screens use one combined display with touch steering. Use **Fly here** from the parked seat to fly locally. The aircraft maintains clearance over terrain and checks for a safe surface before lowering the gear.

## A moving sky

* Look for a gold satellite and research station around Earth. The Moon moves relative to Earth, the cloud bands drift, moons circle the outer planets and ice travels around Saturn.
* Click the clock under **Orbit** or press **Y** to cycle between **5 minutes per second**, **30 minutes per second**, **6 hours per second**, **1×** and **Paused**. Pausing the sky leaves the flight controls active. Reduced-motion mode starts at 1×. The clock is simulated UTC.
* Open-space cruise is **3×** the original speed. Near a world it eases down automatically. Hold **Shift** for six times your current speed setting. Press **[** or **]** to halve or double it. The setting carries over between jumps. **R** returns to the arrival view and standard cruise.

## Inspect the fleet

1. Open **Hangar → Inspect in 3D** or press **X** in flight or on the ground. Drag to rotate the vehicle. Scroll or use **+ / −** to inspect the surface and press **R** to reset the view.
2. Switch the preview with **1–6** or the arrow buttons. Look for the panoramic windows and ice-blue lights on Vesper, the amber exhausts on Kestrel and the violet coil assembly on Halo.
3. Choose **Pilot** to take that vehicle into your current location. **Esc** or **X** returns without changing your selection. Try **N** after an Earth landing to see how each vehicle’s lights illuminate the ground at night.

The gunmetal finish uses a generated relief map, variable roughness and reflected light. Each model has its own arrangement of panel seams, vents, lens housings, landing gear and LED cells. The inspection view shares the 3D geometry and materials used in flight.

## Flying

1. Start in Earth orbit. Drag to look, use **W A S D** to move and **Q / E** to descend or ascend. **Shift** boosts speed. **Space** brakes and **R** restores the arrival view. The scanner shows relative bearings with compressed distance.
2. Select **Star atlas** or press **M**. Search for a destination and choose its card. **Orbit** moves the camera and craft around the body. Flight controls immediately return you to manual steering.
3. Use **Hangar** or **1–6** to switch vehicles. **C** switches between the outside view and the cockpit.
4. Select **Land** or press **L** for a short approach to a walkable site. Use the slider to choose the simulated local time. **N** switches between day and night and **T** turns on the torch. Weather is selectable where an atmosphere exists. **To ship** resets your position on foot and **To orbit** leaves the landing site.
5. **J** opens the logbook. **V** hides the controls for photography. **F** toggles full screen. **?** opens the manual. On touch devices, drag to look, steer with the joystick and use the vertical controls in flight.

## What is measured and what is imagined

The initial solar positions and velocities come from Astronomy Engine at **2 January 2027, 12:00 UTC**. Approximate ellipses advance the planets and the Moon as you fly. Planet sizes and distances are in kilometres. Thirteen additional moons follow circular paths with illustrative phases. Their textures, the spacecraft and the exoplanet orbits are illustrative. Satellite models and ring particles are enlarged for visibility. The sky clock is independent of the landing-site clock and pauses during landing visits. The automatic fly-around and fast travel are game controls. Stars, nebulae and galaxies are represented at selected locations. The atlas covers a curated part of the universe.

Orbital views use adapted planetary maps. Each landing loads a bounded region with Earth-based scanned materials and generated geometry. Earth has eight selectable scenes. These are representative sites with accelerated lighting and modelled weather. The four giant planets use fictional observation platforms. Earth history scenes interpret architecture, plants and wildlife. They do not reconstruct a particular city through time. Boats, bridges and interiors are scenery. Nearby debris and probes exaggerate speed and have no collision damage. Imagined life elsewhere is opt-in. The two exoplanets have unknown surface conditions. Stars, the nebula, galaxy and black hole can be visited in flight.

See [CREDITS.md](CREDITS.md) for asset licences, the seven YouTube references studied, astronomy sources, and the Hubble and GALEX image credits. See [PROJECT_HANDOVER.md](PROJECT_HANDOVER.md) for verification and maintenance.
