export const ZIPPER_UNIT_PKR = 120;
export const EFFECT_UNIT_PKR = 500;
export const FUEL_MISC_UNIT_PKR = 150;
const maxEffects = 12;

export function garmentEffects(...lists) {
  const effects = new Map();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const candidate of list.slice(0, maxEffects)) {
      const raw = typeof candidate === 'string' ? candidate : candidate?.name;
      if (typeof raw !== 'string' || raw.length > 100) continue;
      const name = raw.trim();
      const key = name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (!key || /^(none|unknown|no effects?|not visible|not applicable|n a|finish or process name)$/.test(key)) continue;
      const target = candidate?.target === 'zipper' || /\bzipper\b/.test(key) ? 'zipper' : 'garment';
      let process = key.replace(/\b(?:zipper|finish|effect|on the)\b/g,' ').replace(/\s+/g,' ').trim();
      if (/sun\s*fad(?:e|ed|ing)\b/.test(process)) process = 'sunfade';
      if (!process) continue;
      const effectId = target + ':' + process;
      if (!effects.has(effectId)) effects.set(effectId,{name:process === 'sunfade' ? 'Sunfade' : name,target});
    }
  }
  // One process reported both generically and on the zipper is one charge.
  for (const key of effects.keys()) {
    if (key.startsWith('zipper:')) effects.delete('garment:' + key.slice('zipper:'.length));
  }
  return [...effects.values()].slice(0,maxEffects);
}

export const effectDescription = effect =>
  effect.target === 'zipper' && !/\bzipper\b/i.test(effect.name) ? 'Zipper: '+effect.name : effect.name;

export function hasGarmentZipper(spec = {}) {
  const type = spec.garment_type || spec.garmentType || spec.garment?.type || '';
  const style = spec.styleName || spec.garment?.style || '';
  if (/zip[\s_-]*(?:up|front)|full[\s_-]*zip|half[\s_-]*zip|quarter[\s_-]*zip/i.test(type+' '+style)) return true;
  if (garmentEffects(spec.effects).some(effect=>effect.target === 'zipper')) return true;
  if (typeof spec.hasZipper === 'boolean') return spec.hasZipper;
  return (Array.isArray(spec.trims) && spec.trims.some(trim=>/\b(?:zipper|zip fastener)\b/i.test((trim?.type || '')+' '+(trim?.name || '')))) ||
    /\b(?:zipper|zippered|zip closure)\b/i.test(style);
}

export function quotationFinishes(spec = {}) {
  const effects = garmentEffects(spec.effects);
  if (spec.distressing && !effects.some(effect=>effect.target==='garment' && /distress|wash|sunfade/i.test(effect.name))) {
    effects.push({name:'Distressing / vintage wash',target:'garment'});
  }
  return [
    ...(hasGarmentZipper(spec) ? [{key:'zipper',description:'Zipper',unitPkr:ZIPPER_UNIT_PKR}] : []),
    ...effects.map(effect=>({key:'effect',description:effectDescription(effect),unitPkr:EFFECT_UNIT_PKR})),
    {key:'fuelMisc',description:'Fuel and miscellaneous charges',unitPkr:FUEL_MISC_UNIT_PKR},
  ];
}
