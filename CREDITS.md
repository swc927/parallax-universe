# Field notes and attribution

## Distributed assets

* [Solar System Scope](https://www.solarsystemscope.com/textures/) by INOVE, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Global equirectangular maps of Mercury, Venus atmosphere, Earth day/night/clouds/normal/specular, Moon, Mars, Jupiter, Saturn and ring opacity, Uranus, Neptune, Sun and stars with Milky Way. The maps use imagery, elevation data and filled gaps. Derived WebP files are resized, compressed and relit in shaders. Recolouring for distant stars and exoplanets is illustrative.
* [Rock Ground](https://polyhaven.com/a/rock_ground) and [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) from Poly Haven, CC0. Diffuse and tangent normals converted to WebP. These are Earth analogues for local detail.
* Manrope and IBM Plex Mono, Latin subsets via Fontsource, SIL Open Font License. Three.js, MIT. See licenses/.
* Solar positions generated with [Astronomy Engine](https://github.com/cosinekitty/astronomy) by Don Cross. Mean radii from [NASA/JPL planetary data](https://ssd.jpl.nasa.gov/planets/phys_par.html). See [NASA Solar System](https://science.nasa.gov/solar-system/), [Proxima Centauri b](https://science.nasa.gov/exoplanet-catalog/proxima-centauri-b/), [TRAPPIST-1 e](https://science.nasa.gov/exoplanet-catalog/trappist-1-e/), [M31](https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-31/), [M42](https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-42/), [Sagittarius A*](https://science.nasa.gov/image-article/apod-2013-september-6-the-quiet-sagittarius-a/). Rounded distances, apparent directions and illustrative extents for deep sky objects. No claim of agency sponsorship.

## World detail and Earth eras in version 1.4

* Earth combines two channels of [Solar System Scope](https://www.solarsystemscope.com/textures/) surface normals and a specular mask in relief.webp. The orbit shader uses the mask to concentrate light reflected off water. See [NASA Earth Observatory on sunglint](https://science.nasa.gov/earth/earth-observatory/the-science-of-sunglint-84333/). Fine shading on other worlds is an estimate from the colour maps and generated detail.
* The Jehol lakeshore takes visual cues from [Yutyrannus feathers](https://www.nature.com/articles/nature10906), [Psittacosaurus countershading](https://doi.org/10.1016/j.cub.2016.06.065), [Confuciusornis plumage](https://www.nature.com/articles/ncomms8141) and [Yixian plants](https://www.journals.uchicago.edu/doi/full/10.1086/702641). Animal behaviour, colours, terrain and the grouping of species are artistic interpretations.
* The six Chinese scenes share a fictional waterfront. Architectural references include an [Eastern Han tower](https://www.metmuseum.org/art/collection/search/49519), [Tang pagoda](https://whc.unesco.org/en/list/1442/maps/), [Song market and bridge](https://afe.easia.columbia.edu/songdynasty-module/cities-bridge.html), [Ming imperial axis](https://whc.unesco.org/en/list/439/), [Qing garden](https://whc.unesco.org/en/list/880/) and [modern Shanghai skyline](https://english.shanghai.gov.cn/en-ScenicSpots/20231205/19a5f5184eca45728fd57a4d4c8efc61.html). Buildings, inhabitants, boats, animals and spacecraft are modelled in code. No reference photographs are included in these models.

## Motion in version 1.2

* The eight planetary rotation periods use [JPL planetary physical parameters](https://ssd.jpl.nasa.gov/planets/phys_par.html). The initial state vectors and gravitational parameters are derived with Astronomy Engine. Two-body propagation is approximate.
* [JPL satellite mean elements](https://ssd.jpl.nasa.gov/sats/elem/sep.html) supply the Moon’s adopted mean period, plus the distances, periods and inclinations used for the smaller orbiting worlds. The satellite radii follow [JPL physical parameters](https://ssd.jpl.nasa.gov/sats/phys_par/sep.html). Additional moons have simplified paths, chosen phases and illustrative colouring. Saturn’s nearby ice particles and the spacecraft are enlarged for visibility.
* [NASA Goddard’s 2026 lunar phase visualisation](https://www.youtube.com/watch?v=u1oZ_2wMtzA) describes the changing Earth–Moon geometry. The simulator begins in 2027 and calculates its own motion.

## YouTube study before implementation

Selected frames reviewed on 30 December 2026. Links for comparison only. No film, audio or video frames are distributed.

| Reference | Sample | Design observation |
| --- | --- | --- |
| [NASA Johnson · Earth](https://www.youtube.com/watch?v=oFDeNcu3mnc) | 0:39, 1:08 of 1:37 | Bright cloud sheets over much darker water, narrow blue limb, nearly black night. |
| [JPL · The Great Crossing](https://www.youtube.com/watch?v=ZaTAYOpUP6o) | 0:03, 0:20, 0:27 of 0:49 | Cassini sequence. The band narrows to a line then opens with different brightness. |
| [JPL · Juno flyby](https://www.youtube.com/watch?v=CC7OJ7gFLvE) | 1:59–2:23 of 3:59 | JunoCam reconstruction. Soft terminator and persistent eddies during close approach. |
| [japp3 playzz · navigation tutorial](https://www.youtube.com/watch?v=93iy4h2whtc) | 7:55 of 27:24 and chapter list | Descent viewpoint, speed, search and visited locations. Interaction reference only. |
| [JPL · Jezero](https://www.youtube.com/watch?v=HceiCCUJTe0) | 0:03 and 0:32 of 0:45 | Rover panorama, dark broken foreground and increasingly pale ridges. |
| [NASA · Shallow Lightning](https://www.youtube.com/watch?v=tq_6DClZ0Ns) | 0:02 and 0:26–0:30 of 0:52 | Simulated journey from cream swirls into dark blue storm towers. |
| [Apollo 11 EVA restoration](https://www.youtube.com/watch?v=S9HdPi9Ikhk) | 1:31:17 of 3:02:30 | Low-resolution monochrome reference for deep shadows and a black sky. |

## Deep sky textures

* [Hubble’s sharpest view of the Orion Nebula](https://esahubble.org/images/heic0601a/) — NASA, ESA, M. Robberto (Space Telescope Science Institute/ESA) and the Hubble Space Telescope Orion Treasury Project Team. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
* [Andromeda Galaxy, PIA04921](https://science.nasa.gov/photojournal/andromeda-galaxy/) — NASA/JPL/California Institute of Technology. GALEX false-colour ultraviolet image.
* The images are re-encoded, lit and spread across layers for motion parallax. Depth, star particles, scale of the glowing region and hidden views are interpretations.
