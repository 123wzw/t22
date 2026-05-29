import { useEffect, useRef, useCallback, useState } from 'react';
import * as Comlink from 'comlink';
import type { PivotWorker } from '@/workers/pivot.worker';
import type { DataFrame, PivotConfig, PivotResult, DrillThroughRequest, DrillThroughResult } from '@/types';

interface EngineState {
  isLoading: boolean;
  isReady: boolean;
  error: string | null;
}

export function useWasmEngine() {
  const workerRef = useRef<Comlink.Remote<PivotWorker> | null>(null);
  const [state, setState] = useState<EngineState>({
    isLoading: false,
    isReady: false,
    error: null,
  });

  useEffect(() => {
    const worker = new Worker(
      new URL('@/workers/pivot.worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = Comlink.wrap<PivotWorker>(worker);

    initEngine();

    return () => {
      if (workerRef.current) {
        workerRef.current.free();
      }
      worker.terminate();
    };
  }, []);

  const initEngine = async () => {
    if (!workerRef.current) return;
    
    setState(prev => ({ ...prev, isLoading: true, error: null }));
    try {
      await workerRef.current.init();
      setState(prev => ({ ...prev, isLoading: false, isReady: true }));
    } catch (error) {
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to initialize engine',
      }));
    }
  };

  const parseCSV = useCallback(async (content: string): Promise<DataFrame> => {
    if (!workerRef.current) {
      throw new Error('Engine not available');
    }
    setState(prev => ({ ...prev, isLoading: true, error: null }));
    try {
      const result = await workerRef.current.parseCSV(content);
      setState(prev => ({ ...prev, isLoading: false }));
      return result as DataFrame;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to parse CSV';
      setState(prev => ({ ...prev, isLoading: false, error: message }));
      throw new Error(message);
    }
  }, []);

  const addComputedColumn = useCallback(async (
    name: string,
    expression: string
  ): Promise<DataFrame> => {
    if (!workerRef.current) {
      throw new Error('Engine not available');
    }
    setState(prev => ({ ...prev, isLoading: true, error: null }));
    try {
      const result = await workerRef.current.addComputedColumn(name, expression);
      setState(prev => ({ ...prev, isLoading: false }));
      return result as DataFrame;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to add computed column';
      setState(prev => ({ ...prev, isLoading: false, error: message }));
      throw new Error(message);
    }
  }, []);

  const computePivot = useCallback(async (
    config: PivotConfig
  ): Promise<PivotResult> => {
    if (!workerRef.current) {
      throw new Error('Engine not available');
    }
    setState(prev => ({ ...prev, isLoading: true, error: null }));
    try {
      const result = await workerRef.current.computePivot(config);
      setState(prev => ({ ...prev, isLoading: false }));
      return result as PivotResult;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to compute pivot';
      setState(prev => ({ ...prev, isLoading: false, error: message }));
      throw new Error(message);
    }
  }, []);

  const exportToCSV = useCallback(async (result: PivotResult): Promise<string> => {
    if (!workerRef.current) {
      throw new Error('Engine not available');
    }
    try {
      return await workerRef.current.exportToCSV(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to export CSV';
      throw new Error(message);
    }
  }, []);

  const drillThrough = useCallback(async (
    config: PivotConfig,
    request: DrillThroughRequest
  ): Promise<DrillThroughResult> => {
    if (!workerRef.current) {
      throw new Error('Engine not available');
    }
    setState(prev => ({ ...prev, isLoading: true, error: null }));
    try {
      const result = await workerRef.current.drillThrough(config, request);
      setState(prev => ({ ...prev, isLoading: false }));
      return result as DrillThroughResult;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to drill through';
      setState(prev => ({ ...prev, isLoading: false, error: message }));
      throw new Error(message);
    }
  }, []);

  const exportToHTML = useCallback(async (result: PivotResult): Promise<string> => {
    if (!workerRef.current) {
      throw new Error('Engine not available');
    }
    try {
      return await workerRef.current.exportToHTML(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to export HTML';
      throw new Error(message);
    }
  }, []);

  return {
    ...state,
    parseCSV,
    addComputedColumn,
    computePivot,
    exportToCSV,
    drillThrough,
    exportToHTML,
    reinitialize: initEngine,
  };
}
