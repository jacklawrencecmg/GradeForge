import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Image,
  Modal,
  TextInput,
  FlatList,
} from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { MaterialIcons } from '@expo/vector-icons';

import { AppDispatch, RootState } from '../../redux/store';
import { addSavedListing, removeSavedListing } from '../../redux/slices/marketplaceSlice';
import { Listing } from '../../types/marketplace';

interface ListingDetailScreenProps {
  route: any;
  navigation: any;
}

const ListingDetailScreen: React.FC<ListingDetailScreenProps> = ({ route, navigation }) => {
  const { listingId } = route.params;
  const dispatch = useDispatch<AppDispatch>();
  const { savedListings } = useSelector((state: RootState) => state.marketplace);

  // Mock listing data
  const [listing, setListing] = useState<Listing | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const [offerMessage, setOfferMessage] = useState('');

  useEffect(() => {
    // Fetch listing details
    // For now, use mock data
    setListing({
      id: listingId,
      userId: 'seller123',
      cardId: 'card456',
      listingType: 'fixed',
      price: 2100,
      condition: 'Near Mint',
      description: '1996 Topps Kobe Bryant rookie card in excellent condition. Clear corners, strong centering.',
      images: ['image1.jpg', 'image2.jpg'],
      rarity: 'Very Rare',
      shippingMethod: 'USPS',
      shippingCost: 15,
      estimatedDelivery: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      status: 'active',
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      views: 142,
      saves: 23,
      offers: 5,
      rating: 4.8,
      sellerRating: 4.8,
      sellerReputation: 'gold',
      responsivenessDays: 1,
    } as Listing);

    // Check if already saved
    setIsSaved(savedListings.some((s) => s.listingId === listingId));
  }, [listingId, savedListings]);

  const handleSaveListing = () => {
    if (isSaved) {
      dispatch(removeSavedListing(listingId));
    } else {
      dispatch(
        addSavedListing({
          id: `saved-${listingId}`,
          userId: 'currentUserId',
          listingId,
          createdAt: new Date(),
        })
      );
    }
    setIsSaved(!isSaved);
  };

  const handleMakeOffer = () => {
    if (offerAmount && parseFloat(offerAmount) > 0) {
      // Dispatch make offer action
      setShowOfferModal(false);
      setOfferAmount('');
      setOfferMessage('');
    }
  };

  if (!listing) {
    return (
      <View style={styles.loadingContainer}>
        <Text>Loading listing...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialIcons name="arrow-back" size={24} color="#6366f1" />
        </TouchableOpacity>
        <TouchableOpacity onPress={handleSaveListing}>
          <MaterialIcons
            name={isSaved ? 'favorite' : 'favorite-border'}
            size={24}
            color={isSaved ? '#dc2626' : '#6366f1'}
          />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Images */}
        <View style={styles.imageCarousel}>
          <Text style={styles.imageText}>📷</Text>
          <View style={styles.imageCounter}>
            <Text style={styles.imageCounterText}>1 / {listing.images.length}</Text>
          </View>
        </View>

        {/* Price & Status */}
        <View style={styles.priceSection}>
          <View>
            <Text style={styles.price}>${listing.price.toFixed(2)}</Text>
            <Text style={styles.shippingCost}>+ ${listing.shippingCost} shipping</Text>
          </View>
          <View style={styles.statusBadge}>
            <MaterialIcons name="check-circle" size={16} color="#10b981" />
            <Text style={styles.statusText}>Active</Text>
          </View>
        </View>

        {/* Quick Stats */}
        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <MaterialIcons name="visibility" size={16} color="#6366f1" />
            <Text style={styles.statText}>{listing.views} views</Text>
          </View>
          <View style={styles.stat}>
            <MaterialIcons name="favorite" size={16} color="#dc2626" />
            <Text style={styles.statText}>{listing.saves} saved</Text>
          </View>
          <View style={styles.stat}>
            <MaterialIcons name="shopping-bag" size={16} color="#f59e0b" />
            <Text style={styles.statText}>{listing.offers} offers</Text>
          </View>
        </View>

        {/* Seller Info */}
        <View style={styles.sellerCard}>
          <View style={styles.sellerAvatar}>
            <Text style={styles.avatarText}>👤</Text>
          </View>
          <View style={styles.sellerDetails}>
            <Text style={styles.sellerName}>Card Collector Pro</Text>
            <View style={styles.ratingRow}>
              <MaterialIcons name="star" size={14} color="#f59e0b" />
              <Text style={styles.sellerRating}>{listing.sellerRating.toFixed(1)}</Text>
              <View style={styles.reputationBadge}>
                <Text style={styles.reputationText}>{listing.sellerReputation}</Text>
              </View>
            </View>
            <Text style={styles.responseTime}>Responds in {listing.responsivenessDays}h</Text>
          </View>
          <TouchableOpacity style={styles.contactButton}>
            <MaterialIcons name="mail" size={20} color="#6366f1" />
          </TouchableOpacity>
        </View>

        {/* Item Details */}
        <View style={styles.detailsSection}>
          <Text style={styles.sectionTitle}>Item Details</Text>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Condition</Text>
            <Text style={styles.detailValue}>{listing.condition}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Rarity</Text>
            <Text style={styles.detailValue}>{listing.rarity}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Shipping</Text>
            <Text style={styles.detailValue}>{listing.shippingMethod}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Delivery</Text>
            <Text style={styles.detailValue}>
              {listing.estimatedDelivery.toLocaleDateString()}
            </Text>
          </View>
        </View>

        {/* Description */}
        <View style={styles.descriptionSection}>
          <Text style={styles.sectionTitle}>Description</Text>
          <Text style={styles.description}>{listing.description}</Text>
        </View>

        {/* Similar Listings */}
        <View style={styles.similarSection}>
          <Text style={styles.sectionTitle}>Similar Listings</Text>
          <TouchableOpacity style={styles.similarCard}>
            <Text>📷</Text>
            <View style={styles.similarInfo}>
              <Text style={styles.similarPrice}>$1,980</Text>
              <Text style={styles.similarCondition}>Good condition</Text>
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Action Buttons */}
      <View style={styles.actionButtons}>
        {listing.listingType === 'fixed' && (
          <TouchableOpacity style={[styles.button, styles.buyButton]}>
            <Text style={styles.buttonText}>Buy Now</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.button, styles.offerButton]}
          onPress={() => setShowOfferModal(true)}
        >
          <Text style={styles.offerButtonText}>Make Offer</Text>
        </TouchableOpacity>
      </View>

      {/* Offer Modal */}
      <Modal visible={showOfferModal} transparent animationType="slide">
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Make an Offer</Text>
              <TouchableOpacity onPress={() => setShowOfferModal(false)}>
                <MaterialIcons name="close" size={24} color="#6366f1" />
              </TouchableOpacity>
            </View>

            <Text style={styles.listingPrice}>Asking Price: ${listing.price}</Text>

            <TextInput
              style={styles.offerInput}
              placeholder="Your offer amount"
              placeholderTextColor="#9ca3af"
              keyboardType="decimal-pad"
              value={offerAmount}
              onChangeText={setOfferAmount}
            />

            {offerAmount && (
              <View style={styles.discountInfo}>
                <Text style={styles.discountLabel}>
                  Discount: ${(listing.price - parseFloat(offerAmount)).toFixed(2)} (
                  {(
                    ((listing.price - parseFloat(offerAmount)) / listing.price) *
                    100
                  ).toFixed(1)}
                  %)
                </Text>
              </View>
            )}

            <TextInput
              style={[styles.offerInput, styles.messageInput]}
              placeholder="Message to seller (optional)"
              placeholderTextColor="#9ca3af"
              multiline
              numberOfLines={4}
              value={offerMessage}
              onChangeText={setOfferMessage}
            />

            <TouchableOpacity style={styles.submitButton} onPress={handleMakeOffer}>
              <Text style={styles.submitButtonText}>Submit Offer</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.cancelButton} onPress={() => setShowOfferModal(false)}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: '#f9fafb',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  content: {
    flex: 1,
  },
  imageCarousel: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: '#f9fafb',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  imageText: {
    fontSize: 72,
  },
  imageCounter: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 20,
  },
  imageCounterText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  priceSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  price: {
    fontSize: 32,
    fontWeight: '700',
    color: '#6366f1',
  },
  shippingCost: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 4,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#d1fae5',
    borderRadius: 20,
    gap: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#10b981',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statText: {
    fontSize: 14,
    color: '#6b7280',
  },
  sellerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 24,
    marginVertical: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#f9fafb',
    borderRadius: 12,
  },
  sellerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#e5e7eb',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 24,
  },
  sellerDetails: {
    flex: 1,
    marginLeft: 12,
  },
  sellerName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginVertical: 4,
  },
  sellerRating: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1f2937',
  },
  reputationBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: '#fef3c7',
    borderRadius: 10,
  },
  reputationText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#d97706',
  },
  responseTime: {
    fontSize: 12,
    color: '#6b7280',
  },
  contactButton: {
    padding: 8,
  },
  detailsSection: {
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  detailLabel: {
    fontSize: 14,
    color: '#6b7280',
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
  },
  descriptionSection: {
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  description: {
    fontSize: 14,
    color: '#4b5563',
    lineHeight: 20,
  },
  similarSection: {
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  similarCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#f9fafb',
    borderRadius: 8,
    marginTop: 12,
  },
  similarInfo: {
    marginLeft: 12,
    flex: 1,
  },
  similarPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: '#6366f1',
  },
  similarCondition: {
    fontSize: 12,
    color: '#6b7280',
  },
  actionButtons: {
    flexDirection: 'row',
    paddingHorizontal: 24,
    paddingVertical: 16,
    gap: 12,
    backgroundColor: '#f9fafb',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  button: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buyButton: {
    backgroundColor: '#6366f1',
  },
  offerButton: {
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#6366f1',
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  offerButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6366f1',
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 24,
    paddingVertical: 24,
    minHeight: '50%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1f2937',
  },
  listingPrice: {
    fontSize: 14,
    color: '#6b7280',
    marginBottom: 16,
  },
  offerInput: {
    padding: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    marginBottom: 16,
    fontSize: 16,
    color: '#1f2937',
  },
  messageInput: {
    textAlignVertical: 'top',
    marginBottom: 16,
  },
  discountInfo: {
    padding: 12,
    backgroundColor: '#f0fdf4',
    borderRadius: 8,
    marginBottom: 16,
  },
  discountLabel: {
    fontSize: 12,
    color: '#16a34a',
    fontWeight: '600',
  },
  submitButton: {
    padding: 14,
    backgroundColor: '#6366f1',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  cancelButton: {
    padding: 14,
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#6b7280',
  },
});

export default ListingDetailScreen;
