import { describe, it, expect } from 'vitest';
import { parseCsv, toCsv, detectDelimiter } from '../../js/io/csv.js';
import { buildExportRows, buildImportUpdates, csvFileName } from '../../js/io/csvSheet.js';

describe('parseCsv', () => {
  it('parses simple rows', () => {
    expect(parseCsv('a,b,c\n1,2,3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
  });

  it('ignores a single trailing LF or CRLF', () => {
    expect(parseCsv('a,b\n1,2\n')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a,b\r\n1,2\r\n')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('handles CRLF, LF and lone CR line endings', () => {
    expect(parseCsv('a\r\nb\nc\rd')).toEqual([['a'], ['b'], ['c'], ['d']]);
  });

  it('keeps blank lines in the middle as a single empty field', () => {
    expect(parseCsv('a\n\nb')).toEqual([['a'], [''], ['b']]);
  });

  it('handles quoted fields with delimiters, quotes and newlines', () => {
    const text = '"x,y","say ""hi""","line1\r\nline2"\n2,3,4';
    expect(parseCsv(text)).toEqual([
      ['x,y', 'say "hi"', 'line1\r\nline2'],
      ['2', '3', '4']
    ]);
  });

  it('handles empty fields, including trailing ones', () => {
    expect(parseCsv('a,,c,\n,,,')).toEqual([['a', '', 'c', ''], ['', '', '', '']]);
    expect(parseCsv('""')).toEqual([['']]);
  });

  it('strips a UTF-8 BOM', () => {
    expect(parseCsv('﻿name,age\nBob,3')).toEqual([['name', 'age'], ['Bob', '3']]);
  });

  it('returns [] for empty input', () => {
    expect(parseCsv('')).toEqual([]);
    expect(parseCsv('﻿')).toEqual([]);
    expect(parseCsv(null)).toEqual([]);
  });

  it('respects an explicit delimiter', () => {
    expect(parseCsv('a;b,c', { delimiter: ';' })).toEqual([['a', 'b,c']]);
  });

  it('auto-detects semicolon and tab delimiters', () => {
    expect(parseCsv('a;b;c\n1;2,5;3')).toEqual([['a', 'b', 'c'], ['1', '2,5', '3']]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('keeps unicode intact', () => {
    expect(parseCsv('ü,日本\n€,😀')).toEqual([['ü', '日本'], ['€', '😀']]);
  });
});

describe('detectDelimiter', () => {
  it('ignores delimiters inside quotes', () => {
    expect(detectDelimiter('"a;b;c;d",x,y\n1,2,3')).toBe(',');
  });
  it('falls back to comma', () => {
    expect(detectDelimiter('single')).toBe(',');
  });
});

describe('toCsv', () => {
  it('joins rows with CRLF and quotes only when needed', () => {
    expect(toCsv([['a', 'b'], ['1', '2']])).toBe('a,b\r\n1,2');
    expect(toCsv([['x,y', 'say "hi"', 'l1\nl2', ' pad']])).toBe('"x,y","say ""hi""","l1\nl2"," pad"');
  });

  it('converts null/undefined/numbers', () => {
    expect(toCsv([[null, undefined, 3, 0]])).toBe(',,3,0');
  });

  it('uses a custom delimiter', () => {
    expect(toCsv([['a;b', 'c,d']], { delimiter: ';' })).toBe('"a;b";c,d');
  });

  it('round-trips through parseCsv', () => {
    const rows = [['a', 'b,c', '"q"'], ['multi\r\nline', '', 'é']];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
    expect(parseCsv(toCsv(rows, { delimiter: '\t' }), { delimiter: '\t' })).toEqual(rows);
  });
});

describe('buildExportRows', () => {
  it('builds the used range from A1 using computed values for formulas', () => {
    const cells = {
      A1: { value: 'Name' },
      C2: { value: '=1+1', formula: true },
      B3: { value: '5' },
      D9: { value: '' } // empty cells don't extend the range
    };
    const rows = buildExportRows(cells, id => (id === 'C2' ? 2 : undefined));
    expect(rows).toEqual([
      ['Name', '', ''],
      ['', '', '2'],
      ['', '5', '']
    ]);
  });

  it('returns [] for an empty sheet', () => {
    expect(buildExportRows({}, () => '')).toEqual([]);
  });

  it('exports missing computed values as empty strings', () => {
    expect(buildExportRows({ A1: { value: '=X', formula: true } }, () => undefined)).toEqual([['']]);
  });
});

describe('buildImportUpdates', () => {
  it('maps fields to cell ids from the start cell, skipping empties', () => {
    const { updates, dropped } = buildImportUpdates([['a', '', 'c'], ['1']], {
      startRow: 1, startCol: 1, maxRows: 100, maxCols: 26
    });
    expect(updates).toEqual([
      { cellId: 'B2', value: 'a' },
      { cellId: 'D2', value: 'c' },
      { cellId: 'B3', value: '1' }
    ]);
    expect(dropped).toBe(0);
  });

  it('drops and counts cells outside the grid', () => {
    const { updates, dropped } = buildImportUpdates([['a', 'b', 'c'], ['d', 'e', 'f'], ['g']], {
      startRow: 0, startCol: 0, maxRows: 2, maxCols: 2
    });
    expect(updates.map(u => u.cellId)).toEqual(['A1', 'B1', 'A2', 'B2']);
    expect(dropped).toBe(3);
  });
});

describe('csvFileName', () => {
  it('sanitizes and appends .csv', () => {
    expect(csvFileName('My Sheet')).toBe('My Sheet.csv');
    expect(csvFileName('a/b:c')).toBe('a_b_c.csv');
    expect(csvFileName('')).toBe('spreadsheet.csv');
    expect(csvFileName('data.CSV')).toBe('data.CSV');
  });
});
