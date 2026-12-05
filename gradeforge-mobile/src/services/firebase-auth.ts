import { initializeApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
  signInWithCredential,
  GoogleAuthProvider,
  OAuthProvider,
  UserCredential,
} from 'firebase/auth';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import { GoogleSignIn } from 'react-native-google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';

import { User } from '../../types/common';

let auth: Auth;

// Firebase configuration - should be loaded from env
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const initializeFirebaseAuth = () => {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  return auth;
};

export const getAuthInstance = () => auth;

// Email/Password Authentication
export const loginWithEmail = async (email: string, password: string) => {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const token = await userCredential.user.getIdToken();
    const user = mapFirebaseUserToUser(userCredential.user);

    // Store token securely
    await SecureStore.setItemAsync('gradeforge_token', token);

    return { user, token };
  } catch (error) {
    throw new Error(`Email login failed: ${error}`);
  }
};

export const registerWithEmail = async (email: string, password: string, displayName: string) => {
  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);

    // Update profile with display name
    await updateProfile(userCredential.user, { displayName });

    const token = await userCredential.user.getIdToken();
    const user = mapFirebaseUserToUser(userCredential.user);

    // Store token securely
    await SecureStore.setItemAsync('gradeforge_token', token);

    return { user, token };
  } catch (error) {
    throw new Error(`Email registration failed: ${error}`);
  }
};

// Google Authentication
export const loginWithGoogle = async () => {
  try {
    // Initialize Google Sign-In
    await GoogleSignIn.signInSilently();
    const signInResult = await GoogleSignIn.signIn();

    if (!signInResult.idToken) {
      throw new Error('No ID token from Google sign in');
    }

    const credential = GoogleAuthProvider.credential(signInResult.idToken);
    const userCredential = await signInWithCredential(auth, credential);

    const token = await userCredential.user.getIdToken();
    const user = mapFirebaseUserToUser(userCredential.user);

    await SecureStore.setItemAsync('gradeforge_token', token);

    return { user, token };
  } catch (error) {
    throw new Error(`Google login failed: ${error}`);
  }
};

// Apple Authentication
export const loginWithApple = async () => {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });

    if (!credential.identityToken) {
      throw new Error('No identity token from Apple sign in');
    }

    const provider = new OAuthProvider('apple.com');
    const oauthCredential = provider.credential({
      idToken: credential.identityToken,
      rawNonce: credential.nonce,
    });

    const userCredential = await signInWithCredential(auth, oauthCredential);

    const token = await userCredential.user.getIdToken();
    const user = mapFirebaseUserToUser(userCredential.user);

    await SecureStore.setItemAsync('gradeforge_token', token);

    return { user, token };
  } catch (error) {
    throw new Error(`Apple login failed: ${error}`);
  }
};

// Biometric Authentication
export const loginWithBiometric = async () => {
  try {
    // Check if biometric is available
    const isAvailable = await LocalAuthentication.hasHardwareAsync();
    if (!isAvailable) {
      throw new Error('Biometric not available on this device');
    }

    // Check enrolled biometrics
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    if (!enrolled) {
      throw new Error('No biometric enrolled');
    }

    // Authenticate with biometric
    const result = await LocalAuthentication.authenticateAsync({
      disableDeviceFallback: false,
      reason: 'Authenticate to access GradeForge',
    });

    if (!result.success) {
      throw new Error('Biometric authentication failed');
    }

    // Retrieve stored credentials and login
    const storedEmail = await SecureStore.getItemAsync('gradeforge_email');
    const storedPassword = await SecureStore.getItemAsync('gradeforge_password');

    if (!storedEmail || !storedPassword) {
      throw new Error('No stored credentials for biometric login');
    }

    return loginWithEmail(storedEmail, storedPassword);
  } catch (error) {
    throw new Error(`Biometric login failed: ${error}`);
  }
};

// Token Management
export const refreshToken = async () => {
  try {
    if (!auth.currentUser) {
      throw new Error('No current user');
    }

    const token = await auth.currentUser.getIdToken(true);
    await SecureStore.setItemAsync('gradeforge_token', token);

    return token;
  } catch (error) {
    throw new Error(`Token refresh failed: ${error}`);
  }
};

export const getStoredToken = async () => {
  try {
    return await SecureStore.getItemAsync('gradeforge_token');
  } catch (error) {
    console.warn('Could not retrieve stored token:', error);
    return null;
  }
};

// User Profile Management
export const updateUserProfile = async ({ displayName, photoURL }: { displayName?: string; photoURL?: string }) => {
  try {
    if (!auth.currentUser) {
      throw new Error('No current user');
    }

    await updateProfile(auth.currentUser, { displayName, photoURL });
    return mapFirebaseUserToUser(auth.currentUser);
  } catch (error) {
    throw new Error(`Profile update failed: ${error}`);
  }
};

// Logout
export const logout = async () => {
  try {
    await signOut(auth);
    await SecureStore.deleteItemAsync('gradeforge_token');
  } catch (error) {
    throw new Error(`Logout failed: ${error}`);
  }
};

// Helper function to map Firebase user to our User type
const mapFirebaseUserToUser = (firebaseUser: any): User => {
  return {
    id: firebaseUser.uid,
    email: firebaseUser.email || '',
    displayName: firebaseUser.displayName || 'User',
    photoURL: firebaseUser.photoURL || undefined,
    createdAt: firebaseUser.metadata?.creationTime || new Date(),
    preferences: {
      theme: 'dark',
      language: 'en',
      currency: 'USD',
      notifications: true,
      offlineMode: true,
      biometricEnabled: false,
    },
  };
};
