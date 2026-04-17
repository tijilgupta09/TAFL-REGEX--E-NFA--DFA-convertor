/**
 * regexParser.ts
 * 
 * Converts a regular expression string (infix) into postfix notation
 * using the Shunting-yard algorithm. This is the first step in the
 * Thompson's Construction pipeline.
 * 
 * Supported operators:
 *   +  → Union (alternation)
 *   .  → Concatenation (explicit, inserted during preprocessing)
 *   *  → Kleene Star
 *   () → Grouping
 * 
 * Literals: any alphanumeric character (a-z, A-Z, 0-9)
 */

export interface ParseResult {
  postfix: string;
  error: string | null;
}

/** Operator precedence map (higher = binds tighter) */
const PRECEDENCE: Record<string, number> = {
  '(': 1,
  '+': 2,  // Union
  '.': 3,  // Concatenation
  '*': 4,  // Kleene Star
};

/**
 * Checks if a character is a literal (not an operator or parenthesis).
 */
function isLiteral(c: string): boolean {
  return /[a-zA-Z0-9]/.test(c);
}

/**
 * Inserts explicit concatenation operators ('.') where implied.
 * 
 * Concatenation is implied between:
 *   - Two adjacent literals:       ab    → a.b
 *   - Literal followed by '(':    a(b)  → a.(b)
 *   - ')' followed by literal:    (a)b  → (a).b
 *   - '*' followed by literal:    a*b   → a*.b
 *   - '*' followed by '(':        a*(b) → a*.(b)
 *   - ')' followed by '(':        (a)(b)→ (a).(b)
 * 
 * @param regex - The raw regex string
 * @returns The regex with explicit '.' operators inserted
 */
function insertExplicitConcat(regex: string): string {
  let result = '';

  for (let i = 0; i < regex.length; i++) {
    const c1 = regex[i];
    result += c1;

    if (i + 1 >= regex.length) continue;

    const c2 = regex[i + 1];

    // Determine if we need to insert '.' between c1 and c2
    const c1CanPrecede = isLiteral(c1) || c1 === ')' || c1 === '*';
    const c2CanFollow  = isLiteral(c2) || c2 === '(';

    if (c1CanPrecede && c2CanFollow) {
      result += '.';
    }
  }

  return result;
}

/**
 * Converts an infix regular expression to postfix (Reverse Polish) notation
 * using the Shunting-yard algorithm.
 * 
 * The algorithm processes tokens left-to-right:
 *   - Literals go directly to the output queue
 *   - '(' is pushed to the operator stack
 *   - ')' pops operators to output until '(' is found
 *   - Operators pop higher-or-equal precedence operators before being pushed
 *     (except '*' which is right-associative and doesn't pop itself)
 * 
 * @param regex - The infix regular expression
 * @returns ParseResult with postfix string or error message
 */
export function infixToPostfix(regex: string): ParseResult {
  if (!regex || regex.trim() === '') {
    return { postfix: '', error: null };
  }

  // Strip whitespace
  const cleaned = regex.replace(/\s+/g, '');

  // Normalize: treat '|' as union (same as '+')
  const normalized = cleaned.replace(/\|/g, '+');

  // Validate characters
  for (const ch of normalized) {
    if (!isLiteral(ch) && !['(', ')', '+', '*'].includes(ch)) {
      return { postfix: '', error: `Invalid character: '${ch}'` };
    }
  }

  try {
    const withConcat = insertExplicitConcat(normalized);
    let output = '';
    const opStack: string[] = [];

    for (const token of withConcat) {
      if (token === '(') {
        opStack.push(token);
      } else if (token === ')') {
        // Pop until matching '('
        while (opStack.length > 0 && opStack[opStack.length - 1] !== '(') {
          output += opStack.pop()!;
        }
        if (opStack.length === 0) {
          return { postfix: '', error: 'Mismatched parentheses: extra ")"' };
        }
        opStack.pop(); // Remove the '('
      } else if (token in PRECEDENCE) {
        // Operator: pop higher-or-equal precedence (left-associative behavior)
        // '*' is special: it's unary so we only pop strictly higher precedence
        while (
          opStack.length > 0 &&
          opStack[opStack.length - 1] !== '(' &&
          PRECEDENCE[opStack[opStack.length - 1]] >= PRECEDENCE[token] &&
          token !== '*'
        ) {
          output += opStack.pop()!;
        }
        opStack.push(token);
      } else {
        // Literal → goes directly to output
        output += token;
      }
    }

    // Flush remaining operators
    while (opStack.length > 0) {
      const top = opStack.pop()!;
      if (top === '(' || top === ')') {
        return { postfix: '', error: 'Mismatched parentheses: extra "("' };
      }
      output += top;
    }

    return { postfix: output, error: null };
  } catch {
    return { postfix: '', error: 'Invalid regex syntax' };
  }
}
