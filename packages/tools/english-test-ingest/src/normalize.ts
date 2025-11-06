export function normWord(w: string) {
    const s = w.normalize("NFKC").toLowerCase();
    if (!/^[a-z][a-z'\-]*$/.test(s)) return null; // 숫자/기호/한글자 예외 처리
    return s.replace(/’/g,"'").replace(/--+/g,"-");
  }
  