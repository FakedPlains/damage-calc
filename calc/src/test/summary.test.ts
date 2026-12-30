/* eslint-disable max-len */

import {inGen} from './helper';

describe('Result summary helpers', () => {
  inGen(9, ({calculate, Pokemon, Move, Field}) => {
    test('combinedRolls samples multi-hit moves into 16 rolls preserving min and max', () => {
      const result = calculate(
        Pokemon('Urshifu-Rapid-Strike', {level: 50, nature: 'Adamant', evs: {atk: 252}}),
        Pokemon('Charizard', {level: 50}),
        Move('Surging Strikes')
      );
      const rolls = result.combinedRolls();
      const [min, max] = result.range();
      expect(rolls).toHaveLength(16);
      expect(rolls[0]).toBe(min);
      expect(rolls[15]).toBe(max);
    });

    test('typeEffectiveness handles super effective, immunities, Freeze-Dry, Strong Winds, Stellar, and Tera Shell', () => {
      const se = calculate(
        Pokemon('Pikachu', {level: 50}),
        Pokemon('Charizard', {level: 50}),
        Move('Thunderbolt')
      );
      expect(se.typeEffectiveness()).toBe(2);
      expect(se.hasStab()).toBe(true);

      const levitate = calculate(
        Pokemon('Garchomp', {level: 50}),
        Pokemon('Rotom-Wash', {level: 50, ability: 'Levitate'}),
        Move('Earthquake')
      );
      expect(levitate.typeEffectiveness()).toBe(0);

      const freezeDry = calculate(
        Pokemon('Lapras', {level: 50}),
        Pokemon('Gyarados', {level: 50}),
        Move('Freeze-Dry')
      );
      expect(freezeDry.typeEffectiveness()).toBe(4);

      const strongWinds = calculate(
        Pokemon('Pikachu', {level: 50}),
        Pokemon('Rayquaza-Mega', {level: 50}),
        Move('Ice Beam'),
        Field({weather: 'Strong Winds'})
      );
      expect(strongWinds.typeEffectiveness()).toBe(2);

      const stellar = calculate(
        Pokemon('Terapagos-Stellar', {level: 50, teraType: 'Stellar'}),
        Pokemon('Charizard', {level: 50, teraType: 'Fire'}),
        Move('Tera Starstorm')
      );
      expect(stellar.typeEffectiveness()).toBe(2);

      const teraShell = calculate(
        Pokemon('Pikachu', {level: 50}),
        Pokemon('Terapagos-Terastal', {level: 50, ability: 'Tera Shell'}),
        Move('Thunderbolt')
      );
      expect(teraShell.typeEffectiveness()).toBe(0.5);
    });

    test('recoverySummary and recoilSummary return exact HP and normalized percentages', () => {
      const drain = calculate(
        Pokemon('Venusaur', {level: 50, nature: 'Modest', evs: {spa: 252}}),
        Pokemon('Blastoise', {level: 50}),
        Move('Giga Drain')
      );
      const rec = drain.recoverySummary();
      expect(rec).not.toBeNull();
      expect(rec!.min).toBeGreaterThan(0);
      expect(rec!.max).toBeGreaterThanOrEqual(rec!.min);
      expect(rec!.minPercent).toBeGreaterThan(0);

      const recoil = calculate(
        Pokemon('Charizard', {level: 50, nature: 'Adamant', evs: {atk: 252}}),
        Pokemon('Blastoise', {level: 50}),
        Move('Flare Blitz')
      );
      const recoilInfo = recoil.recoilSummary();
      expect(recoilInfo).not.toBeNull();
      expect(recoilInfo!.kind).toBe('recoil');
      expect(recoilInfo!.min).toBeGreaterThan(0);

      const rockHead = calculate(
        Pokemon('Aerodactyl', {level: 50, ability: 'Rock Head'}),
        Pokemon('Charizard', {level: 50}),
        Move('Double-Edge')
      );
      expect(rockHead.recoilSummary()).toBeNull();

      const crash = calculate(
        Pokemon('Medicham', {level: 50}),
        Pokemon('Blastoise', {level: 50}),
        Move('High Jump Kick')
      );
      const crashInfo = crash.recoilSummary();
      expect(crashInfo).not.toBeNull();
      expect(crashInfo!.kind).toBe('crash');
      expect(crashInfo!.minPercent).toBe(50);
      expect(crashInfo!.maxPercent).toBe(50);
    });

    test('hazards and endOfTurn reuse desc rules including Heavy-Duty Boots, Magic Room, and Toxic', () => {
      const srSand = calculate(
        Pokemon('Weavile', {level: 50}),
        Pokemon('Charizard', {level: 50, status: 'tox', toxicCounter: 2}),
        Move('Knock Off'),
        Field({weather: 'Sand', defenderSide: {isSR: true}})
      );
      expect(srSand.hazards().damage).toBeGreaterThan(0);
      expect(srSand.hazards().texts).toContain('Stealth Rock');
      const eot = srSand.endOfTurn();
      expect(eot.damage).toBeLessThan(0);
      expect(eot.texts).toContain('sandstorm damage');
      expect(eot.toxicCounter).toBe(2);

      const boots = calculate(
        Pokemon('Weavile', {level: 50}),
        Pokemon('Charizard', {level: 50, item: 'Heavy-Duty Boots'}),
        Move('Ice Shard'),
        Field({defenderSide: {isSR: true}})
      );
      expect(boots.hazards().damage).toBe(0);

      const magicRoomBoots = calculate(
        Pokemon('Weavile', {level: 50}),
        Pokemon('Charizard', {level: 50, item: 'Heavy-Duty Boots'}),
        Move('Ice Shard'),
        Field({isMagicRoom: true, defenderSide: {isSR: true}})
      );
      expect(magicRoomBoots.hazards().damage).toBeGreaterThan(0);
    });
  });
});
