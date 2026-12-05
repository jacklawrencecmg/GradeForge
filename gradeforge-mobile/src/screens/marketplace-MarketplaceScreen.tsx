import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet, TextInput, ScrollView } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { MaterialIcons } from '@expo/vector-icons';

import { AppDispatch, RootState } from '../../redux/store';
import { fetchListings, setSearchFilters } from '../../redux/slices/marketplaceSlice';
import { MarketplaceListItem, SearchFilters } from '../../types/marketplace';

const MarketplaceScreen = ({ navigation }: any) => {
  const dispatch = useDispatch<AppDispatch>();
  const { searchResults, isSearching, searchFilters } = useSelector(
    (state: RootState) => state.marketplace
  );

  const [localSearch, setLocalSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  useEffect(() => {
    // Load initial listings
    dispatch(fetchListings(searchFilters));
  }, []);

  const handleSearch = (text: string) => {
    setLocalSearch(text);
    // Debounce search
    const filters: SearchFilters = {
      playerName: text,
      ...searchFilters,
    };
    dispatch(setSearchFilters(filters));
    dispatch(fetchListings(filters));
  };

  const handleFilterChange = (filterType: string, value: any) => {
    const updatedFilters: SearchFilters = {
      ...searchFilters,
      [filterType]: value,
    };
    dispatch(setSearchFilters(updatedFilters));
    dispatch(fetchListings(updatedFilters));
  };

  const renderListingCard = ({ item }: { item: MarketplaceListItem }) => (
    <TouchableOpacity
      style={styles.listingCard}
      onPress={() => navigation.navigate('ListingDetail', { listingId: item.id })}
    >
      {/* Image */}
      <View style={styles.imageContainer}>
        {item.image ? (
          <Text style={styles.imageText}>📷</Text>
        ) : (
          <Text style={styles.imageText}>🎴</Text>
        )}
      </View>

      {/* Info */}
      <View style={styles.cardInfo}>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {item.title}
        </Text>

        <View style={styles.priceRow}>
          <Text style={styles.price}>${item.price.toFixed(2)}</Text>
          <Text style={styles.listingType}>{item.listingType}</Text>
        </View>

        {item.timeLeft && (
          <Text style={styles.timeLeft}>{item.timeLeft}</Text>
        )}

        <View style={styles.sellerInfo}>
          <MaterialIcons name="star" size={14} color="#f59e0b" />
          <Text style={styles.rating}>{item.sellerRating.toFixed(1)}</Text>
          <Text style={styles.reputation}>{item.sellerReputation}</Text>
        </View>
      </View>

      {/* Save Button */}
      <TouchableOpacity style={styles.saveButton}>
        <MaterialIcons name="favorite-border" size={20} color="#6366f1" />
      </TouchableOpacity>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>🏪 Marketplace</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('MyListings')}
          style={styles.myListingsButton}
        >
          <MaterialIcons name="store" size={20} color="#6366f1" />
          <Text style={styles.myListingsButtonText}>My Listings</Text>
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <MaterialIcons name="search" size={20} color="#9ca3af" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search cards..."
          placeholderTextColor="#9ca3af"
          value={localSearch}
          onChangeText={handleSearch}
        />
        {localSearch && (
          <TouchableOpacity onPress={() => handleSearch('')}>
            <MaterialIcons name="close" size={20} color="#9ca3af" />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterContainer}
      >
        {['All', 'For Sale', 'Auctions', 'Trades', 'Open to Offers'].map((filter) => (
          <TouchableOpacity
            key={filter}
            style={[
              styles.filterTab,
              selectedCategory === filter.toLowerCase().replace(' ', '_') &&
                styles.filterTabActive,
            ]}
            onPress={() => setSelectedCategory(filter.toLowerCase().replace(' ', '_'))}
          >
            <Text
              style={[
                styles.filterTabText,
                selectedCategory === filter.toLowerCase().replace(' ', '_') &&
                  styles.filterTabTextActive,
              ]}
            >
              {filter}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Listings */}
      {isSearching ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Searching...</Text>
        </View>
      ) : searchResults.length === 0 ? (
        <View style={styles.emptyContainer}>
          <MaterialIcons name="search" size={48} color="#d1d5db" />
          <Text style={styles.emptyTitle}>No listings found</Text>
          <Text style={styles.emptyText}>Try adjusting your search filters</Text>
        </View>
      ) : (
        <FlatList
          data={searchResults}
          renderItem={renderListingCard}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          numColumns={2}
        />
      )}

      {/* Quick Actions */}
      <TouchableOpacity
        style={styles.createListingButton}
        onPress={() => navigation.navigate('CreateListing')}
      >
        <MaterialIcons name="add" size={24} color="#fff" />
        <Text style={styles.createListingText}>Create Listing</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1f2937',
  },
  myListingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#ede9fe',
    borderRadius: 8,
    gap: 6,
  },
  myListingsButtonText: {
    color: '#6366f1',
    fontWeight: '600',
    fontSize: 14,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 24,
    marginVertical: 16,
    paddingHorizontal: 12,
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    color: '#1f2937',
  },
  filterContainer: {
    paddingHorizontal: 24,
    marginBottom: 16,
  },
  filterTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
    backgroundColor: '#f3f4f6',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  filterTabActive: {
    backgroundColor: '#6366f1',
    borderColor: '#6366f1',
  },
  filterTabText: {
    color: '#6b7280',
    fontSize: 14,
    fontWeight: '600',
  },
  filterTabTextActive: {
    color: '#fff',
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  listingCard: {
    flex: 1,
    margin: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  imageContainer: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: '#f9fafb',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageText: {
    fontSize: 48,
  },
  cardInfo: {
    padding: 12,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 8,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  price: {
    fontSize: 16,
    fontWeight: '700',
    color: '#6366f1',
  },
  listingType: {
    fontSize: 11,
    color: '#9ca3af',
    textTransform: 'uppercase',
  },
  timeLeft: {
    fontSize: 12,
    color: '#dc2626',
    marginBottom: 6,
  },
  sellerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rating: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1f2937',
  },
  reputation: {
    fontSize: 11,
    color: '#9ca3af',
  },
  saveButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    padding: 6,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: '#6b7280',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    marginTop: 16,
  },
  emptyText: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 8,
    textAlign: 'center',
  },
  createListingButton: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#6366f1',
    borderRadius: 24,
    alignItems: 'center',
    gap: 8,
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  createListingText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
});

export default MarketplaceScreen;
