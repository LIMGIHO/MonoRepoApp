const fs = require('fs');
const path = require('path');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const WINDOW_SIZE = 12;

const parseCsvLine = (line) => {
  if (line.includes('\t')) {
    return line.split('\t');
  }

  const cells = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
};

const extractExercise = (columns, startIndex) => {
  const fields = columns.slice(startIndex, startIndex + WINDOW_SIZE);
  let cutIndex = fields.length;
  for (let i = 2; i < fields.length - 2; i += 1) {
    const current = (fields[i] ?? '').trim();
    const next = (fields[i + 1] ?? '').trim();
    const nextNext = (fields[i + 2] ?? '').trim();
    if (!current && !next && nextNext) {
      cutIndex = i;
      break;
    }
  }
  const sanitizedFields = fields.slice(0, cutIndex);
  if (fields.length === 0) {
    return null;
  }
  const name = (sanitizedFields[0] ?? '').trim();
  if (!name) {
    return null;
  }
  const weightCell = (sanitizedFields[1] ?? '').trim();
  const valueCells = sanitizedFields.slice(2).map((cell) => (cell ?? '').trim());
  return {
    name,
    weightCell,
    valueCells,
  };
};

const parseSessions = (raw) => {
  const sessions = [];
  let currentLeft = null;
  let currentRight = null;

  const flush = () => {
    if (currentLeft && currentLeft.exercises.length) {
      sessions.push(currentLeft);
    }
    if (currentRight && currentRight.exercises.length) {
      sessions.push(currentRight);
    }
    currentLeft = null;
    currentRight = null;
  };

  raw
    .split(/\r?\n/)
    .map((line) => line.replace(/\r/g, ''))
    .forEach((line) => {
      if (!line.trim()) {
        return;
      }
      const columns = parseCsvLine(line);
      const leftCandidate = columns[1]?.trim();
      const rightCandidate = columns[10]?.trim();
      const leftDate = leftCandidate && DATE_REGEX.test(leftCandidate) ? leftCandidate : null;
      const rightDate = rightCandidate && DATE_REGEX.test(rightCandidate) ? rightCandidate : null;
      if (leftDate || rightDate) {
        flush();
        currentLeft = leftDate ? { date: leftDate, side: 'left', exercises: [] } : null;
        currentRight = rightDate ? { date: rightDate, side: 'right', exercises: [] } : null;
        return;
      }

      const leftExercise = extractExercise(columns, 1);
      if (leftExercise && currentLeft) {
        currentLeft.exercises.push(leftExercise);
      }
      const rightExercise = extractExercise(columns, 10);
      if (rightExercise && currentRight) {
        currentRight.exercises.push(rightExercise);
      }
    });

  flush();
  return sessions;
};

const main = () => {
  const csvPath = path.resolve(__dirname, '../backups/giho-3split-history.csv');
  if (!fs.existsSync(csvPath)) {
    throw new Error(`CSV file not found at ${csvPath}`);
  }
  const csvText = fs.readFileSync(csvPath, 'utf8');
  const sessions = parseSessions(csvText);
  const targetPath = path.resolve(__dirname, '../backups/giho-3split-history.json');
  fs.writeFileSync(targetPath, JSON.stringify(sessions, null, 2), 'utf8');
  console.log(`Converted ${sessions.length} sessions to ${targetPath}`);
};

main();
