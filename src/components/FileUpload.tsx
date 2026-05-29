import { useState, useCallback } from 'react';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle } from 'lucide-react';
import { useWasmEngine } from '@/hooks/useWasmEngine';
import { usePivotStore } from '@/store/usePivotStore';

interface FileUploadProps {
  onFileLoaded?: () => void;
}

export function FileUpload({ onFileLoaded }: FileUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [fileInfo, setFileInfo] = useState<{ name: string; size: number } | null>(null);
  const { parseCSV, isLoading } = useWasmEngine();
  const { setDataFrame, setError } = usePivotStore();

  const readFile = useCallback(async (file: File) => {
    if (!file.name.endsWith('.csv')) {
      setError('请上传CSV格式的文件');
      return;
    }

    try {
      setFileInfo({ name: file.name, size: file.size });
      const text = await file.text();
      const df = await parseCSV(text);
      setDataFrame(df);
      onFileLoaded?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : '文件解析失败');
      setFileInfo(null);
    }
  }, [parseCSV, setDataFrame, setError, onFileLoaded]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const file = e.dataTransfer.files[0];
    if (file) {
      readFile(file);
    }
  }, [readFile]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      readFile(file);
    }
  }, [readFile]);

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  return (
    <div className="w-full">
      <label
        className={`
          relative flex flex-col items-center justify-center w-full h-48
          border-2 border-dashed rounded-xl transition-all duration-300 cursor-pointer
          ${isDragging 
            ? 'border-blue-500 bg-blue-500/10' 
            : 'border-slate-600 bg-slate-800/50 hover:border-slate-500 hover:bg-slate-800'
          }
          ${isLoading ? 'opacity-60 cursor-wait' : ''}
        `}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        <input
          type="file"
          accept=".csv"
          onChange={handleFileSelect}
          disabled={isLoading}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        
        {isLoading ? (
          <div className="flex flex-col items-center gap-3 text-slate-400">
            <div className="w-12 h-12 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
            <p className="text-sm">正在解析数据...</p>
          </div>
        ) : fileInfo ? (
          <div className="flex flex-col items-center gap-2 text-emerald-400">
            <CheckCircle className="w-12 h-12" />
            <p className="font-medium">{fileInfo.name}</p>
            <p className="text-sm text-slate-400">{formatFileSize(fileInfo.size)}</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 text-slate-400">
            <div className="p-4 rounded-full bg-slate-700/50">
              <Upload className="w-8 h-8 text-blue-400" />
            </div>
            <div className="text-center">
              <p className="font-medium text-slate-300">
                拖拽CSV文件到此处，或点击选择文件</p>
              <p className="text-sm text-slate-500 mt-1">
                支持10万+行数据，本地处理，数据零外泄
              </p>
            </div>
          </div>
        )}
      </label>

      <div className="flex items-center gap-2 mt-3 text-sm text-slate-400">
        <FileSpreadsheet className="w-4 h-4" />
        <span>提示：确保CSV文件第一行为列名</span>
      </div>
    </div>
  );
}
