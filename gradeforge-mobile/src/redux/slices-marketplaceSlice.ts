import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import {
  MarketplaceState,
  Listing,
  Offer,
  Transaction,
  UserReputation,
  Review,
  SavedListing,
  SavedSearch,
  SearchFilters,
  MarketplaceListItem,
} from '../../types/marketplace';

const initialState: MarketplaceState = {
  listings: [],
  selectedListing: null,
  myListings: [],
  isLoadingListings: false,
  searchResults: [],
  searchFilters: {},
  isSearching: false,
  receivedOffers: [],
  sentOffers: [],
  isLoadingOffers: false,
  myTransactions: [],
  transactionHistory: [],
  isLoadingTransactions: false,
  userReputation: null,
  reviews: [],
  savedListings: [],
  savedSearches: [],
  marketplaceAnalytics: null,
  error: null,
  success: null,
  lastUpdated: null,
};

// ============ ASYNC THUNKS ============

export const fetchListings = createAsyncThunk(
  'marketplace/fetchListings',
  async (filters?: SearchFilters, { rejectWithValue }) => {
    try {
      // This would call backend API
      // For now, return empty array
      return { listings: [] };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchMyListings = createAsyncThunk(
  'marketplace/fetchMyListings',
  async (userId: string, { rejectWithValue }) => {
    try {
      // Fetch user's active listings
      return { listings: [] };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const createListing = createAsyncThunk(
  'marketplace/createListing',
  async (listing: Partial<Listing>, { rejectWithValue }) => {
    try {
      // Post listing to backend
      return { listing: {} as Listing };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const updateListing = createAsyncThunk(
  'marketplace/updateListing',
  async ({ id, data }: { id: string; data: Partial<Listing> }, { rejectWithValue }) => {
    try {
      // Update listing on backend
      return { listing: {} as Listing };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const deleteListing = createAsyncThunk(
  'marketplace/deleteListing',
  async (listingId: string, { rejectWithValue }) => {
    try {
      // Delete listing from backend
      return { listingId };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const makeOffer = createAsyncThunk(
  'marketplace/makeOffer',
  async (offer: Partial<Offer>, { rejectWithValue }) => {
    try {
      // Post offer to backend
      return { offer: {} as Offer };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const respondToOffer = createAsyncThunk(
  'marketplace/respondToOffer',
  async (
    { offerId, action, counterAmount }: { offerId: string; action: 'accept' | 'decline' | 'counter'; counterAmount?: number },
    { rejectWithValue }
  ) => {
    try {
      // Update offer status
      return { offerId, action };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchReceivedOffers = createAsyncThunk(
  'marketplace/fetchReceivedOffers',
  async (userId: string, { rejectWithValue }) => {
    try {
      // Fetch offers on user's listings
      return { offers: [] };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchMyTransactions = createAsyncThunk(
  'marketplace/fetchMyTransactions',
  async (userId: string, { rejectWithValue }) => {
    try {
      // Fetch user's transactions
      return { transactions: [] };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const submitTransaction = createAsyncThunk(
  'marketplace/submitTransaction',
  async (transaction: Partial<Transaction>, { rejectWithValue }) => {
    try {
      // Create transaction
      return { transaction: {} as Transaction };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const updateTransactionStatus = createAsyncThunk(
  'marketplace/updateTransactionStatus',
  async ({ transactionId, status }: { transactionId: string; status: string }, { rejectWithValue }) => {
    try {
      // Update transaction status
      return { transactionId, status };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const submitReview = createAsyncThunk(
  'marketplace/submitReview',
  async (review: Omit<Review, 'id' | 'createdAt'>, { rejectWithValue }) => {
    try {
      // Post review to backend
      return { review: { ...review, id: 'new', createdAt: new Date() } as Review };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchUserReputation = createAsyncThunk(
  'marketplace/fetchUserReputation',
  async (userId: string, { rejectWithValue }) => {
    try {
      // Fetch reputation data
      return { reputation: null as UserReputation | null };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

// ============ SLICE ============

const marketplaceSlice = createSlice({
  name: 'marketplace',
  initialState,
  reducers: {
    // Manual actions
    clearError: (state) => {
      state.error = null;
    },
    clearSuccess: (state) => {
      state.success = null;
    },
    setSearchFilters: (state, action: PayloadAction<SearchFilters>) => {
      state.searchFilters = action.payload;
    },
    selectListing: (state, action: PayloadAction<Listing | null>) => {
      state.selectedListing = action.payload;
    },
    addSavedListing: (state, action: PayloadAction<SavedListing>) => {
      state.savedListings.push(action.payload);
    },
    removeSavedListing: (state, action: PayloadAction<string>) => {
      state.savedListings = state.savedListings.filter((s) => s.listingId !== action.payload);
    },
    addSavedSearch: (state, action: PayloadAction<SavedSearch>) => {
      state.savedSearches.push(action.payload);
    },
    removeSavedSearch: (state, action: PayloadAction<string>) => {
      state.savedSearches = state.savedSearches.filter((s) => s.id !== action.payload);
    },
  },
  extraReducers: (builder) => {
    // Fetch Listings
    builder
      .addCase(fetchListings.pending, (state) => {
        state.isLoadingListings = true;
        state.error = null;
      })
      .addCase(fetchListings.fulfilled, (state, action) => {
        state.isLoadingListings = false;
        state.listings = action.payload.listings;
        state.lastUpdated = new Date();
      })
      .addCase(fetchListings.rejected, (state, action) => {
        state.isLoadingListings = false;
        state.error = action.payload as string;
      });

    // Fetch My Listings
    builder
      .addCase(fetchMyListings.pending, (state) => {
        state.isLoadingListings = true;
      })
      .addCase(fetchMyListings.fulfilled, (state, action) => {
        state.isLoadingListings = false;
        state.myListings = action.payload.listings;
      })
      .addCase(fetchMyListings.rejected, (state, action) => {
        state.isLoadingListings = false;
        state.error = action.payload as string;
      });

    // Create Listing
    builder
      .addCase(createListing.pending, (state) => {
        state.isLoadingListings = true;
        state.error = null;
      })
      .addCase(createListing.fulfilled, (state, action) => {
        state.isLoadingListings = false;
        state.myListings.push(action.payload.listing);
        state.success = 'Listing created successfully!';
      })
      .addCase(createListing.rejected, (state, action) => {
        state.isLoadingListings = false;
        state.error = action.payload as string;
      });

    // Update Listing
    builder
      .addCase(updateListing.fulfilled, (state, action) => {
        const index = state.myListings.findIndex((l) => l.id === action.payload.listing.id);
        if (index !== -1) {
          state.myListings[index] = action.payload.listing;
        }
        state.success = 'Listing updated successfully!';
      });

    // Delete Listing
    builder
      .addCase(deleteListing.fulfilled, (state, action) => {
        state.myListings = state.myListings.filter((l) => l.id !== action.payload.listingId);
        state.success = 'Listing deleted successfully!';
      });

    // Make Offer
    builder
      .addCase(makeOffer.pending, (state) => {
        state.error = null;
      })
      .addCase(makeOffer.fulfilled, (state, action) => {
        state.sentOffers.push(action.payload.offer);
        state.success = 'Offer submitted successfully!';
      })
      .addCase(makeOffer.rejected, (state, action) => {
        state.error = action.payload as string;
      });

    // Respond to Offer
    builder
      .addCase(respondToOffer.fulfilled, (state, action) => {
        state.success = `Offer ${action.payload.action} successfully!`;
      });

    // Fetch Received Offers
    builder
      .addCase(fetchReceivedOffers.pending, (state) => {
        state.isLoadingOffers = true;
      })
      .addCase(fetchReceivedOffers.fulfilled, (state, action) => {
        state.isLoadingOffers = false;
        state.receivedOffers = action.payload.offers;
      });

    // Fetch My Transactions
    builder
      .addCase(fetchMyTransactions.pending, (state) => {
        state.isLoadingTransactions = true;
      })
      .addCase(fetchMyTransactions.fulfilled, (state, action) => {
        state.isLoadingTransactions = false;
        state.myTransactions = action.payload.transactions;
      });

    // Submit Transaction
    builder
      .addCase(submitTransaction.fulfilled, (state, action) => {
        state.myTransactions.push(action.payload.transaction);
        state.success = 'Transaction initiated successfully!';
      });

    // Update Transaction Status
    builder
      .addCase(updateTransactionStatus.fulfilled, (state, action) => {
        const transaction = state.myTransactions.find((t) => t.id === action.payload.transactionId);
        if (transaction) {
          transaction.status = action.payload.status as any;
        }
      });

    // Submit Review
    builder
      .addCase(submitReview.fulfilled, (state, action) => {
        state.reviews.push(action.payload.review);
        state.success = 'Review submitted successfully!';
      });

    // Fetch User Reputation
    builder
      .addCase(fetchUserReputation.fulfilled, (state, action) => {
        state.userReputation = action.payload.reputation;
      });
  },
});

export const {
  clearError,
  clearSuccess,
  setSearchFilters,
  selectListing,
  addSavedListing,
  removeSavedListing,
  addSavedSearch,
  removeSavedSearch,
} = marketplaceSlice.actions;

export default marketplaceSlice.reducer;
