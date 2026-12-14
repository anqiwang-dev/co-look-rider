/* the families of hazard, by who fixes them (the city's dashboard, anqi's call): the one
   thing colour means on the maps that show many reports at once, the planner's screen and
   the community map (nov 29: coloured dots, no drawings, when there are thousands). the
   colours live in city.css as --fam-* and are checked for colour blind readers there. */

export const FAMILIES: { id: string; name: string; who: string; tags: string[] }[] = [
  { id: 'surface', name: 'the surface', who: 'a maintenance crew', tags: ['pothole or surface defect', 'debris', 'construction'] },
  { id: 'blocked', name: 'the lane is blocked', who: 'striping or enforcement', tags: ['vehicle in bike lane', 'blocked or missing lane'] },
  { id: 'passing', name: 'passing too close', who: 'speed and lane width', tags: ['close pass'] },
  { id: 'layout', name: 'the layout itself', who: 'a capital project', tags: ['door zone', 'dangerous intersection'] },
  { id: 'other', name: 'something else', who: 'triage', tags: ['other'] },
];

export const familyOf = (tag: string) => FAMILIES.find((f) => f.tags.includes(tag))?.id || 'other';
