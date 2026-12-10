import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { formatValue, adjustDecimals, isNumericValue } from '../../js/ui/NumberFormatter.js';
import { GridRenderer } from '../../js/ui/GridRenderer.js';

describe('NumberFormatter.formatValue', () => {
  it('general / missing format returns value unchanged', () => {
    expect(formatValue(1234.5, null)).toBe(1234.5);
    expect(formatValue('1234.5', undefined)).toBe('1234.5');
    expect(formatValue('abc', { type: 'general' })).toBe('abc');
  });

  it('number: fixed decimals and thousands separator', () => {
    expect(formatValue(1234.5, { type: 'number', decimals: 2, thousands: true })).toBe('1,234.50');
    expect(formatValue('1234567.891', { type: 'number', decimals: 1 })).toBe('1,234,567.9');
    expect(formatValue(1234.5, { type: 'number', decimals: 0, thousands: false })).toBe('1235');
    expect(formatValue(-9876.543, { type: 'number', decimals: 2 })).toBe('-9,876.54');
    expect(formatValue(-0.001, { type: 'number', decimals: 2 })).toBe('0.00');
  });

  it('percent', () => {
    expect(formatValue(0.125, { type: 'percent', decimals: 2 })).toBe('12.50%');
    expect(formatValue('0.5', { type: 'percent', decimals: 0 })).toBe('50%');
    expect(formatValue(-0.25, { type: 'percent' })).toBe('-25.00%');
  });

  it('currency', () => {
    expect(formatValue(1234.5, { type: 'currency' })).toBe('$1,234.50');
    expect(formatValue(-5, { type: 'currency', decimals: 2, symbol: '$' })).toBe('-$5.00');
    expect(formatValue(3, { type: 'currency', symbol: '€', decimals: 0 })).toBe('€3');
  });

  it('date from serial and ISO strings', () => {
    expect(formatValue(45000, { type: 'date' })).toBe('2023-03-15');
    expect(formatValue('2024-03-05T10:00:00Z', { type: 'date' })).toBe('2024-03-05');
    expect(formatValue('hello', { type: 'date' })).toBe('hello');
  });

  it('non-numeric values pass through', () => {
    const fmt = { type: 'number', decimals: 2 };
    expect(formatValue('hello', fmt)).toBe('hello');
    expect(formatValue('', fmt)).toBe('');
    expect(formatValue('#DIV/0!', fmt)).toBe('#DIV/0!');
    expect(formatValue(true, fmt)).toBe(true);
    expect(formatValue('12abc', fmt)).toBe('12abc');
  });

  it('adjustDecimals', () => {
    expect(adjustDecimals(null, 1)).toEqual({ type: 'number', decimals: 3, thousands: true });
    expect(adjustDecimals({ type: 'currency', decimals: 2, symbol: '$' }, -1)).toEqual({ type: 'currency', decimals: 1, symbol: '$' });
    expect(adjustDecimals({ type: 'percent', decimals: 0 }, -1).decimals).toBe(0);
  });

  it('isNumericValue', () => {
    expect(isNumericValue('12.5')).toBe(true);
    expect(isNumericValue('abc')).toBe(false);
    expect(isNumericValue('')).toBe(false);
  });
});

describe('GridRenderer display path with numberFormat', () => {
  let container, renderer;
  beforeEach(() => {
    const dom = new JSDOM(`<div id="c"><div id="column-headers"></div><div id="row-headers"></div><div id="cell-grid"></div></div>`);
    global.document = dom.window.document;
    container = document.getElementById('c');
    renderer = new GridRenderer(container, { rows: 5, cols: 5 });
    renderer.createGrid();
  });

  it('formats at display time and right-aligns, keeping raw value', () => {
    const style = { numberFormat: { type: 'currency', decimals: 2, symbol: '$' } };
    renderer.updateCellContent('A1', '1234.5', null, style, null);
    const cell = renderer.getCellElement('A1');
    expect(cell.textContent).toBe('$1,234.50');
    expect(cell.dataset.rawValue).toBe('1234.5');
    renderer.updateCellStyle('A1', style);
    expect(cell.textContent).toBe('$1,234.50');
    expect(cell.style.textAlign).toBe('right');
  });

  it('updateCellStyle re-formats and clearing the format restores raw text', () => {
    renderer.updateCellContent('B2', 0.25, null, null, null);
    const cell = renderer.getCellElement('B2');
    expect(cell.textContent).toBe('0.25');
    renderer.updateCellStyle('B2', { numberFormat: { type: 'percent', decimals: 0 } });
    expect(cell.textContent).toBe('25%');
    expect(cell.style.textAlign).toBe('right');
    renderer.updateCellStyle('B2', null);
    expect(cell.textContent).toBe('0.25');
    expect(cell.style.textAlign).toBe('right');
  });

  it('text values are untouched by a number format', () => {
    renderer.updateCellContent('C3', 'hello', null, { numberFormat: { type: 'number', decimals: 2 } }, null);
    const cell = renderer.getCellElement('C3');
    expect(cell.textContent).toBe('hello');
    expect(cell.style.textAlign).toBe('left');
  });
});
