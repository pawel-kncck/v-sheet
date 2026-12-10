/**
 * Integration tests that run formulas through the real FormulaEngine
 * (Tokenizer -> Parser -> Evaluator -> FunctionRegistry), rather than
 * calling function implementations against a mocked evaluator.
 *
 * These guard against two classes of bug the mocked unit tests can't see:
 * - functions calling private helpers via `this` (bound to the real Evaluator,
 *   which does not have those helpers)
 * - the shape of range values passed to functions (lookup functions need 2D)
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { FormulaEngine } from '../../js/engine/FormulaEngine.js';

describe('FormulaEngine integration', () => {
  let engine;

  beforeEach(() => {
    engine = new FormulaEngine();
  });

  const set = (cells) => {
    for (const [id, v] of Object.entries(cells)) engine.setCellValue(id, v);
  };

  describe('getRangeValues', () => {
    it('returns a row-major 2D array', () => {
      set({ A1: 1, B1: 2, A2: 3, B2: 4 });
      expect(engine.getRangeValues('A1', 'B2')).toEqual([[1, 2], [3, 4]]);
    });

    it('normalizes reversed and absolute endpoints', () => {
      set({ A1: 1, B1: 2, A2: 3, B2: 4 });
      expect(engine.getRangeValues('$B$2', 'A1')).toEqual([[1, 2], [3, 4]]);
    });

    it('returns one inner array per row for a single column', () => {
      set({ A1: 1, A2: 2, A3: 3 });
      expect(engine.getRangeValues('A1', 'A3')).toEqual([[1], [2], [3]]);
    });
  });

  describe('criteria functions (use the _parseCriteria helper)', () => {
    beforeEach(() => {
      set({ A1: 10, A2: 20, A3: 30, A4: 40, C1: '>20' });
    });

    it('SUMIF with a criteria cell', () => {
      engine.setFormula('B1', '=SUMIF(A1:A4, C1)');
      expect(engine.getCellValue('B1')).toBe(70);
    });

    it('SUMIF with a separate sum range', () => {
      set({ D1: 'A', D2: 'B', D3: 'A', E1: 10, E2: 20, E3: 30 });
      engine.setFormula('F1', '=SUMIF(D1:D3, "A", E1:E3)');
      expect(engine.getCellValue('F1')).toBe(40);
    });

    it('COUNTIF', () => {
      engine.setFormula('B1', '=COUNTIF(A1:A4, ">=20")');
      expect(engine.getCellValue('B1')).toBe(3);
    });

    it('AVERAGEIF', () => {
      engine.setFormula('B1', '=AVERAGEIF(A1:A4, ">20")');
      expect(engine.getCellValue('B1')).toBe(35);
    });
  });

  describe('lookup functions (need 2D ranges and the _areValuesEqual helper)', () => {
    beforeEach(() => {
      set({
        A1: 'Apple', B1: 10,
        A2: 'Banana', B2: 20,
        A3: 'Cherry', B3: 30,
      });
    });

    it('VLOOKUP finds an exact match in a multi-column range', () => {
      engine.setCellValue('D1', 'Banana');
      engine.setFormula('E1', '=VLOOKUP(D1, A1:B3, 2)');
      expect(engine.getCellValue('E1')).toBe(20);
    });

    it('VLOOKUP is case-insensitive', () => {
      engine.setCellValue('D1', 'CHERRY');
      engine.setFormula('E1', '=VLOOKUP(D1, A1:B3, 2)');
      expect(engine.getCellValue('E1')).toBe(30);
    });

    it('VLOOKUP returns #N/A when not found', () => {
      engine.setCellValue('D1', 'Orange');
      engine.setFormula('E1', '=VLOOKUP(D1, A1:B3, 2)');
      expect(String(engine.getCellValue('E1'))).toBe('#N/A');
    });

    it('HLOOKUP searches the first row', () => {
      set({ D5: 'x', E5: 'y', D6: 1, E6: 2 });
      engine.setFormula('F5', '=HLOOKUP("y", D5:E6, 2)');
      expect(engine.getCellValue('F5')).toBe(2);
    });

    it('INDEX addresses rows and columns', () => {
      engine.setFormula('E1', '=INDEX(A1:B3, 3, 2)');
      expect(engine.getCellValue('E1')).toBe(30);
    });

    it('MATCH exact', () => {
      engine.setFormula('E1', '=MATCH("banana", A1:A3, 0)');
      expect(engine.getCellValue('E1')).toBe(2);
    });

    it('ROWS and COLUMNS report the range shape', () => {
      engine.setFormula('E1', '=ROWS(A1:B3)');
      engine.setFormula('E2', '=COLUMNS(A1:B3)');
      expect(engine.getCellValue('E1')).toBe(3);
      expect(engine.getCellValue('E2')).toBe(2);
    });
  });

  describe('aggregates still flatten 2D ranges', () => {
    it('SUM, AVERAGE and SUMPRODUCT over multi-column ranges', () => {
      set({ A1: 1, B1: 2, A2: 3, B2: 4 });
      engine.setFormula('C1', '=SUM(A1:B2)');
      engine.setFormula('C2', '=AVERAGE(A1:B2)');
      engine.setFormula('C3', '=SUMPRODUCT(A1:A2, B1:B2)');
      expect(engine.getCellValue('C1')).toBe(10);
      expect(engine.getCellValue('C2')).toBe(2.5);
      expect(engine.getCellValue('C3')).toBe(14);
    });
  });
});
