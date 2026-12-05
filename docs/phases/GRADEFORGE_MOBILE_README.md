# GradeForge Mobile App - Implementation Guide

**Status:** Phase 14 - Foundation Complete ✅
**Framework:** React Native + Expo
**Platforms:** iOS 14+, Android 8+
**Last Updated:** 2024-12-04

---

## Overview

GradeForge Mobile brings AI-powered card grading to native iOS and Android devices. This guide covers the React Native implementation following the architecture specified in `MOBILE_APP_ARCHITECTURE.md`.

---

## Project Structure

```
gradeforge-mobile/
├── src/
│   ├── App.tsx                           # Main app entry point
│   ├── types/
│   │   └── common.ts                     # Shared TypeScript types
│   ├── redux/
│   │   ├── store.ts                      # Redux store configuration
│   │   └── slices/
│   │       ├── authSlice.ts              # Authentication state
│   │       ├── gradingSlice.ts           # Grading workflow state
│   │       ├── collectionSlice.ts        # Collection management
│   │       ├── marketSlice.ts            # Market data
│   │       ├── portfolioSlice.ts         # Portfolio metrics
│   │       ├── syncSlice.ts              # Offline sync state
│   │       └── notificationsSlice.ts     # Notifications
│   ├── navigation/
│   │   ├── RootNavigator.tsx             # Root navigation (auth/app)
│   │   ├── AuthNavigator.tsx             # Auth flow navigation
│   │   ├── MainNavigator.tsx             # Main app tabs
│   │   └── GradingNavigator.tsx          # Grading workflow stack
│   ├── screens/
│   │   ├── auth/
│   │   │   ├── LoginScreen.tsx           # Email/Social login
│   │   │   ├── RegisterScreen.tsx        # Registration form
│   │   │   └── OnboardingScreen.tsx      # Onboarding slides
│   │   ├── grading/
│   │   │   ├── GradingWorkflowScreen.tsx # Main grading interface
│   │   │   ├── CardIdentificationScreen.tsx
│   │   │   ├── ImageCaptureScreen.tsx
│   │   │   ├── CardAnalysisScreen.tsx
│   │   │   ├── AnalysisProgressScreen.tsx
│   │   │   └── GradingReportScreen.tsx
│   │   ├── collection/
│   │   │   ├── CollectionScreen.tsx
│   │   │   ├── CollectionDetailScreen.tsx
│   │   │   ├── CardDetailScreen.tsx
│   │   │   └── AddCardScreen.tsx
│   │   ├── market/
│   │   │   ├── MarketScreen.tsx
│   │   │   ├── MarketComparisonScreen.tsx
│   │   │   ├── PriceAlertsScreen.tsx
│   │   │   └── TrendAnalysisScreen.tsx
│   │   ├── portfolio/
│   │   │   ├── PortfolioScreen.tsx
│   │   │   ├── PerformanceScreen.tsx
│   │   │   └── InsightsScreen.tsx
│   │   └── settings/
│   │       ├── SettingsScreen.tsx
│   │       ├── AccountSettingsScreen.tsx
│   │       ├── PreferencesScreen.tsx
│   │       └── AboutScreen.tsx
│   ├── components/
│   │   ├── common/
│   │   │   ├── Header.tsx
│   │   │   ├── Button.tsx
│   │   │   ├── Card.tsx
│   │   │   ├── Input.tsx
│   │   │   └── Loading.tsx
│   │   ├── grading/
│   │   │   ├── CardScanner.tsx
│   │   │   ├── ProgressIndicator.tsx
│   │   │   ├── ConditionAssessment.tsx
│   │   │   └── GradeDisplay.tsx
│   │   ├── market/
│   │   │   ├── PriceChart.tsx
│   │   │   ├── TrendIndicator.tsx
│   │   │   └── ComparisonCard.tsx
│   │   └── portfolio/
│   │       ├── PortfolioChart.tsx
│   │       ├── AllocationChart.tsx
│   │       └── MetricCard.tsx
│   ├── services/
│   │   ├── firebase/
│   │   │   ├── init.ts                   # Firebase initialization
│   │   │   ├── auth.ts                   # Authentication service
│   │   │   ├── firestore.ts              # Firestore operations
│   │   │   ├── storage.ts                # Cloud Storage
│   │   │   └── messaging.ts              # Push notifications
│   │   ├── ml/
│   │   │   ├── cardDetection.ts
│   │   │   ├── centeringAnalysis.ts
│   │   │   ├── defectDetection.ts
│   │   │   └── gradePredictor.ts
│   │   ├── camera/
│   │   │   ├── cameraService.ts
│   │   │   ├── imageProcessing.ts
│   │   │   └── photoLibrary.ts
│   │   ├── offline/
│   │   │   ├── sqliteService.ts
│   │   │   ├── syncManager.ts
│   │   │   └── queueManager.ts
│   │   ├── api/
│   │   │   ├── gradingAPI.ts
│   │   │   ├── marketAPI.ts
│   │   │   └── portfolioAPI.ts
│   │   └── notifications/
│   │       ├── pushNotifications.ts
│   │       └── localNotifications.ts
│   ├── hooks/
│   │   ├── useAuth.ts
│   │   ├── useGrading.ts
│   │   ├── useCollection.ts
│   │   ├── useMarket.ts
│   │   ├── useSync.ts
│   │   └── useOffline.ts
│   ├── utils/
│   │   ├── validators.ts
│   │   ├── formatters.ts
│   │   ├── calculations.ts
│   │   └── constants.ts
│   └── styles/
│       ├── colors.ts
│       ├── typography.ts
│       ├── spacing.ts
│       └── theme.ts
├── package.json
├── app.json
├── app.config.ts
├── babel.config.js
├── tsconfig.json
└── README.md
```

---

## Setup Instructions

### Prerequisites
- Node.js 18+ and npm 9+
- Expo CLI installed globally: `npm install -g expo-cli`
- iOS: Xcode 14+ (for iOS development)
- Android: Android Studio with Android SDK 8+ (for Android development)

### Installation

1. **Clone repository and install dependencies:**
```bash
cd gradeforge-mobile
npm install
```

2. **Set up environment variables:**
Create `.env` file with Firebase credentials:
```
EXPO_PUBLIC_FIREBASE_API_KEY=your_key
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=your_domain
EXPO_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=your_bucket
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
EXPO_PUBLIC_FIREBASE_APP_ID=your_app_id
```

3. **Start development server:**
```bash
npm start
```

4. **Run on iOS or Android:**
```bash
# iOS
npm run ios

# Android
npm run android

# Web (for testing)
npm run web
```

---

## State Management (Redux)

Redux Toolkit manages global state with these slices:

**Auth Slice:**
- User authentication state
- Login/register/logout actions
- Token management
- Biometric authentication

**Grading Slice:**
- Current grading session
- Analysis progress
- Workflow stages
- Results storage

**Collection Slice:**
- Card collection
- Filters and search
- Card selection
- Total collection value

**Market Slice:**
- Price data
- Trends and analytics
- Price alerts
- Last update timestamp

**Portfolio Slice:**
- Portfolio metrics
- Performance calculations
- Diversification data
- ROI tracking

**Sync Slice:**
- Online/offline status
- Sync progress
- Pending operations
- Last sync time

**Notifications Slice:**
- Notification messages
- Unread count
- Notification actions

---

## Firebase Integration

### Authentication
- Email/Password login and registration
- Google Sign-In (requires Google OAuth)
- Apple Sign-In (iOS only)
- Biometric authentication (Face ID/Touch ID)
- JWT token management with secure storage

### Firestore Collections
```
users/{userId}
  - email, displayName, photoURL
  - preferences (theme, language, notifications)

cards/{cardId}
  - userId, name, manufacturer, year, set
  - images[], analysis{}, grade, value

gradings/{gradingId}
  - userId, cardId, status, results
  - confidence, completedAt
```

### Cloud Storage
- Card images (front, back, details)
- User profile photos
- Analysis result artifacts

### Cloud Messaging
- Price alerts
- Grading completion
- Market updates
- Community interactions

---

## Offline-First Architecture

### Local Storage
**SQLite Database:**
- Cards metadata
- Grading history
- Market data cache
- User preferences
- Sync queue

**AsyncStorage:**
- Authentication tokens (secure)
- User ID
- Last sync time
- Device preferences
- Offline mode flag

### Sync Manager
1. Detects network connectivity changes
2. Retrieves pending operations from sync queue
3. Retries failed operations
4. Pushes local changes to Firestore
5. Pulls remote changes (last-write-wins)
6. Updates local database
7. Notifies user of completion

**Trigger Points:**
- App launch
- Network state change
- Every 5 minutes (background)
- Manual sync action

---

## Camera Integration

### Image Capture Flow
1. User opens camera with alignment guides
2. Real-time focus and quality indicators
3. User captures front, back, and optional detail shots
4. Local image preview and quality check
5. Upload to Firebase Cloud Storage
6. Queue for ML analysis
7. Local backup until synced

### Image Processing
- Orientation correction
- Dimension validation
- JPEG compression (80% quality)
- Blur detection
- Glare detection
- Local caching

---

## ML Analysis Pipeline

### On-Device Analysis (TensorFlow Lite)
- Card detection and boundary identification
- Centering measurement (front/back ratios)
- Corner condition assessment
- Edge condition assessment

### Cloud Analysis
- Advanced defect detection
- Grade prediction
- Confidence scoring
- Professional grader comparison

---

## Navigation Structure

```
RootNavigator (Auth/App switch)
├── AuthNavigator
│   ├── Onboarding
│   ├── Login
│   └── Register
└── MainNavigator (Bottom Tabs)
    ├── Grading Tab
    │   └── GradingNavigator (Stack)
    │       ├── Workflow
    │       ├── Identification
    │       ├── Image Capture
    │       ├── Analysis
    │       ├── Progress
    │       └── Report
    ├── Collection Tab (Stack)
    │   ├── Collection
    │   ├── Details
    │   ├── Card Detail
    │   └── Add Card
    ├── Market Tab (Stack)
    │   ├── Market Dashboard
    │   ├── Comparison
    │   ├── Alerts
    │   └── Trends
    ├── Portfolio Tab (Stack)
    │   ├── Portfolio
    │   ├── Performance
    │   └── Insights
    └── Settings Tab (Stack)
        ├── Settings
        ├── Account
        ├── Preferences
        └── About
```

---

## Development Checklist

### Phase 14.1: Foundation ✅
- [x] Project setup (Expo)
- [x] Navigation structure
- [x] Authentication flow
- [x] Redux configuration
- [x] Firebase setup
- [x] SQLite integration
- [ ] Testing setup

### Phase 14.2: Core Features 🔄
- [ ] Grading workflow screens
- [ ] Camera integration
- [ ] Image processing
- [ ] ML analysis integration
- [ ] Offline storage
- [ ] Sync manager

### Phase 14.3: Polish & Testing
- [ ] UI refinement
- [ ] Performance optimization
- [ ] Automated testing
- [ ] Beta testing
- [ ] Bug fixes
- [ ] Documentation

### Phase 14.4: Launch
- [ ] App Store submission
- [ ] Google Play submission
- [ ] Monitoring setup
- [ ] Support documentation

---

## Performance Targets

| Metric | Target |
|--------|--------|
| App Launch | < 3 seconds |
| Screen Transition | < 300ms |
| Camera Startup | < 500ms |
| Image Processing | < 2 seconds |
| Data Sync | < 5 seconds |
| Battery Drain | < 5% per hour |
| Storage | < 500MB |

---

## Testing

### Unit Tests
```bash
npm test
```

### Integration Tests
```bash
npm run test:integration
```

### E2E Tests
```bash
npm run test:e2e
```

### Type Checking
```bash
npm run type-check
```

### Linting
```bash
npm run lint
```

---

## Building for Production

### iOS (EAS Build)
```bash
npm run build:ios
npm run submit:ios
```

### Android (EAS Build)
```bash
npm run build:android
npm run submit:android
```

---

## Key Dependencies

**Core:**
- React Native 0.73+
- React 18.2+
- Expo 50+
- TypeScript 5+

**Navigation:**
- @react-navigation/native
- @react-navigation/bottom-tabs
- @react-navigation/stack
- react-native-screens
- react-native-gesture-handler

**State Management:**
- @reduxjs/toolkit
- redux
- redux-persist
- react-redux

**Firebase:**
- firebase
- @react-native-firebase/auth
- @react-native-firebase/firestore
- @react-native-firebase/storage
- @react-native-firebase/messaging

**UI & Design:**
- react-native-paper
- nativewind
- tailwindcss
- react-native-reanimated
- lottie-react-native

**Storage & Sync:**
- @react-native-async-storage/async-storage
- react-native-sqlite-storage

**Camera & Media:**
- react-native-camera
- react-native-vision-camera
- expo-camera
- expo-media-library

**ML/Vision:**
- react-native-tensorflow-lite
- react-native-mlkit

**Utilities:**
- axios
- date-fns
- lodash
- uuid

---

## Troubleshooting

### Build Issues
1. Clear cache: `npm start -- --clear`
2. Reinstall pods (iOS): `cd ios && pod install && cd ..`
3. Clear Android build: `cd android && ./gradlew clean && cd ..`

### Firebase Connection
1. Verify credentials in .env
2. Check Firebase console for API enablement
3. Verify app is registered in Firebase Console

### Camera Permissions
1. Grant camera permission in app settings
2. For iOS: Check Info.plist permissions
3. For Android: Check AndroidManifest.xml permissions

---

## Documentation

- **Architecture:** See `MOBILE_APP_ARCHITECTURE.md`
- **Status:** See `PHASE_14_MOBILE_APP_STATUS.md`
- **API Reference:** See backend API documentation

---

## Support

For issues or questions:
1. Check troubleshooting section above
2. Review GitHub issues
3. Contact development team

---

**Last Updated:** 2024-12-04
**Repository:** github.com/jacklawrencecmg/GradeForge
