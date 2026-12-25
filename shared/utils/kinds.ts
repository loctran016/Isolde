// The three top-level collections. id = folder in content/ and URL segment.
export const KINDS = ['ly-thuyet', 'lam-sang', 'sach'] as const
export type Kind = (typeof KINDS)[number]

export const isKind = (v: unknown): v is Kind => KINDS.includes(v as Kind)

// "/notes/lam-sang/..." -> "lam-sang"
export const kindOfPath = (path: string): Kind | undefined => {
  const segment = path.split('/')[2]
  return isKind(segment) ? segment : undefined
}
