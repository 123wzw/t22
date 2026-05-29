use crate::data_frame::DataType;

#[derive(Debug, Clone)]
pub enum AggregateState {
    Sum { sum: f64, count: usize },
    Count { count: usize },
    Avg { sum: f64, count: usize },
    Median { values: Vec<f64> },
}

impl AggregateState {
    pub fn new(func: &super::pivot::AggregateFunc) -> Self {
        match func {
            super::pivot::AggregateFunc::Sum => AggregateState::Sum { sum: 0.0, count: 0 },
            super::pivot::AggregateFunc::Count => AggregateState::Count { count: 0 },
            super::pivot::AggregateFunc::Avg => AggregateState::Avg { sum: 0.0, count: 0 },
            super::pivot::AggregateFunc::Median => AggregateState::Median { values: Vec::new() },
        }
    }

    pub fn accumulate(&mut self, value: &DataType) {
        match (self, value.to_numeric()) {
            (AggregateState::Sum { sum, count }, Some(v)) => {
                *sum += v;
                *count += 1;
            }
            (AggregateState::Sum { count, .. }, None) => {
                *count += 1;
            }
            (AggregateState::Count { count }, _) => {
                if !matches!(value, DataType::Null) {
                    *count += 1;
                }
            }
            (AggregateState::Avg { sum, count }, Some(v)) => {
                *sum += v;
                *count += 1;
            }
            (AggregateState::Avg { count, .. }, None) => {
                *count += 1;
            }
            (AggregateState::Median { values }, Some(v)) => {
                if v.is_finite() {
                    values.push(v);
                }
            }
            _ => {}
        }
    }

    pub fn merge(&mut self, other: &AggregateState) {
        match (self, other) {
            (AggregateState::Sum { sum, count }, AggregateState::Sum { sum: s2, count: c2 }) => {
                *sum += s2;
                *count += c2;
            }
            (AggregateState::Count { count }, AggregateState::Count { count: c2 }) => {
                *count += c2;
            }
            (AggregateState::Avg { sum, count }, AggregateState::Avg { sum: s2, count: c2 }) => {
                *sum += s2;
                *count += c2;
            }
            (AggregateState::Median { values }, AggregateState::Median { values: v2 }) => {
                values.extend(v2);
            }
            _ => {}
        }
    }

    pub fn finalize(&self) -> f64 {
        match self {
            AggregateState::Sum { sum, .. } => *sum,
            AggregateState::Count { count } => *count as f64,
            AggregateState::Avg { sum, count } => {
                if *count > 0 { sum / *count as f64 } else { 0.0 }
            }
            AggregateState::Median { values } => {
                if values.is_empty() {
                    return 0.0;
                }
                let mut sorted = values.clone();
                sorted.sort_by(|a, b| a.total_cmp(b));
                let len = sorted.len();
                let mid = len / 2;
                if len % 2 == 0 {
                    (sorted[mid - 1] + sorted[mid]) / 2.0
                } else {
                    sorted[mid]
                }
            }
        }
    }
}
