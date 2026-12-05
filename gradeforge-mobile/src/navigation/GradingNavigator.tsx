import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import GradingWorkflowScreen from '../screens/grading/GradingWorkflowScreen';
import CardIdentificationScreen from '../screens/grading/CardIdentificationScreen';
import ImageCaptureScreen from '../screens/grading/ImageCaptureScreen';
import CardAnalysisScreen from '../screens/grading/CardAnalysisScreen';
import AnalysisProgressScreen from '../screens/grading/AnalysisProgressScreen';
import GradingReportScreen from '../screens/grading/GradingReportScreen';

const Stack = createNativeStackNavigator();

export default function GradingNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        animationEnabled: true,
      }}
    >
      <Stack.Screen name="GradingWorkflowHome" component={GradingWorkflowScreen} />
      <Stack.Screen name="CardIdentification" component={CardIdentificationScreen} />
      <Stack.Screen name="ImageCapture" component={ImageCaptureScreen} />
      <Stack.Screen name="CardAnalysis" component={CardAnalysisScreen} />
      <Stack.Screen name="AnalysisProgress" component={AnalysisProgressScreen} />
      <Stack.Screen name="GradingReport" component={GradingReportScreen} />
    </Stack.Navigator>
  );
}
