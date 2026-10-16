import { getEvaluation } from './projectEvaluation';
import { writeTabLoading } from './tabLoading';

// jsPDF's built-in fonts cover Latin text only, so swap/strip anything they can't draw.
const clean = (value) => String(value ?? '')
  .replace(/₹/g, 'Rs. ')
  .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
  .replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/[\u00A0\u2009\u202F]/g, ' ')
  .replace(/[^\x09\x0A\x20-\x7E\u00A1-\u00FF•·]/g, '')
  .replace(/ {2,}/g, ' ').trim();

const COLORS = { ink: [24, 24, 27], muted: [100, 100, 110], accent: [15, 118, 110], line: [220, 220, 224], band: [243, 244, 246] };
const STATUS_COLORS = { ready: [21, 128, 61], manageable: [180, 110, 0], 'needs work': [185, 28, 28] };

// Builds the evaluation report as a real PDF (selectable text, proper page breaks) and returns a Blob.
export async function buildProjectReportPdf(idea) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 48;
  const CW = W - M * 2;
  let y = M;

  const ensure = (needed) => { if (y + needed > H - M) { doc.addPage(); y = M; } };
  const setText = (size, style = 'normal', color = COLORS.ink) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color); };
  const write = (text, { size = 10, style = 'normal', color = COLORS.ink, indent = 0, gap = 4, lineHeight = 1.4 } = {}) => {
    const value = clean(text);
    if (!value) return;
    setText(size, style, color);
    const lines = doc.splitTextToSize(value, CW - indent);
    const step = size * lineHeight;
    lines.forEach((line) => { ensure(step); doc.text(line, M + indent, y + size); y += step; });
    y += gap;
  };
  const h2 = (text) => {
    ensure(40); y += 8;
    write(text, { size: 14, style: 'bold', color: COLORS.accent, gap: 2 });
    doc.setDrawColor(...COLORS.line); doc.line(M, y, W - M, y); y += 8;
  };
  const h3 = (text) => write(text, { size: 10.5, style: 'bold', gap: 2 });
  const bullets = (title, items = []) => {
    const list = (items || []).map(clean).filter(Boolean);
    if (!list.length) return;
    if (title) h3(title);
    list.forEach((item) => {
      setText(10);
      const lines = doc.splitTextToSize(item, CW - 16);
      ensure(14 * Math.min(lines.length, 2));
      doc.setFillColor(...COLORS.accent); doc.circle(M + 4, y + 7, 1.6, 'F');
      lines.forEach((line) => { ensure(14); doc.text(line, M + 14, y + 10); y += 14; });
      y += 2;
    });
    y += 4;
  };
  const statusRow = (item) => {
    const status = clean(item?.status || 'Needs work');
    const color = STATUS_COLORS[status.toLowerCase()] || COLORS.muted;
    setText(9.5);
    const lines = doc.splitTextToSize(clean(item?.explanation), CW - 110);
    const height = 40 + lines.length * 13;
    ensure(height + 6);
    doc.setFillColor(...COLORS.band); doc.roundedRect(M, y, CW, height - 4, 4, 4, 'F');
    setText(10.5, 'bold'); doc.text(clean(item?.label), M + 10, y + 16);
    setText(9.5, 'normal', COLORS.muted); lines.forEach((line, i) => doc.text(line, M + 10, y + 30 + i * 13));
    setText(10, 'bold', color); doc.text(status, W - M - 10, y + 16, { align: 'right' });
    y += height + 2;
  };

  const { feasibility, recommendation, developmentPlan } = getEvaluation(idea);

  // Header
  setText(8.5, 'bold', COLORS.accent); doc.text('PROJECT EVALUATION REPORT', M, y + 8); y += 22;
  const scoreText = idea.personalizedMatch?.overallScore ? `${idea.personalizedMatch.overallScore}%` : '-';
  setText(22, 'bold'); const titleLines = doc.splitTextToSize(clean(idea.title), CW - 110);
  const titleTop = y;
  titleLines.forEach((line) => { doc.text(line, M, y + 22); y += 28; });
  setText(26, 'bold', COLORS.accent); doc.text(scoreText, W - M, titleTop + 24, { align: 'right' });
  setText(8, 'normal', COLORS.muted); doc.text('personalized match', W - M, titleTop + 36, { align: 'right' });
  y += 2;
  write(idea.description, { color: COLORS.muted, gap: 8 });

  // Overview
  const overview = [['Domain', idea.domain], ['Difficulty', idea.difficulty], ['Estimated duration', idea.estimatedDuration], ['Estimated budget', idea.estimatedBudget], ['Team size', idea.recommendedTeamSize]];
  const cell = CW / overview.length;
  ensure(44);
  doc.setFillColor(...COLORS.band); doc.roundedRect(M, y, CW, 40, 4, 4, 'F');
  overview.forEach(([label, value], i) => {
    setText(7.5, 'bold', COLORS.muted); doc.text(label.toUpperCase(), M + 10 + i * cell, y + 15);
    setText(9.5, 'bold'); doc.text(doc.splitTextToSize(clean(value) || '-', cell - 14)[0], M + 10 + i * cell, y + 30);
  });
  y += 52;

  h2('Why this project?'); bullets('Personal fit', idea.whyThisMatchesYou);
  h2('Problem & solution'); h3('Problem'); write(idea.problem, { gap: 6 }); h3('Proposed solution'); write(idea.solution, { gap: 6 }); bullets('Target users', idea.targetUsers);
  h2('What will I build?'); bullets('Key features', idea.keyFeatures); bullets('Technology stack', idea.technologyStack); bullets('Required skills', idea.requiredSkills);
  h2('Feasibility check'); write('Planning assessments based on your inputs; they are not guarantees or measured results.', { size: 9, color: COLORS.muted, gap: 6 }); feasibility.forEach(statusRow);
  h2('Project value');
  [['Innovation / uniqueness', idea.innovation], ['Industry relevance', idea.industryRelevance], ['Commercial potential', idea.commercialPotential], ['Scalability', idea.scalability]].forEach(([label, text]) => { h3(label); write(text, { gap: 6 }); });
  h2('Risks & challenges'); bullets('Risks to manage', idea.potentialChallenges); bullets('How to reduce them', idea.recommendedImprovements);
  h2('Expected outcome'); write(idea.expectedOutcome);
  if (developmentPlan.length) { h2('Recommended development plan'); bullets('', developmentPlan); }
  h2('Should you build this?');
  write(recommendation.verdict || 'Consider Carefully', { size: 16, style: 'bold', gap: 6 });
  [['Strongest reason', recommendation.strongestReason], ['Biggest concern', recommendation.biggestConcern], ['Validate first', recommendation.validateFirst]].forEach(([label, text]) => { h3(label); write(text, { gap: 6 }); });

  // Footer with page numbers on every page
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i); setText(8, 'normal', COLORS.muted);
    doc.text(clean(idea.title).slice(0, 80), M, H - 24);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 24, { align: 'right' });
  }
  doc.setProperties({ title: `Project report - ${clean(idea.title)}`, subject: 'Project evaluation report', creator: 'MentorX' });
  return doc.output('blob');
}

// Opens the PDF in a new tab (Chrome's built-in PDF viewer, with its own download/print buttons).
// The tab is opened synchronously on click so pop-up blockers allow it, then pointed at the PDF.
export async function openProjectReportPdf(idea) {
  const tab = window.open('', '_blank');
  writeTabLoading(tab, 'Preparing your PDF report…');
  try {
    const blob = await buildProjectReportPdf(idea);
    const url = URL.createObjectURL(blob);
    if (tab && !tab.closed) {
      tab.location.href = url;
    } else {
      // Pop-up blocked: fall back to a normal download so the user still gets the PDF.
      const link = document.createElement('a');
      link.href = url; link.download = `project-report-${clean(idea.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50) || 'report'}.pdf`;
      document.body.appendChild(link); link.click(); link.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
    return true;
  } catch (error) {
    tab?.close();
    throw error;
  }
}
