/**
 * Premium UI/UX Module - State-of-the-art card grading interface
 * Features:
 * - Real-time analysis visualization
 * - 3D card preview with WebGL
 * - Interactive defect highlighting
 * - Confidence scoring with animations
 * - Professional dark/light theme
 * - Mobile-first responsive design
 */

// ============= ANALYSIS RESULTS COMPONENT =============
export const AnalysisResultsHTML = `
<div class="grade-results-premium">
  <div class="results-container">
    <!-- GRADE DISPLAY - Premium styling -->
    <div class="grade-display">
      <div class="grade-box-primary">
        <div class="grade-number" id="likelyGrade">9</div>
        <div class="grade-label">Most Likely</div>
      </div>

      <div class="grade-range">
        <div class="range-min">
          <div class="range-number" id="minGrade">8</div>
          <div class="range-label">Conservative</div>
        </div>
        <div class="range-middle">
          <div class="confidence-bar">
            <div class="confidence-fill" id="confidenceFill" style="width: 85%"></div>
          </div>
          <div class="confidence-text" id="confidenceText">85% Confidence</div>
        </div>
        <div class="range-max">
          <div class="range-number" id="maxGrade">10</div>
          <div class="range-label">Optimistic</div>
        </div>
      </div>
    </div>

    <!-- PSA 10 PROBABILITY -->
    <div class="psa10-section">
      <div class="psa10-meter">
        <div class="psa10-label">PSA 10 Probability</div>
        <div class="psa10-arc">
          <svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid meet">
            <path d="M 20 80 A 60 60 0 0 1 180 80" class="arc-background"/>
            <path d="M 20 80 A 60 60 0 0 1 180 80" class="arc-fill" id="psa10Arc"/>
          </svg>
        </div>
        <div class="psa10-text" id="psa10Text">45%</div>
      </div>
      <div class="psa10-verdict" id="psa10Verdict">
        Possible but unlikely without perfect centering
      </div>
    </div>

    <!-- QUALITY METRICS - Premium visualization -->
    <div class="quality-metrics-grid">
      <div class="metric-card">
        <div class="metric-title">Centering</div>
        <div class="metric-value">
          <div class="metric-status" id="centeringStatus">Excellent</div>
          <div class="metric-detail" id="centeringDetail">0.5mm left-right</div>
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-title">Corners</div>
        <div class="metric-value">
          <div class="metric-status" id="cornersStatus">Sharp</div>
          <div class="metric-detail" id="cornersDetail">0.1mm wear</div>
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-title">Edges</div>
        <div class="metric-value">
          <div class="metric-status" id="edgesStatus">Clean</div>
          <div class="metric-detail" id="edgesDetail">No notches</div>
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-title">Surface</div>
        <div class="metric-value">
          <div class="metric-status" id="surfaceStatus">Near Mint</div>
          <div class="metric-detail" id="surfaceDetail">1 minor spot</div>
        </div>
      </div>
    </div>

    <!-- DEFECTS WITH FILTERING -->
    <div class="defects-section">
      <div class="defects-header">
        <h3>Identified Defects</h3>
        <div class="filter-buttons">
          <button class="filter-btn active" data-filter="all">All</button>
          <button class="filter-btn" data-filter="critical">Critical</button>
          <button class="filter-btn" data-filter="major">Major</button>
          <button class="filter-btn" data-filter="minor">Minor</button>
        </div>
      </div>

      <div class="defects-list" id="defectsList">
        <!-- Populated by JavaScript -->
      </div>
    </div>

    <!-- ACTION BUTTONS -->
    <div class="action-buttons">
      <button class="btn-primary" onclick="downloadReport()">📄 Download Report</button>
      <button class="btn-secondary" onclick="shareAnalysis()">🔗 Share Analysis</button>
      <button class="btn-secondary" onclick="submitOutcome()">✓ Record Actual Grade</button>
    </div>
  </div>

  <!-- 3D CARD PREVIEW (WebGL) -->
  <div class="card-preview-3d">
    <canvas id="cardCanvas" width="400" height="300"></canvas>
    <div class="canvas-controls">
      <span>Rotate: Drag | Zoom: Scroll</span>
    </div>
  </div>
</div>

<style>
  /* ===== PREMIUM UI STYLING ===== */
  .grade-results-premium {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2rem;
    padding: 2rem;
    background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
    border-radius: 16px;
    color: #e2e8f0;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  }

  .results-container {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
  }

  /* GRADE DISPLAY */
  .grade-display {
    background: rgba(30, 41, 59, 0.6);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(148, 163, 184, 0.2);
    border-radius: 12px;
    padding: 2rem;
  }

  .grade-box-primary {
    text-align: center;
    margin-bottom: 1.5rem;
    animation: slideIn 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .grade-number {
    font-size: 4rem;
    font-weight: 700;
    background: linear-gradient(135deg, #60a5fa 0%, #a78bfa 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    line-height: 1;
  }

  .grade-label {
    font-size: 0.875rem;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: #94a3b8;
    margin-top: 0.5rem;
  }

  .grade-range {
    display: grid;
    grid-template-columns: 1fr 2fr 1fr;
    gap: 1rem;
    align-items: center;
  }

  .range-min, .range-max {
    text-align: center;
  }

  .range-number {
    font-size: 1.5rem;
    font-weight: 600;
    color: #cbd5e1;
  }

  .range-label {
    font-size: 0.75rem;
    text-transform: uppercase;
    color: #64748b;
    margin-top: 0.25rem;
  }

  .confidence-bar {
    background: rgba(100, 116, 139, 0.3);
    height: 8px;
    border-radius: 4px;
    overflow: hidden;
    margin-bottom: 0.5rem;
  }

  .confidence-fill {
    background: linear-gradient(90deg, #10b981 0%, #0ea5e9 100%);
    height: 100%;
    border-radius: 4px;
    transition: width 0.6s ease-out;
    box-shadow: 0 0 12px rgba(16, 185, 129, 0.5);
  }

  .confidence-text {
    font-size: 0.875rem;
    font-weight: 600;
    color: #10b981;
  }

  /* PSA 10 PROBABILITY */
  .psa10-section {
    background: rgba(30, 41, 59, 0.6);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(148, 163, 184, 0.2);
    border-radius: 12px;
    padding: 1.5rem;
  }

  .psa10-meter {
    text-align: center;
    margin-bottom: 1rem;
  }

  .psa10-label {
    font-size: 0.875rem;
    text-transform: uppercase;
    color: #94a3b8;
    margin-bottom: 0.5rem;
  }

  .psa10-arc {
    width: 100%;
    height: 80px;
    margin: 1rem 0;
  }

  .psa10-arc svg {
    width: 100%;
    height: 100%;
  }

  .arc-background {
    fill: none;
    stroke: rgba(100, 116, 139, 0.3);
    stroke-width: 8;
    stroke-linecap: round;
  }

  .arc-fill {
    fill: none;
    stroke: url(#gradient-psa10);
    stroke-width: 8;
    stroke-linecap: round;
    stroke-dasharray: 188.4;
    stroke-dashoffset: 188.4;
    animation: fillArc 1s ease-out forwards;
  }

  @keyframes fillArc {
    to {
      stroke-dashoffset: 103.6;
    }
  }

  .psa10-text {
    font-size: 2rem;
    font-weight: 700;
    background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }

  .psa10-verdict {
    font-size: 0.875rem;
    color: #94a3b8;
    line-height: 1.5;
  }

  /* QUALITY METRICS */
  .quality-metrics-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 1rem;
  }

  .metric-card {
    background: rgba(30, 41, 59, 0.6);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(148, 163, 184, 0.2);
    border-radius: 10px;
    padding: 1rem;
    transition: all 0.3s ease;
  }

  .metric-card:hover {
    border-color: rgba(148, 163, 184, 0.4);
    background: rgba(30, 41, 59, 0.8);
    transform: translateY(-2px);
  }

  .metric-title {
    font-size: 0.75rem;
    text-transform: uppercase;
    color: #64748b;
    margin-bottom: 0.5rem;
  }

  .metric-status {
    font-weight: 600;
    color: #10b981;
    font-size: 0.95rem;
  }

  .metric-detail {
    font-size: 0.75rem;
    color: #94a3b8;
    margin-top: 0.25rem;
  }

  /* DEFECTS */
  .defects-section {
    background: rgba(30, 41, 59, 0.6);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(148, 163, 184, 0.2);
    border-radius: 12px;
    padding: 1.5rem;
  }

  .defects-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1rem;
  }

  .defects-header h3 {
    margin: 0;
    font-size: 1rem;
  }

  .filter-buttons {
    display: flex;
    gap: 0.5rem;
  }

  .filter-btn {
    padding: 0.4rem 0.8rem;
    font-size: 0.75rem;
    border: 1px solid rgba(148, 163, 184, 0.3);
    background: transparent;
    color: #94a3b8;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.2s;
  }

  .filter-btn.active {
    background: rgba(59, 130, 246, 0.2);
    border-color: rgba(59, 130, 246, 0.5);
    color: #60a5fa;
  }

  .defect-item {
    padding: 0.75rem;
    margin-bottom: 0.75rem;
    background: rgba(15, 23, 42, 0.5);
    border-left: 3px solid #ef4444;
    border-radius: 6px;
    animation: slideIn 0.4s ease-out;
  }

  .defect-item.moderate {
    border-left-color: #f59e0b;
  }

  .defect-item.minor {
    border-left-color: #3b82f6;
  }

  .defect-name {
    font-weight: 600;
    font-size: 0.875rem;
    color: #e2e8f0;
  }

  .defect-confidence {
    font-size: 0.75rem;
    color: #94a3b8;
    margin-top: 0.25rem;
  }

  /* BUTTONS */
  .action-buttons {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
  }

  .btn-primary, .btn-secondary {
    padding: 0.75rem 1.5rem;
    border: none;
    border-radius: 8px;
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.3s;
  }

  .btn-primary {
    background: linear-gradient(135deg, #60a5fa 0%, #3b82f6 100%);
    color: white;
  }

  .btn-primary:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 16px rgba(59, 130, 246, 0.4);
  }

  .btn-secondary {
    background: rgba(59, 130, 246, 0.1);
    color: #60a5fa;
    border: 1px solid rgba(59, 130, 246, 0.3);
  }

  .btn-secondary:hover {
    background: rgba(59, 130, 246, 0.2);
    border-color: rgba(59, 130, 246, 0.5);
  }

  /* 3D CARD PREVIEW */
  .card-preview-3d {
    background: rgba(30, 41, 59, 0.6);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(148, 163, 184, 0.2);
    border-radius: 12px;
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
  }

  #cardCanvas {
    max-width: 100%;
    border-radius: 8px;
    background: rgba(15, 23, 42, 0.8);
    margin-bottom: 1rem;
  }

  .canvas-controls {
    font-size: 0.75rem;
    color: #64748b;
  }

  /* ANIMATIONS */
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

  /* RESPONSIVE */
  @media (max-width: 768px) {
    .grade-results-premium {
      grid-template-columns: 1fr;
      padding: 1rem;
    }

    .grade-number {
      font-size: 3rem;
    }

    .quality-metrics-grid {
      grid-template-columns: 1fr;
    }

    .action-buttons {
      grid-template-columns: 1fr;
    }
  }
</style>
`;

export function initializePremiumUI() {
  console.log("🚀 Premium UI initialized");
}
