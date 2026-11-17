import type { Node, Nodes, Root } from 'mdast'
import { findAndReplace } from 'mdast-util-find-and-replace'
import type { Math } from 'mdast-util-math'

interface EquationReference extends Node {
  type: 'equationReference'
  label: string
  value: string
}

declare module 'mdast' {
  interface HeadingData {
    referenceLabel?: string
  }
  interface RootContentMap {
    equationReference: EquationReference
  }

  interface PhrasingContentMap {
    equationReference: EquationReference
  }
}

declare module 'mdast-util-math' {
  interface MathData {
    texSource?: string
    equationLabel?: string
  }
  interface InlineMathData {
    texSource?: string
  }
}

const label = /(?<!\\)\\label\{([\w:.-]+)\}/g
const tag = /(?<!\\)\\tag\{([\w.-]+)\}/g
const reference = /(?<!\\)\\eqref\{([\w:.-]+)\}/g
const headingReference = /(?<!\\)\\ref\{([\w:.-]+)\}/g

function visit(node: Nodes, action: (node: Nodes) => void) {
  action(node)
  if ('children' in node) {
    node.children.forEach((child) => visit(child, action))
  }
}

/** Resolve explicitly numbered Markdown equations without interpreting arbitrary TeX labels. */
export function resolveEquationReferences(root: Root) {
  const numbers = new Map<string, string | undefined>()
  const labeled: { node: Math; key: string; marker: string }[] = []
  const headings = new Map<string, string>()
  const duplicateHeadings = new Set<string>()
  visit(root, (node) => {
    if (node.type === 'heading') {
      const children = node.children.filter((child) => child.type === 'text')
      const heading = children.map(({ value }) => value).join('')
      const labels = [...heading.matchAll(label)]
      if (labels.length !== 1) {
        return
      }
      const [marker, key] = labels[0]
      const title = heading.replace(marker, '').trim()
      if (!title) {
        return
      }
      if (headings.has(key)) {
        duplicateHeadings.add(key)
      }
      headings.set(key, title)
      node.data = { ...node.data, referenceLabel: key }
      for (const child of children) {
        child.value = child.value.replace(marker, '').trimEnd()
      }
      return
    }
    if (node.type !== 'math') {
      return
    }
    const labels = [...node.value.matchAll(label)]
    const tags = [...node.value.matchAll(tag)]
    if (labels.length !== 1 || tags.length !== 1) {
      return
    }
    const [whole, key] = labels[0]
    numbers.set(key, numbers.has(key) ? undefined : tags[0][1])
    labeled.push({ node, key, marker: whole })
  })
  if (!numbers.size && !headings.size) {
    return
  }
  for (const { node, key, marker } of labeled) {
    if (numbers.get(key) !== undefined) {
      node.data = { ...node.data, texSource: node.value, equationLabel: key }
    }
    node.value = node.value.replace(marker, '')
  }
  visit(root, (node) => {
    if (node.type === 'inlineMath' || node.type === 'math') {
      const original = node.value
      node.value = node.value.replace(reference, (whole, key: string) => {
        const number = numbers.get(key)
        return number === undefined ? whole : '(' + number + ')'
      })
      if (node.value !== original) {
        node.data = { texSource: original, ...node.data }
      }
    }
  })
  findAndReplace(root, [
    [
      headingReference,
      (_whole, key: string) => {
        const title = headings.get(key)
        return title && !duplicateHeadings.has(key)
          ? { type: 'equationReference', label: 'heading-' + key, value: title }
          : false
      },
    ],
    [
      reference,
      (_whole, key: string) => {
        const number = numbers.get(key)
        return number === undefined
          ? false
          : { type: 'equationReference', label: key, value: '(' + number + ')' }
      },
    ],
  ])
}
