/* the real photos (dec 13, anqi: "the bridge photo opens on dry land"). a sample report
   used to borrow any frame of its kind from the two nov 15 rides, wherever it stood, so a
   report on a bridge showed a street in cambridgeport. now a photo only ever shows where it
   was taken: these are the unit's own frames from the nov 15 rides, each looked at by hand
   and described by what is in it, with the place the unit was when it took it. a report
   shows one only when a frame of its kind was taken within NEAR_M of it; anywhere else it
   says there is no photo from there yet. */

export interface Frame {
  src: string;
  lat: number;
  lon: number;
  /** the corner the unit was at */
  place: string;
  on: string;
  /** the kinds of report this frame shows */
  tags: string[];
  /** what is in the frame, looked at by hand */
  line: string;
}

export const NEAR_M = 40;

export const FRAMES: Frame[] = [
  { src: '/rides/r-2026-11-15-1409/e6.jpg', lat: 42.3654, lon: -71.11373, place: 'putnam avenue at callender street', on: 'nov 15', tags: ["debris"], line: "leaves heaped along the right edge of the road" },
  { src: '/rides/r-2026-11-15-1409/e7.jpg', lat: 42.365699, lon: -71.113645, place: 'putnam avenue at callender street', on: 'nov 15', tags: ["pothole or surface defect"], line: "cracked asphalt along the right side of the lane" },
  { src: '/rides/r-2026-11-15-1409/e9.jpg', lat: 42.366249, lon: -71.113564, place: 'putnam avenue at peabody terrace', on: 'nov 15', tags: ["dangerous intersection"], line: "a crosswalk with a yellow pedestrian sign" },
  { src: '/rides/r-2026-11-15-1409/e10.jpg', lat: 42.366541, lon: -71.113559, place: 'putnam avenue at magee street', on: 'nov 15', tags: ["pothole or surface defect", "dangerous intersection"], line: "rough, patched pavement at the crosswalk" },
  { src: '/rides/r-2026-11-15-1409/e11.jpg', lat: 42.366873, lon: -71.113551, place: 'putnam avenue at magee street', on: 'nov 15', tags: ["pothole or surface defect"], line: "cracked pavement by the curb, a cone at the corner" },
  { src: '/rides/r-2026-11-15-1409/e15.jpg', lat: 42.36812, lon: -71.113522, place: 'putnam avenue at kinnaird street', on: 'nov 15', tags: ["pothole or surface defect"], line: "a dark patched strip across the lane" },
  { src: '/rides/r-2026-11-15-1409/e19.jpg', lat: 42.368574, lon: -71.113513, place: 'franklin street at putnam avenue', on: 'nov 15', tags: ["other"], line: "a car stopped close ahead in the lane" },
  { src: '/rides/r-2026-11-15-1409/e21.jpg', lat: 42.368677, lon: -71.113513, place: 'franklin street at putnam avenue', on: 'nov 15', tags: ["dangerous intersection"], line: "a wide crossing, cars parked up to the corner" },
  { src: '/rides/r-2026-11-15-1409/e23.jpg', lat: 42.368923, lon: -71.113507, place: 'green street at putnam avenue', on: 'nov 15', tags: ["door zone"], line: "parked cars along the right, another rider ahead" },
  { src: '/rides/r-2026-11-15-1409/e26.jpg', lat: 42.368923, lon: -71.113507, place: 'putnam avenue at surrey street', on: 'nov 15', tags: ["door zone"], line: "a row of parked cars on the right" },
  { src: '/rides/r-2026-11-15-1409/e27.jpg', lat: 42.36871, lon: -71.113513, place: 'putnam avenue at surrey street', on: 'nov 15', tags: ["door zone", "pothole or surface defect"], line: "parked cars close on the right, a utility cover in the lane" },
  { src: '/rides/r-2026-11-15-1409/e28.jpg', lat: 42.368672, lon: -71.113513, place: 'surrey street at putnam avenue', on: 'nov 15', tags: ["door zone"], line: "the riding line runs right beside the parked cars' doors" },
  { src: '/rides/r-2026-11-15-1409/e30.jpg', lat: 42.368279, lon: -71.113519, place: 'putnam avenue at franklin street', on: 'nov 15', tags: ["door zone"], line: "parked cars on the right" },
  { src: '/rides/r-2026-11-15-1409/e31.jpg', lat: 42.367831, lon: -71.113528, place: 'flagg street at putnam avenue', on: 'nov 15', tags: ["door zone"], line: "a parked car a few feet from the riding line" },
  { src: '/rides/r-2026-11-15-1409/e34.jpg', lat: 42.366143, lon: -71.113565, place: 'peabody terrace at putnam avenue', on: 'nov 15', tags: ["vehicle in bike lane", "blocked or missing lane"], line: "a box truck parked at the curb ahead; riders go round it" },
  { src: '/rides/r-2026-11-15-1409/e37.jpg', lat: 42.365816, lon: -71.113611, place: 'putnam avenue at callender street', on: 'nov 15', tags: ["vehicle in bike lane", "blocked or missing lane"], line: "a moving truck parked along the curb" },
  { src: '/rides/r-2026-11-15-1413/e5.jpg', lat: 42.365803, lon: -71.113615, place: 'putnam avenue at callender street', on: 'nov 15', tags: ["vehicle in bike lane", "blocked or missing lane"], line: "a moving truck parked at the curb ahead" },
  { src: '/rides/r-2026-11-15-1413/e10.jpg', lat: 42.365741, lon: -71.113633, place: 'putnam avenue at callender street', on: 'nov 15', tags: ["door zone"], line: "parked cars and a van on the right, the riding line beside their doors" },
  { src: '/rides/r-2026-11-15-1413/e11.jpg', lat: 42.365632, lon: -71.113664, place: 'callender street at putnam avenue', on: 'nov 15', tags: ["dangerous intersection"], line: "the crossing at the corner, a crosswalk across the side street" },
  { src: '/rides/r-2026-11-15-1413/e12.jpg', lat: 42.365561, lon: -71.11353, place: 'callender street at putnam avenue', on: 'nov 15', tags: ["door zone"], line: "a parked suv a door's width from the rider" },
  { src: '/rides/r-2026-11-15-1413/e13.jpg', lat: 42.36552, lon: -71.113266, place: 'callender street at putnam gardens', on: 'nov 15', tags: ["door zone"], line: "parked cars lining the right side" },
  { src: '/rides/r-2026-11-15-1413/e14.jpg', lat: 42.365484, lon: -71.113032, place: 'callender street at putnam gardens', on: 'nov 15', tags: ["pothole or surface defect"], line: "patched, uneven asphalt" },
  { src: '/rides/r-2026-11-15-1413/e16.jpg', lat: 42.365393, lon: -71.112455, place: 'callender street at dodge street', on: 'nov 15', tags: ["dangerous intersection"], line: "a crossing with a turn arrow on the road" },
  { src: '/rides/r-2026-11-15-1413/e21.jpg', lat: 42.365327, lon: -71.111562, place: 'magee street at callender street', on: 'nov 15', tags: ["dangerous intersection"], line: "a stop-sign corner" },
  { src: '/rides/r-2026-11-15-1413/e23.jpg', lat: 42.365333, lon: -71.111563, place: 'callender street at magee street', on: 'nov 15', tags: ["door zone"], line: "a parked car ahead on the right" },
  { src: '/rides/r-2026-11-15-1413/e28.jpg', lat: 42.365959, lon: -71.110953, place: 'kinnaird street at howard street', on: 'nov 15', tags: ["door zone"], line: "parked cars close on the right" },
  { src: '/rides/r-2026-11-15-1413/e29.jpg', lat: 42.366066, lon: -71.110969, place: 'howard street at kinnaird street', on: 'nov 15', tags: ["door zone"], line: "a dark car parked right beside the riding line" },
  { src: '/rides/r-2026-11-15-1413/e31.jpg', lat: 42.36637, lon: -71.111014, place: 'howard street at hayes street', on: 'nov 15', tags: ["door zone"], line: "a parked car on the right" },
  { src: '/rides/r-2026-11-15-1413/e33.jpg', lat: 42.366616, lon: -71.111051, place: 'howard street at hayes street', on: 'nov 15', tags: ["door zone"], line: "a parked car right beside the riding line" },
  { src: '/rides/r-2026-11-15-1413/e38.jpg', lat: 42.367341, lon: -71.111758, place: 'franklin street at bay street', on: 'nov 15', tags: ["pothole or surface defect"], line: "a long crack running down the lane" },
  { src: '/rides/r-2026-11-15-1413/e40.jpg', lat: 42.367434, lon: -71.112034, place: 'franklin street at bay street', on: 'nov 15', tags: ["pothole or surface defect"], line: "a crack down the middle of the street" },
  { src: '/rides/r-2026-11-15-1413/e41.jpg', lat: 42.367485, lon: -71.112184, place: 'franklin street at kinnaird street', on: 'nov 15', tags: ["pothole or surface defect", "door zone"], line: "cracks in the asphalt, parked cars on the right" },
  { src: '/rides/r-2026-11-15-1413/e45.jpg', lat: 42.367649, lon: -71.112665, place: 'franklin street at kinnaird street', on: 'nov 15', tags: ["pothole or surface defect"], line: "a crack along the lane" },
  { src: '/rides/r-2026-11-15-1413/e46.jpg', lat: 42.367692, lon: -71.112793, place: 'franklin street at kinnaird street', on: 'nov 15', tags: ["door zone"], line: "parked cars close on the right" },
  { src: '/rides/r-2026-11-15-1413/e47.jpg', lat: 42.367715, lon: -71.11286, place: 'franklin street at kinnaird street', on: 'nov 15', tags: ["door zone"], line: "parked cars close on the right, the street narrowing" },
  { src: '/rides/r-2026-11-15-1413/e54.jpg', lat: 42.367862, lon: -71.113294, place: 'putnam avenue at kinnaird street', on: 'nov 15', tags: ["dangerous intersection"], line: "the crosswalk at the corner, a car waiting" },
  { src: '/rides/r-2026-11-15-1413/e56.jpg', lat: 42.367933, lon: -71.113526, place: 'putnam avenue at kinnaird street', on: 'nov 15', tags: ["door zone"], line: "parked cars along the right" },
  { src: '/rides/r-2026-11-15-1413/e59.jpg', lat: 42.367254, lon: -71.113542, place: 'putnam avenue at kinnaird street', on: 'nov 15', tags: ["door zone"], line: "a parked suv close on the right by the crosswalk" },
  { src: '/rides/r-2026-11-15-1413/e60.jpg', lat: 42.367027, lon: -71.113547, place: 'putnam avenue at peabody terrace', on: 'nov 15', tags: ["door zone"], line: "a parked car on the right" },
  { src: '/rides/r-2026-11-15-1413/e61.jpg', lat: 42.366844, lon: -71.113552, place: 'putnam avenue at peabody terrace', on: 'nov 15', tags: ["dangerous intersection"], line: "a crosswalk with a pedestrian sign" },
  { src: '/rides/r-2026-11-15-1413/e62.jpg', lat: 42.36665, lon: -71.113556, place: 'putnam avenue at magee street', on: 'nov 15', tags: ["pothole or surface defect"], line: "cracked asphalt along the centre line" },
  { src: '/rides/r-2026-11-15-1413/e63.jpg', lat: 42.366439, lon: -71.113561, place: 'magee street at putnam avenue', on: 'nov 15', tags: ["door zone"], line: "parked cars close on the right by the school marking" },
  { src: '/rides/r-2026-11-15-1413/e64.jpg', lat: 42.36627, lon: -71.113564, place: 'peabody terrace at putnam avenue', on: 'nov 15', tags: ["vehicle in bike lane", "blocked or missing lane"], line: "a van stopped on the right ahead" },
  { src: '/rides/r-2026-11-15-1413/e65.jpg', lat: 42.366108, lon: -71.113566, place: 'peabody terrace at putnam avenue', on: 'nov 15', tags: ["vehicle in bike lane", "blocked or missing lane"], line: "a moving truck parked on the right ahead" },
  { src: '/rides/r-2026-11-15-1413/e69.jpg', lat: 42.365437, lon: -71.113719, place: 'callender street at putnam avenue', on: 'nov 15', tags: ["dangerous intersection"], line: "a person crossing as cars wait at the corner" },
  { src: '/rides/r-2026-11-15-1413/e71.jpg', lat: 42.365216, lon: -71.113782, place: 'hingham street at putnam avenue', on: 'nov 15', tags: ["pothole or surface defect"], line: "a utility cover in the lane" },
];

const M_PER_LAT = 110540;
const mPerLon = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);
export const metres = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot((a.lat - b.lat) * M_PER_LAT, (a.lon - b.lon) * mPerLon(a.lat));

/** frames of this kind taken within NEAR_M of a point, nearest first */
export function framesNear(lat: number | undefined, lon: number | undefined, tag: string): (Frame & { d: number })[] {
  if (lat == null || lon == null) return [];
  return FRAMES.filter((f) => f.tags.includes(tag))
    .map((f) => ({ ...f, d: metres({ lat, lon }, f) }))
    .filter((f) => f.d <= NEAR_M)
    .sort((a, b) => a.d - b.d);
}

/** the hand-written line for a frame of the unit's, if it is one of these */
export const frameLine = (src: string) => FRAMES.find((f) => f.src === src)?.line;
