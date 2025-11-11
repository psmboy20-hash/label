
import React, { useState, useMemo, ChangeEvent, useRef, useLayoutEffect } from 'react';
import { SampleData } from './types';
import { UploadIcon, PrintIcon, DownloadIcon, CheckSquareIcon, InformationCircleIcon } from './components/icons';
import PrintLayout from './components/PrintLayout';

const GRID_COLS = 4;
const GRID_ROWS = 10;
const TOTAL_CELLS = GRID_COLS * GRID_ROWS;

type SortDirection = 'ascending' | 'descending';
interface SortConfig {
  key: 'receivingDate' | 'supplierName' | 'sampleName' | 'quantity' | null;
  direction: SortDirection;
}

const App: React.FC = () => {
  const [samples, setSamples] = useState<SampleData[]>([]);
  const [selectedRows, setSelectedRows] = useState<Record<number, boolean>>({});
  const [startRow, setStartRow] = useState<number>(1);
  const [startCol, setStartCol] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: null, direction: 'ascending' });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewWrapperRef = useRef<HTMLDivElement>(null);
  const previewContentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const calculateAndSetScale = () => {
        if (previewWrapperRef.current && previewContentRef.current) {
            // Subtract a little padding to prevent scrollbars from appearing due to rounding errors.
            const wrapperWidth = previewWrapperRef.current.offsetWidth - 2;
            const wrapperHeight = previewWrapperRef.current.offsetHeight - 2;

            // The content's natural dimensions are 195.5mm x 269mm.
            // We need to find their pixel equivalents to calculate the correct scale.
            const measureElement = document.createElement('div');
            measureElement.style.position = 'absolute';
            measureElement.style.visibility = 'hidden';
            measureElement.style.width = '195.5mm';
            measureElement.style.height = '269mm';
            document.body.appendChild(measureElement);
            const contentNaturalWidthInPx = measureElement.offsetWidth;
            const contentNaturalHeightInPx = measureElement.offsetHeight;
            document.body.removeChild(measureElement);
            
            if (wrapperWidth > 0 && wrapperHeight > 0 && contentNaturalWidthInPx > 0 && contentNaturalHeightInPx > 0) {
                const widthScale = wrapperWidth / contentNaturalWidthInPx;
                const heightScale = wrapperHeight / contentNaturalHeightInPx;
                const scale = Math.min(widthScale, heightScale);
                previewContentRef.current.style.transform = `scale(${scale})`;
            }
        }
    };
    
    calculateAndSetScale();
    
    window.addEventListener('resize', calculateAndSetScale);
    return () => window.removeEventListener('resize', calculateAndSetScale);
  }, []);

  const normalizeNewlines = (s: string | null | undefined): string => {
    if (s == null) return "";
    return s.replace(/(\r\n|\n|\r|\\r\\n|\\n|\\r)/gm, "\n").trim();
  };
  
  const parseCSV = (csvText: string): SampleData[] => {
    const lines = csvText.trim().split('\n');
    if (lines.length < 2) {
      throw new Error("CSV는 헤더 행과 하나 이상의 데이터 행을 포함해야 합니다.");
    }

    const headerLine = lines.shift()!;
    const header = headerLine.split(',').map(h => h.trim().replace(/"/g, ''));

    const headerMap: { [key: string]: number } = {};
    header.forEach((col, index) => {
        headerMap[col] = index;
    });
    
    const expectedHeaders = {
        receivingDate: "입고일자",
        supplierName: "공급처명",
        supplierLocation: "공급처위치",
        supplierPhone: "공급처전화번호",
        sampleName: "샘플명",
        sampleMemo: "샘플메모"
    };

    const indices = {
        receivingDate: headerMap[expectedHeaders.receivingDate],
        supplierName: headerMap[expectedHeaders.supplierName],
        supplierLocation: headerMap[expectedHeaders.supplierLocation],
        supplierPhone: headerMap[expectedHeaders.supplierPhone],
        sampleName: headerMap[expectedHeaders.sampleName],
        sampleMemo: headerMap[expectedHeaders.sampleMemo],
    };

    if (indices.receivingDate === undefined || indices.supplierName === undefined || indices.sampleName === undefined) {
      throw new Error(`CSV에 "${expectedHeaders.receivingDate}", "${expectedHeaders.supplierName}" 및 "${expectedHeaders.sampleName}" 열이 포함되어야 합니다.`);
    }

    const uniqueSamples = new Map<string, SampleData>();
    
    const getValue = (values: string[], index: number | undefined): string => {
        if (index === undefined || !values[index]) {
            return "";
        }
        return values[index].trim().replace(/"/g, '');
    };

    lines.forEach((line, index) => {
      const values = line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
      if (values.length < header.length) return;
      
      const supplierName = getValue(values, indices.supplierName);
      const sampleName = getValue(values, indices.sampleName);
      if (!supplierName || !sampleName) return;

      const uniqueKey = `${supplierName}|${sampleName}`;
      
      if (!uniqueSamples.has(uniqueKey)) {
        const rawMemo = getValue(values, indices.sampleMemo);
        const processedMemo = normalizeNewlines(rawMemo).split('\n')
          .filter(line => 
            !line.includes('원산지:') && 
            !line.includes('혼용율:') && 
            !line.includes('혼용률:')
          )
          .join('\n').trim();

        const rawReceivingDate = getValue(values, indices.receivingDate);

        uniqueSamples.set(uniqueKey, {
          id: index,
          receivingDate: rawReceivingDate.split(' ')[0],
          supplierName: supplierName,
          supplierLocation: getValue(values, indices.supplierLocation),
          supplierPhone: getValue(values, indices.supplierPhone),
          sampleName: sampleName,
          sampleMemo: processedMemo,
          quantity: '',
        });
      }
    });

    return Array.from(uniqueSamples.values());
  };


  const handleFile = (file: File | undefined) => {
    if (!file) return;

    if (!file.type.match('text/csv') && !file.name.toLowerCase().endsWith('.csv')) {
      setError("올바른 CSV 파일을 업로드해주세요.");
      return;
    }

    setIsLoading(true);
    setError(null);
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsedData = parseCSV(text);
        setSamples(parsedData);
        setSelectedRows({});
        setSortConfig({ key: null, direction: 'ascending' });
      } catch (err) {
        setError(`CSV 파일 파싱 실패: ${err instanceof Error ? err.message : '알 수 없는 오류'}`);
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };
    
    reader.onerror = () => {
        setError("파일 읽기 실패.");
        setIsLoading(false);
    };

    reader.readAsText(file, 'EUC-KR');
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleFile(event.target.files?.[0]);
    if (event.target) {
        event.target.value = "";
    }
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDraggingOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  const handleToggleRow = (id: number) => {
    setSelectedRows(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleToggleAll = () => {
    const allSelected = samples.length > 0 && Object.keys(selectedRows).length === samples.length && Object.values(selectedRows).every(Boolean);
    const newSelectedRows: Record<number, boolean> = {};
    if (!allSelected) {
      samples.forEach(sample => {
        newSelectedRows[sample.id] = true;
      });
    }
    setSelectedRows(newSelectedRows);
  };
  
  const requestSort = (key: 'receivingDate' | 'supplierName' | 'sampleName' | 'quantity') => {
    let direction: SortDirection = 'ascending';
    if (sortConfig.key === key && sortConfig.direction === 'ascending') {
        direction = 'descending';
    }
    setSortConfig({ key, direction });
  };
  
  const handleQuantityChange = (id: number, quantity: string) => {
    setSamples(prevSamples =>
      prevSamples.map(sample =>
        sample.id === id ? { ...sample, quantity } : sample
      )
    );
  };

  const sortedSamples = useMemo(() => {
    let sortableItems = [...samples];
    if (sortConfig.key) {
        sortableItems.sort((a, b) => {
            const valA = a[sortConfig.key!];
            const valB = b[sortConfig.key!];

            if (valA < valB) {
                return sortConfig.direction === 'ascending' ? -1 : 1;
            }
            if (valA > valB) {
                return sortConfig.direction === 'ascending' ? 1 : -1;
            }
            return 0;
        });
    }
    return sortableItems;
  }, [samples, sortConfig]);

  const selectedSamples = useMemo(() => samples.filter(sample => selectedRows[sample.id]), [samples, selectedRows]);

  const gridData = useMemo(() => {
    const cells = Array(TOTAL_CELLS).fill('');
    const sr = Math.max(1, Math.min(GRID_ROWS, startRow));
    const sc = Math.max(1, Math.min(GRID_COLS, startCol));
    let pos = (sr - 1) * GRID_COLS + (sc - 1);

    selectedSamples.forEach(sample => {
      if (pos < TOTAL_CELLS) {
        const memo = sample.sampleMemo.split('*')[0].trim();
        cells[pos] = `${sample.receivingDate}\n[${sample.supplierName}]\n${sample.sampleName}\n${memo}`;
        pos++;
      }
    });
    return cells;
  }, [selectedSamples, startRow, startCol]);

  const printedCount = useMemo(() => {
    const sr = Math.max(1, Math.min(GRID_ROWS, startRow));
    const sc = Math.max(1, Math.min(GRID_COLS, startCol));
    const startPosition = (sr - 1) * GRID_COLS + (sc - 1);
    const availableCells = TOTAL_CELLS - startPosition;
    return Math.max(0, Math.min(selectedSamples.length, availableCells));
  }, [startRow, startCol, selectedSamples.length]);

  const handlePrint = () => {
    if (printedCount === 0) {
      alert("인쇄할 항목이 없습니다. 선택된 샘플이 있는지, 시작 위치가 올바른지 확인해주세요.");
      return;
    }

    const printContent = document.getElementById('print-section')?.innerHTML;
    if (!printContent) {
        console.error('Print section not found!');
        alert('인쇄 중 오류가 발생했습니다. 인쇄 영역을 찾을 수 없습니다.');
        return;
    }
    
    const printWindow = window.open('', '_blank', 'width=800,height=600');
    if (!printWindow) {
        alert('인쇄를 위해 팝업 차단을 해제해주세요.');
        return;
    }

    const pageStyles = `
        @page {
            size: A4;
            margin: 14mm 0 0 7.5mm;
        }
        body {
            margin: 0;
            padding: 0;
        }
    `;

    printWindow.document.write(`
        <html>
            <head>
                <title>라벨 인쇄</title>
                <style>${pageStyles}</style>
            </head>
            <body>
                ${printContent}
            </body>
        </html>
    `);

    printWindow.document.close();
    printWindow.onload = () => {
        printWindow.focus();
        printWindow.print();
    };
  };

  const handleExport = () => {
    if (selectedSamples.length === 0) {
        alert("내보낼 항목을 선택해주세요.");
        return;
    }
    const header = ["공급처명", "공급처위치", "공급처전화번호", "샘플명", "수량"].join(',');
    const rows = selectedSamples.map(s => [
        `"${s.supplierName.replace(/"/g, '""')}"`,
        `"${s.supplierLocation.replace(/"/g, '""')}"`,
        `"${s.supplierPhone.replace(/"/g, '""')}"`,
        `"${s.sampleName.replace(/"/g, '""')}"`,
        `"${(s.quantity || '').replace(/"/g, '""')}"`
    ].join(','));

    const csvContent = [header, ...rows].join('\n');
    const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    const timestamp = new Date().toISOString().slice(0, 16).replace(/[-T:]/g, '');
    link.setAttribute("href", url);
    link.setAttribute("download", `반납리스트_${timestamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const allSelected = samples.length > 0 && Object.keys(selectedRows).length === samples.length && Object.values(selectedRows).every(Boolean);

  return (
    <>
      <div id="main-app" className="min-h-screen p-4 sm:p-6 lg:p-8 font-sans">
        <div id="main-content" className="max-w-screen-xl mx-auto">
          <header 
            className={`bg-white shadow-md rounded-lg p-4 mb-6 relative transition-all duration-200 ${isDraggingOver ? 'border-2 border-dashed border-emerald-500 bg-emerald-50' : 'border-2 border-transparent'}`}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            {isDraggingOver && (
              <div className="absolute inset-0 bg-emerald-500 bg-opacity-20 flex items-center justify-center rounded-lg pointer-events-none z-10">
                <p className="text-xl font-bold text-emerald-700">여기에 CSV 파일을 드롭하세요</p>
              </div>
            )}
            <div className={`${isDraggingOver ? 'opacity-50' : 'opacity-100'}`}>
              <h1 className="text-2xl font-bold text-slate-800 mb-4 text-center sm:text-left">
                Formtec LS-3102 라벨 매니저 (4열×10행)
              </h1>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <input
                  type="file"
                  accept=".csv"
                  onChange={handleFileChange}
                  className="hidden"
                  ref={fileInputRef}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-2 px-4 rounded-md transition-colors"
                >
                  <UploadIcon className="w-5 h-5" /> CSV 불러오기
                </button>
                <button
                  onClick={handleToggleAll}
                  disabled={samples.length === 0}
                  className="flex items-center gap-2 bg-slate-500 hover:bg-slate-600 text-white font-bold py-2 px-4 rounded-md transition-colors disabled:bg-slate-300 disabled:cursor-not-allowed"
                >
                  <CheckSquareIcon className="w-5 h-5" /> {allSelected ? "전체 해제" : "전체 선택"}
                </button>
                <button
                  onClick={handlePrint}
                  disabled={selectedSamples.length === 0}
                  className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-md transition-colors disabled:bg-slate-300 disabled:cursor-not-allowed"
                >
                  <PrintIcon className="w-5 h-5" /> 선택 인쇄
                </button>
                <button
                  onClick={handleExport}
                  disabled={selectedSamples.length === 0}
                  className="flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white font-bold py-2 px-4 rounded-md transition-colors disabled:bg-slate-300 disabled:cursor-not-allowed"
                >
                  <DownloadIcon className="w-5 h-5" /> 반납 리스트 저장
                </button>
              </div>
               <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg flex items-start gap-3">
                  <InformationCircleIcon className="w-5 h-5 text-blue-500 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-blue-800 text-sm">
                      정확한 인쇄를 위한 안내
                    </p>
                    <p className="text-blue-700 text-xs mt-1">
                      인쇄 대화상자에서 <strong>'페이지 크기 조정'</strong> 설정을 <strong>'없음'</strong>, <strong>'실제 크기'</strong> 또는 <strong>'100%'</strong>로 지정해야 라벨이 정확한 위치에 인쇄됩니다.
                    </p>
                  </div>
                </div>
              {error && <p className="text-red-500 mt-2 text-sm">{error}</p>}
            </div>
          </header>

          <main className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="bg-white shadow-md rounded-lg p-4 xl:col-span-2">
              <h2 className="text-lg font-semibold text-slate-700 mb-3">데이터 목록 ({selectedSamples.length} / {samples.length} 선택)</h2>
              <div className="overflow-auto max-h-[70vh]">
                <table className="w-full text-sm text-left text-slate-600 table-fixed">
                  <thead className="text-xs text-slate-700 uppercase bg-slate-100 sticky top-0">
                    <tr>
                      <th scope="col" className="p-3 w-12 text-center">
                        <input type="checkbox" className="w-4 h-4" checked={allSelected} onChange={handleToggleAll} disabled={samples.length === 0}/>
                      </th>
                      <th scope="col" className="p-3 w-32">
                        <button type="button" onClick={() => requestSort('receivingDate')} className="flex items-center gap-1 w-full text-left hover:text-slate-900 transition-colors">
                          <span>입고일자</span>
                          <span className="text-slate-400 text-[10px]">
                            {sortConfig.key === 'receivingDate' ? (sortConfig.direction === 'ascending' ? '▲' : '▼') : '↕'}
                          </span>
                        </button>
                      </th>
                      <th scope="col" className="p-3">
                        <button type="button" onClick={() => requestSort('supplierName')} className="flex items-center gap-1 w-full text-left hover:text-slate-900 transition-colors">
                          <span>공급처명</span>
                          <span className="text-slate-400 text-[10px]">
                            {sortConfig.key === 'supplierName' ? (sortConfig.direction === 'ascending' ? '▲' : '▼') : '↕'}
                          </span>
                        </button>
                      </th>
                      <th scope="col" className="p-3">
                        <button type="button" onClick={() => requestSort('sampleName')} className="flex items-center gap-1 w-full text-left hover:text-slate-900 transition-colors">
                          <span>샘플명</span>
                          <span className="text-slate-400 text-[10px]">
                            {sortConfig.key === 'sampleName' ? (sortConfig.direction === 'ascending' ? '▲' : '▼') : '↕'}
                          </span>
                        </button>
                      </th>
                      <th scope="col" className="p-3">샘플메모 (첫 줄)</th>
                      <th scope="col" className="p-3 w-24 text-center">
                        <button type="button" onClick={() => requestSort('quantity')} className="flex items-center justify-center gap-1 w-full text-center hover:text-slate-900 transition-colors">
                          <span>수량</span>
                          <span className="text-slate-400 text-[10px]">
                            {sortConfig.key === 'quantity' ? (sortConfig.direction === 'ascending' ? '▲' : '▼') : '↕'}
                          </span>
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoading ? (
                      <tr><td colSpan={6} className="text-center p-8">Loading...</td></tr>
                    ) : samples.length === 0 ? (
                      <tr><td colSpan={6} className="text-center p-8 text-slate-500">CSV 파일을 불러오거나 여기에 드롭하세요.</td></tr>
                    ) : sortedSamples.map((sample) => (
                      <tr key={sample.id} className="bg-white border-b hover:bg-slate-50 cursor-pointer" onClick={() => handleToggleRow(sample.id)}>
                        <td className="p-3 text-center"><input type="checkbox" className="w-4 h-4" checked={!!selectedRows[sample.id]} readOnly/></td>
                        <td className="p-3 truncate">{sample.receivingDate}</td>
                        <td className="p-3 font-medium truncate">{sample.supplierName}</td>
                        <td className="p-3 truncate">{sample.sampleName}</td>
                        <td className="p-3 text-slate-500 truncate">{sample.sampleMemo.split('\n')[0]}</td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={sample.quantity}
                            onChange={(e) => handleQuantityChange(sample.id, e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full p-1 border rounded-md text-center"
                            placeholder="입력"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            
            <div className="bg-white shadow-md rounded-lg p-4 flex flex-col">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3">
                <h2 className="text-lg font-semibold text-slate-700">미리보기 <span className="text-base font-medium text-slate-500">({printedCount}/{selectedSamples.length}개 인쇄)</span></h2>
                <div className="flex items-center gap-2">
                  <label htmlFor="startRow" className="text-sm">시작 행:</label>
                  <input type="number" id="startRow" min="1" max="10" value={startRow} onChange={e => setStartRow(parseInt(e.target.value) || 1)} className="w-16 p-1 border rounded-md text-center"/>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="startCol" className="text-sm">시작 열:</label>
                  <input type="number" id="startCol" min="1" max="4" value={startCol} onChange={e => setStartCol(parseInt(e.target.value) || 1)} className="w-16 p-1 border rounded-md text-center"/>
                </div>
              </div>
              <div ref={previewWrapperRef} className="flex-grow w-full overflow-hidden flex justify-center items-center p-1">
                <div 
                  ref={previewContentRef}
                  style={{
                    width: '195.5mm',
                    height: '269mm',
                    transformOrigin: 'center',
                  }}
                >
                  <PrintLayout gridData={gridData} isPreview={true} />
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>
      <div id="print-section" className="hidden">
        <PrintLayout gridData={gridData} isPreview={false} />
      </div>
    </>
  );
};

export default App;
