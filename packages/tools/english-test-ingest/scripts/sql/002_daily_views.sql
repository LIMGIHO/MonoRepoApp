WITH params AS (
  SELECT 3.2 AS z_lo, 3.6 AS z_hi, 15 AS daily_count, 6 AS must_from_core
),
core AS (
  SELECT word, zipf FROM vw_daily_core, params
  WHERE zipf BETWEEN z_lo AND z_hi
  ORDER BY is_ngsl DESC, zipf DESC
  LIMIT (SELECT must_from_core FROM params)
),
pool AS (
  SELECT word, zipf FROM vw_daily_noncore, params
  WHERE zipf BETWEEN z_lo AND z_hi
  ORDER BY zipf DESC
  LIMIT (SELECT daily_count - must_from_core FROM params)
)
SELECT * FROM core
UNION ALL
SELECT * FROM pool
LIMIT (SELECT daily_count FROM params);
