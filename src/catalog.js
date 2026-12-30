// Mean radii in km. Extra-solar distances from Sol and sky positions are rounded.
// Spin angles, costumes of clouds, and colours are artistic display choices.
export const LY=9460730472580.8, AU=149597870.7;
export const catalog=[
 ['earth','Earth','Rocky planet',6371,'#499fff','Oceans cover most of this planet. Watch the gold lights of cities emerge at the edge of night.', 'Lakeshore','Showers'],
 ['moon','Moon','Natural satellite',1737.4,'#000000','Tidal locking keeps one hemisphere facing Earth. The far side still gets sunlight.', 'Crater rim','Vacuum'],
 ['mercury','Mercury','Rocky planet',2439.4,'#000000','Two journeys around the Sun take roughly one solar day here. The thin exosphere cannot carry wind across these craters.', 'Impact basin','Vacuum'],
 ['venus','Venus','Rocky planet',6051.8,'#f9bd78','A blanket of carbon dioxide traps heat below sulphuric acid clouds. Venus spins in the opposite direction to Earth.', 'Basalt plain','Dense haze'],
 ['mars','Mars','Rocky planet',3389.5,'#ff9766','Iron oxides tint the dust. Winds can lift it into storms that obscure much of the planet.', 'Rift valley','Blowing dust'],
 ['jupiter','Jupiter','Gas giant',69911,'#ffdaa8','Bands of clouds move in opposing directions. The Great Red Spot is a storm that has persisted for centuries.', 'Cloud platform','Thunderheads'],
 ['saturn','Saturn','Gas giant',58232,'#eec373','Countless pieces of ice orbit in a thin sheet. Fly through the ring plane to see the sunlit face give way to the dim underside.', 'Cloud platform','Jet stream'],
 ['uranus','Uranus','Ice giant',25362,'#99f2ff','An extreme axial tilt turns this planet on its side. The poles alternate between decades of sunlight and darkness.', 'Cloud platform','Methane haze'],
 ['neptune','Neptune','Ice giant',24622,'#578aff','The outermost planet takes around 165 Earth years to orbit the Sun. Winds here can race faster than sound on Earth.', 'Cloud platform','High winds'],
 ['sun','Sun','G-type star',695700,'#ffb049','The light that warms Earth left the Sun about eight minutes earlier. Dark patches on the photosphere are relatively cool regions.'],
 ['proxima','Proxima Centauri','Red dwarf',107000,'#ff592d','The closest star to our Sun is a small red dwarf. Powerful flares can bathe its planets in radiation.'],
 ['proximab','Proxima b','Exoplanet',6900,'#e57961','One orbit takes just over eleven Earth days. Its radius is estimated and its atmosphere and surface remain unknown.', 'Terminator ridge','Drifting ash'],
 ['sirius','Sirius A','A-type star',1190000,'#a2ceff','The brighter member of a binary system in Canis Major. Its companion Sirius B is a white dwarf.'],
 ['trappist','TRAPPIST-1','Red dwarf',83000,'#ff4422','This cool dwarf has seven known Earth-sized worlds. The whole family orbits closer to its star than Mercury does to ours.'],
 ['trappiste','TRAPPIST-1 e','Exoplanet',5861,'#90afff','Transits reveal a world slightly smaller than Earth. The ice and weather here are one possible interpretation.', 'Ice shelf','Snow flurries'],
 ['orion','Orion Nebula','Stellar nursery',12*LY,'#ff89b0','Ultraviolet light from young stars illuminates the gas in this region of star formation, also known as Messier 42.'],
 ['sgr','Sagittarius A*','Supermassive black hole',12700000,'#ff933c','Stars orbit an invisible mass of roughly four million Suns at the heart of our galaxy. This luminous disk is an illustration of light bending near a black hole.'],
 ['andromeda','Andromeda','Spiral galaxy',100000*LY,'#acd8ff','The light reaching Earth from this spiral galaxy has travelled for roughly 2.5 million years. Fly around the model to see the disk edge-on.']
].map(([id,name,type,r,air,note,site,weather],i)=>({id,name,type,r,air,note,site,weather,i,giant:i>=5&&i<=8,star:[9,10,12,13].includes(i),deep:i>=15,group:i<10?'Solar System':i<15?'Nearby stars':'Deep sky',map:({proximab:'mars',trappiste:'moon',proxima:'sun',trappist:'sun',sirius:'sun'})[id]||id}));
// Right ascension (hours), declination (degrees), distance (ly)
export const sky={proxima:[14.495,-62.68,4.2465],trappist:[23.106,-5.04,40.66],sirius:[6.752,-16.716,8.60],orion:[5.588,-5.39,1344],sgr:[17.761,-29.008,26000],andromeda:[.712,41.27,2500000]};
