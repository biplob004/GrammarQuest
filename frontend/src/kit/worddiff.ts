/** Word-level difference between a typed answer and the accepted answers, for "one word off"
 *  feedback. (The backend has the same idea in backend/worddiff.py for puzzle sentences.) */

export type NearMiss = { expected: string; words: { have: string; want: string }[]; off: number }

const normWord = (w: string) => w.toLowerCase().replace(/’/g, "'").replace(/[^\p{L}\p{N}']/gu, '')

/** Edit script between two word lists (longest common subsequence). */
function diff(a: string[], b: string[]) {
  const A = a.map(normWord), B = b.map(normWord)
  const n = A.length, m = B.length
  const L = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const out: { have: string[]; want: string[] }[] = []
  let cur: { have: string[]; want: string[] } | null = null
  let i = 0, j = 0
  const push = () => { if (cur) { out.push(cur); cur = null } }
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { push(); i++; j++ }
    else {
      cur ??= { have: [], want: [] }
      if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) cur.want.push(b[j++])
      else cur.have.push(a[i++])
    }
  }
  push()
  return out
}

/** The closest accepted answer when the learner is 1–`max` words away from it, else null. */
export function nearMiss(answer: string, accept: string[], max = 2): NearMiss | null {
  const have = answer.trim().split(/\s+/).filter(Boolean)
  let best: NearMiss | null = null
  for (const acc of accept) {
    const words = diff(have, acc.trim().split(/\s+/))
    const off = words.reduce((s, w) => s + Math.max(w.have.length, w.want.length), 0)
    if (!best || off < best.off) best = { expected: acc, off, words: words.map(w => ({ have: w.have.join(' '), want: w.want.join(' ') })) }
  }
  return best && best.off > 0 && best.off <= max ? best : null
}
