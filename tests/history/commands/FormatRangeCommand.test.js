import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FormatRangeCommand } from '../../../js/history/commands/FormatRangeCommand.js';

describe('FormatRangeCommand', () => {
  let mockFileManager, mockRenderer, mockStyleManager;

  beforeEach(() => {
    mockStyleManager = {
      addStyle: vi.fn().mockReturnValue('new-style-id'),
      getStyle: vi.fn().mockReturnValue({ font: { bold: true } }),
    };

    mockFileManager = {
      currentFile: {
        data: {
          cells: {
            'A1': { value: 'Test', styleId: 'old-style-id' }
          }
        }
      },
      styleManager: mockStyleManager,
      getCellStyle: vi.fn().mockReturnValue({ font: { italic: true } }), // Old style
      getCurrentFileData: vi.fn().mockReturnValue({
        cells: { 'A1': { value: 'Test', styleId: 'old-style-id' } }
      }),
      getCellRichText: vi.fn().mockReturnValue(null), // Plain cell by default
      getRawCellValue: vi.fn().mockReturnValue('Test'),
      markAsModified: vi.fn(),
      queueAutosave: vi.fn()
    };

    mockRenderer = {
      updateCellStyle: vi.fn(),
      updateCellContent: vi.fn()
    };
  });

  it('should apply new style on execute', () => {
    const command = new FormatRangeCommand({
      cellIds: ['A1'],
      styleChanges: { font: { bold: true } },
      fileManager: mockFileManager,
      renderer: mockRenderer
    });

    command.execute();

    // 1. Check StyleManager interaction
    // Should attempt to add the MERGED style (italic + bold)
    expect(mockStyleManager.addStyle).toHaveBeenCalledWith({
      font: { italic: true, bold: true }
    });

    // 2. Check Data Update
    expect(mockFileManager.currentFile.data.cells['A1'].styleId).toBe('new-style-id');
    expect(mockFileManager.markAsModified).toHaveBeenCalled();

    // 3. Check Renderer Update
    expect(mockRenderer.updateCellStyle).toHaveBeenCalledWith('A1', { font: { bold: true } });
  });

  it('should restore old style on undo', () => {
    const command = new FormatRangeCommand({
      cellIds: ['A1'],
      styleChanges: { font: { bold: true } },
      fileManager: mockFileManager,
      renderer: mockRenderer
    });

    command.execute();
    
    // Reset mocks to verify undo actions specifically
    mockRenderer.updateCellStyle.mockClear();
    mockStyleManager.getStyle.mockReturnValue({ font: { italic: true } }); // Old style obj

    command.undo();

    // 1. Check Data Restore
    expect(mockFileManager.currentFile.data.cells['A1'].styleId).toBe('old-style-id');

    // 2. Check Renderer Restore
    expect(mockRenderer.updateCellStyle).toHaveBeenCalledWith('A1', { font: { italic: true } });
  });

  it('should not re-render content for cells without rich text', () => {
    const command = new FormatRangeCommand({
      cellIds: ['A1'],
      styleChanges: { font: { bold: true } },
      fileManager: mockFileManager,
      renderer: mockRenderer
    });

    command.execute();
    command.undo();

    expect(mockFileManager.getCellRichText).toHaveBeenCalledWith('A1');
    expect(mockRenderer.updateCellContent).not.toHaveBeenCalled();
  });

  describe('rich text cells', () => {
    const richText = [
      { start: 0, end: 2, styleId: 'run-style-id' },
      { start: 2, end: 4, styleId: null }
    ];

    beforeEach(() => {
      mockFileManager.getCellRichText.mockReturnValue(richText);
    });

    it('should re-render rich text content with the new cell style on execute', () => {
      const command = new FormatRangeCommand({
        cellIds: ['A1'],
        styleChanges: { font: { bold: true } },
        fileManager: mockFileManager,
        renderer: mockRenderer
      });

      command.execute();

      expect(mockFileManager.getRawCellValue).toHaveBeenCalledWith('A1');
      expect(mockRenderer.updateCellContent).toHaveBeenCalledTimes(1);
      expect(mockRenderer.updateCellContent).toHaveBeenCalledWith(
        'A1',
        'Test',
        richText,
        { font: { bold: true } },
        mockStyleManager
      );
    });

    it('should re-render rich text content with the restored cell style on undo', () => {
      const command = new FormatRangeCommand({
        cellIds: ['A1'],
        styleChanges: { font: { bold: true } },
        fileManager: mockFileManager,
        renderer: mockRenderer
      });

      command.execute();
      mockRenderer.updateCellContent.mockClear();
      mockStyleManager.getStyle.mockReturnValue({ font: { italic: true } });

      command.undo();

      expect(mockStyleManager.getStyle).toHaveBeenLastCalledWith('old-style-id');
      expect(mockRenderer.updateCellContent).toHaveBeenCalledTimes(1);
      expect(mockRenderer.updateCellContent).toHaveBeenCalledWith(
        'A1',
        'Test',
        richText,
        { font: { italic: true } },
        mockStyleManager
      );
    });

    it('should not re-render content when rich text array is empty', () => {
      mockFileManager.getCellRichText.mockReturnValue([]);
      const command = new FormatRangeCommand({
        cellIds: ['A1'],
        styleChanges: { font: { bold: true } },
        fileManager: mockFileManager,
        renderer: mockRenderer
      });

      command.execute();

      expect(mockRenderer.updateCellContent).not.toHaveBeenCalled();
    });
  });
});
