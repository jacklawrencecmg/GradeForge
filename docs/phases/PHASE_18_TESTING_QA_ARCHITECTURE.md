# Phase 18: Comprehensive Testing & QA Infrastructure

**Objective:** Establish complete test coverage across all 17 phases with unit, integration, E2E, performance, and security tests. Target 80%+ code coverage.

**Timeline:** 2-3 weeks
**LOC Target:** 8,000+ test code

---

## 1. Testing Strategy

### Coverage Targets
- **Unit Tests:** 85%+ coverage
- **Integration Tests:** 80%+ API coverage
- **E2E Tests:** All critical workflows
- **Performance Tests:** Load testing for peak scenarios
- **Security Tests:** OWASP top 10 + API security

### Test Framework Stack
- **Unit/Component:** Jest 29+ + React Testing Library
- **Integration:** Supertest + Jest
- **E2E:** Cypress 13+ or Playwright
- **Performance:** k6 (load testing) + Lighthouse (web performance)
- **Security:** OWASP ZAP + npm audit
- **Coverage:** nyc (Istanbul) code coverage
- **CI/CD:** GitHub Actions with test automation

---

## 2. Backend Test Suites

### 2.1 Service Layer Tests (1,200+ LOC)

**tests/services/authService.test.ts**
```typescript
describe('AuthService', () => {
  describe('registerWithEmail', () => {
    test('should create user with valid credentials', async () => {})
    test('should hash password securely', async () => {})
    test('should reject duplicate email', async () => {})
    test('should validate email format', async () => {})
  })

  describe('loginWithEmail', () => {
    test('should return token on valid credentials', async () => {})
    test('should reject invalid password', async () => {})
    test('should rate-limit failed attempts', async () => {})
  })

  describe('loginWithGoogle', () => {
    test('should verify OAuth token', async () => {})
    test('should create user on first login', async () => {})
    test('should return existing user', async () => {})
  })

  describe('createApiKey', () => {
    test('should generate unique 32-character key', async () => {})
    test('should store hashed key in database', async () => {})
    test('should enforce 90-day rotation', async () => {})
  })

  describe('verifyApiKey', () => {
    test('should verify valid API key', async () => {})
    test('should reject expired key', async () => {})
    test('should return user permissions', async () => {})
  })
})
```

**tests/services/gradingService.test.ts**
```typescript
describe('GradingService', () => {
  describe('createSession', () => {
    test('should initialize grading session', async () => {})
    test('should generate unique sessionId', async () => {})
    test('should set initial status to pending', async () => {})
  })

  describe('identifyCard', () => {
    test('should validate card identification', async () => {})
    test('should fetch card metadata', async () => {})
    test('should return market value', async () => {})
  })

  describe('analyzeCard', () => {
    test('should process ML analysis', async () => {})
    test('should calculate PSA grade', async () => {})
    test('should generate grade range with confidence', async () => {})
    test('should compare with professional graders', async () => {})
  })

  describe('generateReport', () => {
    test('should create PDF report', async () => {})
    test('should include all analysis findings', async () => {})
    test('should generate shareable URL', async () => {})
  })
})
```

**tests/services/marketplaceService.test.ts**
```typescript
describe('MarketplaceService', () => {
  describe('createListing', () => {
    test('should validate listing data', async () => {})
    test('should calculate platform fee (3.5%)', async () => {})
    test('should set initial status to active', async () => {})
    test('should generate unique listingId', async () => {})
  })

  describe('makeOffer', () => {
    test('should validate offer amount', async () => {})
    test('should prevent offers below reserve', async () => {})
    test('should notify seller', async () => {})
  })

  describe('acceptOffer', () => {
    test('should initiate escrow payment', async () => {})
    test('should lock listing', async () => {})
    test('should create transaction record', async () => {})
  })

  describe('processPayment', () => {
    test('should charge buyer total amount', async () => {})
    test('should hold funds in escrow for 21 days', async () => {})
    test('should calculate seller payout (96.5%)', async () => {})
  })
})
```

**tests/services/portfolioService.test.ts**
```typescript
describe('PortfolioCalculationEngine', () => {
  describe('calculateTotalValue', () => {
    test('should sum all card values', () => {})
    test('should handle empty portfolio', () => {})
    test('should return accurate total', () => {})
  })

  describe('calculateDiversificationScore', () => {
    test('should weight manufacturer 40%', () => {})
    test('should weight year 30%', () => {})
    test('should weight grade 20%', () => {})
    test('should weight value 10%', () => {})
    test('should return 0-100 score', () => {})
  })

  describe('calculateCardROI', () => {
    test('should calculate percentage return', () => {})
    test('should handle cards with no entry price', () => {})
    test('should include holding period', () => {})
  })

  describe('projectFutureValue', () => {
    test('should project conservative scenario', () => {})
    test('should project base scenario', () => {})
    test('should project optimistic scenario', () => {})
  })
})
```

**tests/services/webhookService.test.ts**
```typescript
describe('WebhookService', () => {
  describe('registerWebhook', () => {
    test('should validate webhook URL', () => {})
    test('should validate event types', () => {})
    test('should return subscription', () => {})
  })

  describe('triggerEvent', () => {
    test('should queue webhook delivery', () => {})
    test('should include HMAC-SHA256 signature', () => {})
    test('should deliver to correct endpoint', () => {})
  })

  describe('retryFailedWebhooks', () => {
    test('should retry with exponential backoff', () => {})
    test('should follow [10s, 60s, 5m, 1h, 1d] schedule', () => {})
    test('should stop after 5 retries', () => {})
  })
})
```

### 2.2 API Route Tests (1,500+ LOC)

**tests/routes/auth.test.ts**
```typescript
describe('POST /api/v1/auth/register', () => {
  test('should register user and return token', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'test@example.com', password: 'secure123', displayName: 'Test User' })
    expect(res.status).toBe(201)
    expect(res.body).toHaveProperty('user')
    expect(res.body).toHaveProperty('token')
  })

  test('should reject weak password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'test@example.com', password: 'weak' })
    expect(res.status).toBe(400)
  })
})

describe('POST /api/v1/auth/login', () => {
  test('should return token on valid credentials', async () => {})
  test('should reject invalid credentials', async () => {})
  test('should rate-limit after 5 failures', async () => {})
})

describe('POST /api/v1/auth/login/google', () => {
  test('should verify Google token', async () => {})
  test('should create or return user', async () => {})
})

describe('GET /api/v1/auth/me', () => {
  test('should return authenticated user', async () => {})
  test('should reject missing token', async () => {})
})
```

**tests/routes/grading.test.ts**
```typescript
describe('POST /api/v1/grading/create-session', () => {
  test('should create grading session', async () => {})
  test('should require authentication', async () => {})
})

describe('POST /api/v1/grading/identify', () => {
  test('should identify card from metadata', async () => {})
  test('should validate card exists', async () => {})
})

describe('POST /api/v1/grading/analyze', () => {
  test('should process card images', async () => {})
  test('should validate image quality', async () => {})
  test('should return analysis results', async () => {})
})

describe('GET /api/v1/grading/progress/:sessionId', () => {
  test('should return analysis progress', async () => {})
  test('should update in real-time', async () => {})
})

describe('POST /api/v1/grading/report', () => {
  test('should generate PDF report', async () => {})
  test('should include all findings', async () => {})
})
```

**tests/routes/marketplace.test.ts**
```typescript
describe('POST /api/v1/marketplace/listings', () => {
  test('should create listing', async () => {})
  test('should validate card ID', async () => {})
  test('should calculate fees', async () => {})
})

describe('GET /api/v1/marketplace/listings', () => {
  test('should search listings', async () => {})
  test('should filter by type', async () => {})
  test('should paginate results', async () => {})
})

describe('POST /api/v1/marketplace/offers', () => {
  test('should make offer on listing', async () => {})
  test('should validate offer amount', async () => {})
})

describe('POST /api/v1/marketplace/transactions', () => {
  test('should initiate transaction', async () => {})
  test('should process payment', async () => {})
  test('should initiate escrow', async () => {})
})
```

### 2.3 Middleware Tests (400+ LOC)

**tests/middleware/auth.test.ts**
```typescript
describe('authMiddleware', () => {
  test('should verify Firebase token', async () => {})
  test('should verify API key', async () => {})
  test('should reject missing credentials', async () => {})
  test('should set req.user on valid token', async () => {})
})

describe('ownershipMiddleware', () => {
  test('should verify user owns resource', async () => {})
  test('should reject unauthorized access', async () => {})
})

describe('permissionMiddleware', () => {
  test('should verify required permissions', async () => {})
  test('should enforce permission levels', async () => {})
})
```

---

## 3. Mobile/Frontend Test Suites

### 3.1 Redux Tests (800+ LOC)

**tests/redux/authSlice.test.ts**
```typescript
describe('authSlice', () => {
  describe('loginWithEmail', () => {
    test('should handle pending state', () => {})
    test('should handle fulfilled state', () => {})
    test('should handle rejected state', () => {})
  })

  describe('logout', () => {
    test('should clear user and token', () => {})
    test('should reset auth state', () => {})
  })
})
```

**tests/redux/gradingSlice.test.ts**
```typescript
describe('gradingSlice', () => {
  describe('createSession', () => {
    test('should initialize session', () => {})
  })

  describe('updateSessionProgress', () => {
    test('should update current step', () => {})
    test('should update completion percentage', () => {})
  })
})
```

**tests/redux/marketplaceSlice.test.ts**
```typescript
describe('marketplaceSlice', () => {
  describe('fetchListings', () => {
    test('should populate listings state', () => {})
  })

  describe('makeOffer', () => {
    test('should add offer to sent offers', () => {})
  })
})
```

### 3.2 Component Tests (1,000+ LOC)

**tests/screens/MarketplaceScreen.test.tsx**
```typescript
describe('MarketplaceScreen', () => {
  test('should render marketplace layout', () => {})
  test('should display listings grid', () => {})
  test('should filter by type', () => {})
  test('should search listings', () => {})
  test('should navigate to listing detail', () => {})
})
```

**tests/screens/ListingDetailScreen.test.tsx**
```typescript
describe('ListingDetailScreen', () => {
  test('should display listing details', () => {})
  test('should show image carousel', () => {})
  test('should display seller info', () => {})
  test('should open offer modal', () => {})
  test('should submit offer', () => {})
})
```

**tests/screens/PortfolioAnalyticsScreen.test.tsx**
```typescript
describe('PortfolioAnalyticsScreen', () => {
  test('should display portfolio metrics', () => {})
  test('should show diversification score', () => {})
  test('should display top performers', () => {})
  test('should show projections', () => {})
})
```

---

## 4. End-to-End Test Suites (1,200+ LOC)

### 4.1 Critical Workflows

**tests/e2e/grading-workflow.test.ts**
```typescript
describe('Complete Grading Workflow', () => {
  test('should complete 5-step grading workflow', () => {
    // 1. Create session
    // 2. Identify card
    // 3. Upload images
    // 4. Analyze card
    // 5. Generate report
  })
})
```

**tests/e2e/marketplace-transaction.test.ts**
```typescript
describe('Marketplace Transaction Workflow', () => {
  test('should complete full listing to purchase flow', () => {
    // 1. Create listing
    // 2. Make offer
    // 3. Accept offer
    // 4. Process payment
    // 5. Ship item
    // 6. Confirm receipt
    // 7. Release escrow
    // 8. Leave rating
  })
})
```

**tests/e2e/portfolio-analytics.test.ts**
```typescript
describe('Portfolio Analytics Workflow', () => {
  test('should calculate and display metrics', () => {})
  test('should update diversification score', () => {})
  test('should project future values', () => {})
})
```

---

## 5. Performance Testing (600+ LOC)

### 5.1 Load Testing with k6

**tests/performance/grading-api-load.js**
```javascript
export const options = {
  stages: [
    { duration: '2m', target: 10 },   // 10 users
    { duration: '5m', target: 50 },   // 50 users
    { duration: '10m', target: 100 }, // 100 users
    { duration: '5m', target: 0 },    // ramp down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<500', 'p(99)<1000'],
    'http_req_failed': ['rate<0.1'],
  },
}

export default function() {
  // Test grading API endpoints under load
}
```

**tests/performance/marketplace-search-load.js**
```javascript
export const options = {
  stages: [
    { duration: '2m', target: 50 },
    { duration: '10m', target: 200 },
    { duration: '5m', target: 0 },
  ],
}

export default function() {
  // Test marketplace search performance
}
```

---

## 6. Security Testing (400+ LOC)

### 6.1 OWASP Top 10 Tests

**tests/security/owasp-tests.ts**
```typescript
describe('OWASP Top 10 Security Tests', () => {
  describe('A01: Broken Access Control', () => {
    test('should prevent unauthorized listing access', () => {})
    test('should enforce ownership checks', () => {})
  })

  describe('A02: Cryptographic Failures', () => {
    test('should hash passwords with bcrypt', () => {})
    test('should encrypt sensitive data', () => {})
  })

  describe('A03: Injection', () => {
    test('should prevent SQL injection', () => {})
    test('should prevent NoSQL injection', () => {})
  })

  describe('A05: Broken Authentication', () => {
    test('should enforce strong passwords', () => {})
    test('should enforce password rotation', () => {})
  })

  describe('A07: Cross-Site Scripting', () => {
    test('should sanitize user input', () => {})
    test('should escape output', () => {})
  })
})
```

**tests/security/api-security.test.ts**
```typescript
describe('API Security', () => {
  test('should enforce HTTPS only', () => {})
  test('should include security headers', () => {})
  test('should validate CORS', () => {})
  test('should rate-limit endpoints', () => {})
})
```

---

## 7. Test Configuration Files

### 7.1 Jest Configuration

**jest.config.js**
```javascript
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/__tests__/**/*.ts', '**/?(*.)+(spec|test).ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/index.ts',
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 85,
      lines: 85,
      statements: 85,
    },
  },
}
```

### 7.2 Cypress Configuration

**cypress.config.ts**
```typescript
import { defineConfig } from 'cypress'

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:3000',
    setupNodeEvents(on, config) {},
  },
})
```

---

## 8. CI/CD Test Automation

### 8.1 GitHub Actions Workflow

**.github/workflows/test.yml**
- Run unit tests on every PR
- Run E2E tests on PR to main
- Run performance tests nightly
- Collect coverage reports
- Block merge if coverage < 80%
- Run security scanning
- Generate test reports

---

## 9. Test Coverage Targets

| Layer | Target | Type |
|-------|--------|------|
| Backend Services | 90%+ | Unit + Integration |
| API Routes | 85%+ | Integration + E2E |
| Redux State | 90%+ | Unit |
| React Components | 80%+ | Component + Unit |
| Middleware | 95%+ | Integration |
| Utils/Helpers | 85%+ | Unit |
| **Overall** | **80%+** | **Mixed** |

---

## 10. Test Execution Commands

```bash
# Run all tests
npm run test

# Run with coverage
npm run test:coverage

# Run specific suite
npm run test -- authService.test.ts

# Watch mode for development
npm run test:watch

# E2E tests
npm run test:e2e

# Performance tests
npm run test:performance

# Security tests
npm run test:security

# Generate coverage report
npm run coverage:report
```

---

## 11. Success Criteria

✅ 80%+ overall code coverage
✅ All critical workflows E2E tested
✅ Performance baseline established
✅ Security vulnerabilities identified and fixed
✅ All tests passing in CI/CD
✅ Test execution < 10 minutes
✅ Coverage report generated and tracked

---

**Next Phase:** Phase 19 - DevOps & Production Deployment
