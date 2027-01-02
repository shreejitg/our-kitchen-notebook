import { describe, expect, it } from 'vitest';
import {
  buildRegionFilterTree,
  buildRegionPath,
  formatRegionDisplay,
  getRegionSearchTokens,
  matchesRegionFilter,
  normalizeRegionTag,
  parseRegionHierarchy,
} from '../recipes/regions';

describe('region hierarchy helpers', () => {
  it('normalizes legacy Indian and non-Indian strings into canonical hierarchy', () => {
    expect(normalizeRegionTag('Indian')).toBe('India');
    expect(normalizeRegionTag('South Indian')).toBe('India > South Indian');
    expect(normalizeRegionTag('South Indian (Kerala)')).toBe('India > South Indian > Kerala');
    expect(normalizeRegionTag('Tamil Nadu / Kerala, South India')).toBe(
      'India > South Indian > Tamil Nadu'
    );
    expect(normalizeRegionTag('Punjabi')).toBe('India > North Indian > Punjabi');
    expect(normalizeRegionTag('Thai')).toBe('Thailand');
    expect(normalizeRegionTag('Tuscan, Italy')).toBe('Italy');
    expect(normalizeRegionTag('Italy > Tuscany > Florence')).toBe('Italy');
    expect(normalizeRegionTag('')).toBe('');
  });

  it('builds canonical paths and ignores subregions for non-India countries', () => {
    expect(buildRegionPath('India', 'South Indian', 'Tamil Nadu')).toBe(
      'India > South Indian > Tamil Nadu'
    );
    expect(buildRegionPath('India', 'South Indian')).toBe('India > South Indian');
    expect(buildRegionPath('India')).toBe('India');
    expect(buildRegionPath('Italy', 'Tuscany', 'Florence')).toBe('Italy');
  });

  it('matches hierarchically by prefix', () => {
    expect(matchesRegionFilter('India', 'India')).toBe(true);
    expect(matchesRegionFilter('India > South Indian', 'India')).toBe(true);
    expect(matchesRegionFilter('India > South Indian > Kerala', 'India')).toBe(true);
    expect(matchesRegionFilter('India > North Indian > Punjabi', 'India')).toBe(true);

    expect(matchesRegionFilter('India > South Indian > Kerala', 'India > South Indian')).toBe(true);
    expect(matchesRegionFilter('South Indian (Kerala)', 'India > South Indian')).toBe(true);
    expect(matchesRegionFilter('India', 'India > South Indian')).toBe(false);
    expect(matchesRegionFilter('India > North Indian > Punjabi', 'India > South Indian')).toBe(
      false
    );

    expect(matchesRegionFilter('India > South Indian > Kerala', 'India > South Indian > Kerala')).toBe(
      true
    );
    expect(matchesRegionFilter('Thailand', 'India')).toBe(false);
    expect(matchesRegionFilter('Thai', 'Thailand')).toBe(true);
  });

  it('formats display labels and produces alias search tokens', () => {
    expect(formatRegionDisplay('India > South Indian > Kerala')).toBe(
      'India · South Indian · Kerala'
    );
    expect(formatRegionDisplay('South Indian (Kerala)')).toBe('India · South Indian · Kerala');
    expect(formatRegionDisplay('Thailand')).toBe('Thailand');

    expect(getRegionSearchTokens('South Indian (Kerala)')).toContain('indian');
    expect(getRegionSearchTokens('South Indian (Kerala)')).toContain('kerala');
    expect(getRegionSearchTokens('Thailand')).toContain('thai');
    expect(parseRegionHierarchy('South Indian (Kerala)').state).toBe('Kerala');
  });

  it('builds a filter tree with India first and populated subregions/states', () => {
    const tree = buildRegionFilterTree([
      'Thailand',
      'Indian',
      'South Indian (Kerala)',
      'India > South Indian > Tamil Nadu',
      'Punjabi',
    ]);

    expect(tree.countries).toEqual(['India', 'Thailand']);
    expect(tree.indiaSubregions).toEqual(['South Indian', 'North Indian']);
    expect(tree.indiaStatesBySubregion['South Indian']).toEqual(['Kerala', 'Tamil Nadu']);
    expect(tree.indiaStatesBySubregion['North Indian']).toEqual(['Punjabi']);
  });
});
