import { configureStore, ThunkAction, Action } from '@reduxjs/toolkit';
import { persistStore, persistReducer, FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER } from 'redux-persist';
import AsyncStorage from '@react-native-async-storage/async-storage';

import authReducer from './slices/authSlice';
import gradingReducer from './slices/gradingSlice';
import collectionReducer from './slices/collectionSlice';
import marketReducer from './slices/marketSlice';
import portfolioReducer from './slices/portfolioSlice';
import syncReducer from './slices/syncSlice';
import notificationsReducer from './slices/notificationsSlice';

// Persist configuration
const persistConfig = {
  key: 'root',
  version: 1,
  storage: AsyncStorage,
  blacklist: ['sync', 'notifications'], // Don't persist sync state or notifications
};

const authPersistConfig = {
  key: 'auth',
  version: 1,
  storage: AsyncStorage,
};

// Create persisted reducers
const persistedAuthReducer = persistReducer(authPersistConfig, authReducer);
const persistedRootReducer = persistReducer(persistConfig, (state, action) => {
  return {
    auth: persistedAuthReducer(state?.auth, action),
    grading: gradingReducer(state?.grading, action),
    collection: collectionReducer(state?.collection, action),
    market: marketReducer(state?.market, action),
    portfolio: portfolioReducer(state?.portfolio, action),
    sync: syncReducer(state?.sync, action),
    notifications: notificationsReducer(state?.notifications, action),
  };
});

export const store = configureStore({
  reducer: persistedRootReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
        ignoredActionPaths: ['payload.timestamp', 'payload.createdAt', 'payload.updatedAt'],
        ignoredPaths: ['auth.user.createdAt', 'sync.lastSyncTime'],
      },
    }),
});

export const persistor = persistStore(store);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export type AppThunk<ReturnType = void> = ThunkAction<ReturnType, RootState, unknown, Action<string>>;
