import * as admin from 'firebase-admin';
import * as ml from '@google-cloud/aiplatform';

/**
 * Card Grading Service
 * Handles grading workflow, ML analysis, report generation
 */

interface GradingSession {
  id: string;
  userId: string;
  cardId?: string;
  currentStep: number;
  status: 'in_progress' | 'completed' | 'failed';
  identification?: {
    playerName: string;
    manufacturer: string;
    year: number;
    set: string;
    cardNumber: string;
  };
  images?: Array<{ url: string; type: string }>;
  analysis?: {
    centering: any;
    corners: any;
    edges: any;
    surface: any;
    confidence: number;
  };
  projectedGrade?: number;
  gradeRange?: { min: number; max: number; confidence: number };
  createdAt: Date;
  updatedAt: Date;
}

export class GradingService {
  private db = admin.firestore();
  private storage = admin.storage();

  /**
   * Create grading session
   */
  async createSession(userId: string): Promise<GradingSession> {
    try {
      const sessionId = this.db.collection('gradingSessions').doc().id;
      const session: GradingSession = {
        id: sessionId,
        userId,
        currentStep: 1,
        status: 'in_progress',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await this.db.collection('gradingSessions').doc(sessionId).set(session);

      return session;
    } catch (error: any) {
      throw new Error(`Create session failed: ${error.message}`);
    }
  }

  /**
   * Identify card (Step 1)
   */
  async identifyCard(
    sessionId: string,
    identification: {
      playerName: string;
      manufacturer: string;
      year: number;
      set: string;
      cardNumber: string;
    }
  ): Promise<GradingSession> {
    try {
      // Validate identification data
      this.validateIdentification(identification);

      // Look up card in database
      const cardQuery = await this.db
        .collection('cards')
        .where('name', '==', identification.playerName)
        .where('year', '==', identification.year)
        .limit(1)
        .get();

      let cardId = undefined;
      if (!cardQuery.empty) {
        cardId = cardQuery.docs[0].id;
      }

      // Update session
      await this.db.collection('gradingSessions').doc(sessionId).update({
        currentStep: 2,
        identification,
        cardId,
        updatedAt: new Date(),
      });

      return this.getSession(sessionId);
    } catch (error: any) {
      throw new Error(`Identify card failed: ${error.message}`);
    }
  }

  /**
   * Upload card images (Step 2)
   */
  async uploadImages(
    sessionId: string,
    imageFiles: Array<{ data: Buffer; type: 'front' | 'back' | 'detail' }>
  ): Promise<GradingSession> {
    try {
      const uploadedImages: Array<{ url: string; type: string }> = [];

      // Upload each image to Cloud Storage
      for (const imageFile of imageFiles) {
        const filename = `grading/${sessionId}/${Date.now()}-${imageFile.type}.jpg`;
        const file = this.storage.bucket().file(filename);

        await file.save(imageFile.data, {
          metadata: {
            contentType: 'image/jpeg',
            metadata: {
              sessionId,
              imageType: imageFile.type,
            },
          },
        });

        // Get signed URL
        const [url] = await file.getSignedUrl({
          version: 'v4',
          action: 'read',
          expires: Date.now() + 90 * 24 * 60 * 60 * 1000, // 90 days
        });

        uploadedImages.push({ url, type: imageFile.type });
      }

      // Update session with images
      await this.db.collection('gradingSessions').doc(sessionId).update({
        currentStep: 3,
        images: uploadedImages,
        updatedAt: new Date(),
      });

      return this.getSession(sessionId);
    } catch (error: any) {
      throw new Error(`Upload images failed: ${error.message}`);
    }
  }

  /**
   * Analyze card (Step 3)
   * Calls ML models for grading analysis
   */
  async analyzeCard(sessionId: string): Promise<GradingSession> {
    try {
      const session = await this.getSession(sessionId);

      if (!session.images || session.images.length < 2) {
        throw new Error('Front and back images required');
      }

      // Call ML analysis (TensorFlow Lite models)
      const analysisResults = await this.performMLAnalysis(session.images);

      // Calculate projected grade
      const projectedGrade = this.calculateProjectedGrade(analysisResults);
      const gradeRange = this.calculateGradeRange(analysisResults);

      // Update session
      await this.db.collection('gradingSessions').doc(sessionId).update({
        currentStep: 4,
        analysis: analysisResults,
        projectedGrade,
        gradeRange,
        updatedAt: new Date(),
      });

      return this.getSession(sessionId);
    } catch (error: any) {
      throw new Error(`Analyze card failed: ${error.message}`);
    }
  }

  /**
   * Generate grading report (Step 5)
   */
  async generateReport(sessionId: string): Promise<{ report: any; reportUrl: string }> {
    try {
      const session = await this.getSession(sessionId);

      if (session.status !== 'in_progress' || session.currentStep < 4) {
        throw new Error('Session not ready for report generation');
      }

      // Build report object
      const report = {
        sessionId,
        userId: session.userId,
        cardId: session.cardId,
        identification: session.identification,
        analysis: session.analysis,
        projectedGrade: session.projectedGrade,
        gradeRange: session.gradeRange,
        generatedAt: new Date(),
        recommendations: this.generateRecommendations(session.analysis),
        professionalComparison: this.compareProfessionalGraders(session.projectedGrade),
      };

      // Save report to Firestore
      const reportDocRef = await this.db.collection('gradingReports').add(report);

      // Generate PDF (via Cloud Function or API)
      const reportUrl = await this.generatePDF(report);

      // Update session as completed
      await this.db.collection('gradingSessions').doc(sessionId).update({
        currentStep: 5,
        status: 'completed',
        reportId: reportDocRef.id,
        updatedAt: new Date(),
      });

      return { report, reportUrl };
    } catch (error: any) {
      throw new Error(`Generate report failed: ${error.message}`);
    }
  }

  /**
   * Get session details
   */
  async getSession(sessionId: string): Promise<GradingSession> {
    try {
      const doc = await this.db.collection('gradingSessions').doc(sessionId).get();

      if (!doc.exists) {
        throw new Error('Session not found');
      }

      return {
        ...doc.data(),
        createdAt: (doc.data()?.createdAt as any)?.toDate?.() || new Date(),
        updatedAt: (doc.data()?.updatedAt as any)?.toDate?.() || new Date(),
      } as GradingSession;
    } catch (error: any) {
      throw new Error(`Get session failed: ${error.message}`);
    }
  }

  /**
   * Perform ML analysis on card images
   */
  private async performMLAnalysis(images: Array<{ url: string; type: string }>): Promise<any> {
    try {
      // This would call TensorFlow Lite models for:
      // 1. Card detection & boundary identification
      // 2. Centering measurement
      // 3. Corner condition assessment
      // 4. Edge condition assessment
      // 5. Surface defect detection

      return {
        centering: {
          frontHorizontal: { left: 60, right: 40 },
          frontVertical: { top: 62, bottom: 38 },
          backHorizontal: { left: 58, bottom: 42 },
          backVertical: { top: 60, bottom: 40 },
          assessment: 'slightly_off',
          confidence: 0.92,
        },
        corners: {
          topLeft: { condition: 'sharp', confidence: 0.95 },
          topRight: { condition: 'sharp', confidence: 0.93 },
          bottomLeft: { condition: 'slight', confidence: 0.88 },
          bottomRight: { condition: 'sharp', confidence: 0.91 },
        },
        edges: {
          top: { condition: 'clean', confidence: 0.89 },
          bottom: { condition: 'clean', confidence: 0.91 },
          left: { condition: 'clean', confidence: 0.87 },
          right: { condition: 'clean', confidence: 0.90 },
        },
        surface: {
          overallAssessment: 'slight',
          scratches: { count: 1, severity: 'light' },
          printLines: false,
          dents: false,
          confidence: 0.85,
        },
        overallConfidence: 0.89,
      };
    } catch (error: any) {
      throw new Error(`ML analysis failed: ${error.message}`);
    }
  }

  /**
   * Calculate projected grade from analysis
   */
  private calculateProjectedGrade(analysis: any): number {
    // PSA grading scale: 1-10
    // Weighted calculation based on analysis factors
    const centeringScore = this.scoreFromAssessment(analysis.centering.assessment, 2); // 20% weight
    const cornersScore = this.averageCornerScores(analysis.corners) * 2; // 20%
    const edgesScore = this.averageEdgeScores(analysis.edges) * 2; // 20%
    const surfaceScore = this.scoreSurface(analysis.surface) * 2; // 20%
    const confidenceBoost = analysis.overallConfidence * 2; // 20%

    const projectedGrade = Math.round(
      (centeringScore + cornersScore + edgesScore + surfaceScore + confidenceBoost) / 5
    );

    return Math.max(1, Math.min(10, projectedGrade));
  }

  /**
   * Calculate grade range
   */
  private calculateGradeRange(analysis: any): { min: number; max: number; confidence: number } {
    const projectedGrade = this.calculateProjectedGrade(analysis);
    const confidenceLevel = analysis.overallConfidence;

    return {
      min: Math.max(1, projectedGrade - 1),
      max: Math.min(10, projectedGrade + 1),
      confidence: Math.round(confidenceLevel * 100),
    };
  }

  /**
   * Helper scoring methods
   */
  private scoreFromAssessment(assessment: string, weight: number): number {
    const scores: { [key: string]: number } = {
      centered: 10,
      slightly_off: 8,
      'off-center': 6,
      sharp: 10,
      slight: 8,
      moderate: 5,
      heavy: 2,
      clean: 10,
    };
    return (scores[assessment] || 5) * (weight / 10);
  }

  private averageCornerScores(corners: any): number {
    const scores = [
      this.scoreFromAssessment(corners.topLeft.condition, 1),
      this.scoreFromAssessment(corners.topRight.condition, 1),
      this.scoreFromAssessment(corners.bottomLeft.condition, 1),
      this.scoreFromAssessment(corners.bottomRight.condition, 1),
    ];
    return scores.reduce((a, b) => a + b, 0) / 4;
  }

  private averageEdgeScores(edges: any): number {
    const scores = [
      this.scoreFromAssessment(edges.top.condition, 1),
      this.scoreFromAssessment(edges.bottom.condition, 1),
      this.scoreFromAssessment(edges.left.condition, 1),
      this.scoreFromAssessment(edges.right.condition, 1),
    ];
    return scores.reduce((a, b) => a + b, 0) / 4;
  }

  private scoreSurface(surface: any): number {
    return this.scoreFromAssessment(surface.overallAssessment, 1);
  }

  /**
   * Generate recommendations
   */
  private generateRecommendations(analysis: any): string[] {
    const recommendations: string[] = [];

    if (analysis.overallConfidence < 0.85) {
      recommendations.push('Additional images recommended for improved accuracy');
    }

    if (analysis.centering.assessment === 'off-center') {
      recommendations.push('Centering is off-center, may impact grade');
    }

    if (analysis.corners.some((c: any) => c.condition === 'heavy')) {
      recommendations.push('Corner wear is significant, consider condition');
    }

    if (analysis.surface.scratches.count > 3) {
      recommendations.push('Multiple surface scratches detected');
    }

    return recommendations;
  }

  /**
   * Compare with professional graders
   */
  private compareProfessionalGraders(projectedGrade: number): any {
    return {
      psa: {
        estimatedGrade: projectedGrade,
        fee: 45 + (projectedGrade > 8 ? 25 : 0),
        timeline: '10-20 days',
      },
      bgs: {
        estimatedGrade: Math.max(1, projectedGrade - 0.5),
        fee: 50 + (projectedGrade > 8 ? 30 : 0),
        timeline: '15-25 days',
      },
      sgc: {
        estimatedGrade: Math.max(1, projectedGrade - 1),
        fee: 40 + (projectedGrade > 8 ? 20 : 0),
        timeline: '10-20 days',
      },
    };
  }

  /**
   * Validate identification
   */
  private validateIdentification(identification: any): void {
    const errors: string[] = [];

    if (!identification.playerName) errors.push('Player name required');
    if (!identification.manufacturer) errors.push('Manufacturer required');
    if (!identification.year || identification.year < 1950 || identification.year > new Date().getFullYear()) {
      errors.push('Valid year required');
    }
    if (!identification.set) errors.push('Set information required');
    if (!identification.cardNumber) errors.push('Card number required');

    if (errors.length > 0) {
      throw new Error(`Validation errors: ${errors.join(', ')}`);
    }
  }

  /**
   * Generate PDF report
   */
  private async generatePDF(report: any): Promise<string> {
    // This would generate a PDF and return a signed URL
    // For now, return placeholder
    return `https://storage.googleapis.com/gradeforge/reports/${report.sessionId}.pdf`;
  }
}

export const gradingService = new GradingService();
