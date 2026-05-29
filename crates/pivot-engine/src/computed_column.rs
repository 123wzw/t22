use crate::data_frame::{DataFrame, Column, DataType};
use serde::{Serialize, Deserialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComputedColumn {
    pub name: String,
    pub expression: String,
}

#[derive(Debug, Clone)]
enum Token {
    Number(f64),
    Identifier(String),
    Operator(char),
    LParen,
    RParen,
    Comma,
    Function(String),
}

#[derive(Debug, Clone)]
enum ExpressionNode {
    Number(f64),
    Identifier(String),
    BinaryOp {
        op: char,
        left: Box<ExpressionNode>,
        right: Box<ExpressionNode>,
    },
    FunctionCall {
        name: String,
        args: Vec<ExpressionNode>,
    },
}

fn tokenize(expression: &str) -> Result<Vec<Token>, String> {
    let mut tokens = Vec::new();
    let chars: Vec<char> = expression.chars().collect();
    let mut i = 0;

    while i < chars.len() {
        let c = chars[i];
        
        if c.is_whitespace() {
            i += 1;
            continue;
        }

        if c.is_digit(10) || c == '.' {
            let start = i;
            while i < chars.len() && (chars[i].is_digit(10) || chars[i] == '.') {
                i += 1;
            }
            let num_str: String = chars[start..i].iter().collect();
            let num = num_str.parse::<f64>().map_err(|e| e.to_string())?;
            tokens.push(Token::Number(num));
            continue;
        }

        if c.is_alphabetic() || c == '_' {
            let start = i;
            while i < chars.len() && (chars[i].is_alphanumeric() || chars[i] == '_') {
                i += 1;
            }
            let ident: String = chars[start..i].iter().collect();
            
            if i < chars.len() && chars[i] == '(' {
                tokens.push(Token::Function(ident));
            } else {
                tokens.push(Token::Identifier(ident));
            }
            continue;
        }

        match c {
            '+' | '-' | '*' | '/' | '%' | '^' => {
                tokens.push(Token::Operator(c));
                i += 1;
            }
            '(' => {
                tokens.push(Token::LParen);
                i += 1;
            }
            ')' => {
                tokens.push(Token::RParen);
                i += 1;
            }
            ',' => {
                tokens.push(Token::Comma);
                i += 1;
            }
            _ => return Err(format!("Unexpected character: {}", c)),
        }
    }

    Ok(tokens)
}

fn parse_expression(tokens: &[Token], pos: &mut usize) -> Result<ExpressionNode, String> {
    parse_add_sub(tokens, pos)
}

fn parse_add_sub(tokens: &[Token], pos: &mut usize) -> Result<ExpressionNode, String> {
    let mut left = parse_mul_div(tokens, pos)?;
    
    while *pos < tokens.len() {
        if let Token::Operator(op) = &tokens[*pos] {
            if *op == '+' || *op == '-' {
                *pos += 1;
                let right = parse_mul_div(tokens, pos)?;
                left = ExpressionNode::BinaryOp {
                    op: *op,
                    left: Box::new(left),
                    right: Box::new(right),
                };
                continue;
            }
        }
        break;
    }
    
    Ok(left)
}

fn parse_mul_div(tokens: &[Token], pos: &mut usize) -> Result<ExpressionNode, String> {
    let mut left = parse_power(tokens, pos)?;
    
    while *pos < tokens.len() {
        if let Token::Operator(op) = &tokens[*pos] {
            if *op == '*' || *op == '/' || *op == '%' {
                *pos += 1;
                let right = parse_power(tokens, pos)?;
                left = ExpressionNode::BinaryOp {
                    op: *op,
                    left: Box::new(left),
                    right: Box::new(right),
                };
                continue;
            }
        }
        break;
    }
    
    Ok(left)
}

fn parse_power(tokens: &[Token], pos: &mut usize) -> Result<ExpressionNode, String> {
    let left = parse_primary(tokens, pos)?;
    
    if *pos < tokens.len() {
        if let Token::Operator(op) = &tokens[*pos] {
            if *op == '^' {
                *pos += 1;
                let right = parse_primary(tokens, pos)?;
                return Ok(ExpressionNode::BinaryOp {
                    op: *op,
                    left: Box::new(left),
                    right: Box::new(right),
                });
            }
        }
    }
    
    Ok(left)
}

fn parse_primary(tokens: &[Token], pos: &mut usize) -> Result<ExpressionNode, String> {
    if *pos >= tokens.len() {
        return Err("Unexpected end of expression".to_string());
    }

    match &tokens[*pos] {
        Token::Number(n) => {
            *pos += 1;
            Ok(ExpressionNode::Number(*n))
        }
        Token::Identifier(ident) => {
            *pos += 1;
            Ok(ExpressionNode::Identifier(ident.clone()))
        }
        Token::Function(name) => {
            *pos += 1;
            if *pos >= tokens.len() || !matches!(tokens[*pos], Token::LParen) {
                return Err("Expected '(' after function name".to_string());
            }
            *pos += 1;
            
            let mut args = Vec::new();
            if *pos < tokens.len() && !matches!(tokens[*pos], Token::RParen) {
                loop {
                    args.push(parse_expression(tokens, pos)?);
                    if *pos < tokens.len() && matches!(tokens[*pos], Token::Comma) {
                        *pos += 1;
                    } else {
                        break;
                    }
                }
            }
            
            if *pos >= tokens.len() || !matches!(tokens[*pos], Token::RParen) {
                return Err("Expected ')' in function call".to_string());
            }
            *pos += 1;
            
            Ok(ExpressionNode::FunctionCall {
                name: name.clone(),
                args,
            })
        }
        Token::LParen => {
            *pos += 1;
            let expr = parse_expression(tokens, pos)?;
            if *pos >= tokens.len() || !matches!(tokens[*pos], Token::RParen) {
                return Err("Expected ')'".to_string());
            }
            *pos += 1;
            Ok(expr)
        }
        Token::Operator('-') => {
            *pos += 1;
            let expr = parse_primary(tokens, pos)?;
            Ok(ExpressionNode::BinaryOp {
                op: '*',
                left: Box::new(ExpressionNode::Number(-1.0)),
                right: Box::new(expr),
            })
        }
        Token::Operator('+') => {
            *pos += 1;
            parse_primary(tokens, pos)
        }
        _ => Err(format!("Unexpected token at position {}", *pos)),
    }
}

fn evaluate_node(
    node: &ExpressionNode,
    row_values: &HashMap<&str, &DataType>,
) -> Result<f64, String> {
    match node {
        ExpressionNode::Number(n) => Ok(*n),
        ExpressionNode::Identifier(ident) => {
            let value = row_values.get(ident.as_str())
                .ok_or_else(|| format!("Column not found: {}", ident))?;
            value.to_numeric().ok_or_else(|| format!("Cannot convert {} to number", ident))
        }
        ExpressionNode::BinaryOp { op, left, right } => {
            let l = evaluate_node(left, row_values)?;
            let r = evaluate_node(right, row_values)?;
            
            match op {
                '+' => Ok(l + r),
                '-' => Ok(l - r),
                '*' => Ok(l * r),
                '/' => {
                    if r.abs() < f64::EPSILON {
                        Err("Division by zero".to_string())
                    } else {
                        Ok(l / r)
                    }
                }
                '%' => Ok(l % r),
                '^' => Ok(l.powf(r)),
                _ => Err(format!("Unknown operator: {}", op)),
            }
        }
        ExpressionNode::FunctionCall { name, args } => {
            let arg_values: Result<Vec<f64>, String> = args.iter()
                .map(|a| evaluate_node(a, row_values))
                .collect();
            let arg_values = arg_values?;
            
            match name.to_lowercase().as_str() {
                "abs" => {
                    if arg_values.len() != 1 {
                        return Err("abs requires 1 argument".to_string());
                    }
                    Ok(arg_values[0].abs())
                }
                "sqrt" => {
                    if arg_values.len() != 1 {
                        return Err("sqrt requires 1 argument".to_string());
                    }
                    Ok(arg_values[0].sqrt())
                }
                "pow" => {
                    if arg_values.len() != 2 {
                        return Err("pow requires 2 arguments".to_string());
                    }
                    Ok(arg_values[0].powf(arg_values[1]))
                }
                "min" => {
                    if arg_values.is_empty() {
                        return Err("min requires at least 1 argument".to_string());
                    }
                    Ok(arg_values.iter().fold(f64::INFINITY, |a, &b| a.min(b)))
                }
                "max" => {
                    if arg_values.is_empty() {
                        return Err("max requires at least 1 argument".to_string());
                    }
                    Ok(arg_values.iter().fold(f64::NEG_INFINITY, |a, &b| a.max(b)))
                }
                "round" => {
                    if arg_values.len() != 1 {
                        return Err("round requires 1 argument".to_string());
                    }
                    Ok(arg_values[0].round())
                }
                "floor" => {
                    if arg_values.len() != 1 {
                        return Err("floor requires 1 argument".to_string());
                    }
                    Ok(arg_values[0].floor())
                }
                "ceil" => {
                    if arg_values.len() != 1 {
                        return Err("ceil requires 1 argument".to_string());
                    }
                    Ok(arg_values[0].ceil())
                }
                "if" => {
                    if arg_values.len() != 3 {
                        return Err("if requires 3 arguments".to_string());
                    }
                    if arg_values[0] != 0.0 {
                        Ok(arg_values[1])
                    } else {
                        Ok(arg_values[2])
                    }
                }
                _ => Err(format!("Unknown function: {}", name)),
            }
        }
    }
}

pub fn add_computed_column(
    df: &mut DataFrame,
    name: &str,
    expression: &str,
) -> Result<(), String> {
    let tokens = tokenize(expression)?;
    let mut pos = 0;
    let ast = parse_expression(&tokens, &mut pos)?;
    
    if pos != tokens.len() {
        return Err(format!("Unexpected tokens after expression at position {}", pos));
    }

    let column_indices: HashMap<String, usize> = df.columns.iter()
        .enumerate()
        .map(|(i, c)| (c.name.clone(), i))
        .collect();

    let mut values = Vec::with_capacity(df.row_count);
    
    for row_idx in 0..df.row_count {
        let mut row_values = HashMap::new();
        for (col_name, &col_idx) in &column_indices {
            if let Some(col) = df.columns.get(col_idx) {
                if let Some(val) = col.get(row_idx) {
                    row_values.insert(col_name.as_str(), val);
                }
            }
        }
        
        match evaluate_node(&ast, &row_values) {
            Ok(v) => {
                if v.fract() == 0.0 && v.is_finite() {
                    values.push(DataType::Integer(v as i64));
                } else {
                    values.push(DataType::Float(v));
                }
            }
            Err(_) => values.push(DataType::Null),
        }
    }

    let column = Column::new(name.to_string(), values);
    df.add_column(column);
    
    Ok(())
}
