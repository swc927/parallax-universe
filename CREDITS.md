# Field notes and attribution

## Distributed assets

* [Solar System Scope](https://www.solarsystemscope.com/textures/) by INOVE, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Global equirectangular maps of Mercury, Venus atmosphere, Earth day/night/clouds/normal/specular, Moon, Mars, Jupiter, Saturn and ring opacity, Uranus, Neptune, Sun and stars with Milky Way. The maps use imagery, elevation data and filled gaps. Derived WebP files are resized, compressed and relit in shaders. Recolouring for distant stars and exoplanets is illustrative.
* [Rock Ground](https://polyhaven.com/a/rock_ground) and [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) from Poly Haven, CC0. Diffuse and tangent normals converted to WebP. These are Earth analogues for local detail.
* Manrope and IBM Plex Mono, Latin subsets via Fontsource, SIL Open Font License. Three.js, MIT. See licenses/.
* Solar positions generated with [Astronomy Engine](https://github.com/cosinekitty/astronomy) by Don Cross. Mean radii from [NASA/JPL planetary data](https://ssd.jpl.nasa.gov/planets/phys_par.html). See [NASA Solar System](https://science.nasa.gov/solar-system/), [Proxima Centauri b](https://science.nasa.gov/exoplanet-catalog/proxima-centauri-b/), [TRAPPIST-1 e](https://science.nasa.gov/exoplanet-catalog/trappist-1-e/), [M31](https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-31/), [M42](https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-42/), [Sagittarius A*](https://science.nasa.gov/image-article/apod-2013-september-6-the-quiet-sagittarius-a/). Rounded distances, apparent directions and illustrative extents for deep sky objects. No claim of agency sponsorship.

## World detail and Earth eras in version 1.4

* Earth combines two channels of [Solar System Scope](https://www.solarsystemscope.com/textures/) surface normals and a specular mask in relief.webp. The orbit shader uses the mask to concentrate light reflected off water. See [NASA Earth Observatory on sunglint](https://science.nasa.gov/earth/earth-observatory/the-science-of-sunglint-84333/). Fine shading on other worlds is an estimate from the colour maps and generated detail.
* The Jehol lakeshore takes visual cues from [Yutyrannus feathers](https://www.nature.com/articles/nature10906), [Psittacosaurus countershading](https://doi.org/10.1016/j.cub.2016.06.065), [Confuciusornis plumage](https://www.nature.com/articles/ncomms8141) and [Yixian plants](https://www.journals.uchicago.edu/doi/full/10.1086/702641). Animal behaviour, colours, terrain and the grouping of species are artistic interpretations.
* The six Chinese scenes share a fictional waterfront. Architectural references include an [Eastern Han tower](https://www.metmuseum.org/art/collection/search/49519), [Tang pagoda](https://whc.unesco.org/en/list/1442/maps/), [Song market and bridge](https://afe.easia.columbia.edu/songdynasty-module/cities-bridge.html), [Ming imperial axis](https://whc.unesco.org/en/list/439/), [Qing garden](https://whc.unesco.org/en/list/880/) and [modern Shanghai skyline](https://english.shanghai.gov.cn/en-ScenicSpots/20231205/19a5f5184eca45728fd57a4d4c8efc61.html). Buildings, inhabitants, boats, animals and spacecraft are modelled in code. The museum and history references above informed the geometry. The new photographic materials are credited below.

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

## Waterfront architecture and photography in version 1.5

All redistributed photographic details below are adaptations of assets released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) through [Poly Haven](https://polyhaven.com/license). Years are library publication dates. All files ship locally. The street plans, proportions, unseen sides and uses in different periods are artistic interpretations.

* [Xiequ Yuan](https://polyhaven.com/a/xiequ_yuan) by Greg Zaal, 2018. Narrow crops of the garden pavilion were reprojected from its panorama, exposure adjusted and encoded as citydoor, citypaper and citytransom. The door panel, latticework and upper screens are applied to separate 3D members. These are decorative analogues across the historical scenes. They do not document the appearance of each dynasty.
* [Canary Wharf](https://polyhaven.com/a/canary_wharf) by Andreas Mischok, 2019. A rectified curtain-wall sample provides the glass detail. The upper panorama supplies a secondary daylight reflection. [Shanghai Bund](https://polyhaven.com/a/shanghai_bund) by Greg Zaal, 2018, supplies the night reflection above the promenade. Both are cropped to sky and skyline, resized and compressed. The shader changes the sample with camera direction and time, so reflected objects are illustrative.
* [Grey Roof Tiles](https://polyhaven.com/a/grey_roof_tiles) (2018), [Castle Brick 01](https://polyhaven.com/a/castle_brick_01) (2019) and [Grey Plaster 03](https://polyhaven.com/a/grey_plaster_03) (2019) by Rob Tuytel. [Wood Table Worn](https://polyhaven.com/a/wood_table_worn) by Dimitrios Savva and Rico Cilliers (2022), [Monastery Stone Floor](https://polyhaven.com/a/monastery_stone_floor) by Amal Kumar (2023) and [Granite Tile](https://polyhaven.com/a/granite_tile) by Charlotte Baglioni (2024). Diffuse maps converted to neutral luminance for tinting, tangent-space OpenGL normals retained and all maps compressed to WebP. Surface scales vary by use.

Two additional photos informed geometry only. The [Palace Museum’s Hall of Supreme Harmony study](https://www.dpm.org.cn/explore/building/236465.html) shows layered blue-green beams, gold painted borders and exposed rafter ends from beneath the eaves. The [Shanghai Municipal Administration of Culture and Tourism](https://whlyj.sh.gov.cn/cysc/20250909/1572aca0c1ec4ea5b98c5a41b9a5e9e2.html) published a low-angle Pearl tower view in 2025 showing splayed supports, grey spherical decks, narrow shafts and rose-coloured glazing. The simulated towers compress heights and combine several skyline motifs along a fictional quay. The model is not a survey of Shanghai. Neither reference photo ships with the game.

## Navigation and regional surfaces in version 1.6

Existing Solar System Scope maps and the Earth water mask credited above also supply the close views in the flight map and the broad colour and water samples for remote descents. Terrain elevation, cloud platforms, shoreline detail, city placement, pad coordinates and spacecraft lighting are simulations. Map circles show enlarged bodies on compressed orbits. The deep-space layout is illustrative.

## Close approaches in version 1.7

The orbital shader combines the credited planetary maps with original, generated detail in `assets/planetDetail.webp`. Fine ridges, craters, eddies and moving clouds are illustrative. The supplement is generated by `tools/planetDetail.cjs`. Surface spray, dust, waves and people are procedural simulations.

## Photo references for Earth reef · 1.14

Google Images was used to compare underwater photographs. The following examples informed the shapes, colour boundaries and grouping of the original meshes. The game generates all reef geometry and textures locally. It contains no photographs from these sources.

* [Blue tang and clownfish in an aquarium, Pexels](https://www.pexels.com/photo/blue-tang-and-clown-fish-in-an-aquarium-12861721/) and the Google Images preview of Shutterstock reef fish photo 572274433 informed the body profiles, markings and relative silhouettes.
* [Citrus Reef coral photographs](https://www.citrusreef.com/blogs/news/types-of-coral-reef-species) informed the branching and layered growth forms.
* [Fiji reef photography, Phillip Colla, Oceanlight](https://www.oceanlight.com/fiji_coral_reef_photos.html) informed the sea fans, reef colours and spacing.

The dive is an illustrative tropical reef. Fish sizes, densities, lighting, geographic coverage and swim paths have been adjusted for visibility. The tube sponge is a reef invertebrate, listed as a neighbour of the corals.

## Marine wildlife references · 1.15

The new meshes, skin patterns and animations were built procedurally. These photographic references informed the visual design. No photos from these pages are bundled.

* The [Tiger Beach shark identification photographs](https://tiger-beach.org/tiger-beach/Pages/Marilyn.html) and [Florida Museum tiger shark profile](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/tiger-shark/) show the body profile and markings.
* The [bottlenose dolphin profile](https://www.ecopedia.be/dieren/tuimelaar) informed the forehead, short beak and dorsal fin.
* [Humpback whale photographs](https://www.thoughtco.com/humpback-whale-facts-4154353) informed the long flippers, head and tail.
* [NOAA Fisheries marine turtle photographs](https://www.fisheries.noaa.gov/west-coast/science-data/marine-turtle-genetics-research) informed shell patterns and flipper proportions.

Responses to a fictional spacecraft, encounter rates and animal placement are artistic choices.

## Mariana Trench dive · 1.16

* The [National Ocean Service depth reference](https://oceanservice.noaa.gov/facts/oceandepth.html) and [Greenaway et al. submersible survey](https://repository.library.noaa.gov/view/noaa/33477/noaa_33477_DS1.pdf#page=9) supply the approximate deepest sounding, 10,935 m, and the eastern basin fix at 11°22.4′ N, 142°35.6′ E. The survey reports uncertainty of several metres. The player uses metres relative to a simulated sea surface.
* [NOAA Ocean Exploration on light distribution](https://oceanexplorer.noaa.gov/ocean-fact/light-distributed/) informs the depth zones and disappearance of daylight. The visual curve is tuned for screens. Instrument fill, backscatter and the speed of descent are artistic choices.
* [IUGS Geological Heritage, site 296](https://iugs-geoheritage.org/publications-dl/IUGS-THIRD-100-SITES-WEB-BOOK.pdf#page=135) informed the sediment and fractured rocks. The surrounding terrain is procedurally generated.
* [MBARI on bioluminescence](https://www.mbari.org/know-your-ocean/bioluminescence/), [crown jellies](https://www.mbari.org/animal/deep-sea-crown-jelly/), [black seadevils](https://www.mbari.org/news/amazing-black-sea-devil-anglerfish-observed-in-monterey-bay/), [vampire squid](https://www.mbari.org/animal/vampire-squid/) and [swimming sea cucumbers](https://annualreport.mbari.org/2019/story/swimming-sea-cucumbers) informed the anatomical and light-organ designs. See also [WHOI on deep-sea life](https://www.whoi.edu/ocean-learning-hub/ocean-facts/the-deep-ocean-is-more-dynamic-than-you-think/).

All creature geometry and skin patterns are original. No reference photographs were bundled. Animal size, abundance, encounter bands, light displays and responses to a fictional ship have been adapted for play. The glow drifter is invented. The species mix is illustrative and does not represent a verified survey of Mariana fauna.

## Aquarium deck and imagined seas · 1.17

The existing Earth reef, open ocean and trench references above informed the 16 animated animal types. The gallery, light shafts, water treatments, luminous gardens and transfer fields are original procedural models and shaders. The tank has a 62 m viewing wall, and its capacity and pressure control are science fiction. A life-support field allows animals from different depths and seas to share it.

The oceans offered for Proxima b and TRAPPIST-1 e are imagined settings. Their currents, ice, organisms, colours, mapped dive sites and the reactions to the ship are fictional. The exoplanet references under Distributed assets cover the astronomical targets only.

## Alien ocean encounters · 1.18

The Aurora veilray, Prism glassfin, Crown glider, Solar sailfish, Ember eel and Orchid dart are original fictional species. Their articulated shapes, moving membranes, markings and luminous organs are generated locally. All interactions, responses to light and changes in behaviour after transport are invented for this game. No new third-party assets were used.
