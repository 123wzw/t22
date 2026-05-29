use crate::data_frame::{DataFrame, Column, DataType};
use std::error::Error;

fn strip_bom(content: &str) -> &str {
    if content.starts_with('\u{feff}') {
        &content[3..]
    } else {
        content
    }
}

pub fn parse_csv(content: &str) -> Result<DataFrame, Box<dyn Error>> {
    let content = strip_bom(content);

    let mut reader = csv::ReaderBuilder::new()
        .has_headers(true)
        .flexible(false)
        .trim(csv::Trim::All)
        .from_reader(content.as_bytes());

    let headers = reader.headers()?.clone();
    let header_names: Vec<String> = headers.iter().map(|h| h.to_string()).collect();
    
    let num_columns = header_names.len();
    if num_columns == 0 {
        return Err("CSV file has no columns".into());
    }

    let mut column_values: Vec<Vec<DataType>> = vec![Vec::new(); num_columns];
    let mut row_index: usize = 0;

    for result in reader.records() {
        row_index += 1;
        let record = match result {
            Ok(r) => r,
            Err(e) => {
                return Err(format!("CSV parse error at row {}: {}", row_index + 1, e).into());
            }
        };

        let record_len = record.len();
        if record_len != num_columns {
            return Err(format!(
                "Column count mismatch at row {}: expected {} columns, found {}. The CSV file may contain unquoted fields with commas or special characters.",
                row_index + 1, num_columns, record_len
            ).into());
        }
        
        for (i, value) in record.iter().enumerate() {
            let parsed = DataType::parse_value(value, None);
            column_values[i].push(parsed);
        }
    }

    let columns: Vec<Column> = header_names
        .into_iter()
        .zip(column_values.into_iter())
        .map(|(name, values)| Column::new(name, values))
        .collect();

    Ok(DataFrame::new(columns))
}
