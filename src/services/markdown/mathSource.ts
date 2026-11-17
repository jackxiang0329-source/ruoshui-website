const displayEnvironment =
  /^(?:\s*)\\begin\{(align\*?|alignat\*?|flalign\*?|gather\*?|multline\*?|equation\*?)\}/

export const isDisplayEnvironment = (value: string) => displayEnvironment.test(value)

// Repair the common case of an extra string-escaping layer without changing TeX row breaks.
const escapedCommand =
  /(?<!\\)\\\\(?=(?:[dt]?frac|sqrt|begin|end|left|right|sum|prod|i{0,2}int|lim|text|operatorname|math[a-z]+|boldsymbol|alpha|beta|gamma|pi|theta|infty|cdot|times)\b)/g

export function normalizeMathSource(value: string): string {
  const restored = value.replace(escapedCommand, '\\')
  return restored === value ? value : restored.replace(/(?<!\\)\\{4}(?!\\)/g, '\\\\')
}
