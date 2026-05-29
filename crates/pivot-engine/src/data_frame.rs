use serde::{Serialize, Deserialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum DataType {
    Integer(i64),
    Float(f64),
    Text(String),
    Boolean(bool),
    Null,
}

impl DataType {
    pub fn to_numeric(&self) -> Option<f64> {
        match self {
            DataType::Integer(i) => Some(*i as f64),
            DataType::Float(f) => Some(*f),
            DataType::Boolean(b) => Some(if *b { 1.0 } else { 0.0 }),
            DataType::Text(s) => s.parse::<f64>().ok(),
            DataType::Null => None,
        }
    }

    pub fn to_string_repr(&self) -> String {
        match self {
            DataType::Integer(i) => i.to_string(),
            DataType::Float(f) => {
                if f.fract() == 0.0 {
                    f.round().to_string()
                } else {
                    format!("{:.2}", f)
                }
            }
            DataType::Text(s) => s.clone(),
            DataType::Boolean(b) => if *b { "true" } else { "false" }.to_string(),
            DataType::Null => String::from(""),
        }
    }

    pub fn parse_value(s: &str, _hint: Option<&DataType>) -> Self {
        if s.is_empty() {
            return DataType::Null;
        }

        let trimmed = s.trim();

        if let Ok(b) = trimmed.parse::<bool>() {
            return DataType::Boolean(b);
        }

        if let Ok(i) = trimmed.parse::<i64>() {
            return DataType::Integer(i);
        }

        if let Ok(f) = trimmed.parse::<f64>() {
            return DataType::Float(f);
        }

        DataType::Text(trimmed.to_string())
    }

    pub fn data_type_name(&self) -> &'static str {
        match self {
            DataType::Integer(_) => "integer",
            DataType::Float(_) => "float",
            DataType::Text(_) => "text",
            DataType::Boolean(_) => "boolean",
            DataType::Null => "null",
        }
    }
}

impl std::fmt::Display for DataType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.to_string_repr())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Column {
    pub name: String,
    pub data_type: String,
    pub values: Vec<DataType>,
}

impl Column {
    pub fn new(name: String, values: Vec<DataType>) -> Self {
        let data_type = Self::infer_type(&values);
        Self { name, data_type, values }
    }

    fn infer_type(values: &[DataType]) -> String {
        let mut has_integer = false;
        let mut has_float = false;
        let mut has_text = false;
        let mut has_boolean = false;
        let mut non_null_count = 0;

        for v in values.iter().take(1000) {
            match v {
                DataType::Integer(_) => { has_integer = true; non_null_count += 1; }
                DataType::Float(_) => { has_float = true; non_null_count += 1; }
                DataType::Text(_) => { has_text = true; non_null_count += 1; }
                DataType::Boolean(_) => { has_boolean = true; non_null_count += 1; }
                DataType::Null => {}
            }
        }

        if non_null_count == 0 {
            return "text".to_string();
        }
        if has_text {
            "text".to_string()
        } else if has_float {
            "float".to_string()
        } else if has_integer {
            "integer".to_string()
        } else if has_boolean {
            "boolean".to_string()
        } else {
            "text".to_string()
        }
    }

    pub fn len(&self) -> usize {
        self.values.len()
    }

    pub fn is_empty(&self) -> bool {
        self.values.is_empty()
    }

    pub fn get(&self, idx: usize) -> Option<&DataType> {
        self.values.get(idx)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataFrame {
    pub columns: Vec<Column>,
    pub row_count: usize,
}

impl DataFrame {
    pub fn new(columns: Vec<Column>) -> Self {
        let row_count = columns.first().map(|c| c.len()).unwrap_or(0);
        Self { columns, row_count }
    }

    pub fn get_column(&self, name: &str) -> Option<&Column> {
        self.columns.iter().find(|c| c.name == name)
    }

    pub fn get_column_index(&self, name: &str) -> Option<usize> {
        self.columns.iter().position(|c| c.name == name)
    }

    pub fn column_names(&self) -> Vec<String> {
        self.columns.iter().map(|c| c.name.clone()).collect()
    }

    pub fn add_column(&mut self, column: Column) {
        if self.row_count == 0 {
            self.row_count = column.len();
        }
        self.columns.push(column);
    }
}
