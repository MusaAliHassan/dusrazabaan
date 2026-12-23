/** Forgiving Roman Urdu normalizer for learner typing checks. */
export function normalizeRomanUrdu(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip macrons & under-dots
    .replace(/ñ/g, 'n')
    .replace(/['’‘ʻʼ`.,?!;:"""()\-\u2013\u2014_]/g, ' ')
    .replace(/\b(nahi|naheen|nahee|nahin)\b/g, 'nahin')
    .replace(/\b(mein|main|me)\b/g, 'mein')
    .replace(/\b(hain|he|hen)\b/g, 'hain')
    .replace(/\b(hoon|hun|hu)\b/g, 'hoon')
    .replace(/\b(aap|ap)\b/g, 'aap')
    .replace(/\b(hum|ham)\b/g, 'hum')
    .replace(/\b(wo|woh|vo|voh)\b/g, 'wo')
    .replace(/\b(ye|yeh)\b/g, 'ye')
    .replace(/\b(aur|or)\b/g, 'aur')
    .replace(/\b(bhi|bhee)\b/g, 'bhi')
    .replace(/\b(ki|kee)\b/g, 'ki')
    .replace(/\b(kijiye|keejiye|kijye)\b/g, 'kijiye')
    .replace(/\b(rakhiye|rakhye)\b/g, 'rakhiye')
    .replace(/\b(lijiye|leejiye)\b/g, 'lijiye')
    .replace(/\b(dijiye|deejiye)\b/g, 'dijiye')
    .replace(/\b(pijiye|peejiye)\b/g, 'pijiye')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/ph/g, 'f')
    .replace(/zh/g, 'z')
    .replace(/qh/g, 'q')
    .replace(/kh/g, 'kh')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isTypingCloseEnough(input: string, candidates: string[]): boolean {
  const userNorm = normalizeRomanUrdu(input);
  if (!userNorm) return false;
  for (const cand of candidates) {
    const targetNorm = normalizeRomanUrdu(cand);
    if (!targetNorm) continue;
    if (userNorm === targetNorm) return true;
    const dist = levenshtein(userNorm, targetNorm);
    const maxAllowed = targetNorm.length <= 6 ? 1 : Math.min(3, Math.floor(targetNorm.length * 0.14));
    if (dist <= maxAllowed) return true;
  }
  return false;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[n];
}
