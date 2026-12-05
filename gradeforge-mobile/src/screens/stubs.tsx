import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

// Stub component for screens not yet fully implemented
const StubScreen = ({ title, description }: any) => (
  <View style={styles.container}>
    <View style={styles.header}>
      <Text style={styles.title}>{title}</Text>
    </View>
    <View style={styles.content}>
      <MaterialIcons name="construction" size={64} color="#6366f1" />
      <Text style={styles.placeholder}>{description}</Text>
      <Text style={styles.status}>This screen is in development</Text>
    </View>
  </View>
);

// AUTH SCREENS
export const RegisterScreen = () => (
  <StubScreen title="Sign Up" description="Create your GradeForge account" />
);

// GRADING SCREENS
export const GradingWorkflowScreen = () => (
  <StubScreen title="Start Grading" description="Begin your card grading workflow" />
);

export const CardIdentificationScreen = () => (
  <StubScreen title="Identify Card" description="Identify the card you want to grade" />
);

export const ImageCaptureScreen = () => (
  <StubScreen title="Capture Images" description="Take photos of your card" />
);

export const CardAnalysisScreen = () => (
  <StubScreen title="Analysis" description="View detailed card analysis" />
);

export const AnalysisProgressScreen = () => (
  <StubScreen title="Processing" description="Analyzing your card..." />
);

export const GradingReportScreen = () => (
  <StubScreen title="Report" description="Your grading report" />
);

// COLLECTION SCREENS
export const CollectionScreen = () => (
  <StubScreen title="My Collection" description="View and manage your cards" />
);

export const CollectionDetailScreen = () => (
  <StubScreen title="Collection Details" description="Collection information" />
);

export const CardDetailScreen = () => (
  <StubScreen title="Card Details" description="Individual card details" />
);

export const AddCardScreen = () => (
  <StubScreen title="Add Card" description="Add a new card to collection" />
);

// MARKET SCREENS
export const MarketScreen = () => (
  <StubScreen title="Market" description="Market trends and pricing" />
);

export const MarketComparisonScreen = () => (
  <StubScreen title="Comparison" description="Compare card prices" />
);

export const PriceAlertsScreen = () => (
  <StubScreen title="Price Alerts" description="Manage price alerts" />
);

export const TrendAnalysisScreen = () => (
  <StubScreen title="Trends" description="Market trend analysis" />
);

// PORTFOLIO SCREENS
export const PortfolioScreen = () => (
  <StubScreen title="Portfolio" description="Your investment portfolio" />
);

export const PerformanceScreen = () => (
  <StubScreen title="Performance" description="Portfolio performance metrics" />
);

export const InsightsScreen = () => (
  <StubScreen title="Insights" description="Portfolio insights and recommendations" />
);

// SETTINGS SCREENS
export const SettingsScreen = () => (
  <StubScreen title="Settings" description="Manage your preferences" />
);

export const AccountSettingsScreen = () => (
  <StubScreen title="Account" description="Account settings" />
);

export const PreferencesScreen = () => (
  <StubScreen title="Preferences" description="Your preferences" />
);

export const AboutScreen = () => (
  <StubScreen title="About" description="About GradeForge" />
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    paddingTop: 60,
    paddingHorizontal: 24,
    paddingBottom: 24,
    backgroundColor: '#f9fafb',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1f2937',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  placeholder: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    marginTop: 20,
    textAlign: 'center',
  },
  status: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 12,
    textAlign: 'center',
  },
});
