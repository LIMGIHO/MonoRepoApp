sqlite3 -cmd ".headers on" -cmd ".mode column" ./data/words.db "
SELECT COUNT(*) AS n_words FROM words_master;
SELECT MIN(zipf) AS min_zipf, MAX(zipf) AS max_zipf FROM words_master;
SELECT word, zipf FROM words_master ORDER BY zipf DESC LIMIT 20;
SELECT word, zipf FROM words_master ORDER BY zipf ASC  LIMIT 20;
"


