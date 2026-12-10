import { describe, it, expect } from 'vitest';
import { sortRowOrder, classifyValue } from '../../../js/engine/utils/RangeSorter.js';

const apply = (values, dir) => sortRowOrder(values, dir).map(i => values[i]);

describe('RangeSorter.classifyValue', () => {
  it('classifies types', () => {
    expect(classifyValue(5).type).toBe('number');
    expect(classifyValue('3.5').type).toBe('number');
    expect(classifyValue('-1e3').type).toBe('number');
    expect(classifyValue('abc').type).toBe('text');
    expect(classifyValue('12abc').type).toBe('text');
    expect(classifyValue('TRUE').type).toBe('boolean');
    expect(classifyValue(false).type).toBe('boolean');
    expect(classifyValue('#DIV/0!').type).toBe('error');
    expect(classifyValue('#REF!').type).toBe('error');
    expect(classifyValue('#hashtag').type).toBe('text');
    expect(classifyValue('').type).toBe('blank');
    expect(classifyValue('   ').type).toBe('blank');
    expect(classifyValue(null).type).toBe('blank');
    expect(classifyValue(undefined).type).toBe('blank');
  });
});

describe('RangeSorter.sortRowOrder', () => {
  const mixed = ['banana', '', 10, '#N/A', 'TRUE', 'Apple', 2, 'FALSE', '100'];

  it('ascending: numbers, text (case-insensitive), booleans, errors, blanks', () => {
    expect(apply(mixed, 'asc')).toEqual([2, 10, '100', 'Apple', 'banana', 'FALSE', 'TRUE', '#N/A', '']);
  });

  it('descending reverses groups but keeps blanks last', () => {
    expect(apply(mixed, 'desc')).toEqual(['#N/A', 'TRUE', 'FALSE', 'banana', 'Apple', '100', 10, 2, '']);
  });

  it('compares numbers numerically, not lexically', () => {
    expect(apply(['10', '9', '100', '-1'], 'asc')).toEqual(['-1', '9', '10', '100']);
  });

  it('is stable for equal keys (asc and desc)', () => {
    const values = ['b', 'A', 'a', 'B'];
    expect(sortRowOrder(values, 'asc')).toEqual([1, 2, 0, 3]);
    expect(sortRowOrder(values, 'desc')).toEqual([0, 3, 1, 2]);
  });

  it('keeps blanks in original order at the end', () => {
    expect(sortRowOrder(['', 'x', null, 'a'], 'desc')).toEqual([1, 3, 0, 2]);
  });

  it('defaults to ascending and handles empty input', () => {
    expect(sortRowOrder([3, 1, 2])).toEqual([1, 2, 0]);
    expect(sortRowOrder([])).toEqual([]);
  });
});
