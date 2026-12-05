import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  GradingSession,
  Card,
  Collection,
  PriceData,
  PriceAlert,
  TrendData,
  PortfolioMetrics,
  SyncQueueItem,
  SyncState,
  Notification,
  CollectionFilters,
  CardAnalysis,
} from '../../types/common';

// ============ GRADING SLICE ============
interface GradingState {
  currentSession: GradingSession | null;
  workflows: GradingSession[];
  isAnalyzing: boolean;
  progress: number;
  currentStage: string;
  error: string | null;
}

const initialGradingState: GradingState = {
  currentSession: null,
  workflows: [],
  isAnalyzing: false,
  progress: 0,
  currentStage: '',
  error: null,
};

const gradingSlice = createSlice({
  name: 'grading',
  initialState: initialGradingState,
  reducers: {
    startGradingSession: (state, action: PayloadAction<GradingSession>) => {
      state.currentSession = action.payload;
      state.isAnalyzing = false;
      state.progress = 0;
      state.error = null;
    },
    updateGradingProgress: (state, action: PayloadAction<{ progress: number; stage: string }>) => {
      if (state.currentSession) {
        state.progress = action.payload.progress;
        state.currentStage = action.payload.stage;
      }
    },
    startAnalysis: (state) => {
      state.isAnalyzing = true;
      state.progress = 0;
    },
    completeAnalysis: (state, action: PayloadAction<CardAnalysis>) => {
      state.isAnalyzing = false;
      state.progress = 100;
      if (state.currentSession) {
        state.currentSession.analysis = action.payload;
        state.currentSession.status = 'completed';
      }
    },
    failAnalysis: (state, action: PayloadAction<string>) => {
      state.isAnalyzing = false;
      state.error = action.payload;
      if (state.currentSession) {
        state.currentSession.status = 'failed';
      }
    },
    clearSession: (state) => {
      state.currentSession = null;
      state.progress = 0;
      state.currentStage = '';
    },
  },
});

// ============ COLLECTION SLICE ============
interface CollectionState {
  cards: Card[];
  selectedCard: Card | null;
  isLoading: boolean;
  filters: CollectionFilters;
  error: string | null;
  totalValue: number;
}

const initialCollectionState: CollectionState = {
  cards: [],
  selectedCard: null,
  isLoading: false,
  filters: {},
  error: null,
  totalValue: 0,
};

const collectionSlice = createSlice({
  name: 'collection',
  initialState: initialCollectionState,
  reducers: {
    setCards: (state, action: PayloadAction<Card[]>) => {
      state.cards = action.payload;
      state.totalValue = action.payload.reduce((sum, card) => sum + (card.value || 0), 0);
    },
    addCard: (state, action: PayloadAction<Card>) => {
      state.cards.push(action.payload);
      state.totalValue += action.payload.value || 0;
    },
    updateCard: (state, action: PayloadAction<Card>) => {
      const index = state.cards.findIndex((c) => c.id === action.payload.id);
      if (index !== -1) {
        const oldValue = state.cards[index].value || 0;
        state.cards[index] = action.payload;
        state.totalValue = state.totalValue - oldValue + (action.payload.value || 0);
      }
    },
    removeCard: (state, action: PayloadAction<string>) => {
      const index = state.cards.findIndex((c) => c.id === action.payload);
      if (index !== -1) {
        state.totalValue -= state.cards[index].value || 0;
        state.cards.splice(index, 1);
      }
    },
    selectCard: (state, action: PayloadAction<Card | null>) => {
      state.selectedCard = action.payload;
    },
    setFilters: (state, action: PayloadAction<CollectionFilters>) => {
      state.filters = action.payload;
    },
    setIsLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
  },
});

// ============ MARKET SLICE ============
interface MarketState {
  prices: PriceData[];
  trends: TrendData[];
  alerts: PriceAlert[];
  lastUpdated: Date | null;
  isLoading: boolean;
  error: string | null;
}

const initialMarketState: MarketState = {
  prices: [],
  trends: [],
  alerts: [],
  lastUpdated: null,
  isLoading: false,
  error: null,
};

const marketSlice = createSlice({
  name: 'market',
  initialState: initialMarketState,
  reducers: {
    setPrices: (state, action: PayloadAction<PriceData[]>) => {
      state.prices = action.payload;
      state.lastUpdated = new Date();
    },
    setTrends: (state, action: PayloadAction<TrendData[]>) => {
      state.trends = action.payload;
    },
    setAlerts: (state, action: PayloadAction<PriceAlert[]>) => {
      state.alerts = action.payload;
    },
    addAlert: (state, action: PayloadAction<PriceAlert>) => {
      state.alerts.push(action.payload);
    },
    removeAlert: (state, action: PayloadAction<string>) => {
      state.alerts = state.alerts.filter((a) => a.id !== action.payload);
    },
    setIsLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
  },
});

// ============ PORTFOLIO SLICE ============
interface PortfolioState {
  metrics: PortfolioMetrics | null;
  isLoading: boolean;
  error: string | null;
}

const initialPortfolioState: PortfolioState = {
  metrics: null,
  isLoading: false,
  error: null,
};

const portfolioSlice = createSlice({
  name: 'portfolio',
  initialState: initialPortfolioState,
  reducers: {
    setMetrics: (state, action: PayloadAction<PortfolioMetrics>) => {
      state.metrics = action.payload;
    },
    setIsLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
  },
});

// ============ SYNC SLICE ============
const initialSyncState: SyncState = {
  isSyncing: false,
  lastSyncTime: undefined,
  pendingOperations: 0,
  isOnline: true,
  error: undefined,
};

const syncSlice = createSlice({
  name: 'sync',
  initialState: initialSyncState,
  reducers: {
    startSync: (state) => {
      state.isSyncing = true;
      state.error = undefined;
    },
    completeSync: (state) => {
      state.isSyncing = false;
      state.lastSyncTime = new Date();
      state.pendingOperations = 0;
      state.error = undefined;
    },
    failSync: (state, action: PayloadAction<string>) => {
      state.isSyncing = false;
      state.error = action.payload;
    },
    setPendingOperations: (state, action: PayloadAction<number>) => {
      state.pendingOperations = action.payload;
    },
    setOnlineStatus: (state, action: PayloadAction<boolean>) => {
      state.isOnline = action.payload;
    },
  },
});

// ============ NOTIFICATIONS SLICE ============
interface NotificationsState {
  messages: Notification[];
  unreadCount: number;
}

const initialNotificationsState: NotificationsState = {
  messages: [],
  unreadCount: 0,
};

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState: initialNotificationsState,
  reducers: {
    addNotification: (state, action: PayloadAction<Notification>) => {
      state.messages.unshift(action.payload);
      if (!action.payload.read) {
        state.unreadCount += 1;
      }
    },
    markAsRead: (state, action: PayloadAction<string>) => {
      const notification = state.messages.find((n) => n.id === action.payload);
      if (notification && !notification.read) {
        notification.read = true;
        state.unreadCount = Math.max(0, state.unreadCount - 1);
      }
    },
    markAllAsRead: (state) => {
      state.messages.forEach((n) => (n.read = true));
      state.unreadCount = 0;
    },
    removeNotification: (state, action: PayloadAction<string>) => {
      state.messages = state.messages.filter((n) => n.id !== action.payload);
    },
    clearNotifications: (state) => {
      state.messages = [];
      state.unreadCount = 0;
    },
  },
});

// Export actions
export const gradingActions = gradingSlice.actions;
export const collectionActions = collectionSlice.actions;
export const marketActions = marketSlice.actions;
export const portfolioActions = portfolioSlice.actions;
export const syncActions = syncSlice.actions;
export const notificationsActions = notificationsSlice.actions;

// Export reducers
export const gradingReducer = gradingSlice.reducer;
export const collectionReducer = collectionSlice.reducer;
export const marketReducer = marketSlice.reducer;
export const portfolioReducer = portfolioSlice.reducer;
export const syncReducer = syncSlice.reducer;
export const notificationsReducer = notificationsSlice.reducer;
