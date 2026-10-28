import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { requestJson } from '../api.js';

export const fetchBrands = createAsyncThunk('search/brands', async (number, { signal }) => {
  const data = await requestJson('/api/brands', { number }, signal);
  if (!Array.isArray(data.brands)) throw new Error('Некорректный список производителей.');
  return data.brands;
});
export const fetchOffers = createAsyncThunk('search/offers', async ({ number, brand }, { signal }) => {
  const data = await requestJson('/api/offers', { number, brand }, signal);
  if (!Array.isArray(data.offers)) throw new Error('Некорректный список предложений.');
  return data.offers;
});
export const fetchStatus = createAsyncThunk('search/status', async (_, { signal }) => requestJson('/api/status', {}, signal));
const initialState = {
  number: '', selectedBrand: '', brands: [], offers: [],
  brandsStatus: 'idle', brandsError: '', brandsRequestId: null,
  offersStatus: 'idle', offersError: '', offersRequestId: null,
  mode: 'loading'
};
function resetOffers(state) {
  state.offers = []; state.offersStatus = 'idle'; state.offersError = ''; state.offersRequestId = null;
}
const slice = createSlice({
  name: 'search', initialState,
  reducers: {
    numberChanged(state, { payload }) {
      const changed = state.number.trim() !== payload.trim();
      state.number = payload;
      if (!changed) return;
      state.selectedBrand = ''; state.brands = []; state.brandsStatus = 'idle';
      state.brandsError = ''; state.brandsRequestId = null;
      resetOffers(state);
    },
    brandSelected(state, { payload }) {
      if (state.selectedBrand === payload || !state.brands.includes(payload)) return;
      state.selectedBrand = payload;
      resetOffers(state);
    }
  },
  extraReducers: builder => {
    builder
      .addCase(fetchStatus.fulfilled, (state, action) => { state.mode = action.payload.mode; })
      .addCase(fetchStatus.rejected, state => { state.mode = 'unknown'; })
      .addCase(fetchBrands.pending, (state, action) => {
        if (state.number.trim() !== action.meta.arg) return;
        state.brandsStatus = 'loading'; state.brandsError = ''; state.brandsRequestId = action.meta.requestId;
      })
      .addCase(fetchBrands.fulfilled, (state, action) => {
        // requestId не позволяет запоздалому ответу перезаписать новый поиск.
        if (state.brandsRequestId !== action.meta.requestId) return;
        state.brandsStatus = 'succeeded'; state.brands = action.payload; state.brandsRequestId = null;
      })
      .addCase(fetchBrands.rejected, (state, action) => {
        if (state.brandsRequestId !== action.meta.requestId) return;
        state.brandsRequestId = null;
        state.brandsStatus = action.meta.aborted ? 'idle' : 'failed';
        state.brandsError = action.meta.aborted ? '' : action.error.message;
      })
      .addCase(fetchOffers.pending, (state, action) => {
        if (state.number.trim() !== action.meta.arg.number || state.selectedBrand !== action.meta.arg.brand) return;
        state.offersStatus = 'loading'; state.offersError = ''; state.offers = []; state.offersRequestId = action.meta.requestId;
      })
      .addCase(fetchOffers.fulfilled, (state, action) => {
        if (state.offersRequestId !== action.meta.requestId) return;
        state.offersStatus = 'succeeded'; state.offers = action.payload; state.offersRequestId = null;
      })
      .addCase(fetchOffers.rejected, (state, action) => {
        if (state.offersRequestId !== action.meta.requestId) return;
        state.offersRequestId = null;
        state.offersStatus = action.meta.aborted ? 'idle' : 'failed';
        state.offersError = action.meta.aborted ? '' : action.error.message;
      });
  }
});
export const { numberChanged, brandSelected } = slice.actions;
export default slice.reducer;
