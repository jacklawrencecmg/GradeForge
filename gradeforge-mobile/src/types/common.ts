/**
 * Common TypeScript types and interfaces for GradeForge Mobile
 */

// User & Authentication
export interface User {
  id: string;
  email: string;
  displayName: string;
  photoURL?: string;
  createdAt: Date;
  preferences: UserPreferences;
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  language: 'en' | 'es' | 'fr';
  currency: 'USD' | 'EUR' | 'GBP';
  notifications: boolean;
  offlineMode: boolean;
  biometricEnabled: boolean;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;
}

// Card & Grading
export interface Card {
  id: string;
  userId: string;
  name: string;
  manufacturer: 'Topps' | 'Bowman' | 'UpperDeck' | 'Panini' | 'Fleer' | 'PokemonCompany' | 'WizardsOfTheCoast';
  year: number;
  set: string;
  number: string;
  parallel?: string;
  variation?: string;
  serialNumber?: string;
  isRookie: boolean;
  images: CardImage[];
  analysis?: CardAnalysis;
  grade?: number;
  confidence?: number;
  value?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CardImage {
  id: string;
  url: string;
  type: 'front' | 'back' | 'detail' | 'corner' | 'edge' | 'surface';
  uploadedAt: Date;
  isProcessed: boolean;
}

export interface CardAnalysis {
  centering: CenteringAnalysis;
  corners: CornersAnalysis;
  edges: EdgesAnalysis;
  surface: SurfaceAnalysis;
  projectedGrade: number;
  gradeRange: {
    min: number;
    max: number;
    confidence: number;
  };
  confidence: number;
  timestamp: Date;
}

export interface CenteringAnalysis {
  frontHorizontal: { left: number; right: number };
  frontVertical: { top: number; bottom: number };
  backHorizontal: { left: number; right: number };
  backVertical: { top: number; bottom: number };
  assessment: 'centered' | 'slightly_off' | 'off_center';
  printRotation: number;
  measurementReliable: boolean;
}

export interface CornersAnalysis {
  topLeft: CornerAssessment;
  topRight: CornerAssessment;
  bottomLeft: CornerAssessment;
  bottomRight: CornerAssessment;
}

export interface CornerAssessment {
  condition: 'sharp' | 'slight' | 'moderate' | 'heavy';
  detectedDefects: Defect[];
  suspectedDefects: Defect[];
}

export interface EdgesAnalysis {
  top: EdgeAssessment;
  bottom: EdgeAssessment;
  left: EdgeAssessment;
  right: EdgeAssessment;
}

export interface EdgeAssessment {
  condition: 'clean' | 'slight' | 'moderate' | 'heavy';
  detectedDefects: Defect[];
  suspectedDefects: Defect[];
}

export interface SurfaceAnalysis {
  overallAssessment: 'clean' | 'slight' | 'moderate' | 'heavy';
  scratches: {
    count: number;
    severity: 'light' | 'moderate' | 'heavy';
  };
  printLines: boolean;
  dents: boolean;
  creases: boolean;
  staining: boolean;
  fingerprints: boolean;
  foilDamage: boolean;
  surfaceImpressions: boolean;
  detectedDefects: Defect[];
  suspectedDefects: Defect[];
}

export interface Defect {
  type: string;
  severity: 'light' | 'moderate' | 'heavy';
  location?: string;
  confidence: number;
  classification: 'detected' | 'suspected' | 'information';
}

export interface GradingSession {
  id: string;
  userId: string;
  cardId?: string;
  currentStep: 1 | 2 | 3 | 4 | 5;
  status: 'in_progress' | 'completed' | 'failed';
  identification?: CardIdentification;
  images?: CardImage[];
  analysis?: CardAnalysis;
  progress: number;
  currentStage?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CardIdentification {
  playerName: string;
  manufacturer: string;
  year: number;
  set: string;
  cardNumber: string;
  parallel?: string;
  variation?: string;
  serialNumber?: string;
  rookieDesignation: 'rookie_card' | 'rc_logo' | 'rookie_year' | 'none';
  confidence: number;
}

// Collection & Storage
export interface Collection {
  id: string;
  userId: string;
  name: string;
  cards: Card[];
  totalValue: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CollectionFilters {
  manufacturer?: string;
  yearFrom?: number;
  yearTo?: number;
  gradeFrom?: number;
  gradeTo?: number;
  valueFrom?: number;
  valueTo?: number;
  search?: string;
}

// Market & Pricing
export interface PriceData {
  id: string;
  cardId: string;
  currentPrice: number;
  previousPrice: number;
  priceChange: number;
  priceChangePercent: number;
  timestamp: Date;
}

export interface PriceAlert {
  id: string;
  userId: string;
  cardId: string;
  targetPrice: number;
  alertType: 'below' | 'above';
  isActive: boolean;
  createdAt: Date;
}

export interface TrendData {
  id: string;
  cardId: string;
  timeframe: '24h' | '7d' | '30d' | '90d';
  pricePoints: { timestamp: Date; price: number }[];
  trend: 'up' | 'down' | 'stable';
  changePercent: number;
}

// Portfolio
export interface PortfolioMetrics {
  totalValue: number;
  totalInvested: number;
  returnValue: number;
  returnPercent: number;
  diversification: DiversificationMetrics;
  performance: PerformanceMetrics;
}

export interface DiversificationMetrics {
  byManufacturer: { [key: string]: number };
  byYear: { [key: string]: number };
  byGrade: { [key: string]: number };
}

export interface PerformanceMetrics {
  dailyChange: number;
  weeklyChange: number;
  monthlyChange: number;
  yearlyChange: number;
  roi: number;
}

// Sync & Offline
export interface SyncQueueItem {
  id: string;
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  data: any;
  status: 'pending' | 'synced' | 'failed';
  retryCount: number;
  createdAt: Date;
}

export interface SyncState {
  isSyncing: boolean;
  lastSyncTime?: Date;
  pendingOperations: number;
  isOnline: boolean;
  error?: string;
}

// Notifications
export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'price_alert' | 'grading_complete' | 'market_update' | 'community';
  data?: any;
  read: boolean;
  createdAt: Date;
}

// API Responses
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: Date;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}
