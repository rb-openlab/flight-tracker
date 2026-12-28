/* What is out there: sizes, weights, tilts, orbits and a few true sentences about each thing.
   Lengths in km, weights as GM in km³/s², angles in degrees. Planet orbits: JPL approximate elements. Moons and small worlds: elements fitted to JPL Horizons around the end of 2026. */
export const AU = 149597870.7, LY = 9.4607304725808e12, PC = 3.0856775814913673e13, MPC = PC * 1e6, C = 299792.458, G = 6.6743e-20, EDGE = 46.5e9 * LY, SUN_GM = 132712440041.279, EARTH_GM = 398600.44, JUP_GM = 126686531.9;

/* a, e, tilt, mean longitude, longitude of perihelion, node, each with its change in a century; then the extra terms for the giants */
export const PLANETS = {
  mercury: [.38709843, .20563661, 7.00559432, 252.25166724, 77.45771895, 48.33961819, 0, .00002123, -.00590158, 149472.67486623, .15940013, -.12214182],
  venus: [.72332102, .00676399, 3.39777545, 181.9797085, 131.76755713, 76.67261496, -.00000026, -.00005107, .00043494, 58517.8156026, .05679648, -.27274174],
  earth: [1.00000018, .01673163, -.00054346, 100.46691572, 102.93005885, -5.11260389, -.00000003, -.00003661, -.01337178, 35999.37306329, .3179526, -.24123856],
  mars: [1.52371243, .09336511, 1.85181869, -4.56813164, -23.91744784, 49.71320984, .00000097, .00009149, -.00724757, 19140.29934243, .45223625, -.26852431],
  jupiter: [5.20248019, .0485359, 1.29861416, 34.33479152, 14.27495244, 100.29282654, -.00002864, .00018026, -.00322699, 3034.90371757, .18199196, .13024619, -.00012452, .0606406, -.35635438, 38.35125],
  saturn: [9.54149883, .05550825, 2.49424102, 50.07571329, 92.86136063, 113.63998702, -.00003065, -.00032044, .00451969, 1222.11494724, .54179478, -.25015002, .00025899, -.13434469, .87320147, 38.35125],
  uranus: [19.18797948, .0468574, .77298127, 314.20276625, 172.43404441, 73.96250215, -.00020455, -.0000155, -.00180155, 428.49512595, .09266985, .05739699, .00058331, -.97731848, .17689245, 7.67025],
  neptune: [30.06952752, .00895439, 1.7700552, 304.22289287, 46.68158724, 131.78635853, .00006447, .00000818, .000224, 218.46515314, .01009938, -.00606302, -.00041348, .68346318, -.10162547, 7.67025],
};
/* the closer fit JPL gives for 1800 to 2050 */
export const PLANETS_NOW = {
  mercury: [.38709927, .20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, .00000037, .00001906, -.00594749, 149472.67411175, .16047689, -.12534081],
  venus: [.72333566, .00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, .0000039, -.00004107, -.0007889, 58517.81538729, .00268329, -.27769418],
  earth: [1.00000261, .01671123, -.00001531, 100.46457166, 102.93768193, 0, .00000562, -.00004392, -.01294668, 35999.37244981, .32327364, 0],
  mars: [1.52371034, .0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, .00001847, .00007882, -.00813131, 19140.30268499, .44441088, -.29257343],
  jupiter: [5.202887, .04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -.00011607, -.00013253, -.00183714, 3034.74612775, .21252668, .20469106],
  saturn: [9.53667594, .05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -.0012506, -.00050991, .00193609, 1222.49362201, -.41897216, -.28867794],
  uranus: [19.18916464, .04725744, .77263783, 313.23810451, 170.9542763, 74.01692503, -.00196176, -.00004397, -.00242939, 428.48202785, .40805281, .04240589],
  neptune: [30.06992276, .00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, .00026291, .00005105, .00035372, 218.45945325, -.32241464, -.00508664],
};
export const EPOCH = 2461402.5 - 2451545;   /* days after 1 January 2000, noon */
/* mean distance in km (AU for small worlds), e, tilt, node, longitude of perihelion, mean longitude at EPOCH, degrees a day; all in the plane of the Earth's orbit */
export const MOONS = {
  phobos: [9378.5, .01476, 25.755, 83.986, 37.293, 245.44, 1128.8450773], deimos: [23459, .00032, 24.095, 81.676, 115.104, 43.85, 285.1620026], amalthea: [181994.4, .00639, 2.236, 347.518, 56.141, 74.01, 722.6317133], io: [422029.1, .00476, 2.233, 338.332, -37.929, 350.585, 203.4889667], europa: [671251.9, .0095, 2.056, 326.294, 137.506, 154.087, 101.3746756], ganymede: [1070552, .00238, 2.345, 339.028, -22.729, 145.809, 50.3176379], callisto: [1882919, .00731, 1.952, 336.768, 9.923, 316.027, 21.571105],
  mimas: [186015.9, .01918, 29.63, 169.563, 69.137, 158.317, 381.9967415], enceladus: [238412.2, .00596, 28.045, 169.54, 22.034, 351.135, 262.732148], tethys: [294976.9, .00111, 28.449, 171.672, -151.464, 204.911, 190.6972339], dione: [377653.5, .00213, 28.027, 169.556, 108.352, 192.092, 131.5349064], rhea: [527239.9, .00078, 28.282, 169.948, -41.002, 206.415, 79.6900131], titan: [1221954.4, .02866, 27.704, 169.081, -12.509, 209.616, 22.5769679], hyperion: [1482343.2, .0912, 27.061, 169.566, -129.495, 159.377, 16.9334974], iapetus: [3561392, .02863, 16.965, 138.857, 11.106, 310.191, 4.5379327], phoebe: [12927805.7, .16829, 172.842, 271.457, -76.639, 301.284, .6559994],
  miranda: [129872, .00131, 97.668, 163.181, -136.332, 99.77, 254.6940506], ariel: [190945.5, .00067, 97.719, 167.666, 44.747, 48.121, 142.835558], umbriel: [265990.7, .0035, 97.715, 167.726, -133.081, 283.862, 86.8688929], titania: [436298.8, .00139, 97.762, 167.644, 33.892, 185.749, 41.3513848], oberon: [583516.6, .00115, 97.906, 167.708, 33.671, 219.626, 26.7395235],
  proteus: [117674.9, .00061, 29.045, 48.731, 58.282, 6.004, 320.7656508], triton: [354765.9, .00013, 129.121, 222.922, -17.182, 66.646, 61.2585522], nereid: [5522267.1, .74661, 5.056, 319.483, -104.002, 247.037, .9998724], charon: [19595.8, .00016, 112.888, 227.393, 39.907, 302.289, 56.3625311],
};
export const SMALL = {
  pluto: [39.0338909, .2479071, 17.299, 110.4464, -138.4983, 277.8496, .0040414881], ceres: [2.76665493, .0799012, 10.5861, 80.2472, 153.3121, 111.2472, .21417638], pallas: [2.76911001, .2307228, 34.935, 172.8882, 123.8981, 61.3066, .21389161], vesta: [2.36103047, .0902719, 7.1439, 103.699, -104.9166, 31.2326, .27167626], hygiea: [3.14960508, .105699, 3.8236, 283.0684, -124.2027, 163.0614, .17632745],
  haumea: [43.1119199, .1932945, 28.2085, 121.7855, 2.2469, 226.3863, .0034818337], makemake: [45.6210922, .1575888, 29.0225, 79.3253, 16.3708, 187.0065, .0031985678], eris: [67.8771513, .4392986, 43.9786, 35.9843, -173.1449, 38.9141, .0017624575], sedna: [537.097413, .8582128, 11.9248, 144.524, 95.7064, 94.2877, .000079181638], quaoar: [43.1758666, .0347726, 7.9918, 188.8804, -8.9846, 285.6052, .0034741013],
  bennu: [1.12593135, .2036555, 6.033, 1.9651, 68.3682, 307.4745, .8249663], apophis: [.922316333, .1911688, 3.3411, 203.892, -29.4258, 10.6656, 1.1127157], halley: [17.8598598, .9680429, 162.2008, 59.1907, 171.2829, 6.2995, .013058311], churyumov: [3.45897938, .6494308, 3.8659, 36.2825, 58.5241, 346.733, .15320824], eros: [1.45829144, .2228405, 10.8286, 304.2679, 123.1984, 298.7548, .55967716],
};

/* id: name, kind, parent, radius, GM, look, more. pole = where its north points (right ascension, declination), spin = angle at 2000 and degrees a day, flat = how squashed it is */
const p = (name, kind, up, r, gm, look, more) => ({ name, kind, up, r, gm, look, ...more });
export const BODIES = {
  sun: p('Sun', 'star', null, 695700, SUN_GM, 'star', { temp: 5772, pole: [286.13, 63.87], spin: [84.176, 14.1844], day: '25 days', heat: '5,500 °C', says: 'Holds 99.8% of everything in the Solar System. Each second it turns four million tonnes of itself into light.' }),
  mercury: p('Mercury', 'planet', 'sun', 2439.7, 22031.87, 'mercury', { pole: [281.01, 61.416], spin: [329.5988, 6.1385108], day: '59 days', heat: '-180 to 430 °C', says: 'The smallest planet and the fastest. One sunrise to the next takes two of its years.' }),
  venus: p('Venus', 'planet', 'sun', 6051.8, 324858.59, 'venus', { pole: [272.76, 67.16], spin: [160.2, -1.4813688], day: '243 days, backwards', heat: '464 °C', air: [.0149, [.95, .8, .55], [1.5, 1.15, .75], .9], says: 'Hot enough to melt lead, under clouds of sulphuric acid. It spins backwards, slower than you can walk.' }),
  earth: p('Earth', 'planet', 'sun', 6371, EARTH_GM, 'earth', { flat: .00335, pole: [0, 90], spin: [190.147, 360.9856235], day: '23 h 56 min', heat: '15 °C', says: 'The only place known to have anyone in it.' }),
  moon: p('Moon', 'moon', 'earth', 1737.4, 4902.8, 'moon', { pole: [269.99, 66.54], day: '27.3 days', heat: '-170 to 120 °C', says: 'It drifts 3.8 cm further from the Earth every year. Twelve people have walked on it.' }),
  mars: p('Mars', 'planet', 'sun', 3389.5, 42828.37, 'mars', { flat: .00589, pole: [317.681, 52.887], spin: [176.63, 350.89198226], day: '24 h 37 min', heat: '-63 °C', air: [.0125, [.85, .62, .42], [.55, .36, .22], .32], says: 'Red with rust. Its volcano Olympus Mons is about 22 km high, two and a half times Mount Everest.' }),
  phobos: p('Phobos', 'moon', 'mars', 11.1, .0007087, 'rubble', { shape: [1.17, .84, 1.02], tint: [.30, .26, .23], says: 'Circles Mars three times a day and is slowly falling. In about 50 million years it will hit Mars or break into a ring.' }),
  deimos: p('Deimos', 'moon', 'mars', 6.2, .00009616, 'rubble', { shape: [1.2, .84, .98], tint: [.36, .31, .27], says: 'So small that a good jump would nearly leave it.' }),
  jupiter: p('Jupiter', 'planet', 'sun', 69911, JUP_GM, 'jupiter', { flat: .06487, pole: [268.0566, 64.4953], spin: [284.95, 870.536], day: '9 h 56 min', heat: '-110 °C at the clouds', rings: 'jupiter', air: [.006, [.72, .64, .55], [.8, .66, .52], .5], says: 'Heavier than all the other planets together. The Great Red Spot is a storm wider than the Earth.' }),
  amalthea: p('Amalthea', 'moon', 'jupiter', 83.5, .16456, 'rubble', { shape: [1.5, .77, .87], tint: [.42, .2, .13], says: 'Potato shaped and the reddest thing in the Solar System.' }),
  io: p('Io', 'moon', 'jupiter', 1821.6, 5959.9, 'io', { flat: .00749, heat: '-130 °C, lava 1,600 °C', says: 'The most volcanic place known. Jupiter squeezes it like a stress ball, and it erupts.' }),
  europa: p('Europa', 'moon', 'jupiter', 1560.8, 3202.7, 'europa', { flat: .00198, heat: '-160 °C', says: 'Under its cracked ice lies an ocean with more water than all of the Earth’s seas.' }),
  ganymede: p('Ganymede', 'moon', 'jupiter', 2634.1, 9887.8, 'ganymede', { heat: '-160 °C', says: 'The largest moon there is, wider than the planet Mercury.' }),
  callisto: p('Callisto', 'moon', 'jupiter', 2410.3, 7179.3, 'callisto', { heat: '-140 °C', says: 'Its face has hardly changed in four billion years. It is mostly craters on craters.' }),
  saturn: p('Saturn', 'planet', 'sun', 58232, 37931206.2, 'saturn', { flat: .09796, pole: [40.589, 83.537], spin: [38.9, 810.7939], day: '10 h 34 min', heat: '-140 °C at the clouds', rings: 'saturn', air: [.008, [.86, .76, .55], [.9, .75, .5], .5], says: 'The rings are 280,000 km wide and mostly about 10 metres thick. The planet is lighter than water.' }),
  mimas: p('Mimas', 'moon', 'saturn', 198.2, 2.503, 'mimas', { flat: .08277, says: 'One crater is a third as wide as the moon itself. Yes, it looks like that space station.' }),
  enceladus: p('Enceladus', 'moon', 'saturn', 252.1, 7.21, 'enceladus', { flat: .03235, says: 'Sprays sea water into space from cracks at its south pole. The spray makes one of Saturn’s rings.' }),
  tethys: p('Tethys', 'moon', 'saturn', 531.1, 41.21, 'tethys', { flat: .02247, says: 'Almost pure water ice, with a canyon three quarters of the way around it.' }),
  dione: p('Dione', 'moon', 'saturn', 561.4, 73.11, 'dione', { flat: .00674, says: 'Bright cliffs of ice run for hundreds of kilometres across one side.' }),
  rhea: p('Rhea', 'moon', 'saturn', 763.8, 153.94, 'rhea', { flat: .0034, says: 'Saturn’s second largest moon: a dirty snowball 1,500 km wide.' }),
  titan: p('Titan', 'moon', 'saturn', 2574.7, 8978.14, 'titan', { heat: '-179 °C', air: [.055, [.95, .62, .25], [1.2, .72, .3], 1], says: 'It has thick air, rain, rivers and seas, all of liquid natural gas.' }),
  hyperion: p('Hyperion', 'moon', 'saturn', 135, .37, 'sponge', { shape: [1.33, .8, .98], tint: [.5, .42, .34], says: 'Looks like a sponge and tumbles so wildly that nobody can say which way it will face.' }),
  iapetus: p('Iapetus', 'moon', 'saturn', 734.5, 120.5, 'iapetus', { flat: .04506, says: 'One half is as dark as coal, the other as bright as snow, and a ridge 13 km high runs along the middle.' }),
  phoebe: p('Phoebe', 'moon', 'saturn', 106.5, .55479, 'rubble', { shape: [1.03, .95, 1.02], tint: [.2, .19, .18], says: 'Circles the wrong way around, probably because Saturn caught it.' }),
  uranus: p('Uranus', 'planet', 'sun', 25362, 5793951.3, 'uranus', { flat: .02293, pole: [257.311, -15.175], spin: [203.81, -501.1600928], day: '17 h 14 min', heat: '-195 °C', rings: 'uranus', air: [.012, [.6, .85, .88], [.5, .8, .85], .6], says: 'Lies on its side, so each pole gets 42 years of day and then 42 years of night.' }),
  miranda: p('Miranda', 'moon', 'uranus', 235.8, 4.3195, 'miranda', { flat: .0312, says: 'Looks assembled from leftover pieces. Has a cliff about 20 km high.' }),
  ariel: p('Ariel', 'moon', 'uranus', 578.9, 83.463, 'ariel', { flat: .00585, says: 'The brightest moon of Uranus, cut by long valleys.' }),
  umbriel: p('Umbriel', 'moon', 'uranus', 584.7, 85.093, 'umbriel', { says: 'The dark one, with a single bright ring near the top that nobody has fully explained.' }),
  titania: p('Titania', 'moon', 'uranus', 788.9, 226.9, 'titania', { says: 'The largest moon of Uranus. Named, like the others, after a character in a play.' }),
  oberon: p('Oberon', 'moon', 'uranus', 761.4, 205.3, 'oberon', { says: 'Old, dark and cratered. Only one spacecraft has ever passed it, in 1986.' }),
  neptune: p('Neptune', 'planet', 'sun', 24622, 6835099.97, 'neptune', { flat: .01708, pole: [299.36, 43.46], spin: [249.978, 541.1397757], day: '16 h 7 min', heat: '-200 °C', rings: 'neptune', air: [.012, [.35, .55, .95], [.3, .5, .95], .6], says: 'Winds of 2,000 km/h, the fastest on any planet. It was found with a pencil before it was seen.' }),
  proteus: p('Proteus', 'moon', 'neptune', 208.9, 2.5834, 'rubble', { shape: [1.03, .96, 1.01], tint: [.22, .21, .2], says: 'About as large as a moon can be without pulling itself round.' }),
  triton: p('Triton', 'moon', 'neptune', 1353.4, 1428.5, 'triton', { heat: '-235 °C', says: 'Goes around backwards and shoots nitrogen geysers 8 km high.' }),
  nereid: p('Nereid', 'moon', 'neptune', 170, 1.5, 'rubble', { shape: [1.05, .93, 1], tint: [.32, .31, .3], says: 'Its orbit is so stretched that it comes seven times closer at one end than at the other.' }),
  pluto: p('Pluto', 'dwarf', 'sun', 1188.3, 869.6, 'pluto', { pole: [132.993, -6.163], spin: [302.695, 56.3625225], day: '6.4 days', heat: '-229 °C', air: [.02, [.35, .5, .8], [.12, .2, .42], .10], says: 'A planet until 2006. The pale heart is a sea of frozen nitrogen 1,000 km wide.' }),
  charon: p('Charon', 'moon', 'pluto', 606, 105.9, 'charon', { says: 'Half as wide as Pluto. The two always show each other the same face.' }),
  ceres: p('Ceres', 'dwarf', 'sun', 469.7, 62.6284, 'ceres', { flat: .0748, pole: [291.42, 66.76], spin: [170.65, 952.1532], day: '9 h 4 min', heat: '-105 °C', says: 'A third of the weight of the whole asteroid belt. The bright spots are salt.' }),
  vesta: p('Vesta', 'rock', 'sun', 262.7, 17.288, 'vesta', { shape: [1.09, .85, 1.06], pole: [309.03, 42.23], spin: [285.39, 1617.3329], day: '5 h 20 min', says: 'The brightest asteroid. Some meteorites found on the Earth were knocked off it.' }),
  pallas: p('Pallas', 'rock', 'sun', 256, 13.666, 'rubble', { shape: [1.08, .92, 1.0], tint: [.36, .37, .39], spin: [0, 1105.8], day: '7 h 49 min', says: 'Tilted so far that it spends little time in the belt it belongs to.' }),
  hygiea: p('Hygiea', 'rock', 'sun', 215, 5.625, 'rubble', { shape: [1.02, .97, 1.01], tint: [.17, .17, .175], spin: [0, 625], day: '13 h 50 min', says: 'The fourth largest asteroid, dark as soot and nearly round.' }),
  eros: p('Eros', 'rock', 'sun', 8.4, .000446, 'rubble', { shape: [2.02, .64, .66], tint: [.45, .34, .25], spin: [326.07, 1639.38864745], day: '5 h 16 min', says: 'The first asteroid a spacecraft landed on, in 2001. The spacecraft was not built to land.' }),
  bennu: p('Bennu', 'rock', 'sun', .245, 4.9e-9, 'boulders', { shape: [1.03, .95, 1.01], tint: [.12, .12, .125], pole: [85.65, -60.17], spin: [140.7, 2011.1457], day: '4 h 18 min', says: 'A heap of rubble 490 m wide. A spacecraft brought a cupful of it home in 2023.' }),
  apophis: p('Apophis', 'rock', 'sun', .17, 2.7e-9, 'boulders', { shape: [1.35, .85, .85], tint: [.42, .34, .27], spin: [0, 282], day: '31 h', says: 'On 13 April 2029 it passes closer than some satellites. It will miss.' }),
  halley: p('Halley’s Comet', 'comet', 'sun', 5.5, 1.5e-5, 'comet', { shape: [1.45, .75, .78], tint: [.10, .095, .09], spin: [0, 163.6], day: '53 h', says: 'Comes back about every 76 years. The next visit is in 2061, so stay healthy.' }),
  churyumov: p('Comet 67P', 'comet', 'sun', 1.65, 6.67e-7, 'comet', { shape: [1.25, .8, .98], tint: [.12, .11, .10], spin: [0, 696.5], day: '12 h 24 min', says: 'A comet we have landed on, in 2014. The lander bounced twice and stopped in the shade.' }),
  haumea: p('Haumea', 'dwarf', 'sun', 780, 267.4, 'ice', { shape: [1.4, .66, 1.09], tint: [.78, .78, .8], spin: [0, 2207.3], day: '3 h 55 min', says: 'Spins so fast that it is stretched like a rugby ball. It even has a thin ring.' }),
  makemake: p('Makemake', 'dwarf', 'sun', 714, 207, 'redice', { tint: [.78, .60, .47], spin: [0, 378.6], day: '22 h 50 min', says: 'Found just after Easter 2005 and named after the god of Easter Island.' }),
  eris: p('Eris', 'dwarf', 'sun', 1163, 1108, 'ice', { tint: [.9, .89, .87], spin: [0, 22.8], day: '15.8 days', says: 'Heavier than Pluto, and the reason Pluto lost its job.' }),
  quaoar: p('Quaoar', 'dwarf', 'sun', 545, 93, 'redice', { tint: [.5, .38, .30], spin: [0, 488.6], day: '17 h 41 min', says: 'Has a ring so far out that by the old rules it should have clumped into a moon.' }),
  sedna: p('Sedna', 'dwarf', 'sun', 453, 60, 'redice', { tint: [.6, .30, .18], spin: [0, 841], day: '10 h 16 min', says: 'One lap around the Sun takes it over 11,000 years. The last time it was here the ice age was ending.' }),
};
/* where the best known marks are. [latitude, longitude, radius in degrees, amount], longitude to the east */
export const MARKS = {
  moon: [[33, -16, 17, 1], [28, 18, 10.5, 1], [8, 31, 13, 1], [17, 59, 7.5, .95], [-8, 51, 12, .85], [-15, 35, 6, .8], [18, -57, 20, .9], [-1, -45, 14, .8], [-21, -17, 11.5, .75], [-24, -39, 6.5, .9], [10, -23, 9, .7], [13, 4, 4, .6], [57, 0, 10, .4], [57, -40, 8, .4], [2, 0, 6, .4], [27, 147, 4.5, .7], [-20, 129, 4, .7], [-19, -95, 4.5, .8], [-54, -170, 20, .22], [-2, 87, 5, .5], [13, 87, 6, .4]],
  mars: [[9, 69, 9, 1], [18, 70, 7, .9], [1, 66, 8, .7], [-5, 20, 9, .75], [-3, 2, 9, .75], [-8, 40, 9, .55], [-22, 105, 14, .7], [-26, 85, 12, .5], [-30, 140, 16, .75], [-27, 170, 13, .75], [-32, -160, 13, .7], [-28, -130, 11, .5], [-25, -85, 9, .75], [45, -30, 15, .85], [48, -60, 11, .5], [42, 5, 12, .5], [-48, 30, 12, .5], [-10, 120, 9, .4], [55, 100, 16, .45], [-15, -50, 10, .6]],
  pluto: [[5, 170, 13, 1], [22, 172, 14, 1], [12, -165, 11, .7], [35, 178, 12, .8], [-5, 105, 24, -1], [-10, 65, 17, -1], [-3, 30, 14, -.9], [-6, -100, 14, -.7], [80, 0, 24, .4]],
};
export const RAYS = { moon: [[-43.3, -11.2, 1.45, 1], [9.6, -20, 1.55, .55], [23.7, -47.4, .7, .5], [8.1, -38, .55, .4], [-8.9, 61.1, 1.9, .25], [-21, 120, 1, .4], [32, 100, 1, .4]], mercury: [[11, -31.5, 1.4, .7], [-33, 13, 1.3, .8], [58, 45, 1.5, .8], [-22, -105, 1.2, .5], [30, 120, 1, .6]], ganymede: [[-39, 160, 2, .9], [15, 30, 2, .6], [40, -80, 1.8, .7]], callisto: [[15, -55, 4, .5], [30, -140, 3, .5]], rhea: [[12, 112, 2, .7]], oberon: [[-46, 45, 2, .4]], dione: [[-33, 80, 2, .4]], tethys: [[33, -128, 1, .1]], charon: [[0, 0, 1, 0]], ceres: [[19.8, -120.3, 1.8, 1], [10.5, 45.8, 2, .3]] };

/* the edges of the rings in km from the centre: start, end, thickness of the veil, brightness */
export const RINGS = {
  saturn: { from: 66900, to: 140600, bands: [[66900, 74500, .03, .3], [74500, 92000, .16, .36], [92000, 98500, .80, .86], [98500, 105500, .93, .95], [105500, 111000, .97, 1], [111000, 117580, .92, .93], [117580, 119000, .03, .35], [119000, 122170, .09, .5], [122170, 127500, .62, .80], [127500, 133410, .56, .77], [133410, 133740, .01, .2], [133740, 136488, .52, .74], [136530, 136770, .5, .7], [140080, 140400, .32, .75]], tint: [.93, .82, .65] },
  uranus: { from: 38000, to: 51600, bands: [[41800, 41870, .3, .15], [42200, 42290, .3, .15], [42540, 42620, .3, .15], [44690, 44780, .4, .17], [45630, 45730, .4, .17], [47150, 47200, .3, .15], [47600, 47660, .35, .16], [48270, 48340, .35, .16], [51080, 51220, .85, .24]], tint: [.75, .78, .85] },
  neptune: { from: 41500, to: 63200, bands: [[41900, 43900, .02, .2], [53100, 53350, .10, .3], [53350, 57200, .012, .2], [62880, 63000, .16, .35]], tint: [.75, .7, .75] },
  jupiter: { from: 92000, to: 129200, bands: [[92000, 122500, .003, .3], [122500, 129100, .012, .5]], tint: [.8, .62, .5] },
};

/* things far outside: distance in light years, position on the sky in degrees, radius in km for black holes */
const deg = (h, m, s) => (h + m / 60 + s / 3600) * 15;
export const HOLES = [
  { id: 'sgra', name: 'Sagittarius A*', kind: 'hole', ra: 266.41684, dec: -29.00781, ly: 26670, suns: 4.3e6, disc: [2.2, 9, 1.0], says: 'The black hole in the middle of our galaxy. It weighs as much as four million Suns and is on a diet.' },
  { id: 'cygx1', name: 'Cygnus X-1', kind: 'hole', ra: deg(19, 58, 21.68), dec: 35.2016, ly: 7240, suns: 21, disc: [3, 14, 1.4], says: 'The first black hole anyone was sure about. It eats a giant blue star, one mouthful at a time.' },
  { id: 'm87star', name: 'M87*', kind: 'hole', ra: 187.70593, dec: 12.39112, ly: 53.5e6, suns: 6.5e9, disc: [2.4, 10, 1.2], says: 'The first black hole ever photographed, in 2019. The whole Solar System would fit inside it.' },
];
export const NEBULAE = [
  { id: 'orion', name: 'Orion Nebula', ra: deg(5, 35, 16.5), dec: -5.3897, ly: 1344, wide: 24, look: 0, says: 'A place where stars are being born, close enough to see without a telescope.' },
  { id: 'carina', name: 'Carina Nebula', ra: deg(10, 45, 8.5), dec: -59.8667, ly: 8500, wide: 230, look: 1, says: 'Home of Eta Carinae, a star that is expected to explode. Expected by astronomers, so within a million years.' },
  { id: 'eagle', name: 'Eagle Nebula', ra: deg(18, 18, 48), dec: -13.8067, ly: 5700, wide: 70, look: 2, says: 'The one with the Pillars of Creation: columns of gas four light years tall.' },
  { id: 'crab', name: 'Crab Nebula', ra: deg(5, 34, 31.97), dec: 22.0145, ly: 6500, wide: 11, look: 3, says: 'A star seen exploding in the year 1054. What is left of it spins 30 times a second.' },
  { id: 'helix', name: 'Helix Nebula', ra: deg(22, 29, 38.57), dec: -20.8373, ly: 650, wide: 5.7, look: 4, says: 'A star like the Sun that has thrown off its skin. Ours will do this in about six billion years.' },
  { id: 'ring', name: 'Ring Nebula', ra: deg(18, 53, 35), dec: 33.0286, ly: 2570, wide: 2.6, look: 5, says: 'A shell of glowing gas around a dying star that is now the size of the Earth.' },
];
export const CLUSTERS = [
  { id: 'omegacen', name: 'Omega Centauri', ra: deg(13, 26, 45.89), dec: -47.4769, ly: 17090, wide: 150, says: 'Ten million old stars in one ball. Probably the heart of a small galaxy that ours ate.' },
  { id: 'm13', name: 'Hercules Cluster', ra: deg(16, 41, 41.63), dec: 36.4613, ly: 22200, wide: 145, says: 'In 1974 we sent it a radio message. The answer is due in about 44,000 years.' },
  { id: 'tuc47', name: '47 Tucanae', ra: deg(0, 24, 5.36), dec: -72.0814, ly: 14700, wide: 120, says: 'Stars so tightly packed that night there would never get dark.' },
];
/* galaxies: the key is the number in the catalogue. Tidy names, how it is built, a sentence */
export const GALAXIES = {
  'NGC 224': ['Andromeda Galaxy', 'andromeda', 'The furthest thing you can see with your own eyes. It comes towards us at 110 km a second. The chance that it runs into us in the next ten billion years is about even.'],
  'NGC 598': ['Triangulum Galaxy', 'triangulum', 'The third largest galaxy of our group, after Andromeda and our own.'],
  'ESO056-115': ['Large Magellanic Cloud', 'lmc', 'A small galaxy next door. In 1987 a star in it exploded and could be seen without a telescope.'],
  'NGC 292': ['Small Magellanic Cloud', 'smc', 'In 1908 Henrietta Leavitt found in its stars the way to measure the universe.'],
  'NGC 5194': ['Whirlpool Galaxy', 'whirlpool', 'The first galaxy in which anyone saw a spiral, in 1845. Its small companion is pulling on one arm.'],
  'NGC 4594': ['Sombrero Galaxy', 'sombrero', 'Named after the hat. The brim is a ring of dust.'],
  'NGC 5457': ['Pinwheel Galaxy', 'pinwheel', 'Nearly twice as wide as our galaxy, seen exactly from above.'],
  'NGC 5128': ['Centaurus A', 'centaurusa', 'Two galaxies in the middle of a collision that started long ago.'],
  'NGC 4486': ['M87', 'm87', 'A giant ball of a few trillion stars, with the first black hole ever photographed at its heart.'],
  'NGC 3031': ['Bode’s Galaxy', 'bode', 'A tidy spiral 12 million light years away.'],
  'NGC 3034': ['Cigar Galaxy', 'cigar', 'Makes stars ten times faster than our galaxy and is blowing itself apart doing it.'],
  'NGC 1300': ['NGC 1300', 'ngc1300', 'The textbook example of a spiral with a bar across its middle.'],
  'NGC 1365': ['NGC 1365', 'ngc1365', 'A barred spiral twice as wide as our galaxy.'],
  'NGC 4565': ['Needle Galaxy', 'needle', 'A spiral seen exactly from the side.'],
  'NGC 253': ['Sculptor Galaxy', 'sculptor', 'One of the brightest galaxies in the sky, and one of the dustiest.'],
  'NGC 5236': ['Southern Pinwheel', 'southernpinwheel', 'Has had more star explosions seen in it than almost any other galaxy.'],
  'NGC 4889': ['Coma Cluster', 'coma', 'The largest galaxy of a crowd of thousands. Here, in 1933, somebody first noticed that most of the weight was missing.'],
  'NGC 1275': ['Perseus A', 'perseus', 'Its black hole hums. The note is 57 octaves below middle C.'],
  'NGC 4826': ['Black Eye Galaxy', 'blackeye', 'The dark band of dust in front of its core gave it the name.'],
  'NGC 6946': ['Fireworks Galaxy', 'fireworks', 'Ten exploding stars were seen in it in a hundred years. Ours manages about two.'],
  'NGC 4038': ['Antennae Galaxies', 'antennae', 'Two spirals running into each other. This may happen to us and Andromeda one day.'],
};
export const STAR_SAYS = { 'Rigil Kentaurus': ['Alpha Centauri', 'The nearest star system. A car on a motorway would need about 47 million years.'], 'Proxima Centauri': [null, 'The closest star of all after the Sun, and too faint to see without a telescope.'], Sirius: [null, 'The brightest star in our night sky, mostly because it is close.'], Betelgeuse: [null, 'If it stood where the Sun is, it would swallow Mars. It will explode some day in the next 100,000 years.'], Rigel: [null, 'Shines about as bright as 120,000 Suns.'], Vega: [null, 'In 12,000 years this will be the North Star.'], Polaris: [null, 'The North Star. It is only the 48th brightest, whatever people tell you.'], Antares: [null, 'The name means rival of Mars, because it is just as red.'], Arcturus: [null, 'An old orange giant, passing through our part of the galaxy at 120 km a second.'], Canopus: [null, 'Spacecraft use it to know which way they are pointing.'], Aldebaran: [null, 'The eye of the Bull, 44 times as wide as the Sun.'], Deneb: [null, 'One of the furthest stars you can see with your own eyes.'], "Barnard's Star": [null, 'Moves faster across our sky than any other star.'], Mizar: [null, 'Look closely and it has a neighbour. The Romans used the pair as an eye test.'], Fomalhaut: [null, 'A young star with rings of dust around it.'], Alcyone: [null, 'The brightest of the Pleiades, the Seven Sisters.'], Algol: [null, 'Dims every three days because another star passes in front. People once called it the Demon.'] };
export const SIGNS = { And: 'Andromeda', Ant: 'Antlia', Aps: 'Apus', Aqr: 'Aquarius', Aql: 'Aquila', Ara: 'Ara', Ari: 'Aries', Aur: 'Auriga', Boo: 'Boötes', Cae: 'Caelum', Cam: 'Camelopardalis', Cnc: 'Cancer', CVn: 'Canes Venatici', CMa: 'Canis Major', CMi: 'Canis Minor', Cap: 'Capricornus', Car: 'Carina', Cas: 'Cassiopeia', Cen: 'Centaurus', Cep: 'Cepheus', Cet: 'Cetus', Cha: 'Chamaeleon', Cir: 'Circinus', Col: 'Columba', Com: 'Coma Berenices', CrA: 'Corona Australis', CrB: 'Corona Borealis', Crv: 'Corvus', Crt: 'Crater', Cru: 'the Southern Cross', Cyg: 'Cygnus', Del: 'Delphinus', Dor: 'Dorado', Dra: 'Draco', Equ: 'Equuleus', Eri: 'Eridanus', For: 'Fornax', Gem: 'Gemini', Gru: 'Grus', Her: 'Hercules', Hor: 'Horologium', Hya: 'Hydra', Hyi: 'Hydrus', Ind: 'Indus', Lac: 'Lacerta', Leo: 'Leo', LMi: 'Leo Minor', Lep: 'Lepus', Lib: 'Libra', Lup: 'Lupus', Lyn: 'Lynx', Lyr: 'Lyra', Men: 'Mensa', Mic: 'Microscopium', Mon: 'Monoceros', Mus: 'Musca', Nor: 'Norma', Oct: 'Octans', Oph: 'Ophiuchus', Ori: 'Orion', Pav: 'Pavo', Peg: 'Pegasus', Per: 'Perseus', Phe: 'Phoenix', Pic: 'Pictor', Psc: 'Pisces', PsA: 'Piscis Austrinus', Pup: 'Puppis', Pyx: 'Pyxis', Ret: 'Reticulum', Sge: 'Sagitta', Sgr: 'Sagittarius', Sco: 'Scorpius', Scl: 'Sculptor', Sct: 'Scutum', Ser: 'Serpens', Sex: 'Sextans', Tau: 'Taurus', Tel: 'Telescopium', Tri: 'Triangulum', TrA: 'Triangulum Australe', Tuc: 'Tucana', UMa: 'the Great Bear', UMi: 'the Little Bear', Vel: 'Vela', Vir: 'Virgo', Vol: 'Volans', Vul: 'Vulpecula' };

/* how much wider a spinning planet is at its middle: J2 and the radius it is measured with (JPL: Earth EGM2008, Mars MRO120, giants from Juno, Cassini and ring studies) */
export const BULGE = { sun: [2.2e-7, 695700], earth: [1.0826e-3, 6378.1366], mars: [1.9566e-3, 3396], jupiter: [.01469657, 71492], saturn: [.0162907, 60330], uranus: [.0035107, 25559], neptune: [.0035294, 25225], moon: [2.0323e-4, 1738] };
/* the average warmth in kelvin with the light of today, and the part of it that comes from inside: what would be left without any Sun */
export const WARMTH = { mercury: [440, 25], venus: [737, 35], earth: [288, 35], moon: [250, 25], mars: [210, 25], jupiter: [165, 131], saturn: [134, 104], uranus: [76, 37], neptune: [72, 60], titan: [94, 25], pluto: [44, 25], ceres: [168, 15], io: [110, 40], europa: [102, 30], ganymede: [110, 25], callisto: [134, 25], triton: [38, 20] };
/* the universe as measured by the Planck satellite (2018, Astronomy and Astrophysics 641, A6): speed of growth in km/s per million parsecs, share of matter, of dark energy, of light, and its age in billions of years */
export const COSMOS = { H0: 67.66, matter: .3111, dark: .6888, light: 9.1e-5, age: 13.787 };
/* how heavy well-known stars are, in Suns: measured from their partners, their shaking or their light */
export const STAR_WEIGHT = { 'Rigil Kentaurus': 1.079, 'Toliman': .909, 'Proxima Centauri': .122, Sirius: 2.063, Vega: 2.135, Arcturus: 1.08, Betelgeuse: 17, Rigel: 21, Antares: 13, Aldebaran: 1.16, Polaris: 5.4, Deneb: 19, Canopus: 9.8, Procyon: 1.5, Altair: 1.86, Spica: 11.4, Pollux: 1.91, Capella: 2.57, Regulus: 3.8, Achernar: 6, Fomalhaut: 1.92, "Barnard's Star": .162, Bellatrix: 7.7, Castor: 2.4, Adhara: 12.6, Hadar: 12, Acrux: 17.8, Mimosa: 16, Shaula: 10.4, Mira: 1.2 };
