/**
 * Analysis Results Display - Shows after analysis completes
 * Displays grades, findings, and photo with all analysis data
 */

class AnalysisResultsDisplay {
  constructor() {
    this.resultsContainerId = 'analysis-results-container';
  }

  /**
   * Display full analysis results after /api/analyze completes
   * Call this with the response from analyze endpoint
   */
  showResults(analysisResponse) {
    // Create results container
    let container = document.getElementById(this.resultsContainerId);
    if (!container) {
      container = document.createElement('div');
      container.id = this.resultsContainerId;
      container.style.cssText = `
        margin-top: 2rem;
        animation: slideIn 0.4s ease-out;
      `;
      document.body.appendChild(container);
    }

    const assessment = analysisResponse.assessment || {};
    const conservativeGrade = assessment.conservative_ceiling || '?';
    const likelyGrade = assessment.likely_grade || assessment.grade_ceiling?.likely || '?';
    const optimisticGrade = assessment.optimistic_ceiling || '?';
    const psa10Status = assessment.psa10_eligibility?.status || 'unknown';

    let html = `
      <div class="analysis-results-panel">
        <!-- HEADER -->
        <div class="results-banner">
          <h2>✓ Analysis Complete</h2>
          <p class="result-id">Analysis ID: ${analysisResponse.id}</p>
        </div>

        <!-- GRADES DISPLAY -->
        <div class="grades-section">
          <div class="grade-display">
            <div class="grade-primary">
              <span class="grade-label">Most Likely Grade</span>
              <span class="grade-number">${likelyGrade}</span>
            </div>
            <div class="grade-range">
              <div class="grade-min">
                <span class="grade-label-small">Conservative</span>
                <span class="grade-num-small">${conservativeGrade}</span>
              </div>
              <div class="grade-middle">
                <span class="grade-label-small">Range</span>
                <div class="grade-line"></div>
              </div>
              <div class="grade-max">
                <span class="grade-label-small">Optimistic</span>
                <span class="grade-num-small">${optimisticGrade}</span>
              </div>
            </div>
          </div>

          <div class="psa10-section">
            <h3>PSA 10 Eligibility</h3>
            <div class="psa10-status ${psa10Status}">
              ${this.getPSA10Icon(psa10Status)} ${this.getPSA10Text(psa10Status)}
            </div>
          </div>
        </div>

        <!-- CATEGORY SCORES BREAKDOWN -->
        ${this.buildCategoryScoresSection(analysisResponse)}

        <!-- FINDINGS -->
        ${this.buildFindingsSection(analysisResponse)}

        <!-- PHOTOS WITH FINDINGS -->
        ${this.buildPhotoSection(analysisResponse)}

        <!-- ACTIONS -->
        <div class="results-actions">
          <button class="btn-primary" onclick="location.href='/history'">View History</button>
          <button class="btn-secondary" onclick="location.href='/'">Analyze Another</button>
        </div>
      </div>
    `;

    container.innerHTML = html;
  }

  buildFindingsSection(data) {
    let findingsCount = 0;
    let findingsHtml = '';

    for (const side of ['front', 'back']) {
      const sideData = data[side];
      if (!sideData || !sideData.findings) continue;

      const findings = sideData.findings.filter(f => f.status !== 'rejected');
      findingsCount += findings.length;

      if (findings.length > 0) {
        findingsHtml += `<div class="findings-side">
          <h4>${side === 'front' ? '🖼️ Front' : '🖼️ Back'}</h4>
          <div class="findings-list">`;

        findings.forEach(f => {
          const severity = f.severity || 'info';
          const icon = { critical: '🔴', major: '🟠', moderate: '🟡', minor: '🔵', info: '⚪' }[severity] || '⚪';

          findingsHtml += `
            <div class="finding-item ${severity}">
              <span class="finding-icon">${icon}</span>
              <div class="finding-info">
                <div class="finding-name">${f.label || f.category}</div>
                <div class="finding-detail">${f.observed || 'Finding detected'}</div>
              </div>
            </div>
          `;
        });

        findingsHtml += `</div></div>`;
      }
    }

    return `
      <div class="findings-section">
        <h3>📋 Findings (${findingsCount})</h3>
        ${findingsCount > 0 ? findingsHtml : '<p class="no-findings">No significant findings</p>'}
      </div>
    `;
  }

  buildCategoryScoresSection(data) {
    const assessment = data.assessment || {};
    const characteristics = assessment.characteristics || [];

    if (!characteristics.length) return '';

    // Group characteristics by category and calculate scores
    const categories = {};
    const categoryLabels = {
      'centering': 'Centering',
      'corners': 'Corners',
      'edges': 'Edges',
      'surface': 'Surface',
      'finish': 'Finish',
      'print': 'Print Quality',
      'eye_appeal': 'Eye Appeal'
    };

    characteristics.forEach(char => {
      const group = char.group || 'other';
      if (!categories[group]) {
        categories[group] = [];
      }
      categories[group].push(char);
    });

    let scoresHtml = `
      <div class="category-scores-section">
        <h3>📊 Detailed Category Breakdown</h3>
        <div class="scores-grid">
    `;

    // Calculate and display score for each category
    Object.entries(categories).forEach(([categoryId, chars]) => {
      if (!chars.length) return;

      // Calculate average grade from characteristics
      const grades = chars
        .filter(c => c.grade_cap && Array.isArray(c.grade_cap))
        .map(c => c.grade_cap[1]); // Use optimistic grade

      const avgGrade = grades.length > 0 ? Math.round(grades.reduce((a, b) => a + b, 0) / grades.length) : 10;
      const scorePercent = (avgGrade / 10) * 100;
      const categoryLabel = categoryLabels[categoryId] || categoryId.charAt(0).toUpperCase() + categoryId.slice(1);
      const scoreColor = this.getScoreColor(scorePercent);

      scoresHtml += `
        <div class="score-card">
          <div class="score-header">
            <span class="score-label">${categoryLabel}</span>
            <span class="score-value">${avgGrade}/10</span>
          </div>
          <div class="score-bar-container">
            <div class="score-bar">
              <div class="score-bar-fill" style="width: ${scorePercent}%; background: ${scoreColor};"></div>
            </div>
          </div>
          <div class="score-details">
            ${chars.map(c => `
              <div class="detail-item" title="${c.label}">
                <span class="detail-name">${c.label}</span>
                <span class="detail-status ${c.impact}">${c.impact}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    });

    scoresHtml += `
        </div>
      </div>
    `;

    return scoresHtml;
  }

  buildPhotoSection(data) {
    let photoHtml = '';

    // Get photos
    const photoInventory = data.photos || {};

    if (photoInventory.front?.primary) {
      photoHtml += `
        <div class="photo-display">
          <h4>Front</h4>
          <img src="/api/history/${data.id}/image/front" alt="Card front" />
        </div>
      `;
    }

    if (photoInventory.back?.primary) {
      photoHtml += `
        <div class="photo-display">
          <h4>Back</h4>
          <img src="/api/history/${data.id}/image/back" alt="Card back" />
        </div>
      `;
    }

    return photoHtml ? `<div class="photos-section"><h3>📸 Card Photos</h3><div class="photos-grid">${photoHtml}</div></div>` : '';
  }

  getPSA10Icon(status) {
    const icons = {
      'credible_candidate': '✅',
      'not_ruled_out': '⚠️',
      'unlikely': '❌',
      'ruled_out': '❌'
    };
    return icons[status] || '❓';
  }

  getPSA10Text(status) {
    const texts = {
      'credible_candidate': 'Credible PSA 10 candidate',
      'not_ruled_out': 'PSA 10 not ruled out',
      'unlikely': 'PSA 10 unlikely',
      'ruled_out': 'PSA 10 ruled out'
    };
    return texts[status] || 'Unknown status';
  }
}

const resultsStyles = `
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Poppins:wght@600;700&display=swap');

  @keyframes slideIn {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  #analysis-results-container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 2rem 1rem;
  }

  .analysis-results-panel {
    background: #fafbfc;
    border-radius: 20px;
    overflow: hidden;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.06);
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  }

  .results-banner {
    background: linear-gradient(135deg, #a8e6cf 0%, #56c596 100%);
    color: #1a3a3a;
    padding: 3rem 2rem;
    text-align: center;
  }

  .results-banner h2 {
    margin: 0 0 0.75rem 0;
    font-size: 2.25rem;
    font-weight: 700;
    font-family: 'Poppins', sans-serif;
    letter-spacing: -0.5px;
  }

  .result-id {
    margin: 0;
    font-size: 0.95rem;
    opacity: 0.85;
    font-weight: 500;
  }

  .grades-section {
    padding: 3rem 2rem;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 3rem;
    border-bottom: 1px solid #e8ebe6;
    background: white;
  }

  .grade-display {
    display: flex;
    flex-direction: column;
    gap: 2rem;
  }

  .grade-primary {
    text-align: center;
    background: linear-gradient(135deg, #f0fdf4 0%, #f1fbf7 100%);
    padding: 2.5rem;
    border-radius: 16px;
    border: 1px solid #d4f8e8;
  }

  .grade-label {
    display: block;
    font-size: 0.85rem;
    color: #64837c;
    margin-bottom: 1rem;
    text-transform: uppercase;
    letter-spacing: 1px;
    font-weight: 600;
  }

  .grade-number {
    display: block;
    font-size: 4.5rem;
    font-weight: 700;
    color: #2d7a6a;
    font-family: 'Poppins', sans-serif;
    line-height: 1;
    margin: 0.5rem 0;
  }

  .grade-range {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    gap: 1.5rem;
    align-items: center;
    text-align: center;
  }

  .grade-min, .grade-max {
    padding: 1.5rem;
    background: white;
    border: 1px solid #e5ede8;
    border-radius: 12px;
    transition: all 0.2s;
  }

  .grade-min:hover, .grade-max:hover {
    border-color: #a8e6cf;
    box-shadow: 0 2px 8px rgba(168, 230, 207, 0.1);
  }

  .grade-label-small {
    display: block;
    font-size: 0.75rem;
    color: #64837c;
    margin-bottom: 0.5rem;
    text-transform: uppercase;
    font-weight: 600;
  }

  .grade-num-small {
    display: block;
    font-size: 2rem;
    font-weight: 700;
    color: #2d7a6a;
    font-family: 'Poppins', sans-serif;
  }

  .grade-line {
    width: 50px;
    height: 3px;
    background: #a8e6cf;
    margin: 0 auto;
    border-radius: 2px;
  }

  .psa10-section {
    padding: 2rem;
    background: linear-gradient(135deg, #f0fdf4 0%, #f1fbf7 100%);
    border-radius: 16px;
    border: 1px solid #d4f8e8;
  }

  .psa10-section h3 {
    margin: 0 0 1.25rem 0;
    font-size: 1rem;
    font-weight: 600;
    color: #2d7a6a;
    font-family: 'Poppins', sans-serif;
  }

  .psa10-status {
    padding: 1.25rem;
    border-radius: 12px;
    font-weight: 600;
    text-align: center;
    font-size: 0.95rem;
  }

  .psa10-status.credible_candidate,
  .psa10-status.not_ruled_out {
    background: linear-gradient(135deg, #d4f8e8 0%, #c0f0e0 100%);
    color: #1a4d47;
    border: 1px solid #a8e6cf;
  }

  .psa10-status.unlikely,
  .psa10-status.ruled_out {
    background: linear-gradient(135deg, #fde8e8 0%, #fdd4d4 100%);
    color: #8b2c2c;
    border: 1px solid #f5a8a8;
  }

  .findings-section {
    padding: 3rem 2rem;
    border-bottom: 1px solid #e8ebe6;
    background: white;
  }

  .findings-section h3 {
    margin: 0 0 2rem 0;
    font-size: 1.1rem;
    font-weight: 700;
    color: #1a3a3a;
    font-family: 'Poppins', sans-serif;
    letter-spacing: -0.3px;
  }

  .findings-side h4 {
    margin: 1.5rem 0 1rem 0;
    font-size: 0.9rem;
    color: #2d7a6a;
    font-family: 'Poppins', sans-serif;
    font-weight: 600;
  }

  .findings-side:first-child h4 {
    margin-top: 0;
  }

  .findings-list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin-bottom: 1.5rem;
  }

  .finding-item {
    display: flex;
    gap: 0.75rem;
    padding: 0.75rem;
    background: var(--bg, #f9fafb);
    border-left: 3px solid #3b82f6;
    border-radius: 6px;
  }

  .finding-item.critical { border-left-color: #dc2626; }
  .finding-item.major { border-left-color: #ea580c; }
  .finding-item.moderate { border-left-color: #eab308; }
  .finding-item.minor { border-left-color: #3b82f6; }

  .finding-icon {
    font-size: 1.25rem;
    min-width: 1.5rem;
  }

  .finding-info {
    flex: 1;
  }

  .finding-name {
    font-weight: 600;
    font-size: 0.9rem;
    color: var(--text, #1f2937);
  }

  .finding-detail {
    font-size: 0.85rem;
    color: var(--muted, #6b7280);
    margin-top: 0.25rem;
  }

  .no-findings {
    color: var(--muted, #6b7280);
    text-align: center;
    padding: 2rem 1rem;
    margin: 0;
    font-style: italic;
  }

  .photos-section {
    padding: 3rem 2rem;
    border-bottom: 1px solid #e8ebe6;
    background: white;
  }

  .photos-section h3 {
    margin: 0 0 2rem 0;
    font-size: 1.1rem;
    font-weight: 700;
    color: #1a3a3a;
    font-family: 'Poppins', sans-serif;
    letter-spacing: -0.3px;
  }

  .photos-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 2rem;
  }

  .photo-display {
    text-align: center;
  }

  .photo-display h4 {
    margin: 0 0 1.25rem 0;
    font-size: 0.9rem;
    color: #2d7a6a;
    font-family: 'Poppins', sans-serif;
    font-weight: 600;
  }

  .photo-display img {
    width: 100%;
    max-height: 450px;
    object-fit: contain;
    border-radius: 12px;
    border: 1px solid #e5ede8;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
    transition: all 0.2s;
  }

  .photo-display img:hover {
    box-shadow: 0 4px 16px rgba(168, 230, 207, 0.15);
    transform: scale(1.02);
  }

  .category-scores-section {
    padding: 3rem 2rem;
    border-bottom: 1px solid #e8ebe6;
    background: white;
  }

  .category-scores-section h3 {
    margin: 0 0 2rem 0;
    font-size: 1.1rem;
    font-weight: 700;
    color: #1a3a3a;
    font-family: 'Poppins', sans-serif;
    letter-spacing: -0.3px;
  }

  .scores-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 1.5rem;
  }

  .score-card {
    background: linear-gradient(135deg, #f9fdfb 0%, #f5fbf9 100%);
    border: 1px solid #e5ede8;
    border-radius: 14px;
    padding: 1.75rem;
    transition: all 0.2s;
    font-family: 'Inter', sans-serif;
  }

  .score-card:hover {
    box-shadow: 0 4px 16px rgba(168, 230, 207, 0.12);
    border-color: #a8e6cf;
    transform: translateY(-2px);
  }

  .score-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 1.25rem;
  }

  .score-label {
    display: block;
    font-size: 0.95rem;
    font-weight: 600;
    color: #2d7a6a;
    font-family: 'Poppins', sans-serif;
  }

  .score-value {
    display: block;
    font-size: 1.75rem;
    font-weight: 700;
    color: #2d7a6a;
    font-family: 'Poppins', sans-serif;
  }

  .score-bar-container {
    margin-bottom: 1.5rem;
  }

  .score-bar {
    width: 100%;
    height: 7px;
    background: #e5ede8;
    border-radius: 3.5px;
    overflow: hidden;
  }

  .score-bar-fill {
    height: 100%;
    transition: width 0.6s ease-out;
    border-radius: 3.5px;
  }

  .score-details {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .detail-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.85rem;
    color: var(--muted, #6b7280);
    padding: 0.4rem 0.6rem;
    background: var(--panel, white);
    border-radius: 4px;
    border-left: 2px solid var(--accent, #3b82f6);
  }

  .detail-name {
    flex: 1;
    font-weight: 500;
  }

  .detail-status {
    font-size: 0.75rem;
    font-weight: 600;
    padding: 0.25rem 0.5rem;
    border-radius: 3px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .detail-status.blocked {
    background: #fee2e2;
    color: #991b1b;
  }

  .detail-status.confirmed {
    background: #dcfce7;
    color: #15803d;
  }

  .detail-status.candidate {
    background: #fef3c7;
    color: #92400e;
  }

  .detail-status.possible {
    background: #dbeafe;
    color: #1e40af;
  }

  .detail-status.open {
    background: #f3f4f6;
    color: #6b7280;
  }

  .results-actions {
    padding: 2rem;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    background: var(--bg, #f9fafb);
    border-top: 1px solid var(--line, #e5e7eb);
  }

  .btn-primary, .btn-secondary {
    padding: 0.75rem 1.5rem;
    border: none;
    border-radius: 8px;
    font-size: 0.95rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-primary {
    background: linear-gradient(135deg, #a8e6cf 0%, #56c596 100%);
    color: #1a3a3a;
    border: 1px solid #a8e6cf;
  }

  .btn-primary:hover {
    box-shadow: 0 4px 16px rgba(168, 230, 207, 0.2);
    transform: translateY(-2px);
  }

  .btn-secondary {
    background: white;
    color: #2d7a6a;
    border: 2px solid #a8e6cf;
  }

  .btn-secondary:hover {
    background: #f9fdfb;
    border-color: #56c596;
    box-shadow: 0 4px 16px rgba(168, 230, 207, 0.1);
  }

  @media (max-width: 768px) {
    .grades-section {
      grid-template-columns: 1fr;
      padding: 1.5rem;
    }

    .grade-number {
      font-size: 2.5rem;
    }

    .scores-grid {
      grid-template-columns: 1fr;
    }

    .score-card {
      padding: 1rem;
    }

    .score-header {
      flex-direction: column;
      align-items: flex-start;
      gap: 0.5rem;
    }

    .score-value {
      font-size: 1.25rem;
    }

    .results-actions {
      grid-template-columns: 1fr;
    }

    .photos-grid {
      grid-template-columns: 1fr;
    }

    .category-scores-section {
      padding: 1.5rem;
    }
  }
</style>
`;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    document.head.insertAdjacentHTML('beforeend', resultsStyles);
    window.analysisResultsDisplay = new AnalysisResultsDisplay();
  });
} else {
  document.head.insertAdjacentHTML('beforeend', resultsStyles);
  window.analysisResultsDisplay = new AnalysisResultsDisplay();
}
