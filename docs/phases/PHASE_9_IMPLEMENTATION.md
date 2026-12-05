# Phase 9: Account & Collection Interfaces
**Status:** ⏳ READY FOR IMPLEMENTATION
**Date:** 2024-12-04
**Scope:** User account and card collection management UI

---

## Overview

Phase 9 requires implementing user account management and card collection interfaces. These features integrate with the existing backend authentication system while providing a modern, responsive UI that matches the GradeForge design system.

---

## Component Requirements

### 1. Account Page (`account.html`)

**Purpose:** User profile and account management

**Sections:**
- **User Profile Header**
  - Display user name/email
  - Avatar/profile picture
  - Member since date
  - Account status indicator

- **Account Settings**
  - Email address (read-only display)
  - Password change form
  - Two-factor authentication toggle
  - Email preferences/notifications
  - Theme preference (light/dark)
  - API key management

- **Billing & Subscription**
  - Current subscription tier (free/pro)
  - Upgrade/downgrade options
  - Billing history
  - Payment methods
  - Invoice download

- **Privacy & Security**
  - Login history
  - Active sessions
  - Device management
  - Privacy settings
  - Data export option
  - Account deletion option

**Design Requirements:**
- Use `design-system.css` color tokens
- Responsive layout (mobile-first)
- Form validation with error messages
- Loading states for async operations
- Confirmation modals for destructive actions

---

### 2. Collection Dashboard (`collection.html`)

**Purpose:** Overview and management of card collection

**Key Sections:**
- **Collection Summary**
  - Total cards in collection
  - Total estimated value
  - Highest value card
  - Collection grade average
  - Cards analyzed this month

- **Collection Statistics**
  - Cards by grade (PSA 10, 9, 8, 7, below 7)
  - Cards by card type (baseball, pokémon, etc.)
  - Value distribution (chart)
  - Grade distribution chart
  - Recent cards added

- **Quick Actions**
  - Add new card
  - Import from CSV
  - Bulk analysis
  - Export collection
  - Share collection

**Design Requirements:**
- Display card grid with images
- Sort/filter options
- Search functionality
- Lazy loading for large collections

---

### 3. Card Manager (`cards.html` / `/collection/cards`)

**Purpose:** Detailed card management interface

**Features:**
- **Card List View**
  - Thumbnail preview
  - Card name/set
  - Grading status
  - Estimated value
  - Date added

- **Card Detail View**
  - Full card image
  - Grading assessment (if analyzed)
  - Condition notes
  - Market value history
  - Comparable sales
  - Action buttons:
    - Re-analyze
    - Edit details
    - Share to market
    - Delete from collection

- **Bulk Operations**
  - Select multiple cards
  - Batch analysis
  - Batch update grades
  - Batch export
  - Batch delete

**Design Requirements:**
- Grid/list view toggle
- Modal for card details
- Responsive grid layout (mobile: 1 col, tablet: 2 col, desktop: 3-4 col)

---

### 4. Card Add/Edit Form (`card-editor.html`)

**Purpose:** Add or edit individual cards

**Form Fields:**
- **Card Information**
  - Card name (search autocomplete)
  - Set/year
  - Card number
  - Rarity/parallel variant
  - Player/character name

- **Condition Details**
  - Grading service (PSA/BGS/SGC/CGC)
  - Grade (0-10 or ungraded)
  - Centering (manual entry)
  - Corners condition
  - Surface condition
  - Print quality notes

- **Value Information**
  - Purchase price (optional)
  - Purchase date (optional)
  - Current market value (auto-fetched)
  - Target sale price

- **Notes**
  - Personal notes
  - Storage location
  - Insurance value
  - Custom tags

**Validation:**
- Card name required
- Grade must be 0-10 or ungraded
- Purchase price positive number if provided

---

### 5. Market Comparison Page (`market-comparison.html`)

**Purpose:** Compare card to market listings

**Features:**
- **Card Details**
  - Current card info
  - Analysis results
  - Current market value range

- **Comparable Sales**
  - Similar cards by grade
  - Recent sales prices
  - Listing history
  - Price trend chart

- **Market Insights**
  - Price vs grade
  - Demand indicator
  - Grading service comparison (PSA vs BGS vs SGC)
  - Seasonal trends

---

## Implementation Order

1. **Create Account Page**
   - User profile display
   - Settings forms
   - Validation and error handling

2. **Create Collection Dashboard**
   - Summary statistics
   - Charts and visualizations
   - Quick actions

3. **Create Card Manager**
   - Card listing
   - Card detail modal
   - Bulk operations UI

4. **Create Card Editor**
   - Form with autocomplete
   - Validation
   - Save/update functionality

5. **Create Market Comparison**
   - Comparable sales display
   - Trend charts
   - Market analysis

---

## Integration Requirements

### Authentication
- Use existing auth system
- Display current user info
- Handle logout
- Restrict pages to authenticated users only

### API Endpoints (Expected to Create)
- `POST /api/collection/add` - Add card to collection
- `PUT /api/collection/:id` - Update card
- `DELETE /api/collection/:id` - Delete card
- `GET /api/collection` - Get user's collection
- `GET /api/collection/stats` - Get collection stats
- `POST /api/collection/import` - Batch import

### Data Storage
- Integrate with existing database
- Preserve existing functionality
- Use same grading/market data sources

---

## Design System Integration

**CSS Classes to Use:**
- `.container` - Max-width wrapper
- `.card` - Card component
- `.btn-primary`, `.btn-secondary` - Buttons
- `.form-group` - Form sections
- `.grid`, `.grid-2`, `.grid-3` - Layouts
- `.info-panel` - Status displays
- `.skeleton` - Loading states

**Color Variables:**
- `--color-primary` - Action buttons
- `--color-success` - Positive status
- `--color-warning` - Caution status
- `--color-error` - Error messages

---

## Responsive Breakpoints

- **Mobile (< 768px)**: Stack layouts, single column
- **Tablet (768px - 1024px)**: 2 columns, side-by-side forms
- **Desktop (> 1024px)**: 3-4 columns, full layouts

---

## Testing Requirements

- Form validation works
- Authentication guards pages
- Data persists correctly
- Responsive layouts display correctly
- API calls succeed
- Error handling displays messages
- Loading states appear during async operations

---

## Timeline Estimate

- Account page: 2-3 hours
- Collection dashboard: 3-4 hours
- Card manager: 2-3 hours
- Card editor: 2-3 hours
- Market comparison: 2 hours
- Testing & refinement: 2-3 hours

**Total: 13-19 hours estimated**

---

## Success Criteria

✅ Users can create/view accounts
✅ Users can manage card collections
✅ Users can add/edit/delete cards
✅ Users can view market comparisons
✅ All pages are responsive
✅ Forms validate correctly
✅ API integration works
✅ All tests pass
✅ Accessibility (WCAG 2.2 AA) compliant
