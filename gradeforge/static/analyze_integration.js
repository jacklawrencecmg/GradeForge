/**
 * Analyze Integration - Shows results after analysis completes
 * Hooks into the existing form submission
 */

(function() {
  function setupAnalyzeIntegration() {
    // Find the analyze form
    const analyzeForm = document.querySelector('form') || document.getElementById('analyze-form');
    if (!analyzeForm) return;

    // Intercept form submission
    const originalSubmit = analyzeForm.onsubmit;

    analyzeForm.onsubmit = async function(e) {
      e.preventDefault();

      // Get form data
      const formData = new FormData(this);

      try {
        // Show loading
        const status = document.getElementById('status');
        if (status) status.textContent = 'Analyzing...';

        // Send to server
        const response = await fetch('/api/analyze', {
          method: 'POST',
          body: formData
        });

        if (!response.ok) {
          throw new Error(`Analysis failed: ${response.status}`);
        }

        const result = await response.json();

        // Hide loading
        if (status) status.textContent = '';

        // Show results
        if (window.analysisResultsDisplay) {
          window.analysisResultsDisplay.showResults(result);

          // Scroll to results
          setTimeout(() => {
            const container = document.getElementById('analysis-results-container');
            if (container) {
              container.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }, 100);
        }

      } catch (error) {
        console.error('Analysis error:', error);
        const status = document.getElementById('status');
        if (status) status.textContent = 'Error: ' + error.message;
      }

      return false;
    };
  }

  // Setup when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupAnalyzeIntegration);
  } else {
    setupAnalyzeIntegration();
  }
})();
