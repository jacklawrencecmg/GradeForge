import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialIcons } from '@expo/vector-icons';

import GradingNavigator from './GradingNavigator';
import CollectionScreen from '../screens/collection/CollectionScreen';
import MarketScreen from '../screens/market/MarketScreen';
import PortfolioScreen from '../screens/portfolio/PortfolioScreen';
import SettingsScreen from '../screens/settings/SettingsScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const GradingStack = () => (
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
      animationEnabled: true,
    }}
  >
    <Stack.Screen name="GradingWorkflow" component={GradingNavigator} />
  </Stack.Navigator>
);

const CollectionStack = () => (
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
      animationEnabled: true,
    }}
  >
    <Stack.Screen name="CollectionHome" component={CollectionScreen} />
  </Stack.Navigator>
);

const MarketStack = () => (
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
      animationEnabled: true,
    }}
  >
    <Stack.Screen name="MarketHome" component={MarketScreen} />
  </Stack.Navigator>
);

const PortfolioStack = () => (
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
      animationEnabled: true,
    }}
  >
    <Stack.Screen name="PortfolioHome" component={PortfolioScreen} />
  </Stack.Navigator>
);

const SettingsStack = () => (
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
      animationEnabled: true,
    }}
  >
    <Stack.Screen name="SettingsHome" component={SettingsScreen} />
  </Stack.Navigator>
);

export const MainNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: string = '';

          if (route.name === 'GradingTab') {
            iconName = focused ? 'grade' : 'grade';
          } else if (route.name === 'CollectionTab') {
            iconName = focused ? 'collections' : 'collections';
          } else if (route.name === 'MarketTab') {
            iconName = focused ? 'trending-up' : 'trending-up';
          } else if (route.name === 'PortfolioTab') {
            iconName = focused ? 'pie-chart' : 'pie-chart';
          } else if (route.name === 'SettingsTab') {
            iconName = focused ? 'settings' : 'settings';
          }

          return <MaterialIcons name={iconName as any} size={size} color={color} />;
        },
        tabBarActiveTintColor: '#6366f1',
        tabBarInactiveTintColor: '#6b7280',
        tabBarStyle: {
          borderTopWidth: 1,
          borderTopColor: '#e5e7eb',
          paddingBottom: 5,
          height: 60,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          marginTop: -5,
        },
      })}
    >
      <Tab.Screen
        name="GradingTab"
        component={GradingStack}
        options={{
          tabBarLabel: 'Grade',
          animationEnabled: true,
        }}
      />
      <Tab.Screen
        name="CollectionTab"
        component={CollectionStack}
        options={{
          tabBarLabel: 'Collection',
          animationEnabled: true,
        }}
      />
      <Tab.Screen
        name="MarketTab"
        component={MarketStack}
        options={{
          tabBarLabel: 'Market',
          animationEnabled: true,
        }}
      />
      <Tab.Screen
        name="PortfolioTab"
        component={PortfolioStack}
        options={{
          tabBarLabel: 'Portfolio',
          animationEnabled: true,
        }}
      />
      <Tab.Screen
        name="SettingsTab"
        component={SettingsStack}
        options={{
          tabBarLabel: 'Settings',
          animationEnabled: true,
        }}
      />
    </Tab.Navigator>
  );
};
