export const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector(selector) as unknown as T

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  properties: Record<string, unknown> = {},
  ...children: (Node | string)[]
) {
  const node = Object.assign(document.createElement(tag), properties)
  node.append(...children)
  return node
}

export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
