import * as admin from 'firebase-admin';
import * as crypto from 'crypto';
import { Response } from 'express';

/**
 * Authentication Service
 * Handles user auth, token management, profile operations
 */

interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  provider: string;
  createdAt: Date;
}

interface UserProfile {
  userId: string;
  email: string;
  displayName: string;
  photoURL?: string;
  bio?: string;
  location?: string;
  website?: string;
  preferences: {
    theme: string;
    language: string;
    currency: string;
    notifications: boolean;
    offlineMode: boolean;
  };
  subscription: {
    plan: string;
    status: string;
    startDate: Date;
    renewalDate?: Date;
  };
  reputation: {
    sellerScore: number;
    buyerScore: number;
    level: string;
    totalSales: number;
    completionRate: number;
    avgRating: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

export class AuthService {
  private db = admin.firestore();
  private auth = admin.auth();

  /**
   * Register user with email & password
   */
  async registerWithEmail(
    email: string,
    password: string,
    displayName: string
  ): Promise<{ user: AuthUser; token: string }> {
    try {
      // Create Firebase user
      const userRecord = await this.auth.createUser({
        email,
        password,
        displayName,
      });

      // Create user profile in Firestore
      const userProfile: UserProfile = {
        userId: userRecord.uid,
        email,
        displayName,
        preferences: {
          theme: 'dark',
          language: 'en',
          currency: 'USD',
          notifications: true,
          offlineMode: true,
        },
        subscription: {
          plan: 'free',
          status: 'active',
          startDate: new Date(),
        },
        reputation: {
          sellerScore: 0,
          buyerScore: 0,
          level: 'new',
          totalSales: 0,
          completionRate: 0,
          avgRating: 0,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await this.db.collection('users').doc(userRecord.uid).set(userProfile);

      // Generate custom token
      const token = await this.auth.createCustomToken(userRecord.uid);

      // Send welcome email (via Cloud Function)
      await this.sendWelcomeEmail(email, displayName);

      return {
        user: {
          uid: userRecord.uid,
          email: userRecord.email,
          displayName: userRecord.displayName || '',
          photoURL: userRecord.photoURL,
          provider: 'email',
          createdAt: new Date(userRecord.metadata.creationTime),
        },
        token,
      };
    } catch (error: any) {
      throw new Error(`Registration failed: ${error.message}`);
    }
  }

  /**
   * Authenticate with email & password
   */
  async loginWithEmail(email: string, password: string): Promise<string> {
    try {
      // Note: This should be done client-side with Firebase SDK
      // This is for reference only
      const user = await this.auth.getUserByEmail(email);
      const token = await this.auth.createCustomToken(user.uid);
      return token;
    } catch (error: any) {
      throw new Error(`Login failed: ${error.message}`);
    }
  }

  /**
   * Verify OAuth token from Google/Apple
   */
  async verifyOAuthToken(token: string, provider: 'google' | 'apple'): Promise<{ user: AuthUser; token: string }> {
    try {
      // Verify token with Firebase
      const decodedToken = await this.auth.verifyIdToken(token);

      // Check if user exists
      let userRecord;
      try {
        userRecord = await this.auth.getUser(decodedToken.uid);
      } catch (error) {
        // Create user if doesn't exist
        userRecord = await this.auth.createUser({
          uid: decodedToken.uid,
          email: decodedToken.email,
          displayName: decodedToken.name,
          photoURL: decodedToken.picture,
        });

        // Create user profile
        const userProfile: UserProfile = {
          userId: userRecord.uid,
          email: userRecord.email,
          displayName: userRecord.displayName || '',
          photoURL: userRecord.photoURL,
          preferences: {
            theme: 'dark',
            language: 'en',
            currency: 'USD',
            notifications: true,
            offlineMode: true,
          },
          subscription: {
            plan: 'free',
            status: 'active',
            startDate: new Date(),
          },
          reputation: {
            sellerScore: 0,
            buyerScore: 0,
            level: 'new',
            totalSales: 0,
            completionRate: 0,
            avgRating: 0,
          },
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await this.db.collection('users').doc(userRecord.uid).set(userProfile);
      }

      // Generate custom token
      const customToken = await this.auth.createCustomToken(userRecord.uid);

      return {
        user: {
          uid: userRecord.uid,
          email: userRecord.email || '',
          displayName: userRecord.displayName || '',
          photoURL: userRecord.photoURL,
          provider,
          createdAt: new Date(userRecord.metadata.creationTime),
        },
        token: customToken,
      };
    } catch (error: any) {
      throw new Error(`OAuth verification failed: ${error.message}`);
    }
  }

  /**
   * Get current user profile
   */
  async getUserProfile(userId: string): Promise<UserProfile> {
    try {
      const doc = await this.db.collection('users').doc(userId).get();

      if (!doc.exists) {
        throw new Error('User not found');
      }

      return doc.data() as UserProfile;
    } catch (error: any) {
      throw new Error(`Get profile failed: ${error.message}`);
    }
  }

  /**
   * Update user profile
   */
  async updateUserProfile(userId: string, updates: Partial<UserProfile>): Promise<UserProfile> {
    try {
      const updateData = {
        ...updates,
        updatedAt: new Date(),
      };

      await this.db.collection('users').doc(userId).update(updateData);

      return this.getUserProfile(userId);
    } catch (error: any) {
      throw new Error(`Update profile failed: ${error.message}`);
    }
  }

  /**
   * Change password
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    try {
      // Note: This requires client-side password change via Firebase SDK
      // Server-side verification of current password is not recommended
      await this.auth.updateUser(userId, {
        password: newPassword,
      });
    } catch (error: any) {
      throw new Error(`Change password failed: ${error.message}`);
    }
  }

  /**
   * Reset password with token
   */
  async resetPassword(email: string): Promise<void> {
    try {
      const link = await this.auth.generatePasswordResetLink(email);

      // Send email with reset link (via SendGrid or similar)
      await this.sendPasswordResetEmail(email, link);
    } catch (error: any) {
      throw new Error(`Reset password failed: ${error.message}`);
    }
  }

  /**
   * Delete user account
   */
  async deleteAccount(userId: string): Promise<void> {
    try {
      // Archive user data first (for compliance)
      const userDoc = await this.db.collection('users').doc(userId).get();
      if (userDoc.exists) {
        await this.db.collection('archived_users').doc(userId).set({
          ...userDoc.data(),
          archivedAt: new Date(),
        });
      }

      // Delete from Firebase Auth
      await this.auth.deleteUser(userId);

      // Mark as deleted in Firestore (soft delete)
      await this.db.collection('users').doc(userId).update({
        deletedAt: new Date(),
        email: `deleted-${Date.now()}@gradeforge.com`,
        displayName: 'Deleted User',
      });

      // Send confirmation email
      await this.sendAccountDeletedEmail(userDoc.data()?.email);
    } catch (error: any) {
      throw new Error(`Delete account failed: ${error.message}`);
    }
  }

  /**
   * Verify email
   */
  async sendEmailVerification(userId: string): Promise<void> {
    try {
      const user = await this.auth.getUser(userId);
      if (user.email) {
        const link = await this.auth.generateEmailVerificationLink(user.email);
        await this.sendEmailVerificationEmail(user.email, link);
      }
    } catch (error: any) {
      throw new Error(`Send verification email failed: ${error.message}`);
    }
  }

  /**
   * Create API key for user
   */
  async createApiKey(userId: string, name: string, permissions: string[]): Promise<string> {
    try {
      const apiKey = crypto.randomBytes(32).toString('hex');
      const hashedKey = crypto.createHash('sha256').update(apiKey).digest('hex');

      await this.db.collection('apiKeys').doc(hashedKey).set({
        userId,
        name,
        key: hashedKey,
        permissions,
        isActive: true,
        createdAt: new Date(),
        lastUsed: null,
        expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
      });

      return apiKey;
    } catch (error: any) {
      throw new Error(`Create API key failed: ${error.message}`);
    }
  }

  /**
   * Verify API key
   */
  async verifyApiKey(apiKey: string): Promise<{ userId: string; permissions: string[] } | null> {
    try {
      const hashedKey = crypto.createHash('sha256').update(apiKey).digest('hex');
      const doc = await this.db.collection('apiKeys').doc(hashedKey).get();

      if (!doc.exists) {
        return null;
      }

      const data = doc.data();
      if (!data.isActive || (data.expiresAt && data.expiresAt < new Date())) {
        return null;
      }

      // Update last used
      await doc.ref.update({ lastUsed: new Date() });

      return {
        userId: data.userId,
        permissions: data.permissions,
      };
    } catch (error: any) {
      throw new Error(`Verify API key failed: ${error.message}`);
    }
  }

  /**
   * Email helper methods
   */
  private async sendWelcomeEmail(email: string, displayName: string): Promise<void> {
    // This would call SendGrid or similar email service
    console.log(`Sending welcome email to ${email}`);
  }

  private async sendPasswordResetEmail(email: string, resetLink: string): Promise<void> {
    console.log(`Sending password reset email to ${email}`);
  }

  private async sendAccountDeletedEmail(email: string | undefined): Promise<void> {
    if (email) console.log(`Sending account deleted confirmation to ${email}`);
  }

  private async sendEmailVerificationEmail(email: string, verificationLink: string): Promise<void> {
    console.log(`Sending verification email to ${email}`);
  }
}

export const authService = new AuthService();
