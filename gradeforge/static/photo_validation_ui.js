/**
 * Photo Validation UI - Real-time feedback on photo uploads
 * Shows green checkmark or red X with actionable guidance
 */

class PhotoValidator {
  constructor() {
    this.setupEventListeners();
    this.validationResultId = 'photo-validation-result';
  }

  setupEventListeners() {
    // Listen for file input changes
    const fileInputs = document.querySelectorAll('input[type="file"]');
    fileInputs.forEach(input => {
      if (input.id.includes('front') || input.id.includes('back') || input.id.includes('photo')) {
        input.addEventListener('change', (e) => this.handlePhotoUpload(e));
      }
    });

    // Also handle drag and drop
    const dropZones = document.querySelectorAll('.upload-area, .drag-drop-zone');
    dropZones.forEach(zone => {
      zone.addEventListener('dragover', (e) => this.handleDragOver(e));
      zone.addEventListener('dragleave', (e) => this.handleDragLeave(e));
      zone.addEventListener('drop', (e) => this.handleDrop(e));
    });
  }

  async handlePhotoUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    // Show loading state
    this.showLoading(file.name);

    try {
      // Validate photo
      const validation = await this.validatePhoto(file);
      this.displayValidationResult(validation, file.name);
    } catch (error) {
      this.showError('Failed to validate photo: ' + error.message);
    }
  }

  async validatePhoto(file) {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch('/api/validate-photo', {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      throw new Error(`Validation failed: ${response.status}`);
    }

    return await response.json();
  }

  displayValidationResult(validation, filename) {
    // Find or create result container
    let container = document.getElementById(this.validationResultId);
    if (!container) {
      container = document.createElement('div');
      container.id = this.validationResultId;
      container.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 10000;
        max-width: 450px;
        animation: slideIn 0.3s ease-out;
      `;
      document.body.appendChild(container);
    }

    // Build result HTML
    const statusIcon = validation.is_acceptable ? '✅' : '❌';
    const statusClass = validation.is_acceptable ? 'valid' : 'invalid';
    const statusText = validation.is_acceptable ? 'Photo Accepted' : 'Photo Not Acceptable';
    const qualityPercent = Math.round(validation.quality_score);

    let html = `
      <div class="validation-card ${statusClass}">
        <div class="validation-header">
          <span class="validation-icon">${statusIcon}</span>
          <div class="validation-title">
            <h3>${statusText}</h3>
            <p class="validation-filename">${filename}</p>
          </div>
        </div>

        <div class="validation-score">
          <div class="score-label">Quality Score</div>
          <div class="score-bar">
            <div class="score-fill" style="width: ${qualityPercent}%; background: ${this.getScoreColor(qualityPercent)}"></div>
          </div>
          <div class="score-text">${qualityPercent}%</div>
        </div>
    `;

    // Show issues
    if (validation.issues.length > 0) {
      html += `
        <div class="validation-section issues">
          <h4>❌ Issues Found:</h4>
          <ul>
            ${validation.issues.map(issue => `<li>${issue}</li>`).join('')}
          </ul>
        </div>
      `;
    }

    // Show warnings
    if (validation.warnings.length > 0) {
      html += `
        <div class="validation-section warnings">
          <h4>⚠️ Warnings:</h4>
          <ul>
            ${validation.warnings.map(warning => `<li>${warning}</li>`).join('')}
          </ul>
        </div>
      `;
    }

    // Show recommendations
    if (validation.recommendations.length > 0) {
      html += `
        <div class="validation-section recommendations">
          <h4>✓ How to Improve:</h4>
          <ol>
            ${validation.recommendations.map(rec => `<li>${rec}</li>`).join('')}
          </ol>
        </div>
      `;
    }

    // Show details
    if (validation.details) {
      html += `
        <div class="validation-details">
          <details>
            <summary>Technical Details</summary>
            <ul>
              <li><strong>Resolution:</strong> ${validation.details.resolution}</li>
              <li><strong>Brightness:</strong> ${validation.details.brightness}/255</li>
              <li><strong>Contrast:</strong> ${validation.details.contrast}</li>
              <li><strong>Aspect Ratio:</strong> ${validation.details.aspect_ratio}</li>
            </ul>
          </details>
        </div>
      `;
    }

    // Add action buttons
    html += `
      <div class="validation-actions">
        ${validation.is_acceptable ? `
          <button class="btn-accept" onclick="document.getElementById('${this.validationResultId}').remove()">
            ✓ Continue Analysis
          </button>
        ` : `
          <button class="btn-retry" onclick="document.querySelector('input[type=file]').click()">
            🔄 Retake Photo
          </button>
        `}
        <button class="btn-dismiss" onclick="document.getElementById('${this.validationResultId}').remove()">
          ✕ Dismiss
        </button>
      </div>
    </div>
    `;

    container.innerHTML = html;

    // Auto-dismiss after 8 seconds if acceptable
    if (validation.is_acceptable) {
      setTimeout(() => {
        if (container && container.parentNode) {
          container.remove();
        }
      }, 8000);
    }
  }

  showLoading(filename) {
    let container = document.getElementById(this.validationResultId);
    if (!container) {
      container = document.createElement('div');
      container.id = this.validationResultId;
      container.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 10000;
      `;
      document.body.appendChild(container);
    }

    container.innerHTML = `
      <div class="validation-card loading">
        <div class="validation-header">
          <span class="validation-icon loading-spinner">⏳</span>
          <div class="validation-title">
            <h3>Validating Photo...</h3>
            <p class="validation-filename">${filename}</p>
          </div>
        </div>
      </div>
    `;
  }

  showError(message) {
    let container = document.getElementById(this.validationResultId);
    if (!container) {
      container = document.createElement('div');
      container.id = this.validationResultId;
      document.body.appendChild(container);
    }

    container.innerHTML = `
      <div class="validation-card error">
        <div class="validation-header">
          <span class="validation-icon">⚠️</span>
          <div class="validation-title">
            <h3>Validation Error</h3>
            <p>${message}</p>
          </div>
        </div>
      </div>
    `;
  }

  handleDragOver(e) {
    e.preventDefault();
    e.target.classList.add('drag-over');
  }

  handleDragLeave(e) {
    e.target.classList.remove('drag-over');
  }

  handleDrop(e) {
    e.preventDefault();
    e.target.classList.remove('drag-over');

    const files = e.dataTransfer.files;
    if (files.length > 0) {
      const event = { target: { files: files } };
      this.handlePhotoUpload(event);
    }
  }

  getScoreColor(score) {
    if (score >= 85) return '#10b981'; // Green
    if (score >= 70) return '#f59e0b'; // Amber
    if (score >= 50) return '#ef5350'; // Red-orange
    return '#ef4444'; // Red
  }
}

// Styles for validation UI
const validationStyles = `
<style>
  @keyframes slideIn {
    from {
      opacity: 0;
      transform: translateX(100px);
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }

  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }

  .validation-card {
    background: white;
    border-radius: 12px;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
    padding: 20px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    border-left: 5px solid #10b981;
  }

  .validation-card.invalid {
    border-left-color: #ef4444;
  }

  .validation-card.error {
    border-left-color: #f59e0b;
  }

  .validation-card.loading {
    border-left-color: #3b82f6;
  }

  .validation-header {
    display: flex;
    gap: 15px;
    margin-bottom: 15px;
  }

  .validation-icon {
    font-size: 32px;
    min-width: 40px;
  }

  .loading-spinner {
    animation: spin 1s linear infinite;
  }

  .validation-title h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
    color: #1f2937;
  }

  .validation-filename {
    margin: 4px 0 0 0;
    font-size: 13px;
    color: #6b7280;
    word-break: break-word;
  }

  .validation-score {
    background: #f9fafb;
    padding: 12px;
    border-radius: 8px;
    margin-bottom: 15px;
  }

  .score-label {
    font-size: 12px;
    font-weight: 600;
    color: #6b7280;
    margin-bottom: 8px;
    text-transform: uppercase;
  }

  .score-bar {
    height: 8px;
    background: #e5e7eb;
    border-radius: 4px;
    overflow: hidden;
    margin-bottom: 8px;
  }

  .score-fill {
    height: 100%;
    transition: width 0.6s ease-out;
  }

  .score-text {
    font-size: 20px;
    font-weight: 700;
    color: #1f2937;
    text-align: center;
  }

  .validation-section {
    margin-bottom: 15px;
  }

  .validation-section h4 {
    margin: 0 0 8px 0;
    font-size: 14px;
    font-weight: 600;
    color: #1f2937;
  }

  .validation-section ul,
  .validation-section ol {
    margin: 0;
    padding-left: 20px;
  }

  .validation-section li {
    margin: 4px 0;
    font-size: 14px;
    color: #374151;
    line-height: 1.4;
  }

  .validation-section.warnings {
    background: #fef3c7;
    border-left: 3px solid #f59e0b;
    padding: 12px;
    border-radius: 6px;
    margin-left: -20px;
    margin-right: -20px;
    padding-left: 20px;
    padding-right: 20px;
  }

  .validation-section.issues {
    background: #fee2e2;
    border-left: 3px solid #ef4444;
    padding: 12px;
    border-radius: 6px;
    margin-left: -20px;
    margin-right: -20px;
    padding-left: 20px;
    padding-right: 20px;
  }

  .validation-section.recommendations {
    background: #dcfce7;
    border-left: 3px solid #10b981;
    padding: 12px;
    border-radius: 6px;
    margin-left: -20px;
    margin-right: -20px;
    padding-left: 20px;
    padding-right: 20px;
  }

  .validation-details {
    font-size: 12px;
    color: #6b7280;
    margin-top: 15px;
    border-top: 1px solid #e5e7eb;
    padding-top: 10px;
  }

  .validation-details summary {
    cursor: pointer;
    font-weight: 600;
    padding: 8px 0;
  }

  .validation-details ul {
    margin: 8px 0 0 20px;
    padding: 0;
  }

  .validation-details li {
    margin: 4px 0;
    list-style: none;
  }

  .validation-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-top: 15px;
  }

  .validation-actions button {
    padding: 10px 16px;
    border: none;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-accept {
    background: #10b981;
    color: white;
  }

  .btn-accept:hover {
    background: #059669;
    transform: translateY(-1px);
  }

  .btn-retry {
    background: #3b82f6;
    color: white;
  }

  .btn-retry:hover {
    background: #2563eb;
    transform: translateY(-1px);
  }

  .btn-dismiss {
    background: #e5e7eb;
    color: #6b7280;
  }

  .btn-dismiss:hover {
    background: #d1d5db;
  }

  /* Mobile responsive */
  @media (max-width: 600px) {
    #photo-validation-result {
      position: fixed !important;
      top: auto !important;
      bottom: 0 !important;
      right: 0 !important;
      left: 0 !important;
      max-width: 100% !important;
      border-radius: 20px 20px 0 0 !important;
      animation: slideUp 0.3s ease-out !important;
    }

    .validation-actions {
      grid-template-columns: 1fr;
    }

    @keyframes slideUp {
      from {
        transform: translateY(100%);
      }
      to {
        transform: translateY(0);
      }
    }
  }
</style>
`;

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    document.head.insertAdjacentHTML('beforeend', validationStyles);
    window.photoValidator = new PhotoValidator();
  });
} else {
  document.head.insertAdjacentHTML('beforeend', validationStyles);
  window.photoValidator = new PhotoValidator();
}
