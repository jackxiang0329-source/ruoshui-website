const symbols: Record<string, string> = {
  '−': '-',
  '±': '\\pm',
  '∓': '\\mp',
  '×': '\\times',
  '÷': '\\div',
  '·': '\\cdot',
  '≤': '\\leq',
  '≥': '\\geq',
  '≠': '\\neq',
  '≈': '\\approx',
  '≡': '\\equiv',
  '≪': '\\ll',
  '≫': '\\gg',
  '∈': '\\in',
  '∉': '\\notin',
  '∋': '\\ni',
  '⊂': '\\subset',
  '⊃': '\\supset',
  '⊆': '\\subseteq',
  '⊇': '\\supseteq',
  '∪': '\\cup',
  '∩': '\\cap',
  '∅': '\\varnothing',
  '∖': '\\setminus',
  '∀': '\\forall',
  '∃': '\\exists',
  '∄': '\\nexists',
  '¬': '\\neg',
  '∧': '\\wedge',
  '∨': '\\vee',
  '⊥': '\\perp',
  '∥': '\\parallel',
  '←': '\\leftarrow',
  '→': '\\to',
  '↔': '\\leftrightarrow',
  '↦': '\\mapsto',
  '⇒': '\\Rightarrow',
  '⇐': '\\Leftarrow',
  '⇔': '\\Leftrightarrow',
  '↑': '\\uparrow',
  '↓': '\\downarrow',
  '↗': '\\nearrow',
  '↘': '\\searrow',
  '∞': '\\infty',
  '∂': '\\partial',
  '∇': '\\nabla',
  '√': '\\surd',
  '∝': '\\propto',
  '∴': '\\therefore',
  '∵': '\\because',
  '⟨': '\\langle',
  '⟩': '\\rangle',
  '∘': '\\circ',
  '⟂': '\\perp',
  '∑': '\\sum',
  '∏': '\\prod',
  '∫': '\\int',
  '∬': '\\iint',
  '∮': '\\oint',
  ℕ: '\\mathbb{N}',
  ℤ: '\\mathbb{Z}',
  ℚ: '\\mathbb{Q}',
  ℝ: '\\mathbb{R}',
  ℂ: '\\mathbb{C}',
  ℙ: '\\mathbb{P}',
  ℓ: '\\ell',
  '′': '\\prime',
  '″': '\\prime\\prime',
  '…': '\\ldots',
  '⋯': '\\cdots',
  '○': '\\circ',
  '°': '{}^\\circ',
  '□': '\\square',
  '■': '\\blacksquare',
  '✓': '\\checkmark',
  '✔': '\\checkmark',
  '✅': '\\checkmark',
  '❌': '\\times',
  '★': '\\bigstar',
  '☆': '\\star',
  '⚠': '\\triangle',
  '•': '\\bullet',
}

for (const [characters, names] of [
  [
    'αβγδεζηθικλμνξπρστυφχψω',
    'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega',
  ],
  ['ΓΔΘΛΞΠΣΥΦΨΩ', 'Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega'],
  ['ϵϑϖϱςϕ', 'varepsilon vartheta varpi varrho varsigma varphi'],
]) {
  for (const [index, name] of names.split(' ').entries()) {
    symbols[characters[index]] = '\\' + name
  }
}

const subscript = '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ'
const subscriptAscii = '0123456789+-=()aehijklmnoprstuvx'
const superscript = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁱⁿ'
const superscriptAscii = '0123456789+-=()in'
const unicodeMath = new RegExp(
  `[${subscript}]+|[${superscript}]+|[${Object.keys(symbols).join('')}]\uFE0F?`,
  'gu'
)

function symbolsToLatex(source: string, inMath: boolean): string {
  return source.replace(unicodeMath, (value) => {
    if (subscript.includes(value[0]) || superscript.includes(value[0])) {
      const isSubscript = subscript.includes(value[0])
      const characters = isSubscript ? subscript : superscript
      const ascii = isSubscript ? subscriptAscii : superscriptAscii
      const script = Array.from(value, (char) => ascii[characters.indexOf(char)]).join('')
      const suffix = (isSubscript ? '_' : '^') + '{' + script + '}'
      return inMath ? suffix : '\\ensuremath{{}' + suffix + '}'
    }
    if (inMath && (value === '′' || value === '″')) {
      return value === '′' ? "'" : "''"
    }
    return '\\ensuremath{' + symbols[value.replace(/\uFE0F$/, '')] + '}'
  })
}

// Text commands inside a formula have their own mode, including nested braces.
export function latexUnicode(source: string, inMath = false): string {
  if (!inMath) {
    return symbolsToLatex(source, false)
  }
  const chunks: string[] = []
  let offset = 0
  let textDepth = 0
  for (const token of source.matchAll(
    /\\(?:text(?:rm|sf|tt|normal|up|it|sl|sc|bf|md)?|mbox)\s*\{|\\[{}]|[{}]/g
  )) {
    const end = token.index + token[0].length
    if (!textDepth && token[0].length > 2) {
      chunks.push(symbolsToLatex(source.slice(offset, end), true))
      textDepth = 1
      offset = end
    } else if (textDepth && (token[0] === '{' || token[0].length > 2)) {
      textDepth++
    } else if (textDepth && token[0] === '}') {
      textDepth--
      if (!textDepth) {
        chunks.push(symbolsToLatex(source.slice(offset, end), false))
        offset = end
      }
    }
  }
  chunks.push(symbolsToLatex(source.slice(offset), textDepth === 0))
  return chunks.join('')
}
