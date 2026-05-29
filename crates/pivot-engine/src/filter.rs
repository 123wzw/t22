use crate::data_frame::DataType;
use serde::{Serialize, Deserialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum FilterOperator {
    Equals,
    NotEquals,
    GreaterThan,
    LessThan,
    Contains,
    In,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FilterCondition {
    pub field: String,
    pub operator: FilterOperator,
    pub value: DataType,
    pub apply_after_grouping: bool,
}

pub fn evaluate_condition(row_value: &DataType, condition: &FilterCondition) -> bool {
    match &condition.operator {
        FilterOperator::Equals => compare_values(row_value, &condition.value) == std::cmp::Ordering::Equal,
        FilterOperator::NotEquals => compare_values(row_value, &condition.value) != std::cmp::Ordering::Equal,
        FilterOperator::GreaterThan => compare_values(row_value, &condition.value) == std::cmp::Ordering::Greater,
        FilterOperator::LessThan => compare_values(row_value, &condition.value) == std::cmp::Ordering::Less,
        FilterOperator::Contains => {
            match (row_value, &condition.value) {
                (DataType::Text(a), DataType::Text(b)) => a.contains(b),
                _ => false,
            }
        }
        FilterOperator::In => {
            if let DataType::Text(list_str) = &condition.value {
                let values: Vec<&str> = list_str.split(',').map(|s| s.trim()).collect();
                let row_str = row_value.to_string_repr();
                values.contains(&row_str.as_str())
            } else {
                false
            }
        }
    }
}

fn compare_values(a: &DataType, b: &DataType) -> std::cmp::Ordering {
    match (a.to_numeric(), b.to_numeric()) {
        (Some(na), Some(nb)) => na.partial_cmp(&nb).unwrap_or(std::cmp::Ordering::Equal),
        _ => a.to_string_repr().cmp(&b.to_string_repr()),
    }
}

pub fn evaluate_aggregate_condition(value: f64, condition: &FilterCondition) -> bool {
    let compare_val = match condition.value.to_numeric() {
        Some(v) => v,
        None => return true,
    };

    match &condition.operator {
        FilterOperator::Equals => (value - compare_val).abs() < f64::EPSILON,
        FilterOperator::NotEquals => (value - compare_val).abs() >= f64::EPSILON,
        FilterOperator::GreaterThan => value > compare_val,
        FilterOperator::LessThan => value < compare_val,
        _ => false,
    }
}
