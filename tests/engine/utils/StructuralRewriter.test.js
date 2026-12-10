import { describe, it, expect } from 'vitest';
import { rewriteFormula, shiftInterval } from '../../../js/engine/utils/StructuralRewriter.js';

const insRow = (index, count = 1) => ({ type: 'insert', axis: 'row', index, count });
const delRow = (index, count = 1) => ({ type: 'delete', axis: 'row', index, count });
const insCol = (index, count = 1) => ({ type: 'insert', axis: 'col', index, count });
const delCol = (index, count = 1) => ({ type: 'delete', axis: 'col', index, count });

describe('StructuralRewriter.rewriteFormula', () => {
  describe('non-formulas', () => {
    it('returns plain values unchanged', () => {
      expect(rewriteFormula('A1', insRow(0))).toBe('A1');
      expect(rewriteFormula(42, insRow(0))).toBe(42);
      expect(rewriteFormula('', insRow(0))).toBe('');
    });
  });

  describe('insert rows', () => {
    it('shifts references at or after the insertion row', () => {
      // index 0-based: inserting at row index 1 = above row "2"
      expect(rewriteFormula('=A1+A2+A3', insRow(1))).toBe('=A1+A3+A4');
    });
    it('shifts by count', () => {
      expect(rewriteFormula('=B5', insRow(2, 3))).toBe('=B8');
    });
    it('shifts absolute references too, preserving $ markers', () => {
      expect(rewriteFormula('=$A$5+A$5+$A5', insRow(0))).toBe('=$A$6+A$6+$A6');
    });
    it('grows ranges that span the insertion point', () => {
      expect(rewriteFormula('=SUM(A1:A10)', insRow(4, 2))).toBe('=SUM(A1:A12)');
    });
    it('shifts whole ranges below the insertion point', () => {
      expect(rewriteFormula('=SUM(A5:B6)', insRow(0))).toBe('=SUM(A6:B7)');
    });
    it('does not change ranges above the insertion point', () => {
      expect(rewriteFormula('=SUM(A1:A3)', insRow(3))).toBe('=SUM(A1:A3)');
    });
    it('inserting at the first row of a range shifts the whole range', () => {
      expect(rewriteFormula('=SUM(A2:A4)', insRow(1))).toBe('=SUM(A3:A5)');
    });
    it('does not touch columns when inserting rows', () => {
      expect(rewriteFormula('=Z1', insRow(5))).toBe('=Z1');
    });
  });

  describe('insert columns', () => {
    it('shifts columns at or after the index', () => {
      expect(rewriteFormula('=A1+B1+C1', insCol(1))).toBe('=A1+C1+D1');
    });
    it('grows ranges and keeps $', () => {
      expect(rewriteFormula('=SUM($A$1:$C$3)', insCol(1))).toBe('=SUM($A$1:$D$3)');
    });
    it('handles multi-letter columns', () => {
      expect(rewriteFormula('=Z1', insCol(0))).toBe('=AA1');
    });
  });

  describe('delete rows', () => {
    it('shifts references after the deleted rows up', () => {
      expect(rewriteFormula('=A5', delRow(1, 2))).toBe('=A3');
    });
    it('turns references to deleted cells into #REF!', () => {
      expect(rewriteFormula('=A2+A1', delRow(1))).toBe('=#REF!+A1');
      expect(rewriteFormula('=$B$3', delRow(1, 3))).toBe('=#REF!');
    });
    it('shrinks partially deleted ranges', () => {
      expect(rewriteFormula('=SUM(A1:A10)', delRow(2, 3))).toBe('=SUM(A1:A7)');
      // deleting the top rows of a range
      expect(rewriteFormula('=SUM(A3:A6)', delRow(1, 3))).toBe('=SUM(A2:A3)');
      // deleting the bottom rows of a range
      expect(rewriteFormula('=SUM(A1:A4)', delRow(2, 5))).toBe('=SUM(A1:A2)');
    });
    it('turns fully deleted ranges into #REF!', () => {
      expect(rewriteFormula('=SUM(A2:B3)', delRow(1, 2))).toBe('=SUM(#REF!)');
      expect(rewriteFormula('=SUM(A2:B3)', delRow(0, 10))).toBe('=SUM(#REF!)');
    });
    it('leaves references above the deletion alone', () => {
      expect(rewriteFormula('=A1*2', delRow(3))).toBe('=A1*2');
    });
  });

  describe('delete columns', () => {
    it('shifts and errors appropriately', () => {
      expect(rewriteFormula('=A1+B1+C1', delCol(1))).toBe('=A1+#REF!+B1');
    });
    it('shrinks ranges', () => {
      expect(rewriteFormula('=SUM(A1:D1)', delCol(1, 2))).toBe('=SUM(A1:B1)');
    });
  });

  describe('lexical safety', () => {
    it('does not touch string literals', () => {
      expect(rewriteFormula('="A1 and B2"&A1', insRow(0))).toBe('="A1 and B2"&A2');
    });
    it('handles escaped quotes in strings', () => {
      expect(rewriteFormula('="say \\"A1\\""&A1', insRow(0))).toBe('="say \\"A1\\""&A2');
    });
    it('does not touch function names that look like references', () => {
      expect(rewriteFormula('=LOG10(A1)', insRow(0))).toBe('=LOG10(A2)');
      expect(rewriteFormula('=ATAN2 (A1, B1)', insCol(0))).toBe('=ATAN2 (B1, C1)');
    });
    it('does not touch number literals or exponent notation', () => {
      expect(rewriteFormula('=1E5+A1+1.5', insRow(0))).toBe('=1E5+A2+1.5');
    });
    it('does not touch identifiers that are not references', () => {
      expect(rewriteFormula('=IF(TRUE, A1, FALSE)', insRow(0))).toBe('=IF(TRUE, A2, FALSE)');
    });
    it('handles lowercase references', () => {
      expect(rewriteFormula('=a1+b2', insRow(0))).toBe('=A2+B3');
    });
    it('keeps reversed ranges in their written order', () => {
      expect(rewriteFormula('=SUM(A10:A1)', insRow(4))).toBe('=SUM(A11:A1)');
    });
    it('handles nested functions and multiple ranges', () => {
      expect(rewriteFormula('=SUM(A1:A3, MAX(B2:B4), C5)', insRow(2)))
        .toBe('=SUM(A1:A4, MAX(B2:B5), C6)');
    });
    it('returns unchanged formula when count is 0', () => {
      expect(rewriteFormula('=A1', insRow(0, 0))).toBe('=A1');
    });
  });
});

describe('shiftInterval', () => {
  it('returns null when interval fully deleted', () => {
    expect(shiftInterval(2, 3, { type: 'delete', index: 2, count: 2 })).toBeNull();
  });
  it('shrinks an interval containing the deletion', () => {
    expect(shiftInterval(0, 9, { type: 'delete', index: 3, count: 2 })).toEqual([0, 7]);
  });
});
