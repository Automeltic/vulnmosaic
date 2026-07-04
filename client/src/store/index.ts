import { configureStore } from '@reduxjs/toolkit';
import vulnerabilitiesReducer from './slices/vulnerabilitiesSlice';
import repositoriesReducer from './slices/repositoriesSlice';
import webhooksReducer from './slices/webhooksSlice';
import analyticsReducer from './slices/analyticsSlice';
import authReducer from './slices/authSlice';

export const store = configureStore({
  reducer: {
    vulnerabilities: vulnerabilitiesReducer,
    repositories: repositoriesReducer,
    webhooks: webhooksReducer,
    analytics: analyticsReducer,
    auth: authReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
