# tools/ingest/scripts/export_wordfreq.py
import argparse, re
from wordfreq import top_n_list, zipf_frequency

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=100_000)
    ap.add_argument("--min-zipf", type=float, default=2.5)
    ap.add_argument("--out", default="./data/wordfreq_top100k.txt")
    args = ap.parse_args()

    pat = re.compile(r"^[a-z]+(-[a-z]+|'[a-z]+)?$")
    words = top_n_list('en', args.n)
    kept = 0
    with open(args.out, "w", encoding="utf-8") as f:
        for w in words:
            wl = w.lower()
            if 2 <= len(wl) <= 30 and pat.match(wl):
                z = zipf_frequency(wl, 'en')
                if z >= args.min_zipf:
                    f.write(f"{wl}\t{z:.3f}\n")
                    kept += 1
    print(f"Wrote {args.out} ({kept} rows, min_zipf={args.min_zipf}, N={args.n})")

if __name__ == "__main__":
    main()

#난이도/수량 조절
    # 단어가 너무 많다 → --min-zipf 높이기(2.7, 2.8…)
    # 너무 적다 → --min-zipf 낮추기(2.4, 2.3…) 혹은 --n 키우기


# 사용법 - 터미널에서 실행
# n - 단어제한 갯수
# min-zipf - 최소 zipf 값, 낮을수록 희귀단어
    # python3 tools/ingest/scripts/export_wordfreq.py --n 120000 --min-zipf 2.7 --out ./tools/ingest/data/wordfreq_top120k.txt
    # pnpm tsx tools/ingest/src/wordfreq_to_master.ts ./tools/ingest/data/wordfreq_top120k.txt ./tools/ingest/data/words.db

## 사용법 - 개선
    # cd tools/ingest
    # python3 -m venv .venv && source .venv/bin/activate
    # pip install -r requirements.txt

    # mkdir -p ./data
    # python3 scripts/export_wordfreq.py --n 120000 --min-zipf 2.7 --out ./data/wordfreq_top120k.txt


#     pnpm tsx ./src/wordfreq_to_master.ts \
#   ./data/wordfreq_top120k.txt \
#   ./data/words.db \
#   --min-zipf 2.7 





