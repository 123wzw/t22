use crate::data_frame::DataFrame;
use crate::aggregator::AggregateState;
use crate::filter::{FilterCondition, evaluate_condition, evaluate_aggregate_condition};
use hashbrown::HashMap;
use serde::{Serialize, Deserialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum AggregateFunc {
    Sum,
    Count,
    Avg,
    Median,
}

impl AggregateFunc {
    pub fn from_str(s: &str) -> Result<Self, String> {
        match s.to_lowercase().as_str() {
            "sum" => Ok(AggregateFunc::Sum),
            "count" => Ok(AggregateFunc::Count),
            "avg" | "average" => Ok(AggregateFunc::Avg),
            "median" => Ok(AggregateFunc::Median),
            _ => Err(format!("Unknown aggregate function: {}", s)),
        }
    }

    pub fn to_str(&self) -> &'static str {
        match self {
            AggregateFunc::Sum => "sum",
            AggregateFunc::Count => "count",
            AggregateFunc::Avg => "avg",
            AggregateFunc::Median => "median",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValueFieldConfig {
    pub field: String,
    pub aggregate_func: AggregateFunc,
    pub display_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PivotConfig {
    pub row_fields: Vec<String>,
    pub column_fields: Vec<String>,
    pub value_fields: Vec<ValueFieldConfig>,
    pub filters: Vec<FilterCondition>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PivotResult {
    pub row_headers: Vec<Vec<String>>,
    pub column_headers: Vec<Vec<String>>,
    pub values: Vec<Vec<f64>>,
    pub row_totals: Vec<Vec<f64>>,
    pub column_totals: Vec<Vec<f64>>,
    pub grand_total: Vec<f64>,
    pub value_field_names: Vec<String>,
}

type GroupKey = Vec<String>;

pub fn compute_pivot(df: &DataFrame, config: &PivotConfig) -> Result<PivotResult, String> {
    let pre_filters: Vec<&FilterCondition> = config.filters.iter()
        .filter(|f| !f.apply_after_grouping)
        .collect();

    let post_filters: Vec<&FilterCondition> = config.filters.iter()
        .filter(|f| f.apply_after_grouping)
        .collect();

    let row_indices: Vec<usize> = config.row_fields.iter()
        .map(|f| df.get_column_index(f).ok_or_else(|| format!("Column not found: {}", f)))
        .collect::<Result<Vec<_>, _>>()?;

    let col_indices: Vec<usize> = config.column_fields.iter()
        .map(|f| df.get_column_index(f).ok_or_else(|| format!("Column not found: {}", f)))
        .collect::<Result<Vec<_>, _>>()?;

    let value_indices: Vec<usize> = config.value_fields.iter()
        .map(|vf| df.get_column_index(&vf.field).ok_or_else(|| format!("Column not found: {}", vf.field)))
        .collect::<Result<Vec<_>, _>>()?;

    let mut groups: HashMap<(GroupKey, GroupKey), Vec<AggregateState>> = HashMap::new();
    let mut row_keys: BTreeMap<GroupKey, ()> = BTreeMap::new();
    let mut col_keys: BTreeMap<GroupKey, ()> = BTreeMap::new();

    for row_idx in 0..df.row_count {
        let mut passes = true;
        for filter in &pre_filters {
            if let Some(col_idx) = df.get_column_index(&filter.field) {
                if let Some(col) = df.columns.get(col_idx) {
                    if let Some(val) = col.get(row_idx) {
                        if !evaluate_condition(val, filter) {
                            passes = false;
                            break;
                        }
                    }
                }
            }
        }

        if !passes {
            continue;
        }

        let row_key: GroupKey = row_indices.iter()
            .map(|&i| df.columns[i].get(row_idx).map(|v| v.to_string_repr()).unwrap_or_default())
            .collect();

        let col_key: GroupKey = col_indices.iter()
            .map(|&i| df.columns[i].get(row_idx).map(|v| v.to_string_repr()).unwrap_or_default())
            .collect();

        row_keys.insert(row_key.clone(), ());
        col_keys.insert(col_key.clone(), ());

        let entry = groups.entry((row_key, col_key))
            .or_insert_with(|| {
                config.value_fields.iter()
                    .map(|vf| AggregateState::new(&vf.aggregate_func))
                    .collect()
            });

        for (i, &val_idx) in value_indices.iter().enumerate() {
            if let Some(col) = df.columns.get(val_idx) {
                if let Some(val) = col.get(row_idx) {
                    entry[i].accumulate(val);
                }
            }
        }
    }

    let value_field_names: Vec<String> = config.value_fields.iter()
        .map(|vf| vf.display_name.clone().unwrap_or_else(|| {
            format!("{} ({})", vf.field, vf.aggregate_func.to_str())
        }))
        .collect();

    let mut aggregated: HashMap<(GroupKey, GroupKey), Vec<f64>> = HashMap::new();
    for (key, states) in groups.iter() {
        let values: Vec<f64> = states.iter().map(|s| s.finalize()).collect();
        
        let mut passes = true;
        for filter in &post_filters {
            if let Some(vf_idx) = config.value_fields.iter().position(|vf| vf.field == filter.field) {
                if vf_idx < values.len() {
                    if !evaluate_aggregate_condition(values[vf_idx], filter) {
                        passes = false;
                        break;
                    }
                }
            }
        }
        
        if passes {
            aggregated.insert(key.clone(), values);
        }
    }

    let row_list: Vec<GroupKey> = row_keys.keys().cloned().collect();
    let col_list: Vec<GroupKey> = col_keys.keys().cloned().collect();

    let num_values = value_field_names.len();
    let mut values_matrix = vec![vec![0.0; col_list.len() * num_values]; row_list.len()];

    for (row_idx, row_key) in row_list.iter().enumerate() {
        for (col_idx, col_key) in col_list.iter().enumerate() {
            if let Some(vals) = aggregated.get(&(row_key.clone(), col_key.clone())) {
                for (v_idx, &v) in vals.iter().enumerate() {
                    values_matrix[row_idx][col_idx * num_values + v_idx] = v;
                }
            }
        }
    }

    let mut row_totals = vec![vec![0.0; num_values]; row_list.len()];
    for (row_idx, row_key) in row_list.iter().enumerate() {
        for col_key in col_list.iter() {
            if let Some(vals) = aggregated.get(&(row_key.clone(), col_key.clone())) {
                for (v_idx, &v) in vals.iter().enumerate() {
                    row_totals[row_idx][v_idx] += v;
                }
            }
        }
    }

    let mut col_totals = vec![vec![0.0; num_values]; col_list.len()];
    for (col_idx, col_key) in col_list.iter().enumerate() {
        for row_key in row_list.iter() {
            if let Some(vals) = aggregated.get(&(row_key.clone(), col_key.clone())) {
                for (v_idx, &v) in vals.iter().enumerate() {
                    col_totals[col_idx][v_idx] += v;
                }
            }
        }
    }

    let mut grand_total = vec![0.0; num_values];
    for totals in row_totals.iter() {
        for (v_idx, &v) in totals.iter().enumerate() {
            grand_total[v_idx] += v;
        }
    }

    let num_col_fields = config.column_fields.len();
    let mut expanded_col_headers = Vec::new();
    for col_key in col_list.iter() {
        for vf_name in value_field_names.iter() {
            let mut header = col_key.clone();
            if num_col_fields > 0 || !col_key.is_empty() {
                header.push(vf_name.clone());
            } else {
                header = vec![vf_name.clone()];
            }
            expanded_col_headers.push(header);
        }
    }

    Ok(PivotResult {
        row_headers: row_list,
        column_headers: expanded_col_headers,
        values: values_matrix,
        row_totals,
        column_totals: col_totals,
        grand_total,
        value_field_names,
    })
}

pub fn export_to_csv(result: &PivotResult) -> Result<String, String> {
    let mut csv = String::new();
    let num_row_fields = result.row_headers.first().map(|r| r.len()).unwrap_or(0);
    let _num_cols = result.column_headers.len();

    let max_col_depth = result.column_headers.iter()
        .map(|c| c.len())
        .max()
        .unwrap_or(0);

    for depth in 0..max_col_depth {
        for _ in 0..num_row_fields {
            csv.push(',');
        }
        
        for col_header in result.column_headers.iter() {
            if depth < col_header.len() {
                csv.push_str(&escape_csv(&col_header[depth]));
            }
            csv.push(',');
        }
        
        for vf_name in result.value_field_names.iter() {
            if depth == 0 {
                csv.push_str(&escape_csv(&format!("Total - {}", vf_name)));
            }
            csv.push(',');
        }
        csv.pop();
        csv.push('\n');
    }

    for (row_idx, row_header) in result.row_headers.iter().enumerate() {
        for h in row_header.iter() {
            csv.push_str(&escape_csv(h));
            csv.push(',');
        }
        
        for &v in result.values[row_idx].iter() {
            csv.push_str(&format_number(v));
            csv.push(',');
        }
        
        for &v in result.row_totals[row_idx].iter() {
            csv.push_str(&format_number(v));
            csv.push(',');
        }
        csv.pop();
        csv.push('\n');
    }

    for _ in 0..num_row_fields {
        csv.push_str("Total,");
    }
    for totals in result.column_totals.iter() {
        for &v in totals.iter() {
            csv.push_str(&format_number(v));
            csv.push(',');
        }
    }
    for &v in result.grand_total.iter() {
        csv.push_str(&format_number(v));
        csv.push(',');
    }
    csv.pop();
    csv.push('\n');

    Ok(csv)
}

fn escape_csv(s: &str) -> String {
    if s.contains(',') || s.contains('"') || s.contains('\n') {
        format!("\"{}\"", s.replace('"', "\"\""))
    } else {
        s.to_string()
    }
}

fn format_number(v: f64) -> String {
    if v.is_nan() || v.is_infinite() {
        String::from("")
    } else if v.fract() == 0.0 {
        format!("{}", v as i64)
    } else {
        format!("{:.4}", v)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DrillThroughRequest {
    pub row_field_values: Vec<String>,
    pub column_field_values: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DrillThroughResult {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<String>>,
    pub count: usize,
}

pub fn drill_through(
    df: &DataFrame,
    config: &PivotConfig,
    request: &DrillThroughRequest,
) -> Result<DrillThroughResult, String> {
    let pre_filters: Vec<&FilterCondition> = config.filters.iter()
        .filter(|f| !f.apply_after_grouping)
        .collect();

    let row_indices: Vec<usize> = config.row_fields.iter()
        .map(|f| df.get_column_index(f).ok_or_else(|| format!("Column not found: {}", f)))
        .collect::<Result<Vec<_>, _>>()?;

    let col_indices: Vec<usize> = config.column_fields.iter()
        .map(|f| df.get_column_index(f).ok_or_else(|| format!("Column not found: {}", f)))
        .collect::<Result<Vec<_>, _>>()?;

    let column_names: Vec<String> = df.columns.iter().map(|c| c.name.clone()).collect();
    let mut matching_rows: Vec<Vec<String>> = Vec::new();

    for row_idx in 0..df.row_count {
        let mut passes = true;
        for filter in &pre_filters {
            if let Some(col_idx) = df.get_column_index(&filter.field) {
                if let Some(col) = df.columns.get(col_idx) {
                    if let Some(val) = col.get(row_idx) {
                        if !evaluate_condition(val, filter) {
                            passes = false;
                            break;
                        }
                    }
                }
            }
        }

        if !passes {
            continue;
        }

        let row_match = row_indices.iter().enumerate().all(|(i, &col_idx)| {
            let val_str = df.columns[col_idx].get(row_idx)
                .map(|v| v.to_string_repr())
                .unwrap_or_default();
            i >= request.row_field_values.len() || val_str == request.row_field_values[i]
        });

        if !row_match {
            continue;
        }

        let col_match = col_indices.iter().enumerate().all(|(i, &col_idx)| {
            let val_str = df.columns[col_idx].get(row_idx)
                .map(|v| v.to_string_repr())
                .unwrap_or_default();
            i >= request.column_field_values.len() || val_str == request.column_field_values[i]
        });

        if !col_match {
            continue;
        }

        let row_data: Vec<String> = df.columns.iter()
            .map(|col| col.get(row_idx).map(|v| v.to_string_repr()).unwrap_or_default())
            .collect();
        matching_rows.push(row_data);
    }

    Ok(DrillThroughResult {
        columns: column_names,
        count: matching_rows.len(),
        rows: matching_rows,
    })
}

pub fn export_to_html(result: &PivotResult) -> Result<String, String> {
    let mut html = String::from("<!DOCTYPE html>\n<html>\n<head>\n<meta charset=\"UTF-8\">\n");
    html.push_str("<title>Pivot Table Export</title>\n");
    html.push_str("<style>\n");
    html.push_str("  table { border-collapse: collapse; width: 100%; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }\n");
    html.push_str("  th, td { border: 1px solid #ddd; padding: 8px 12px; text-align: right; }\n");
    html.push_str("  th { background-color: #1e293b; color: #f1f5f9; font-weight: 600; text-align: center; }\n");
    html.push_str("  .row-header { background-color: #334155; color: #f1f5f9; text-align: left; font-weight: 500; }\n");
    html.push_str("  .total-row { background-color: #1e40af; color: #fff; font-weight: 600; }\n");
    html.push_str("  .total-col { background-color: #1e40af; color: #fff; font-weight: 600; }\n");
    html.push_str("  .grand-total { background-color: #1e3a8a; color: #fff; font-weight: 700; }\n");
    html.push_str("  tr:hover { background-color: rgba(59, 130, 246, 0.1); }\n");
    html.push_str("</style>\n</head>\n<body>\n");
    html.push_str("<h2 style=\"color: #1e293b; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;\">Pivot Table</h2>\n");
    html.push_str("<table>\n");

    let num_row_fields = result.row_headers.first().map(|r| r.len()).unwrap_or(0);
    let max_col_depth = result.column_headers.iter()
        .map(|c| c.len())
        .max()
        .unwrap_or(0);

    for depth in 0..max_col_depth {
        html.push_str("  <tr>\n");
        for _ in 0..num_row_fields {
            html.push_str("    <th></th>\n");
        }
        for col_header in result.column_headers.iter() {
            if depth < col_header.len() {
                html.push_str(&format!("    <th>{}</th>\n", escape_html(&col_header[depth])));
            } else {
                html.push_str("    <th></th>\n");
            }
        }
        for vf_name in result.value_field_names.iter() {
            if depth == 0 {
                html.push_str(&format!("    <th class=\"total-col\">Total - {}</th>\n", escape_html(vf_name)));
            } else {
                html.push_str("    <th class=\"total-col\"></th>\n");
            }
        }
        html.push_str("  </tr>\n");
    }

    for (row_idx, row_header) in result.row_headers.iter().enumerate() {
        html.push_str("  <tr>\n");
        for h in row_header.iter() {
            html.push_str(&format!("    <td class=\"row-header\">{}</td>\n", escape_html(h)));
        }
        for &v in result.values[row_idx].iter() {
            html.push_str(&format!("    <td>{}</td>\n", format_number(v)));
        }
        for &v in result.row_totals[row_idx].iter() {
            html.push_str(&format!("    <td class=\"total-row\">{}</td>\n", format_number(v)));
        }
        html.push_str("  </tr>\n");
    }

    html.push_str("  <tr>\n");
    for _ in 0..num_row_fields {
        html.push_str("    <td class=\"grand-total\">Total</td>\n");
    }
    for totals in result.column_totals.iter() {
        for &v in totals.iter() {
            html.push_str(&format!("    <td class=\"grand-total\">{}</td>\n", format_number(v)));
        }
    }
    for &v in result.grand_total.iter() {
        html.push_str(&format!("    <td class=\"grand-total\">{}</td>\n", format_number(v)));
    }
    html.push_str("  </tr>\n");

    html.push_str("</table>\n");
    html.push_str("<p style=\"color: #64748b; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; margin-top: 16px;\">Generated by Pivot Table Engine</p>\n");
    html.push_str("</body>\n</html>");

    Ok(html)
}

fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
     .replace('<', "&lt;")
     .replace('>', "&gt;")
     .replace('"', "&quot;")
     .replace('\'', "&#39;")
}
