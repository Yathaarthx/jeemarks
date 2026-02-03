const responseInput = document.getElementById('responseFile');
const answerInput = document.getElementById('answerFile');
const calcBtn = document.getElementById('calcBtn');
const resetBtn = document.getElementById('resetBtn');
const results = document.getElementById('results');

const totalScoreEl = document.getElementById('totalScore');
const scoreBreakdownEl = document.getElementById('scoreBreakdown');
const matchedCountEl = document.getElementById('matchedCount');
const missingInKeyEl = document.getElementById('missingInKey');
const missingInResponseEl = document.getElementById('missingInResponse');
const detailTableBody = document.querySelector('#detailTable tbody');
const subjectTableBody = document.querySelector('#subjectTable tbody');
const subjectChart = document.getElementById('subjectChart');
let chartContext = null;

const pdfjsLib = window['pdfjs-dist/build/pdf'];
if (pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.2.67/pdf.worker.min.js';
}

function setButtonState() {
  calcBtn.disabled = !(responseInput.files.length && answerInput.files.length);
}

responseInput.addEventListener('change', setButtonState);
answerInput.addEventListener('change', setButtonState);

resetBtn.addEventListener('click', () => {
  responseInput.value = '';
  answerInput.value = '';
  results.classList.add('hidden');
  detailTableBody.innerHTML = '';
  subjectTableBody.innerHTML = '';
  setButtonState();
});

async function extractText(file) {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  let fullText = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items.map((item) => item.str).join(' ');
    fullText += `\n${pageText}`;
  }
  return fullText;
}

function parseAnswerKey(text) {
  const pairs = new Map();
  const subjects = new Map();

  const structured = /Question ID\s*[:\-]?\s*(\d+)[\s\S]{0,60}?Correct (?:Option ID|Answer)\s*[:\-]?\s*([0-9.]+)/gi;
  let match;
  while ((match = structured.exec(text)) !== null) {
    const qid = match[1];
    const ans = match[2];
    if (!pairs.has(qid)) {
      pairs.set(qid, ans);
    }
  }

  if (pairs.size > 0) {
    return { answers: pairs, subjects };
  }

  const tokens = text.match(/[A-Za-z]+|\d{6,11}/g) || [];
  let currentSubject = null;
  for (let i = 0; i < tokens.length - 1; i++) {
    const token = tokens[i];
    const lower = token.toLowerCase();
    if (lower === 'mathematics' || lower === 'maths') currentSubject = 'Mathematics';
    if (lower === 'physics') currentSubject = 'Physics';
    if (lower === 'chemistry') currentSubject = 'Chemistry';

    if (/^\d{6,11}$/.test(token) && /^\d{6,11}$/.test(tokens[i + 1])) {
      const q = token;
      const a = tokens[i + 1];
      if (!pairs.has(q)) {
        pairs.set(q, a);
      }
      if (currentSubject && !subjects.has(q)) {
        subjects.set(q, currentSubject);
      }
      i += 1;
    }
  }

  return { answers: pairs, subjects };
}

function parseResponseSheet(text) {
  const result = new Map();

  const mcqRegex = /Question ID\s*[:\-]?\s*(\d+)[\s\S]*?Option 1 ID\s*[:\-]?\s*(\d+)[\s\S]*?Option 2 ID\s*[:\-]?\s*(\d+)[\s\S]*?Option 3 ID\s*[:\-]?\s*(\d+)[\s\S]*?Option 4 ID\s*[:\-]?\s*(\d+)[\s\S]*?(?:Status\s*[:\-]?\s*([A-Za-z ]+))?[\s\S]*?(?:Chosen Option\s*[:\-]?\s*(\d+))?/gi;
  let match;
  while ((match = mcqRegex.exec(text)) !== null) {
    const questionId = match[1];
    const options = [match[2], match[3], match[4], match[5]];
    const status = match[6] ? match[6].toLowerCase() : '';
    const chosen = match[7] ? Number(match[7]) : null;
    const notAnswered = status.includes('not answered') || status.includes('not attempted');
    if (notAnswered || !chosen || chosen < 1 || chosen > 4) {
      result.set(questionId, null);
    } else {
      result.set(questionId, options[chosen - 1]);
    }
  }

  const numericalRegex = /Question ID\s*[:\-]?\s*(\d+)[\s\S]*?Question Type\s*[:\-]?\s*([A-Za-z ]+)[\s\S]*?(?:Status\s*[:\-]?\s*([A-Za-z ]+))?[\s\S]*?(?:Given Answer\s*[:\-]?\s*([0-9.]+))?/gi;
  while ((match = numericalRegex.exec(text)) !== null) {
    const questionId = match[1];
    const qType = match[2].toLowerCase();
    if (!qType.includes('numerical') && !qType.includes('integer') && !qType.includes('sa')) {
      continue;
    }
    const status = match[3] ? match[3].toLowerCase() : '';
    const given = match[4] ? match[4] : null;
    const notAnswered = status.includes('not answered') || status.includes('not attempted');
    result.set(questionId, notAnswered ? null : given);
  }

  return result;
}

function computeScore(responseMap, answerMap, subjectMap) {
  let correct = 0;
  let wrong = 0;
  let unattempted = 0;
  const details = [];
  const subjectStats = new Map();

  for (const [qid, ansId] of answerMap.entries()) {
    const subject = subjectMap.get(qid) || 'Unknown';
    if (!subjectStats.has(subject)) {
      subjectStats.set(subject, { correct: 0, wrong: 0, unattempted: 0, score: 0 });
    }
    const subjectRow = subjectStats.get(subject);

    if (!responseMap.has(qid)) {
      details.push({ qid, your: '—', correct: ansId, result: 'Missing in response' });
      continue;
    }
    const your = responseMap.get(qid);
    if (!your) {
      unattempted += 1;
      subjectRow.unattempted += 1;
      details.push({ qid, your: '—', correct: ansId, result: 'Unattempted' });
      continue;
    }
    if (answersMatch(your, ansId)) {
      correct += 1;
      subjectRow.correct += 1;
      subjectRow.score += 4;
      details.push({ qid, your, correct: ansId, result: 'Correct' });
    } else {
      wrong += 1;
      subjectRow.wrong += 1;
      subjectRow.score -= 1;
      details.push({ qid, your, correct: ansId, result: 'Wrong' });
    }
  }

  const missingInKey = [];
  for (const [qid, your] of responseMap.entries()) {
    if (!answerMap.has(qid)) {
      missingInKey.push({ qid, your, correct: '—', result: 'Missing in key' });
    }
  }

  const score = correct * 4 - wrong * 1;
  return {
    score,
    correct,
    wrong,
    unattempted,
    details: details.concat(missingInKey),
    missingInKeyCount: missingInKey.length,
    missingInResponseCount: details.filter((row) => row.result === 'Missing in response').length,
    subjectStats,
  };
}

function answersMatch(your, correct) {
  if (your === correct) return true;
  if (isNumeric(your) && isNumeric(correct)) {
    return Math.abs(Number(your) - Number(correct)) < 1e-6;
  }
  return false;
}

function isNumeric(value) {
  if (value === null || value === undefined) return false;
  return !Number.isNaN(Number(value));
}

function renderSubjectChart(subjects, scores) {
  if (!subjectChart) return;
  if (!chartContext) {
    chartContext = subjectChart.getContext('2d');
  }

  const ctx = chartContext;
  const width = subjectChart.width;
  const height = subjectChart.height;

  ctx.clearRect(0, 0, width, height);

  if (!subjects.length) {
    return;
  }

  const padding = 28;
  const maxScore = Math.max(...scores, 1);
  const barWidth = (width - padding * 2) / subjects.length;

  // Subtle gridlines (Apple Screen Time vibe)
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  const gridLines = 4;
  for (let i = 1; i <= gridLines; i++) {
    const y = padding + ((height - padding * 2) / gridLines) * i;
    ctx.beginPath();
    ctx.moveTo(padding, y);
    ctx.lineTo(width - padding, y);
    ctx.stroke();
  }

  for (let i = 0; i < subjects.length; i++) {
    const barHeight = (scores[i] / maxScore) * (height - padding * 2);
    const x = padding + i * barWidth;
    const y = height - padding - barHeight;
    const radius = 12;
    const barW = barWidth - 16;

    const gradient = ctx.createLinearGradient(0, y, 0, y + barHeight);
    const palette = [
      ['#58B7FF', '#2D7DFF'], // blue
      ['#7EE787', '#34C759'], // green
      ['#FFB86C', '#FF7A00'], // orange
    ];
    const [c1, c2] = palette[i % palette.length];
    gradient.addColorStop(0, c1);
    gradient.addColorStop(1, c2);
    ctx.fillStyle = gradient;

    // Rounded bar
    ctx.beginPath();
    ctx.moveTo(x + 8, y + radius);
    ctx.quadraticCurveTo(x + 8, y, x + 8 + radius, y);
    ctx.lineTo(x + 8 + barW - radius, y);
    ctx.quadraticCurveTo(x + 8 + barW, y, x + 8 + barW, y + radius);
    ctx.lineTo(x + 8 + barW, y + barHeight);
    ctx.lineTo(x + 8, y + barHeight);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '12px "SF Pro Text", -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(subjects[i], x + barWidth / 2, height - 6);
  }
}

function renderResults(result) {
  totalScoreEl.textContent = result.score;
  scoreBreakdownEl.textContent = `${result.correct} correct • ${result.wrong} wrong • ${result.unattempted} unattempted`;
  matchedCountEl.textContent = result.correct + result.wrong + result.unattempted;
  missingInKeyEl.textContent = result.missingInKeyCount;
  missingInResponseEl.textContent = result.missingInResponseCount;

  detailTableBody.innerHTML = '';
  for (const row of result.details) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${row.qid}</td>
      <td>${row.your}</td>
      <td>${row.correct}</td>
      <td>${row.result}</td>
    `;
    detailTableBody.appendChild(tr);
  }

  subjectTableBody.innerHTML = '';
  const subjects = [];
  const scores = [];
  for (const [subject, stats] of result.subjectStats.entries()) {
    const attempted = stats.correct + stats.wrong;
    const accuracy = attempted ? `${Math.round((stats.correct / attempted) * 100)}%` : '—';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${subject}</td>
      <td>${stats.score}</td>
      <td>${stats.correct}</td>
      <td>${stats.wrong}</td>
      <td>${stats.unattempted}</td>
      <td>${accuracy}</td>
    `;
    subjectTableBody.appendChild(tr);
    subjects.push(subject);
    scores.push(stats.score);
  }

  renderSubjectChart(subjects, scores);

  results.classList.remove('hidden');
}

calcBtn.addEventListener('click', async () => {
  calcBtn.disabled = true;
  calcBtn.textContent = 'Calculating...';
  results.classList.add('hidden');

  try {
    if (!pdfjsLib) {
      alert('PDF parser failed to load. Please check your internet or open the file with an internet connection once so the PDF library can load.');
      return;
    }
    const responseText = await extractText(responseInput.files[0]);
    const answerText = await extractText(answerInput.files[0]);

    const responseMap = parseResponseSheet(responseText);
    const answerParsed = parseAnswerKey(answerText);
    const answerMap = answerParsed.answers;
    const subjectMap = answerParsed.subjects;

    const result = computeScore(responseMap, answerMap, subjectMap);
    renderResults(result);
  } catch (err) {
    alert('Failed to parse PDFs. Please make sure they are selectable-text PDFs.');
    console.error(err);
  } finally {
    calcBtn.disabled = false;
    calcBtn.textContent = 'Calculate Marks';
  }
});
