import * as Comlink from 'comlink';
import initWasm, { PivotEngine } from '@/../crates/pivot-engine/pkg';

class PivotWorker {
  private engine: PivotEngine | null = null;
  private initialized = false;

  async init(): Promise<void> {
    if (!this.initialized) {
      await initWasm();
      this.engine = new PivotEngine();
      this.initialized = true;
    }
  }

  async parseCSV(content: string) {
    if (!this.engine) {
      throw new Error('Engine not initialized');
    }
    return this.engine.parse_csv(content);
  }

  async addComputedColumn(name: string, expression: string) {
    if (!this.engine) {
      throw new Error('Engine not initialized');
    }
    return this.engine.add_computed_column(name, expression);
  }

  async computePivot(config: any) {
    if (!this.engine) {
      throw new Error('Engine not initialized');
    }
    return this.engine.compute_pivot(config);
  }

  async exportToCSV(result: any) {
    if (!this.engine) {
      throw new Error('Engine not initialized');
    }
    return this.engine.export_to_csv(result);
  }

  async drillThrough(config: any, request: any) {
    if (!this.engine) {
      throw new Error('Engine not initialized');
    }
    return this.engine.drill_through(config, request);
  }

  async exportToHTML(result: any) {
    if (!this.engine) {
      throw new Error('Engine not initialized');
    }
    return this.engine.export_to_html(result);
  }

  free() {
    if (this.engine) {
      this.engine.free();
      this.engine = null;
      this.initialized = false;
    }
  }
}

Comlink.expose(PivotWorker);

export type { PivotWorker };
