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

## See the new hulls in 1.1.0

1. Open **Hangar → Inspect in 3D** or press **X** in flight or on the ground. Drag to rotate the vehicle. Scroll or use **+ / −** to inspect the surface and press **R** to reset the view.
2. Switch the preview with **1 / 2 / 3** or the arrow buttons. Look for the two illuminated bands on Vesper, the three exhaust panels on Kestrel and the suspended core on Halo.
3. Choose **Pilot** to take that vehicle into your current location. **Esc** or **X** returns without changing your selection. Try **N** after an Earth landing to see how the red lights illuminate the ground at night.

The gunmetal finish uses a generated relief map, variable roughness and reflected light. Each model has its own arrangement of panel seams, vents, lens housings and red LED cells. The inspection view shares the 3D geometry and materials used in flight.

## Flying

1. Start in Earth orbit. Drag to look, use **W A S D** to move and **Q / E** to descend or ascend. **Shift** boosts speed. **Space** brakes and **R** restores the arrival view. The scanner shows relative bearings with compressed distance.
2. Select **Star atlas** or press **M**. Search for a destination and choose its card. **Orbit** moves the camera and craft around the body. Flight controls immediately return you to manual steering.
3. Use **Hangar** or **1 / 2 / 3** to switch between the balanced Vesper disc, fast Kestrel delta and precision Halo ring. **C** toggles between chase and first-person views in flight.
4. Select **Land** or press **L** for a short approach to a walkable site. Use the slider to choose the simulated local time. **N** switches between day and night and **T** turns on the torch. Weather is selectable where an atmosphere exists. **To ship** resets your position and **Take off** returns to orbit.
5. **J** opens the logbook. **V** hides the controls for photography. **F** toggles full screen. **?** opens the manual. On touch devices, drag to look, steer with the joystick and use the vertical controls in flight.

## What is measured and what is imagined

Solar positions are a fixed Astronomy Engine snapshot at **2 January 2027, 12:00 UTC**. Planetary radii and distances are in kilometres. The sky, lighting, spin rates, orbital fly-arounds and fast travel are visual simulations. Stars, nebulae and galaxies are represented at selected locations. The atlas covers a curated part of the universe.

Orbital views use adapted planetary maps. Each landing leads to one local environment, using Earth-based scanned materials and generated geometry. These are representative sites with accelerated lighting and modelled weather. The four giant planets use fictional observation platforms. Earth has vegetation and birds. Imagined life elsewhere is opt-in. The two exoplanets have unknown surface conditions. Stars, the nebula, galaxy and black hole can be visited in flight.

See [CREDITS.md](CREDITS.md) for asset licences, the seven YouTube references studied, astronomy sources, and the Hubble and GALEX image credits. See [PROJECT_HANDOVER.md](PROJECT_HANDOVER.md) for verification and maintenance.
