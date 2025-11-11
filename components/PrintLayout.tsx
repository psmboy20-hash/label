
import React from 'react';

interface PrintLayoutProps {
  gridData: string[];
  isPreview?: boolean;
}

const getFontSizeClass = (text: string): string => {
  const lines = text.split('\n').length;
  const len = text.length;
  const effectiveLength = len + (lines - 1) * 15; // Heuristic for line breaks

  if (effectiveLength < 40) return 'font-size-1';
  if (effectiveLength < 60) return 'font-size-2';
  if (effectiveLength < 90) return 'font-size-3';
  if (effectiveLength < 120) return 'font-size-4';
  if (effectiveLength < 150) return 'font-size-5';
  return 'font-size-6';
};

const PrintLayout: React.FC<PrintLayoutProps> = ({ gridData, isPreview = false }) => {
  const styles = `
    .label-sheet-container, .label-sheet-table, .label-sheet-cell {
      font-family: 'Malgun Gothic', 'Dotum', sans-serif;
      -webkit-print-color-adjust: exact;
      box-sizing: border-box;
    }
    .label-sheet-container {
      width: 195.5mm; /* 4 * 47mm (width) + 3 * 2.5mm (h-spacing) */
      height: 269mm;  /* 10 * 26.9mm (height) */
    }
    .label-sheet-table {
      border-collapse: separate;
      border-spacing: 2.5mm 0mm; /* Horizontal 2.5mm, Vertical 0mm */
      table-layout: fixed;
      width: 100%;
      height: 100%;
    }
    .label-sheet-cell {
      width: 47mm;
      height: 26.9mm;
      overflow: hidden;
      text-align: center;
      vertical-align: middle;
      padding: 0;
    }
    .label-content {
      line-height: 1.15;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      overflow-wrap: break-word;
      width: 100%;
      height: 100%;
      white-space: pre-wrap;
      padding: 1mm;
      box-sizing: border-box;
    }
    .label-content .sample-name {
      font-weight: 700;
      display: inline-block;
      margin: 0.5mm 0;
    }
    .font-size-1 { font-size: 9pt; }
    .font-size-2 { font-size: 8.5pt; }
    .font-size-3 { font-size: 7.5pt; }
    .font-size-4 { font-size: 6.5pt; }
    .font-size-5 { font-size: 6pt; }
    .font-size-6 { font-size: 5.5pt; }
    
    /* Preview specific styles */
    .preview-mode .label-sheet-container {
      position: relative;
      left: 50%;
      transform: translateX(-50%);
      box-sizing: content-box;
      background-color: #e2e8f0; /* bg-slate-200 */
      padding: 0.25rem;
      border-radius: 0.375rem;
    }
    .preview-mode .label-sheet-cell {
      background-color: #f1f5f9; /* bg-slate-100 */
       border-radius: 0.125rem;
    }
    .preview-mode .label-sheet-cell[data-has-content="true"] {
      background-color: #ffffff; /* bg-white */
    }
  `;

  return (
    <div className={isPreview ? 'preview-mode' : ''}>
      <style>{styles}</style>
      <div className="label-sheet-container">
        <table className="label-sheet-table">
          <tbody>
            {[...Array(10)].map((_, rowIndex) => (
              <tr key={rowIndex}>
                {[...Array(4)].map((_, colIndex) => {
                  const idx = rowIndex * 4 + colIndex;
                  const text = gridData[idx] || '';
                  
                  const cellContent = (() => {
                      if (!text) return null;
                      const lines = text.split('\n');
                      const receivingDate = lines[0] || '';
                      const supplier = lines[1] || '';
                      const sampleName = lines[2] || '';
                      const memo = lines.slice(3).join('\n');
                      return (
                        <div className={`label-content ${getFontSizeClass(text)}`}>
                          <span>{receivingDate}</span><br />
                          <span>{supplier}</span><br />
                          <span className="sample-name">{sampleName}</span>
                          {memo && <><br /><span>{memo}</span></>}
                        </div>
                      );
                  })();

                  return (
                    <td key={colIndex} className="label-sheet-cell" data-has-content={!!text}>
                      {cellContent}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default PrintLayout;
