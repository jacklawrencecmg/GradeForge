/**
 * Photo History Display - Shows all uploaded photos with validation results
 * Appears at bottom of screen with status indicators
 */

class PhotoHistory {
  constructor() {
    this.photos = [];
    this.containerId = 'photo-history-container';
    this.createContainer();
    this.setupPhotoTracking();
  }

  createContainer() {
    // Create container at bottom of page
    if (document.getElementById(this.containerId)) return;

    const container = document.createElement('div');
    container.id = this.containerId;
    container.innerHTML = `
      <div class="photo-history-panel">
        <div class="history-header">
          <h3>Uploaded Photos</h3>
          <button class="clear-btn" onclick="photoHistory.clearAll()">Clear All</button>
        </div>
        <div class="photo-history-scroll" id="photo-scroll">
          <!-- Photos added here -->
        </div>
      </div>
    `;

    document.body.appendChild(container);
    this.historyScroll = document.getElementById('photo-scroll');
  }

  setupPhotoTracking() {
    // Intercept validation results
    const originalValidator = window.photoValidator;
    if (originalValidator) {
      const originalDisplay = originalValidator.displayValidationResult.bind(originalValidator);
      originalValidator.displayValidationResult = (validation, filename) => {
        originalDisplay(validation, filename);
        this.addPhoto(filename, validation);
      };
    }
  }

  addPhoto(filename, validation) {
    // Create photo entry
    const entry = {
      id: Date.now(),
      filename: filename,
      validation: validation,
      timestamp: new Date(),
      dataUrl: null
    };

    // Try to get image preview
    const fileInput = document.querySelector('input[type="file"]');
    if (fileInput && fileInput.files.length > 0) {
      const file = fileInput.files[0];
      const reader = new FileReader();
      reader.onload = (e) => {
        entry.dataUrl = e.target.result;
        this.renderPhoto(entry);
      };
      reader.readAsDataURL(file);
    } else {
      this.renderPhoto(entry);
    }

    this.photos.unshift(entry);
    if (this.photos.length > 20) {
      this.photos.pop(); // Keep only last 20
    }

    this.saveToBrowserStorage();
  }

  renderPhoto(entry) {
    const photoHtml = this.createPhotoElement(entry);

    if (this.historyScroll.children.length === 0) {
      this.historyScroll.innerHTML = photoHtml;
    } else {
      const newElement = document.createElement('div');
      newElement.innerHTML = photoHtml;
      this.historyScroll.insertBefore(newElement.firstElementChild, this.historyScroll.firstChild);
    }
  }

  createPhotoElement(entry) {
    const validation = entry.validation;
    const statusIcon = validation.is_acceptable ? '✅' : '❌';
    const statusClass = validation.is_acceptable ? 'valid' : 'invalid';
    const qualityPercent = Math.round(validation.quality_score);

    let issuesHtml = '';
    if (validation.issues.length > 0) {
      issuesHtml = `
        <div class="photo-issues">
          ${validation.issues.map((issue, i) => `
            <div class="issue-item">
              <span class="issue-icon">❌</span>
              <span class="issue-text">${issue}</span>
            </div>
          `).join('')}
        </div>
      `;
    }

    let warningsHtml = '';
    if (validation.warnings.length > 0) {
      warningsHtml = `
        <div class="photo-warnings">
          ${validation.warnings.map(warning => `
            <div class="warning-item">
              <span class="warning-icon">⚠️</span>
              <span class="warning-text">${warning}</span>
            </div>
          `).join('')}
        </div>
      `;
    }

    return `
      <div class="photo-item ${statusClass}" data-photo-id="${entry.id}">
        <div class="photo-preview">
          ${entry.dataUrl ? `
            <img src="${entry.dataUrl}" alt="${entry.filename}" />
          ` : `
            <div class="no-preview">📷</div>
          `}
        </div>

        <div class="photo-info">
          <div class="photo-header">
            <span class="photo-status-icon">${statusIcon}</span>
            <div class="photo-meta">
              <div class="photo-name">${this.truncateFilename(entry.filename)}</div>
              <div class="photo-time">${this.formatTime(entry.timestamp)}</div>
            </div>
          </div>

          <div class="photo-score">
            <div class="score-bar">
              <div class="score-fill" style="width: ${qualityPercent}%; background: ${this.getScoreColor(qualityPercent)}"></div>
            </div>
            <div class="score-label">${qualityPercent}% Quality</div>
          </div>

          ${issuesHtml}
          ${warningsHtml}

          <div class="photo-status">
            ${validation.is_acceptable ?
              '<span class="status-ok">✓ Ready for analysis</span>' :
              '<span class="status-error">✗ Needs improvement</span>'
            }
          </div>
        </div>

        <div class="photo-actions">
          <button class="action-btn retry-btn" onclick="photoHistory.retry(${entry.id})" title="Retake photo">
            🔄
          </button>
          <button class="action-btn remove-btn" onclick="photoHistory.removePhoto(${entry.id})" title="Remove">
            ✕
          </button>
        </div>
      </div>
    `;
  }

  removePhoto(photoId) {
    this.photos = this.photos.filter(p => p.id !== photoId);
    const element = document.querySelector(`[data-photo-id="${photoId}"]`);
    if (element) {
      element.style.animation = 'slideOut 0.3s ease-in';
      setTimeout(() => element.remove(), 300);
    }
    this.saveToBrowserStorage();
  }

  retry(photoId) {
    this.removePhoto(photoId);
    // Trigger file input click
    const fileInput = document.querySelector('input[type="file"]');
    if (fileInput) fileInput.click();
  }

  clearAll() {
    if (confirm('Clear all uploaded photos from history?')) {
      this.photos = [];
      this.historyScroll.innerHTML = '<div class="empty-history">No photos yet</div>';
      this.saveToBrowserStorage();
    }
  }

  saveToBrowserStorage() {
    // Save photo history to localStorage (without base64 images to save space)
    const toStore = this.photos.map(p => ({
      id: p.id,
      filename: p.filename,
      timestamp: p.timestamp.toISOString(),
      validation: {
        is_acceptable: p.validation.is_acceptable,
        quality_score: p.validation.quality_score,
        issues: p.validation.issues,
        warnings: p.validation.warnings
      }
    }));

    try {
      localStorage.setItem('gradeforge_photo_history', JSON.stringify(toStore));
    } catch (e) {
      // Storage full, ignore
    }
  }

  loadFromBrowserStorage() {
    try {
      const stored = localStorage.getItem('gradeforge_photo_history');
      if (stored) {
        const data = JSON.parse(stored);
        // Recreate entries without images
        this.photos = data.map(p => ({
          ...p,
          timestamp: new Date(p.timestamp),
          dataUrl: null
        }));
      }
    } catch (e) {
      // Ignore storage errors
    }
  }

  truncateFilename(filename, maxLen = 20) {
    return filename.length > maxLen ?
      filename.substring(0, maxLen - 3) + '...' :
      filename;
  }

  formatTime(date) {
    const now = new Date();
    const diff = now - date;
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (seconds < 60) return 'just now';
    if (minutes < 60) return \`\${minutes}m ago\`;
    if (hours < 24) return \`\${hours}h ago\`;
    return date.toLocaleDateString();
  }

  getScoreColor(score) {
    if (score >= 85) return '#10b981';
    if (score >= 70) return '#f59e0b';
    if (score >= 50) return '#ef5350';
    return '#ef4444';
  }
}

// Styles for photo history
const photoHistoryStyles = `
<style>
  @keyframes slideOut {
    to {
      opacity: 0;
      transform: translateX(100px);
    }
  }

  #photo-history-container {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    max-height: 50vh;
    background: var(--panel, white);
    border-top: 1px solid var(--line, #e5e7eb);
    box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.1);
    z-index: 1000;
  }

  .photo-history-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .history-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    border-bottom: 1px solid var(--line, #e5e7eb);
    background: var(--panel, white);
  }

  .history-header h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--text, #1f2937);
  }

  .clear-btn {
    background: none;
    border: none;
    color: var(--muted, #6b7280);
    font-size: 12px;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 4px;
    transition: all 0.2s;
  }

  .clear-btn:hover {
    background: var(--line, #e5e7eb);
    color: var(--text, #1f2937);
  }

  .photo-history-scroll {
    overflow-y: auto;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .empty-history {
    text-align: center;
    color: var(--muted, #6b7280);
    padding: 20px;
    font-size: 13px;
  }

  .photo-item {
    display: grid;
    grid-template-columns: 80px 1fr 60px;
    gap: 12px;
    padding: 12px;
    background: var(--bg, #f9fafb);
    border: 1px solid var(--line, #e5e7eb);
    border-radius: 8px;
    border-left: 4px solid #10b981;
    transition: all 0.2s;
  }

  .photo-item.invalid {
    border-left-color: #ef4444;
  }

  .photo-item:hover {
    background: var(--panel, white);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
  }

  .photo-preview {
    width: 80px;
    height: 80px;
    border-radius: 6px;
    overflow: hidden;
    background: var(--line, #e5e7eb);
  }

  .photo-preview img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .no-preview {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    font-size: 32px;
    background: var(--line, #e5e7eb);
  }

  .photo-info {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .photo-header {
    display: flex;
    gap: 8px;
    align-items: flex-start;
  }

  .photo-status-icon {
    font-size: 18px;
    min-width: 20px;
  }

  .photo-meta {
    flex: 1;
  }

  .photo-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--text, #1f2937);
    word-break: break-word;
  }

  .photo-time {
    font-size: 11px;
    color: var(--muted, #6b7280);
    margin-top: 2px;
  }

  .photo-score {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .score-bar {
    flex: 1;
    height: 4px;
    background: var(--line, #e5e7eb);
    border-radius: 2px;
    overflow: hidden;
  }

  .score-fill {
    height: 100%;
  }

  .score-label {
    font-size: 11px;
    font-weight: 600;
    color: var(--muted, #6b7280);
    white-space: nowrap;
  }

  .photo-issues {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .issue-item {
    display: flex;
    gap: 6px;
    font-size: 11px;
    color: #dc2626;
    align-items: flex-start;
  }

  .issue-icon {
    min-width: 14px;
  }

  .issue-text {
    flex: 1;
  }

  .photo-warnings {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .warning-item {
    display: flex;
    gap: 6px;
    font-size: 11px;
    color: #d97706;
    align-items: flex-start;
  }

  .warning-icon {
    min-width: 14px;
  }

  .warning-text {
    flex: 1;
  }

  .photo-status {
    font-size: 11px;
    font-weight: 600;
  }

  .status-ok {
    color: #10b981;
  }

  .status-error {
    color: #ef4444;
  }

  .photo-actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
    justify-content: center;
  }

  .action-btn {
    width: 32px;
    height: 32px;
    border: none;
    border-radius: 6px;
    background: var(--line, #e5e7eb);
    color: var(--text, #1f2937);
    cursor: pointer;
    font-size: 14px;
    transition: all 0.2s;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .action-btn:hover {
    background: var(--accent, #3b82f6);
    color: white;
  }

  /* Mobile */
  @media (max-width: 768px) {
    #photo-history-container {
      max-height: 60vh;
    }

    .photo-item {
      grid-template-columns: 60px 1fr 50px;
    }

    .photo-preview {
      width: 60px;
      height: 60px;
    }
  }
</style>
`;

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    document.head.insertAdjacentHTML('beforeend', photoHistoryStyles);
    window.photoHistory = new PhotoHistory();
    window.photoHistory.loadFromBrowserStorage();
  });
} else {
  document.head.insertAdjacentHTML('beforeend', photoHistoryStyles);
  window.photoHistory = new PhotoHistory();
  window.photoHistory.loadFromBrowserStorage();
}
