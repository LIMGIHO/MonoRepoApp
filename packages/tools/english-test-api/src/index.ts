export interface Env {
  DB: D1Database;
  // CACHE?: KVNamespace; // 쓸 거면 주석 해제하고 wrangler.toml에 바인딩 추가
}

const json = (body: unknown, maxAge = 86400) =>
  new Response(JSON.stringify(body), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": `public, max-age=${maxAge}`,
      "access-control-allow-origin": "*",
    },
  });

export default {
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url);

    if (url.pathname === "/health") {
      return json({ ok: true });
    }

    if (url.pathname === "/api/word") {
      const date = url.searchParams.get("date");
      if (!date) return new Response("date required", { status: 400 });

      const { results } = await env.DB
        .prepare(
          `SELECT date, word, pos, gloss_short AS glossShort, url
             FROM daily_words WHERE date = ?`
        )
        .bind(date)
        .all();

      return json({ meta: { tz: "Asia/Seoul" }, data: results });
    }

    if (url.pathname === "/api/words") {
      const start = url.searchParams.get("start");
      const end = url.searchParams.get("end");
      if (!start || !end)
        return new Response("start/end required", { status: 400 });

      const { results } = await env.DB
        .prepare(
          `SELECT date, word, pos, gloss_short AS glossShort, url
             FROM daily_words
            WHERE date BETWEEN ? AND ?
            ORDER BY date`
        )
        .bind(start, end)
        .all();

      return json({ meta: { tz: "Asia/Seoul" }, data: results });
    }

    return new Response("Not Found", { status: 404 });
  },
};
