-- SafeVenue initial schema
-- Money is stored in whole rupees (INTEGER). Dates are DATE, timestamps are TIMESTAMPTZ.

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  phone         VARCHAR(20),
  password_hash TEXT NOT NULL,
  role          VARCHAR(20) NOT NULL CHECK (role IN ('customer', 'owner', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE event_types (
  id   SERIAL PRIMARY KEY,
  slug VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL
);

CREATE TABLE venues (
  id                SERIAL PRIMARY KEY,
  owner_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name              VARCHAR(150) NOT NULL,
  description       TEXT NOT NULL DEFAULT '',
  city              VARCHAR(80) NOT NULL,
  area              VARCHAR(120),
  address           TEXT NOT NULL,
  capacity_min      INTEGER NOT NULL DEFAULT 1 CHECK (capacity_min > 0),
  capacity_max      INTEGER NOT NULL CHECK (capacity_max >= capacity_min),
  price_per_head    INTEGER NOT NULL CHECK (price_per_head >= 0),
  food_type         VARCHAR(10) NOT NULL CHECK (food_type IN ('veg', 'non_veg', 'both')),
  has_parking       BOOLEAN NOT NULL DEFAULT false,
  setting           VARCHAR(10) NOT NULL CHECK (setting IN ('indoor', 'outdoor', 'both')),
  contact_phone     VARCHAR(20),          -- never returned by public APIs
  status            VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason  TEXT,
  is_featured       BOOLEAN NOT NULL DEFAULT false,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_venues_city ON venues (LOWER(city));
CREATE INDEX idx_venues_status ON venues (status);
CREATE INDEX idx_venues_owner ON venues (owner_id);

-- Which event types a venue hosts (many-to-many)
CREATE TABLE venue_event_types (
  venue_id      INTEGER NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  event_type_id INTEGER NOT NULL REFERENCES event_types(id) ON DELETE CASCADE,
  PRIMARY KEY (venue_id, event_type_id)
);

CREATE TABLE venue_images (
  id         SERIAL PRIMARY KEY,
  venue_id   INTEGER NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  url        TEXT NOT NULL,
  caption    VARCHAR(200),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_venue_images_venue ON venue_images (venue_id);

CREATE TABLE venue_amenities (
  id       SERIAL PRIMARY KEY,
  venue_id INTEGER NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  name     VARCHAR(100) NOT NULL,
  UNIQUE (venue_id, name)
);

-- Safety layer. A row can only be 'verified' if it carries who verified it, when, and the evidence.
-- This is enforced by the database, so no code path can create an unsourced "verified" badge.
CREATE TABLE safety_checks (
  id             SERIAL PRIMARY KEY,
  venue_id       INTEGER NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  check_type     VARCHAR(30) NOT NULL CHECK (check_type IN (
                   'cctv', 'security_guard', 'female_staff', 'secure_parking',
                   'fire_extinguisher', 'first_aid_kit', 'emergency_exit', 'washroom_cleanliness')),
  status         VARCHAR(15) NOT NULL DEFAULT 'claimed' CHECK (status IN ('verified', 'claimed', 'not_available')),
  owner_note     TEXT,                     -- what the venue says about this check
  claimed_at     TIMESTAMPTZ,              -- when the venue last made / changed the claim
  verified_at    DATE,
  verified_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  verification_method VARCHAR(30) CHECK (verification_method IN ('site_visit', 'document_review', 'video_call')),
  evidence_note  TEXT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (venue_id, check_type),
  CONSTRAINT verified_requires_evidence CHECK (
    status <> 'verified' OR (
      verified_at IS NOT NULL
      AND verification_method IS NOT NULL
      AND evidence_note IS NOT NULL
      AND length(trim(evidence_note)) > 0
    )
  )
);
CREATE INDEX idx_safety_checks_status ON safety_checks (status);

-- Owner-defined slots. The UNIQUE constraint is what makes double booking impossible.
CREATE TABLE availability (
  id         SERIAL PRIMARY KEY,
  venue_id   INTEGER NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  date       DATE NOT NULL,
  slot       VARCHAR(10) NOT NULL CHECK (slot IN ('morning', 'afternoon', 'evening')),
  status     VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'booked', 'blocked')),
  booking_id INTEGER,                      -- FK added after bookings exists
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_availability_venue_date_slot UNIQUE (venue_id, date, slot),
  CONSTRAINT booked_has_booking CHECK ((status = 'booked') = (booking_id IS NOT NULL))
);
CREATE INDEX idx_availability_date ON availability (date);

CREATE TABLE bookings (
  id               SERIAL PRIMARY KEY,
  customer_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  venue_id         INTEGER NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  availability_id  INTEGER REFERENCES availability(id) ON DELETE SET NULL,
  event_type_id    INTEGER REFERENCES event_types(id),
  event_date       DATE NOT NULL,
  slot             VARCHAR(10) NOT NULL CHECK (slot IN ('morning', 'afternoon', 'evening')),
  guest_count      INTEGER NOT NULL CHECK (guest_count > 0),
  menu_preference  VARCHAR(10) NOT NULL CHECK (menu_preference IN ('veg', 'non_veg', 'both')),
  add_ons          JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes            TEXT,
  status           VARCHAR(10) NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'accepted', 'rejected', 'completed', 'cancelled')),
  status_reason    TEXT,                   -- owner's reason for reject, or cancel reason
  estimated_total  INTEGER NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_bookings_event_date ON bookings (event_date);
CREATE INDEX idx_bookings_customer ON bookings (customer_id);
CREATE INDEX idx_bookings_venue ON bookings (venue_id);
-- Second line of defence: only one live booking per venue/date/slot
CREATE UNIQUE INDEX uq_bookings_live_slot ON bookings (venue_id, event_date, slot)
  WHERE status IN ('accepted', 'completed');

ALTER TABLE availability
  ADD CONSTRAINT fk_availability_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL;

CREATE TABLE vendors (
  id                   SERIAL PRIMARY KEY,
  user_id              INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name                 VARCHAR(150) NOT NULL,
  category             VARCHAR(20) NOT NULL CHECK (category IN (
                         'catering', 'decoration', 'cake', 'dj', 'games_host', 'photography', 'return_gifts')),
  city                 VARCHAR(80) NOT NULL,
  description          TEXT NOT NULL DEFAULT '',
  price_min            INTEGER NOT NULL CHECK (price_min >= 0),
  price_max            INTEGER NOT NULL CHECK (price_max >= price_min),
  price_unit           VARCHAR(20) NOT NULL DEFAULT 'per_event' CHECK (price_unit IN ('per_event', 'per_head', 'per_hour', 'per_piece')),
  phone                VARCHAR(20),        -- never returned by public APIs
  id_verification      VARCHAR(15) NOT NULL DEFAULT 'pending' CHECK (id_verification IN ('verified', 'pending', 'not_available')),
  business_verification VARCHAR(15) NOT NULL DEFAULT 'pending' CHECK (business_verification IN ('verified', 'pending', 'not_available')),
  police_verification  VARCHAR(15) NOT NULL DEFAULT 'not_available' CHECK (police_verification IN ('verified', 'pending', 'not_available')),
  is_verified          BOOLEAN NOT NULL DEFAULT false,
  verified_at          DATE,
  verified_by          INTEGER REFERENCES users(id) ON DELETE SET NULL,
  verification_note    TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT vendor_verified_requires_source CHECK (
    is_verified = false OR (verified_at IS NOT NULL AND verification_note IS NOT NULL)
  )
);
CREATE INDEX idx_vendors_city ON vendors (LOWER(city));
CREATE INDEX idx_vendors_category ON vendors (category);

CREATE TABLE vendor_bookings (
  id         SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  vendor_id  INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  notes      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (booking_id, vendor_id)
);

CREATE TABLE reviews (
  id            SERIAL PRIMARY KEY,
  booking_id    INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  venue_id      INTEGER NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  customer_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating        SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body          TEXT NOT NULL,
  is_hidden     BOOLEAN NOT NULL DEFAULT false,
  hidden_reason TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_reviews_venue ON reviews (venue_id);

-- Mock payments only. No real gateway is integrated.
CREATE TABLE payments (
  id         SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  amount     INTEGER NOT NULL CHECK (amount > 0),
  status     VARCHAR(10) NOT NULL CHECK (status IN ('succeeded', 'failed', 'refunded')),
  provider   VARCHAR(20) NOT NULL DEFAULT 'mock' CHECK (provider = 'mock'),
  reference  VARCHAR(40) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_payments_booking ON payments (booking_id);

-- Disputes raised on a booking, handled by admins
CREATE TABLE disputes (
  id          SERIAL PRIMARY KEY,
  booking_id  INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  raised_by   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason      TEXT NOT NULL,
  status      VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolution  TEXT,
  resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX idx_disputes_status ON disputes (status);
