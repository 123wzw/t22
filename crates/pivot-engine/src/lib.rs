mod csv_parser;
mod data_frame;
mod pivot;
mod aggregator;
mod filter;
mod computed_column;

use wasm_bindgen::prelude::*;
use serde::Serialize;

pub use data_frame::{DataType, Column, DataFrame};
pub use pivot::{PivotConfig, PivotResult, ValueFieldConfig, AggregateFunc, DrillThroughRequest, DrillThroughResult};
pub use filter::{FilterCondition, FilterOperator};
pub use computed_column::ComputedColumn;

#[wasm_bindgen]
pub struct PivotEngine {
    data_frame: Option<DataFrame>,
}

#[wasm_bindgen]
impl PivotEngine {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self { data_frame: None }
    }

    #[wasm_bindgen]
    pub fn parse_csv(&mut self, content: &str) -> Result<JsValue, JsValue> {
        let data_frame = csv_parser::parse_csv(content)
            .map_err(|e| JsValue::from_str(&e.to_string()))?;
        let result = serde_wasm_bindgen::to_value(&data_frame)
            .map_err(|e| JsValue::from_str(&e.to_string()))?;
        self.data_frame = Some(data_frame);
        Ok(result)
    }

    #[wasm_bindgen]
    pub fn get_data_frame(&self) -> Result<JsValue, JsValue> {
        self.data_frame.as_ref()
            .ok_or_else(|| JsValue::from_str("No data frame loaded"))
            .and_then(|df| {
                serde_wasm_bindgen::to_value(df)
                    .map_err(|e| JsValue::from_str(&e.to_string()))
            })
    }

    #[wasm_bindgen]
    pub fn add_computed_column(
        &mut self, name: &str, expression: &str
    ) -> Result<JsValue, JsValue> {
        let df = self.data_frame.as_mut()
            .ok_or_else(|| JsValue::from_str("No data frame loaded"))?;
        
        computed_column::add_computed_column(df, name, expression)
            .map_err(|e| JsValue::from_str(&e))?;
            
        serde_wasm_bindgen::to_value(&self.data_frame)
            .map_err(|e| JsValue::from_str(&e.to_string()))
    }

    #[wasm_bindgen]
    pub fn compute_pivot(&self, config_js: JsValue) -> Result<JsValue, JsValue> {
        let config: PivotConfig = serde_wasm_bindgen::from_value(config_js)
            .map_err(|e| JsValue::from_str(&e.to_string()))?;
            
        let df = self.data_frame.as_ref()
            .ok_or_else(|| JsValue::from_str("No data frame loaded"))?;
            
        let result = pivot::compute_pivot(df, &config)
            .map_err(|e| JsValue::from_str(&e))?;
            
        serde_wasm_bindgen::to_value(&result)
            .map_err(|e| JsValue::from_str(&e.to_string()))
    }

    #[wasm_bindgen]
    pub fn export_to_csv(&self, result_js: JsValue) -> Result<String, JsValue> {
        let result: PivotResult = serde_wasm_bindgen::from_value(result_js)
            .map_err(|e| JsValue::from_str(&e.to_string()))?;
            
        pivot::export_to_csv(&result)
            .map_err(|e| JsValue::from_str(&e))
    }

    #[wasm_bindgen]
    pub fn drill_through(
        &self,
        config_js: JsValue,
        request_js: JsValue,
    ) -> Result<JsValue, JsValue> {
        let config: PivotConfig = serde_wasm_bindgen::from_value(config_js)
            .map_err(|e| JsValue::from_str(&e.to_string()))?;
            
        let request: DrillThroughRequest = serde_wasm_bindgen::from_value(request_js)
            .map_err(|e| JsValue::from_str(&e.to_string()))?;
            
        let df = self.data_frame.as_ref()
            .ok_or_else(|| JsValue::from_str("No data frame loaded"))?;
            
        let result = pivot::drill_through(df, &config, &request)
            .map_err(|e| JsValue::from_str(&e))?;
            
        serde_wasm_bindgen::to_value(&result)
            .map_err(|e| JsValue::from_str(&e.to_string()))
    }

    #[wasm_bindgen]
    pub fn export_to_html(&self, result_js: JsValue) -> Result<String, JsValue> {
        let result: PivotResult = serde_wasm_bindgen::from_value(result_js)
            .map_err(|e| JsValue::from_str(&e.to_string()))?;
            
        pivot::export_to_html(&result)
            .map_err(|e| JsValue::from_str(&e))
    }

    #[wasm_bindgen]
    pub fn free(&mut self) {
        self.data_frame = None;
    }
}

impl Default for PivotEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[wasm_bindgen(start)]
fn main() {
    console_error_panic_hook::set_once();
}
