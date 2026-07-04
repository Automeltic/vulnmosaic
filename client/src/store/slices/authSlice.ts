import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { apiKeysApi, ApiKeyResponse } from '../../api/client';

interface AuthState {
  apiKey: string | null;
  apiKeyInfo: ApiKeyResponse | null;
  loading: boolean;
  error: string | null;
}

const initialState: AuthState = {
  apiKey: localStorage.getItem('vulnmosaic_api_key'),
  apiKeyInfo: null,
  loading: false,
  error: null,
};

export const createApiKey = createAsyncThunk(
  'auth/createApiKey',
  async (label: string, { rejectWithValue }) => {
    try {
      const response = await apiKeysApi.create({ label });
      localStorage.setItem('vulnmosaic_api_key', response.data.key);
      return response.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to create API key');
    }
  }
);

export const listApiKeys = createAsyncThunk(
  'auth/listApiKeys',
  async (_, { rejectWithValue }) => {
    try {
      const response = await apiKeysApi.list();
      return response.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to list API keys');
    }
  }
);

export const deleteApiKey = createAsyncThunk(
  'auth/deleteApiKey',
  async (id: string, { rejectWithValue }) => {
    try {
      await apiKeysApi.delete(id);
      return id;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to delete API key');
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setApiKey: (state, action: PayloadAction<string>) => {
      state.apiKey = action.payload;
      localStorage.setItem('vulnmosaic_api_key', action.payload);
    },
    logout: (state) => {
      state.apiKey = null;
      state.apiKeyInfo = null;
      localStorage.removeItem('vulnmosaic_api_key');
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(createApiKey.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(createApiKey.fulfilled, (state, action) => {
        state.loading = false;
        state.apiKey = action.payload.key;
        state.apiKeyInfo = action.payload;
      })
      .addCase(createApiKey.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(listApiKeys.fulfilled, (state, action) => {
        if (state.apiKey) {
          state.apiKeyInfo = action.payload.find((k) => k.key === state.apiKey) || null;
        }
      });
  },
});

export const { setApiKey, logout } = authSlice.actions;
export default authSlice.reducer;
