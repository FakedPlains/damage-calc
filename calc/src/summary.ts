import type {TypeName} from './data/interface';
import {combine, getEndOfTurn, getHazards} from './desc';
import {getMoveEffectiveness} from './mechanics/util';
import type {Damage, Result} from './result';

export interface HazardSummary {
  damage: number;
  texts: string[];
}

export interface EndOfTurnSummary {
  damage: number;
  texts: string[];
  toxicCounter: number;
}

export interface RecoverySummary {
  min: number;
  max: number;
  minPercent: number;
  maxPercent: number;
  text: string;
}

export interface RecoilSummary {
  kind: 'recoil' | 'crash' | 'struggle';
  min: number;
  max: number;
  minPercent: number;
  maxPercent: number;
  text: string;
}

const TYPE_IMMUNITY_ABILITIES = new Set([
  'Levitate',
  'Eelevate',
  'Earth Eater',
  'Flash Fire',
  'Well-Baked Body',
  'Water Absorb',
  'Dry Skin',
  'Storm Drain',
  'Volt Absorb',
  'Lightning Rod',
  'Motor Drive',
  'Sap Sipper',
  'Wonder Guard',
]);

function roundPercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Number(((numerator / denominator) * 100).toFixed(1));
}

export function getCombinedRolls(damage: Damage, maxRolls = 16): number[] {
  if (typeof damage === 'number') return [damage];
  if (Array.isArray(damage) && damage.length > 0 && typeof damage[0] === 'number') {
    const nums = damage as number[];
    // Fixed multi-hit damage array (e.g., Parental Bond or fixed-damage multi-hit)
    if (nums.length < 16) {
      let sum = 0;
      for (const n of nums) sum += n;
      return [sum];
    }
    return nums;
  }

  const [dist] = combine(damage);
  if (dist.length <= maxRolls || maxRolls < 2) return dist;
  const sampled = new Array<number>(maxRolls);
  sampled[0] = dist[0];
  sampled[maxRolls - 1] = dist[dist.length - 1];
  const stride = (dist.length - 1) / (maxRolls - 1);
  for (let i = 1; i < maxRolls - 1; i++) {
    sampled[i] = dist[Math.round(i * stride)];
  }
  return sampled;
}

export function getResultTypeEffectiveness(result: Result): number {
  const {gen, attacker, defender, move, field, rawDesc} = result;
  const moveType = (rawDesc.moveType || move.type) as TypeName;
  const [, max] = result.range();

  if (moveType === 'Stellar') {
    return defender.teraType ? 2 : 1;
  }

  const defenderTypes: TypeName[] =
    defender.teraType && defender.teraType !== 'Stellar'
      ? [defender.teraType]
      : defender.types.filter((t): t is TypeName => Boolean(t && t !== '???'));

  const isGhostRevealed = Boolean(
    attacker.hasAbility('Scrappy', 'Mind\'s Eye') ||
    field.defenderSide.isForesight
  );
  // calculate() already cleared defender.item under Magic Room / Klutz via checkItem().
  const isGravity = Boolean(
    field.isGravity || defender.hasItem('Iron Ball') || move.named('Thousand Arrows')
  );
  const isRingTarget = Boolean(defender.hasItem('Ring Target'));

  let effectiveness = 1;
  for (const defType of defenderTypes) {
    let single = getMoveEffectiveness(
      gen,
      move,
      defType,
      isGhostRevealed,
      isGravity,
      isRingTarget
    );
    if (field.hasWeather('Strong Winds') && defType === 'Flying' && single > 1) {
      single = 1;
    }
    effectiveness *= single;
  }

  if (
    max === 0 &&
    move.category !== 'Status' &&
    ((rawDesc.defenderAbility && TYPE_IMMUNITY_ABILITIES.has(rawDesc.defenderAbility)) ||
      rawDesc.defenderItem === 'Air Balloon')
  ) {
    effectiveness = 0;
  }
  if (rawDesc.defenderAbility === 'Tera Shell' && effectiveness >= 1 && max > 0) {
    effectiveness = 0.5;
  }
  return effectiveness;
}

export function hasResultStab(result: Result): boolean {
  const {attacker, move, rawDesc} = result;
  const moveType = (rawDesc.moveType || move.type) as TypeName;
  return Boolean(
    attacker.hasOriginalType(moveType) ||
    (attacker.teraType === moveType && attacker.teraType !== 'Stellar')
  );
}

export function getHazardSummary(result: Result): HazardSummary {
  return getHazards(result.gen, result.defender, result.field.defenderSide);
}

export function getEndOfTurnSummary(result: Result): EndOfTurnSummary {
  const {gen, attacker, defender, move, field} = result;
  const eot = getEndOfTurn(gen, attacker, defender, move, field);
  let toxicCounter = 0;
  if (defender.hasStatus('tox') && !defender.hasAbility('Poison Heal', 'Magic Guard')) {
    toxicCounter = defender.toxicCounter > 0 ? defender.toxicCounter : 1;
  }
  return {
    damage: eot.damage,
    texts: eot.texts,
    toxicCounter,
  };
}

export function getRecoverySummary(result: Result): RecoverySummary | null {
  const rec = result.recovery('%');
  if (!rec.text || (rec.recovery[0] === 0 && rec.recovery[1] === 0)) {
    return null;
  }
  const attackerHp = result.attacker.maxHP();
  const min = rec.recovery[0];
  const max = rec.recovery[1];
  return {
    min,
    max,
    minPercent: roundPercent(min, attackerHp),
    maxPercent: roundPercent(max, attackerHp),
    text: rec.text,
  };
}

export function getRecoilSummary(result: Result): RecoilSummary | null {
  const rec = result.recoil('%');
  if (!rec.text) return null;

  const {gen, attacker, defender, move} = result;
  const [minDmg, maxDmg] = result.range();
  const attackerHp = attacker.maxHP();
  const defenderCurHp = defender.curHP();
  const kind: RecoilSummary['kind'] =
    move.hasCrashDamage ? 'crash' : move.struggleRecoil ? 'struggle' : 'recoil';

  let min = 0;
  let max = 0;
  let minPercent = 0;
  let maxPercent = 0;

  if (move.recoil) {
    const ratio = move.recoil[0] / move.recoil[1];
    const capMin = Math.min(minDmg, defenderCurHp);
    const capMax = Math.min(maxDmg, defenderCurHp);
    min = capMin > 0 ? Math.max(Math.round(capMin * ratio), 1) : 0;
    max = capMax > 0 ? Math.max(Math.round(capMax * ratio), 1) : 0;
    minPercent = roundPercent(min, attackerHp);
    maxPercent = roundPercent(max, attackerHp);
  } else if (move.mindBlownRecoil) {
    // Normalize upstream desc.ts '%' vs 48ths swap to accurate 50% max HP.
    min = max = Math.round(attackerHp / 2);
    minPercent = maxPercent = 50;
  } else if (move.struggleRecoil) {
    min = max = gen.num === 4 ? Math.floor(attackerHp / 4) : Math.round(attackerHp / 4);
    minPercent = maxPercent = 25;
  } else if (move.hasCrashDamage) {
    if (gen.num === 1) {
      min = max = 1;
      minPercent = maxPercent = roundPercent(1, attackerHp);
    } else if (rec.recoil === 0) {
      min = max = 0;
      minPercent = maxPercent = 0;
    } else if (Array.isArray(rec.recoil)) {
      minPercent = Number(rec.recoil[0]) || 0;
      maxPercent = Number(rec.recoil[1]) || 0;
      min = Math.round((attackerHp * minPercent) / 100);
      max = Math.round((attackerHp * maxPercent) / 100);
    } else if (gen.num === 4 && defender.hasType('Ghost')) {
      min = max = Math.floor(defender.maxHP() / 2);
      minPercent = maxPercent = Number(rec.recoil) || roundPercent(min, attackerHp);
    } else {
      min = max = Math.floor(attackerHp / 2);
      minPercent = maxPercent = 50;
    }
  }

  return {
    kind,
    min,
    max,
    minPercent,
    maxPercent,
    text: rec.text,
  };
}
