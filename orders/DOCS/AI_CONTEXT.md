# 🤖 AI Agent Context & Guidelines 9/5/2026 10:52 PM

Welcome! This document provides the architectural and styling patterns for the **IQA Warehouse Systems** codebase. By adhering to these guidelines, you will write cleaner, more maintainable code and avoid redundant investigations that waste tokens.

---

## 🏗️ Architectural Core Patterns

### 1. View-Based Routing & Asset Autoloading
- **Entry Point**: `prod/index.php` acts as the router.
- **Param**: It handles routing using `$_GET['view']` (default is `customer_registry.php`).
- **Mapping**: The `$routes` array maps the requested view key to a specific file in `prod/pages/` and a dedicated stylesheet in `prod/assets/styles/`.
- **Script Autoloading**: `prod/index.php` automatically inserts CSS and JS files matching the active route, reducing manual header/footer dependencies.
- **RBAC & Return-to-Origin Login**: Access is validated in `orders/core/auth.php`, which delegates to global `AuthGuard::check()` (preserving `return_url` on redirect and returning `401` JSON for `/api/`). Non-Admin roles (e.g., Operator) are restricted to allowed views in `orders/index.php`. `orders/core/login.php` and `orders/core/logout.php` use `AuthGuard::resolveReturnUrl()` / `sanitizeReturnUrl()` to return users to their exact originating location instead of forcing `/orders`.

### 2. Universal Real-Time Multi-User AJAX Synchronization (`AppSync` & `ApiResponse`)
- **Architecture Standard**: Standardized on two decoupled engines:
  - **Server-Side (`core/ApiResponse.php`)**: Guarantees output buffer clearance, strict no-cache JSON headers, and one-line auth/CSRF guards (`ApiResponse::requireAuth()`, `ApiResponse::requireCsrf()`, `ApiResponse::json($payload)`).
  - **Client-Side (`assets/js/app_sync.js`)**: Universal client library handling CSRF auto-injection, abortable inputs, form binding, background polling, and Livewire-style smart DOM diffing.
- **Instant Backend Fingerprinting (`api/sync_check.php`)**:
  - Non-blocking endpoint responding in `<3ms`.
  - Checks SQLite internal `PRAGMA data_version` and table metrics (`COUNT(*)`, `MAX(id)`) across `warehouse.db`, `orders.db`, and `customers.db`.
  - Avoids Windows/NTFS `filemtime` WAL cache lag.
- **Smart In-Place Livewire-style Diffing**:
  - Primary tables are diffed row-by-row matching `data-id`.
  - Automatically preserves active user input focus, caret positions, and selection checkboxes.
  - Multi-target JSON responses dynamically update secondary targets (e.g., `#location-photos-gallery`, `#photo-count-badge`) and auto-open photo `<details id="location-photos-details">` accordions upon newly uploaded photos.
- **Complete Developer Integration Guide**: See [`orders/DOCS/REALTIME_AJAX_SYNC_GUIDE.md`](file:///c:/xampp/htdocs/app/orders/DOCS/REALTIME_AJAX_SYNC_GUIDE.md) for full step-by-step instructions on wiring up new views and tables.
- **Registration Example**:
  ```javascript
  AppSync.register({
      elementId: 'inventory-list',
      url: window.location.pathname + window.location.search + (window.location.search ? '&ajax=1' : '?ajax=1'),
      rowSelector: 'tr',
      rowIdAttribute: 'data-id',
      onUpdate: () => { filterWarehouse(); }
  });
  ```

### 3. State Injection (PHP ➔ JS)
- **Rule**: Do **NOT** declare global JavaScript variables directly in PHP strings.
- **Pattern**:
  1. Wrap data in a JSON script block inside the PHP page:
     ```html
     <script id="module-state" type="application/json">
         <?= json_encode($data_array, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_HEX_AMP) ?>
     </script>
     ```
  2. Parse the text content inside the companion JS file:
     ```javascript
     const state = JSON.parse(document.getElementById('module-state').textContent);
     ```

### 3. Integrated Cross-DB Joins
- **Pattern**: SQLite databases are split by domain (`customers`, `orders`, `warehouse`, `users`, `calendar`).
- **Helper**: Use `Database::queryIntegrated($primary, $attachments, $sql, $params)` rather than manually attaching.
- **Syntax**:
  ```php
  $sql = "SELECT i.*, c.company_name FROM items i LEFT JOIN cust.customers c ON i.customer_id = c.customer_id";
  $stmt = Database::queryIntegrated('orders', ['cust' => 'customers'], $sql);
  ```

### 4. Self-Healing Schema Guard
- **Location**: `prod/core/Schema.php`.
- **Trigger**: Run automatically during `Database::getConnection()`.
- **Migration Policy**: New columns, indexes, or updates are added globally within `Schema::runMigrations()`. They are written idempotently so they run safely on every boot. Do not write `CREATE TABLE` or `ALTER TABLE` statements inside view pages or endpoints.

### 5. Audit Logging with Resilient Fallback
- **Helper**: Use `Audit::log($action, $target_id, $details, $module)` for sensitive alterations (deletions, checkouts, updates).
- **centralized**: DB logs are saved inside `users.db` under the `audit_log` table.
- **Resilience**: If the database is locked, it catches the exception and logs to a flat file at `prod/logs/audit_fallback.log`.

### 6. Intake Vocabulary Caching
- **Endpoint**: `prod/api/get_vocabulary.php`.
- **JS Caching**: `prod/assets/js/vocabulary.js` caches autocomplete terms (brands, models, CPUs) in browser `sessionStorage`. This prevents laggy AJAX completions during fast intake sessions.

### 7. Timezone Configuration
- **Requirement**: The application must enforce the Pacific timezone (`America/Los_Angeles`) to ensure `date()` and `time()` correctly align with the warehouse's physical location, preventing calendar day shifts (e.g., Thursday showing as Friday in UTC after hours).
- **Implementation**: Ensure `date_default_timezone_set('America/Los_Angeles');` is explicitly set in date-dependent views like `calendar.php`.

---

## 🎨 UI/UX Design System Guidelines

- **Typography**: Uses the Google Font *Outfit* (sans-serif) for high scannability in warehouse conditions.
- **Colors**: Defined in `prod/assets/styles/style.css` via CSS custom properties. Uses harmonized HSL variables:
  - `--text-main`: Sleek dark slate/charcoal.
  - `--accent-color`: Vibrant green (`#8cc63f`) representing fulfillment success.
  - `--border-color`: Light slate/gray border divider lines.
  - Glassmorphic backdrops are used for interactive cards and input overlays.

---

## 📱 Mobile (iOS Safari) Constraints
Many warehouse managers perform hardware audits using iPads. To prevent styling degradation and zoom behaviors on mobile iOS Safari, respect the following constraints:
- **Zoom Block**: Form inputs (inputs, selects, textareas) must have a font size of at least `16px`. iOS Safari will automatically zoom the page on focus if the font size is smaller.
- **Viewport Bounds**: Modal windows and overlays should use `100dvh` (Dynamic Viewport Height) to ensure they render cleanly behind the Safari navigation toolbars.
- **Touch Targets**: All clickable elements (buttons, badge inputs, close tags) must maintain a minimum bounding box of `48px` × `48px` to support error-free touch interaction.
- **Hover Dependency**: Never hide critical actions behind hover triggers. All edit and delete paths must be directly clickable on touchscreen interfaces.
- **Customer Registry Lifecycle & Return Navigation (iPhone / iOS Safari)**:
  - **One-Time Consumed Return Handoff**: When a user clicks an order from a customer's history in `customer_registry.php` and navigates to `checkout.php`, the server records `$_SESSION['return_customer_id'] = $customer_id` and `$_SESSION['last_viewed_order_id'] = $active_order_id`. Upon hitting Back in Mobile Safari or tapping the exit checkmark, PHP server-renders the customer's full details and fulfillment history directly into `#side-details` and executes an immediate inline mobile scroll to `[data-order-id]`. `$_SESSION['return_customer_id']` is consumed and unset immediately so subsequent visits stay clean.
  - **Clean Breadcrumb Reset**: Clicking the `1 Customers` breadcrumb (`index.php?reset=1` calling `clearActiveCustomer()`) MUST always clear client storage (`sessionStorage`/`localStorage`), purge session customer state, and render the default blank view (`Select a customer on the left to see full details.`). Never allow sticky storage or session caching to force-select a customer on a clean visit without an explicit `#customer-CUST-xxx` URL hash or query parameter.
  - **Anti-Cache Headers**: `index.php` enforces `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` to prevent iOS Safari BFCache from freezing stale empty states.

---

## 📈 Trends Center Architecture & Rules (`view=trends`)
- **Model Demand Velocity Table Order & Exact Pricing (Do Not Touch)**:
  - The column order must strictly be: `Rank/Customer`, `Brand`, `Model`, `Avg Price`, `Details`, `Latest Sold/Customer Order`, `Units Sold`. The header must remain labeled `Avg Price` and appear before `Details`.
  - **No Price Averaging**: In `trends_data.php`, **NEVER use `AVG(items.unit_price)`**. Rows MUST group by `COALESCE(items.customer_id, orders.customer_id)`, item details (`brand, model, series, cpu, description, notes`), and `ROUND(items.unit_price, 0)`, displaying `MAX(ROUND(items.unit_price, 2)) as avg_price`. Only combine orders when customer, item, and whole-dollar price match.
- **Chart.js Instance Lifecycle**: Always destroy active chart instances (`Chart.getChart('aspChart')`, `Chart.getChart('valuationChart')`, `Chart.getChart('comboPricingChart')`, `Chart.getChart('cpuBrandChart')`) before initializing new instances to prevent canvas collision errors upon tab activation and theme changes.
- **Tab State & Filter Persistence**: Tab navigation must sync with `sessionStorage` (`trends_active_tab`) and the URL search parameter (`?view=trends&tab=...`). Changing the date filter dropdown must invoke `applyTrendsFilter()` to preserve the user's active tab.
- **Dual-Axis Performance Model & View Switcher (Phase 3)**:
  - Tab 2 (*Pricing Curves*) supports dynamic mode toggling via `setPricingChartViewMode('split' | 'combo')`.
  - Mode selection is persisted in `sessionStorage` (`pricing_chart_view_mode`) and hydrated on load.
  - `comboPricingChart` plots Gross Realized Valuation bars on Left Axis (`yValuation`) and Realized ASP curve on Right Axis (`yAsp`) with synchronized dual metrics.
- **Live Matrix Micro-Feedback & Cell Glow (Phase 3 & 4)**:
  - In `tab-matrix` (*B2B Untested*):
    - **Regular Users (Operator, Front Desk)**: Strictly read-only access. Prices render as clean, non-editable chips (`.matrix-price-pill`). Category and row creation/deletion buttons and Action columns are hidden.
    - **Elevated Users (Admin)**: Features a dual-mode interface:
      - `🔒 Reference Mode` (Default): Clean reading view. Clicking any price pill opens a single-cell quick inline editor with instant auto-save and Esc cancel.
      - `✏️ Bulk Edit Mode`: Unlocks all grid cells with spreadsheet-style keyboard ergonomics (<kbd>Enter</kbd> saves and moves to next row in column, <kbd>Tab</kbd> navigates across row). Mouse-wheel number stepping is disabled to prevent accidental price alteration when scrolling.
  - In `tab-tested` (*Tested Market Reference*): Non-Admins receive read-only formatted displays. Actions require Admin privileges.
  - In both matrices, inline cell updates trigger `showMatrixSaveToast(msg, targetInput)` in `trends_modals.js` with `.cell-saved-pulse` and live server persistence.
- **Server-Side Tab Synchronization**:
  - `trends.php` reads `$_GET['tab']` and `$_GET['tested_cat']` during PHP render to mark the requested tab and navigation button as `active` server-side, eliminating client-side tab flashing.
- **Financial Timeline Ordering**: Time-series charts must sort chronologically from left to right (oldest to newest month), while the audit table maintains reverse-chronological order for rapid auditing.
- **1-Click CSV Exports**:
  - **Tab 2 Financial Ledger**: `exportFinancialLedgerCSV()` exports all ledger rows, MoM growth %, share %, and the period totals footer with UTF-8 BOM encoding.
  - **Tab 1 Demand Velocity**: `exportDemandVelocityCSV()` exports all model velocity ranks, pricing, inventory stock, buyer names, and order IDs.
- **Cross-Module Customer Profile & Order History Intelligence (Phase 4)**:
  - Client company names in Tab 4 (*Customer Insights*), Tab 1 (*Model Demand Buyer Names*), and CPU Pricing modal sales lists are clickable (`.customer-profile-link`) to open `#customerProfileModal`.
  - The modal dynamically queries `index.php?view=trends&action=get_customer_profile` in `trends_actions.php` to fetch lifetime spend, total units bought, completed order count, account tenure, recent transaction manifests, and CRM contact details.
  - Features quick-action launch buttons: `View in CRM` (`index.php?view=leads&search=...`) and `New Order Batch` (`index.php?customer_id=...`), plus individual manifest 1-click preview triggers.
- **Global Empty-State Polish (Phase 4)**:
  - Both table-level (`.no-results-row`) and tab-level (`.global-no-results`) empty states display styled search icons, clear typography, and a "Clear Search Filter" button (`clearSearchInput()`).

---

## 🎯 Leads & CRM Architecture & Rules (`view=leads`)
- **Dual-Pane Detail Modal & Stacked Timeline**:
  - The right column of `#leadModal` features a vertically stacked timeline:
    1. **Top Box: 📦 Past Orders List (`#lead-past-orders`)**: Displays order history (Order ID, Date, Total Units, Order Total, Status badge) with manifest preview links.
    2. **Bottom Box: 📜 Interaction Logs (`#interaction-history`)**: Chronological communication timeline (calls, emails, WhatsApp/messages, notes) with quick-log action buttons.
- **Table Sorting**: All 9 data columns (`Customer / Lead`, `Status`, `Source`, `Interest`, `Last Order`, `Balance`, `Last Contact`, `Next Call`, `Notes`) must be sortable using `sortLeadsTable(colIndex, type)` with raw unformatted values in `data-sort-val`.
- **Follow-Up Urgency Tagging**: The `Next Call` column must dynamically display visual status chips:
  - 🔴 **Overdue** (`callback_date < today`)
  - 🟡 **Due Today** (`callback_date == today`)
  - 🟢 **Upcoming** (`callback_date > today`)
- **Real-Time Text Highlighting**: Real-time multi-term search keyword highlighting must be preserved across company names, notes, contact channels, and statuses via `highlightLeadNodeWords()`.
- **1-Click Leads CSV Export**: `exportLeadsCSV()` exports active and filtered accounts with company names, status, urgency, balance, contact dates, and internal notes.

---

## 🔍 Token-Saving Shortcuts for AI Agents
- **Working Zones Grid & Smart Inventory Finder (`view=warehouse`)**: `warehouse.php` implements a drill-down architecture where parent zones control the sub-locations visible (`sector`, `active_zone_name`). On the root gate view (`!$selected_loc && !$active_zone_name`), `smart_finder_panel.php` + `warehouse_smart_finder.js` + `api/warehouse_smart_finder.php` render a full-width keyboard-first smart spreadsheet directly below **Select Working Zone**, combined with the upgraded `inventory_modal.php` + `warehouse_inventory.js` + `api/warehouse_shelf_audit.php` (Rapid Inbound Intake with dynamic 4-sector specs, Smart Inferred Pricing, Auto-Consolidate, and Dynamic Any-Shelf Audit & Reconciliation).
- **Floating Cell Editor & Global `style.css` Gotcha**: `orders/assets/styles/style.css` sets global `th { display: none }`, `table { margin-top: -16px }`, `tr:hover td { transform: scale(1.01) }`, and filled-input green checkmark SVGs (`padding-right: 44px`). Smart Finder neutralizes all of these in `warehouse.css`, enforces `.smart-finder-panel [hidden] { display: none !important }`, and uses a viewport-clamped Floating Cell Editor (`#sf-cell-popover`) for cramped/small screens.
- **Case-Safe Location Joins**: Always join `inventory` to `locations` using exact primary-key match (`LEFT JOIN locations l ON i.location_code = l.location_code`), not `LOWER(...) = LOWER(...)`, because legacy `locations` can hold case-variant codes (`M-3` vs `m-3`). Deduplicate facet maps case-insensitively in PHP.
- **CPU pricing popups**: `trends.php` uses companion JS functions `openCpuPricingModal` and `openOrderPreviewModal` that query standard AJAX endpoints. Keep dialog HTML blocks at the bottom of the PHP file layout.
- **Config & DB Check**: Look directly at `prod/core/database.php` and `prod/core/Schema.php` for table blueprints and schema changes.
- **Pathing reference**: Relative path references are calculated relative to `prod/index.php`. Use `__DIR__` in PHP includes to ensure correct file inclusion.

