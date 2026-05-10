# NagarSetu — Revitalized Plan
## Simple. Community-Driven. Like "Where Is My Train" But For Civic Life.

---

# PART 1 — THE CORE PHILOSOPHY

---

## What You Just Described

You described a platform where the community IS the intelligence. No complex AI pipeline deciding everything. Citizens post, citizens validate, the system promotes based on what the community says and penalises dishonesty. The platform is the referee, not the judge.

```
THE MENTAL MODEL:
  Reddit × Google Maps × WhatsApp group
  for your neighbourhood's problems

  Reddit:       Community votes determine what rises
  Google Maps:  Location is the organizing principle
  WhatsApp:     Urgency notifications to right people

  AI does one job only:
  Check if the post looks real enough to go live
  Everything else is humans
```

---

## The "Where Is My Train" Parallel

```
WHERE IS MY TRAIN:           NAGARSETU:
  User updates train status    User posts civic incident
  Other users confirm          Other users validate
  Crowdsourced truth           Crowdsourced truth
  No government involvement    Government joins later
  Simple, fast, trusted        Simple, fast, trusted
  
  The difference:
  WIMT has no consequence      NagarSetu closes the loop
  Train status just informs    Civic issue gets actioned
  No accountability chain      NGO → Authority → Resolution
```

---

## What The Platform Actually Does

```
CITIZEN POSTS AN INCIDENT
        ↓
SYSTEM DOES A QUICK SANITY CHECK
  (not AI classification — just spam/abuse filter)
        ↓
POST GOES LIVE ON MAP AND FEED
        ↓
COMMUNITY VALIDATES IT
  (nearby users confirm or dispute)
        ↓
IF CONTRADICTORY — NEARBY USERS ASKED TO VOTE
        ↓
HIGH SEVERITY — NGO OR AUTHORITY NOTIFIED
        ↓
NGO REVIEWS → DISPATCHES → ESCALATES TO LOCAL BODY
        ↓
LOCAL BODY RESOLVES
        ↓
KARMA TALLIED FOR EVERYONE INVOLVED
```

That is the entire system. Everything else is a feature of this loop.

---

# PART 2 — THE POSTING SYSTEM

---

## The Post — What a Citizen Fills

Designed like a social media post composer. Fast, familiar, no intimidation.

---

### The Compose Screen

```
┌────────────────────────────────────────────────┐
│  📍 FC Road, Pune  [Change]                    │
│                                                 │
│  Title *                                        │
│  ┌──────────────────────────────────────────┐  │
│  │ Large pothole causing accidents          │  │
│  └──────────────────────────────────────────┘  │
│                                                 │
│  Description (optional)                         │
│  ┌──────────────────────────────────────────┐  │
│  │                                          │  │
│  └──────────────────────────────────────────┘  │
│                                                 │
│  Category *          Subcategory (optional)     │
│  [Infrastructure ▼]  [Pothole ▼]               │
│                                                 │
│  Severity *                                     │
│  ○ Low    ○ Medium    ● High    ○ Critical      │
│                                                 │
│  🚨 Urgency Toggle                              │
│  ┌────────────────────────────────────────┐    │
│  │  ○ Normal    ● Urgent                  │    │
│  └────────────────────────────────────────┘    │
│                                                 │
│  📸 Add Photo (max 5MB)    🎥 Add Video (max 30s)│
│  [  +Photo  ]              [  +Video  ]         │
│                                                 │
│  Privacy                                        │
│  ┌─────────────────────────────────────────┐   │
│  │ 👤 Show my name in post        [ OFF ] │   │
│  │    (OFF = shows area name only)         │   │
│  │                                         │   │
│  │ 🔒 Post anonymously            [ OFF ] │   │
│  │    (ON = not linked to account)         │   │
│  └─────────────────────────────────────────┘   │
│                                                 │
│              [  POST  ]                         │
└────────────────────────────────────────────────┘
```

---

## The Two Privacy Toggles — How They Actually Work

This is a critical design decision. Understand the four combinations:

```
TOGGLE 1: Show my name in post
TOGGLE 2: Post anonymously

COMBINATION 1 (both OFF — default):
  Post appears as:    "Reported from FC Road, Pune"
  Linked to account:  YES (internally)
  User is visible to: Nobody publicly
  System can trace:   YES (for safety investigations)
  Best for:           Most users, most posts

COMBINATION 2 (Toggle 1 ON, Toggle 2 OFF):
  Post appears as:    "Reported by Rahul M., FC Road, Pune"
  Linked to account:  YES (internally and publicly)
  User is visible to: Everyone
  Best for:           Users who want public recognition

COMBINATION 3 (Toggle 1 OFF, Toggle 2 ON):
  Post appears as:    "Reported from FC Road, Pune"
  Linked to account:  NO (system creates one-time anonymous ID)
  User is visible to: Nobody, including the system team
  System can trace:   NO (by design, not just policy)
  Best for:           Corruption, sensitive reports

COMBINATION 4 (both ON — contradictory, handled gracefully):
  System ignores Toggle 1
  If anonymous, there is no name to show
  Post appears as:    "Reported from FC Road, Pune"
  Treated as:         Combination 3

IMPORTANT RULE:
  In ALL combinations, the post is identified by AREA, not by user
  "FC Road, Pune" not "Rahul's report" not any user identifier
  The area tag is the identity of the post
  User identity is strictly secondary and optional
```

---

## Location — GPS and Manual

```
GPS (preferred):
  Auto-detects location when camera opens for photo
  Shows detected location in compose screen
  User confirms or adjusts with pin on map
  GPS coordinates stored as ground truth

MANUAL (when GPS unavailable or user chooses):
  Text field: area name, landmark, pincode
  System geocodes to coordinates
  Tagged as "manual location" internally
  
MANUAL LOCATION PENALTY:
  If NGO or authority physically visits and finds location wrong:
  They can flag "location inaccurate"
  User receives karma penalty (-10 points)
  Post demoted in area search results
  Repeat offenders flagged for admin review
  
  Why this matters:
  Fake locations waste responder time
  Penalty creates accountability for accuracy
  Penalty is proportional — not account suspension for first offence
```

---

## Media Limits

```
PHOTO:   1 photo maximum per post
         Maximum 5MB file size
         Compressed on upload (WebP conversion)
         EXIF data stripped (privacy — no GPS in photo metadata)
         
VIDEO:   1 video maximum per post
         Maximum 30 seconds duration
         Maximum 20MB file size
         Thumbnail auto-generated
         
WHY THESE LIMITS:
  Keeps upload fast on 3G connections
  Reduces storage costs dramatically
  Forces user to pick their best evidence
  Prevents platform from becoming a video dump
  
WHAT HAPPENS IF BOTH PHOTO AND VIDEO SUBMITTED:
  Both accepted
  Photo shown as default in feed card
  Video accessible inside full post view
```

---

## Categories and Subcategories

```
CATEGORIES (mandatory, one selection):
  🚧 Infrastructure
  🌊 Disaster
  🏛️ Corruption
  🌿 Environment
  🍽️ Health and Food
  👶 Child Safety
  👩 Women Safety
  ⚠️ Crime and Safety
  🛒 Consumer Fraud
  🏥 Medical Emergency
  🔥 Fire Hazard
  ❓ Other

SUBCATEGORIES (optional, depends on category):
  Infrastructure:  Pothole | Drainage | Streetlight | Water Supply |
                   Building Damage | Road Damage | Other
  Disaster:        Flooding | Landslide | Structural Collapse | Other
  Corruption:      Bribe Demanded | PDS Fraud | Contractor Fraud |
                   Scheme Leakage | Other
  Environment:     Illegal Dumping | Factory Pollution |
                   Tree Cutting | Noise | Other
  Health and Food: Food Adulteration | Unhygienic Eatery |
                   Mosquito Breeding | Quack Doctor | Other
  Child Safety:    Child Labour | Missing Child | Abuse | Trafficking | Other
  Women Safety:    Harassment | Stalking | Domestic Violence | Other
  Crime:           Theft | Assault | Suspicious Activity | Other
  Consumer Fraud:  MRP Violation | Petrol Pump | Weighing Scale | Other
  Medical:         Accident | Sudden Illness | Other
  Fire Hazard:     Building Fire | Vehicle Fire | Forest Fire | Other

SEVERITY RULES:
  Child Safety:   Minimum severity is HIGH regardless of user selection
  Women Safety:   Minimum severity is HIGH regardless of user selection
  Medical Emergency: Minimum severity is CRITICAL regardless of user selection
  Fire Hazard:    Minimum severity is CRITICAL regardless of user selection
  All others:     User selection respected
  
  WHY: These categories inherently involve life safety
  User may underestimate urgency
  System enforces minimum floor silently
  User sees their selected severity but routing uses floor
```

---

## The Urgency Toggle

```
NORMAL (default):
  Post goes into standard queue
  NGO and authority see it in regular feed
  No push notification sent

URGENT:
  Post immediately pushed as notification to:
    Nearest on-duty NGO volunteers (within 5km)
    Relevant authority for that category and ward
  Post appears with 🚨 badge in feeds
  Higher visibility in feed sorting
  
PENALTY FOR MISUSE:
  If NGO or authority marks an Urgent post as "not urgent":
    User receives -5 karma penalty
    Their Urgent toggle gets limited for 7 days
    (can only use once per 24 hours instead of unlimited)
  
  If 3 or more Urgent posts get marked not urgent:
    Urgent toggle disabled for 30 days
    Admin notified
    
  WHY THIS MATTERS:
  Urgency is valuable only if it is not abused
  Like a fire alarm — loses meaning if triggered constantly
  Community self-policing through consequences
```

---

# PART 3 — THE FEED AND MAP

---

## Feed Sorting Logic

```
WHAT DETERMINES FEED POSITION:

SCORE = (severity_weight × severity)
      + (urgency_bonus if urgent)
      + (weighted_upvotes × karma_tier_multiplier)
      - (weighted_downvotes × karma_tier_multiplier)
      + (recency_factor)
      + (proximity_bonus if within 5km of user)
      - (contradiction_penalty if unresolved contradiction)

SEVERITY WEIGHTS:
  Critical:  ×4
  High:      ×3
  Medium:    ×2
  Low:       ×1

URGENCY BONUS:  +10 flat points

RECENCY FACTOR: decays over 48 hours
  0-6 hours:   +8
  6-24 hours:  +4
  24-48 hours: +2
  48+ hours:   +0

PROXIMITY BONUS:
  Within 1km:  +5
  1-3km:       +3
  3-5km:       +1
  Beyond 5km:  +0

RESULT:
  A critical flooding report 2km from you posted 1 hour ago
  with 20 upvotes will beat a low severity pothole posted yesterday
  with 5 upvotes 8km away
  This is what the user actually wants to see
```

---

## Contradictory Posts — The Feed Card

```
NORMAL POST CARD:
┌──────────────────────────────────────────────┐
│ 🌊 FLOODING    HIGH    FC Road, Pune         │
│ "Water logged road, cars stuck"              │
│ 📸 [photo]                                   │
│ ▲ 23 confirms   ▼ 2 disputes   💬 5          │
│ Reported 2 hours ago                         │
└──────────────────────────────────────────────┘

WHEN CONTRADICTION EXISTS:
┌──────────────────────────────────────────────┐
│ 🌊 FLOODING    HIGH    FC Road, Pune         │
│ "Water logged road, cars stuck"              │
│ 📸 [photo]                                   │
│ ▲ 23 confirms   ▼ 2 disputes   💬 5          │
│ Reported 2 hours ago                         │
│                                              │
│  ⚠️ Alternative report exists for this area  │
│  [ View alternative ]                        │
└──────────────────────────────────────────────┘

THE ALTERNATIVE VIEW (when tapped):
┌──────────────────────────────────────────────┐
│ 🚧 ROADS    LOW    FC Road, Pune             │
│ "Road is completely clear, no flooding"      │
│ ▲ 8 confirms    ▼ 15 disputes    💬 2        │
│ Reported 1 hour ago                          │
│                                              │
│  Which report do you believe?               │
│  [This report is accurate]  [Other is right] │
└──────────────────────────────────────────────┘

DISPLAY RULE:
  Show higher credibility-score post as primary
  Credibility = poster's karma × truth score
  Lower credibility post shown only when user taps "View alternative"
  Icon always visible on primary card so nobody misses the alternative
  Neither post is hidden or suppressed
```

---

## Contradiction Resolution Notification

```
WHO GETS NOTIFIED TO VOTE:

PRIORITY 1 — Currently in that location
  Users whose live GPS is within 5km of incident right now
  App sends notification: "Two conflicting reports near you.
  Flooding vs Clear road at FC Road. Can you verify?"
  
PRIORITY 2 — Recently in that location  
  Users whose last known GPS was within 5km in past 2 hours
  Same notification

PRIORITY 3 — Residents of that area
  Users who have set that pincode as their home location
  Same notification

PRIORITY 4 — Work/regular location
  Users who frequently appear in that location (based on past GPS)
  Same notification

NOTIFICATION IS OPTIONAL:
  User can ignore it
  User can tap to open the two posts and vote
  User can tap "I'm not there right now" to stop getting these
  
RESOLUTION TIMING:
  After 2 hours OR 20 community votes (whichever comes first):
  Post with higher weighted votes becomes PRIMARY
  Other becomes ALTERNATIVE (still visible, never deleted)
  If close (within 20% either way): both remain equal weight
  If authority resolves: their resolution determines truth
    → authority confirms flooding: flood poster vindicated
    → authority confirms clear road: clear poster vindicated
```

---

## Map View

```
MAP SHOWS:
  All active incidents as coloured pins
  
PIN COLOURS:
  🔴 Critical (and Medical, Fire, Child, Women minimum floor)
  🟠 High
  🟡 Medium
  🟢 Low
  ⚫ Resolved (faded, can be toggled off)

PIN CLUSTERS:
  When zoomed out, pins cluster with count
  Tap cluster to zoom in and see individual pins
  Cluster colour = highest severity in cluster

FILTERS (top of map):
  Category filter (chips: All | Infrastructure | Disaster | etc.)
  Status filter: Active | Resolved | All
  Time filter: Today | This week | This month

5KM PROXIMITY CIRCLE:
  When user opens map, their location shown
  5km radius circle drawn around their location
  This is the default "near me" view

AREA SEARCH:
  Search bar at top of map
  Type area name, pincode, or landmark
  Map centres on that area
  Shows all incidents within 5km of searched location
  List view below map shows same incidents sorted by severity
```

---

# PART 4 — THE VOTING AND KARMA SYSTEM

---

## How Voting Works

```
ANY USER CAN:
  ▲ Confirm — "I believe this report is real and accurate"
  ▼ Dispute — "I don't believe this report is accurate"
  
ONE VOTE PER INCIDENT PER USER
  Can change vote once within 30 minutes
  After 30 minutes, vote is locked

VOTE WEIGHT (based on voter's karma tier):
  New User      (0-100 karma):    0.5× weight
  Active        (101-250 karma):  1.0× weight
  Trusted       (251-500 karma):  1.5× weight
  Ward Champion (501-750 karma):  1.8× weight
  Civic Guardian(751-1000 karma): 2.0× weight

PROXIMITY BONUS ON VOTE:
  Voter is within 1km of incident:  vote weight ×3
  Voter is within 5km:              vote weight ×2
  Voter is beyond 5km:              vote weight ×1 (standard)
  
  EXAMPLE:
  Civic Guardian 800km away confirms: 2.0 × 1.0 = 2.0 weight
  New User 200m from incident confirms: 0.5 × 3.0 = 1.5 weight
  Trusted Reporter 2km away confirms: 1.5 × 2.0 = 3.0 weight
  
  Physical proximity matters more than social standing
  Someone actually there is more reliable than anyone online
```

---

## Karma Rules — Complete

```
EARNING KARMA:

  POSTING:
    Post survives 24 hours without being flagged:          +2
    Post gets 5+ confirms:                                 +5
    Post gets 10+ confirms:                                +8
    Post marked resolved by authority:                     +25
    Post you made was the first for that incident:         +10
    You correctly used Urgent toggle (confirmed by NGO):   +5

  VOTING:
    You confirmed a post that was later validated:         +10
    You disputed a post that was later found fake:         +10
    
  COMMUNITY:
    30 consecutive days of activity:                       +15
    First reporter in a new area (no prior reports):       +10

LOSING KARMA:

  POSTING:
    Post flagged as spam/fake by NGO or authority:         -40
    Manual location found to be inaccurate:                -10
    Urgency toggle marked "not urgent" by NGO/authority:   -5
    Urgency misuse 3+ times: toggle disabled 30 days
    
  VOTING:
    You confirmed a post later found to be false:          -5
    You disputed a post later found to be true:            -5
    
  KARMA TIERS:
    New User:       0-100
    Active:         101-250
    Trusted:        251-500
    Ward Champion:  501-750
    Civic Guardian: 751-1000
    
  KARMA DECAY:
    No activity for 60 days: -2% per week (floor at 100)
    Return bonus: first 3 posts after return get 1.5× karma gain

KARMA TALLY AT RESOLUTION:
  When an incident is marked resolved:
  System looks back at all votes on the two sides
  The "correct" side: their voters get +10 karma
  The "wrong" side: their voters get -5 karma
  The poster whose report was accurate: +25 karma
  The poster whose contradicting report was wrong: -15 karma
  
  IF NO CONTRADICTION:
  All confirmers of resolved post: +10 karma
  All disputers of resolved post: -5 karma
```

---

# PART 5 — THE WORKFLOW SYSTEM

---

## How NGO and Local Body Workflows Work

This is the most important part. It is a structured accountability chain.

---

## The Workflow States

```
REPORTED
    ↓
UNDER REVIEW (NGO or authority picks it up)
    ↓
DISPATCHED (NGO sends individual to investigate)
    ↓
ESCALATED TO LOCAL BODY (if NGO cannot resolve alone)
    ↓
IN PROGRESS AT LOCAL BODY (department assigned)
    ↓
RESOLVED
    ↓
VERIFIED (citizen confirms resolution)

ALTERNATIVELY:
    ↓
MARKED NOT URGENT (post demoted, poster penalised if wrong)
    ↓
CLOSED WITHOUT ACTION (with reason, visible publicly)
```

---

## NGO Workflow

```
STEP 1 — NGO SEES THE POST
  Post appears in NGO's feed for their operating area
  If post is Urgent: they receive a push notification
  If post is Critical severity: they receive a push notification

STEP 2 — UNDER REVIEW
  NGO taps "Take Under Review"
  Post status changes to UNDER REVIEW
  Citizens who follow the post see: "NGO XYZ is reviewing this"
  Post now has 48-hour SLA for NGO to take next action

STEP 3A — NGO DISPATCHES INDIVIDUAL
  NGO taps "Dispatch"
  Selects or assigns one of their registered volunteers/workers
  That individual receives notification with incident details
  Post status: DISPATCHED
  Individual's name shown to NGO internally (not publicly)
  Individual travels to location, assesses situation

STEP 3B — INDIVIDUAL UPDATES FROM SITE
  Individual can add a field report (text + photo)
  This appears as an official update on the post
  Visible to everyone as "NGO Update"

STEP 4A — NGO CAN RESOLVE
  If NGO/individual fixes it themselves:
  Tap "Mark Resolved" + upload proof photo
  Post moves to RESOLVED
  NGO gets karma bonus
  Individual gets karma bonus (if they have an account)
  
STEP 4B — NGO ESCALATES TO LOCAL BODY
  If issue requires municipal/government action:
  Tap "Escalate to Local Body"
  Select department from configured list for that area
  Add note explaining what was found on ground
  Post moves to ESCALATED
  Relevant local body department receives notification

STEP 5 — LOCAL BODY RECEIVES
  Appears in their queue with NGO's field report attached
  They can:
    Accept and assign to officer
    Reassign to different department (with reason)
    Reject escalation (with reason, visible publicly)
  
STEP 6 — LOCAL BODY RESOLVES
  Department officer marks resolved + uploads proof
  Post moves to RESOLVED
  Local body gets resolution credit
  NGO gets assist credit (they escalated correctly)

NGO KARMA:
  Reviewed and correctly assessed urgency:   +5
  Dispatched individual:                     +3
  Escalated to correct department:           +10
  Issue resolved after NGO escalation:       +20
  Resolved directly by NGO:                  +30
  Marked not urgent and was wrong:           -10
  Reviewed but abandoned (no action, no close): -8 after 72 hours
```

---

## Local Body Workflow

```
LOCAL BODY ROLES AND WHAT THEY SEE:

EACH DEPARTMENT SEES ONLY THEIR CATEGORY:
  Roads Department:     Infrastructure incidents
  Health Department:    Health and Food incidents
  Police:               Crime, Women Safety, Child Safety incidents
  Child Welfare:        Child Safety incidents
  Environment Dept:     Environment incidents
  Anti-Corruption:      Corruption incidents (bypasses normal routing)
  Fire Department:      Fire Hazard incidents

ANTI-CORRUPTION FIREWALL:
  Corruption reports are NEVER routed to the local ward office
  They go directly to Vigilance / Anti-Corruption department
  This is hardcoded and cannot be changed by any government client
  Reason: the accused is often the local official
  
CHILD, WOMEN, MEDICAL, FIRE:
  Routed simultaneously to:
    Relevant department (Child Welfare / Police / Health / Fire)
    AND nearest NGO with matching skill tag
  Both receive the same notification at the same time
  Neither waits for the other

LOCAL BODY WORKFLOW:

  RECEIVE INCIDENT (from direct citizen report or NGO escalation)
          ↓
  ACKNOWLEDGE (within SLA time, visible publicly)
          ↓
  ASSIGN TO OFFICER (internal, not shown publicly)
          ↓
  UPDATE STATUS as work progresses
          ↓
  CAN REASSIGN to different department (one reassignment allowed)
  Reason for reassignment visible publicly
          ↓
  MARK RESOLVED with proof photo
          ↓
  CITIZEN HAS 72 HOURS TO DISPUTE RESOLUTION
    Citizen confirms: case closed, karma awarded
    Citizen disputes: reopened, authority karma penalised
    No response: auto-closed after 72 hours

LOCAL BODY KARMA (yes, organisations get karma too):
  Acknowledged within SLA:         +5
  Resolved within SLA:             +20
  Citizen confirmed resolution:    +10
  Resolved after SLA breach:       +5 (still rewarded but less)
  Citizen disputed resolution:     -15
  Incorrect reassignment:          -8
  SLA breach without any action:   -10 per day after breach
  
SLA TARGETS (configured per tenant, defaults):
  Critical / Medical / Fire:   2 hours acknowledgement
  High / Child / Women:        24 hours acknowledgement
  Medium:                      72 hours acknowledgement
  Low:                         7 days acknowledgement
```

---

## Contact Permission System

```
THE PROBLEM:
  NGO or official may need to contact the citizen who reported
  Citizen should never receive unsolicited contact
  If something happens to citizen, system needs to help investigators

THE SOLUTION — CONTACT REQUEST:

  NGO or authority clicks "Request Contact"
  on any incident (whether or not poster is anonymous)
  
  IF POSTER IS NOT ANONYMOUS:
    Citizen receives notification:
    "NGO [XYZ] wants to contact you about your report on FC Road.
     Do you allow this?"
    [ Allow ] [ Decline ]
    
    If Allow: their contact info shared only with that NGO for that case
    If Decline: NGO cannot contact, must use platform comments only
    
  IF POSTER IS ANONYMOUS:
    Anonymous poster receives notification via platform
    (system knows their account even though post is anonymous)
    Same flow as above
    
    If Allow: contact info shared (anonymity of post maintained on feed,
              but communication channel opened)
    If Decline: NGO uses platform comments only

SAFETY RECORD:
  Every contact request is logged:
  - Who requested
  - When
  - Whether approved or declined
  - If approved: timestamp of every message exchanged
  
  WHY THIS MATTERS:
  If anything happens to the citizen after contact was established:
  System has a complete record of who contacted them
  This is admissible in legal proceedings
  Potential suspects identifiable from contact log
  
  IMPORTANT: This log is only accessible by:
  - Platform admin
  - Law enforcement with proper legal process
  - Not even the NGO or authority can see the full log
```

---

# PART 6 — NOTIFICATION SYSTEM

---

## Who Gets Notified and When

```
CRITICAL / MEDICAL / FIRE / CHILD / WOMEN POST:
  Immediate push to:
    Nearest NGO with relevant skill (within 10km)
    Relevant authority department for that ward
    On-duty volunteers within 5km (if any)

HIGH SEVERITY:
  Push notification to:
    NGOs subscribed to that category in that area
    Relevant authority (in their queue, no emergency push)

MEDIUM SEVERITY:
  Appears in NGO and authority feeds
  No push notification

LOW SEVERITY:
  Appears in feeds only
  No notification to NGO or authority

CONTRADICTION DETECTED:
  Push to users within 5km currently or recently
  Push to users with that pincode as home
  "Two conflicting reports near you. Help us verify."

RESOLUTION NOTIFICATION:
  Push to: original reporter (if not fully anonymous)
  Push to: everyone who followed the incident
  Push to: everyone who voted (confirmation of karma change)

SLA BREACH:
  Internal alert to platform admin
  Authority's supervisor sees it on their dashboard
  No citizen-facing notification (no public shaming before resolution)
  After 2× SLA breach: public "Awaiting Response" badge appears on post
```

---

# PART 7 — SEARCH AND AREA PAGES

---

## Search

```
SEARCH BAR (top of app, always visible):
  Type: area name, pincode, landmark, or keyword
  
RESULTS SHOW:
  Area match at top (if recognised location)
  Recent incidents matching keyword
  Sorted by: most recent + highest severity first
  
AREA SEARCH RESULTS PAGE:
  Header: "FC Road, Pune — 12 active incidents"
  Map view toggle + list view toggle
  Filter chips: All | Infrastructure | Disaster | etc.
  Each card shows: category, severity, time, confirm/dispute counts
  5km radius automatically applied around searched location
```

---

## Area / Ward Public Page

```
ACCESSIBLE WITHOUT LOGIN at:
  nagarsetu.in/area/pune/fc-road
  nagarsetu.in/area/pune/ward-12
  nagarsetu.in/pincode/411005

SHOWS:
  Total active incidents in this area
  Breakdown by category (simple bar chart)
  Average resolution time (if data exists)
  Longest unresolved incident (with counter)
  Recent resolutions (celebrates wins)
  
  List of all active incidents (severity sorted)
  Each incident card linkable and shareable
  
NO PERSONAL DATA ON THIS PAGE:
  No usernames (even if poster chose to show name,
  the area page only shows "area" not user)
  No account links
  No karma scores of individuals
  
WHY THIS PAGE EXISTS:
  Journalists use it for stories
  RWA committees share it in meetings
  Councillors monitor it before elections
  Citizens share it on WhatsApp
  Governments see it before subscribing
  This page IS the sales pitch to government
```

---

# PART 8 — TRUST AND SAFETY

---

## What the System Checks Before Post Goes Live

```
THIS IS NOT AI CLASSIFICATION
THIS IS SPAM AND ABUSE FILTERING ONLY

AUTOMATIC CHECKS (< 1 second):

  1. DUPLICATE LOCATION CHECK
     Is there already an active unresolved post
     within 100 metres of same category in last 24 hours?
     If YES: show user "Similar report exists nearby. View it?"
     User can confirm it is different and post anyway
     Or merge their confirmation into existing post

  2. CONTENT FILTER
     Does description or title contain hate speech, slurs,
     or content violating community guidelines?
     If YES: post held for moderation (not published)
     User notified: "Your post is under review"

  3. MEDIA SCAN
     Is the photo/video real (not a stock photo or screenshot)?
     Basic hash check: is this exact image already on the platform
     from a different location? (potential fake repost)
     If flagged: post published but internally flagged for review

  4. ACCOUNT CHECK
     Is this account less than 1 hour old?
     Is this account posting more than 5 times in 1 hour?
     If YES: post held for 15-minute delay before publishing
     (slows down coordinated spam without blocking legitimate users)

  5. LOCATION SANITY CHECK
     Is the GPS location in the middle of an ocean or uninhabited area?
     Is the GPS location in a country the platform does not serve?
     If YES: flag for review

WHAT THE SYSTEM DOES NOT CHECK AT POST TIME:
  Whether the incident is real (community does this)
  Whether the category is correct (community corrects this)
  Whether the severity is appropriate (NGO/authority corrects this)
  
  WHY: Automated verification is both unnecessary and counterproductive
  False positives would block legitimate urgent reports
  The community + NGO + authority chain is the verification
```

---

## Moderation Queue

```
WHO HANDLES MODERATION:
  Civic Guardians (karma > 750):
    First-pass review of community-flagged posts
    Can approve (post continues normally) or
    Escalate to platform admin
    
  Platform admin:
    Final decision on contested posts
    Handle government-level complaints
    Handle legal requests (law enforcement, court orders)

WHAT CAN BE FLAGGED BY ANYONE:
  Fake/misinformation
  Hate speech or offensive content
  Privacy violation (someone posted another person's photo without consent)
  Spam or duplicate

WHAT HAPPENS WHEN FLAGGED:
  Post remains visible (not immediately removed)
  Flag count shown to moderators
  If 5+ independent flags within 1 hour: post temporarily hidden
  pending moderator review (restored if found legitimate)

WHAT IS NEVER REMOVED:
  A legitimate civic complaint, even if embarrassing to officials
  Historical resolved incidents (civic memory)
  Anonymous reports that followed the rules
  Any child safety report (permanent retention, legal requirement)
```

---

# PART 9 — FEATURES YOUR REQUIREMENTS SUGGEST BUT DIDN'T STATE

---

These are gaps worth adding based on the logic of what you described.

---

**Resolution proof must be mandatory, not optional.** Any authority or NGO marking something resolved must upload at least one photo. Without this, resolution means nothing. "Resolved" without evidence is just a checkbox.

**Resolution time should be publicly visible on every resolved post.** "Resolved in 3 days" or "Resolved in 47 days" shown on the card. This is the accountability mechanism that makes authority performance transparent without requiring a government to subscribe to analytics.

**The urgency toggle needs a cooldown.** After triggering Urgent, same user cannot trigger Urgent again for 4 hours. Prevents a single user from spamming urgent notifications.

**Posts need a maximum active lifespan.** If a Low severity post receives no votes, no comments, and no authority action for 30 days, it auto-archives. It is not deleted — it is archived and still searchable — but it leaves the active feed. This prevents feed clutter from ancient unverified reports.

**The "I am at this location now" button.** When a user opens a contradiction notification, give them an explicit "I am physically here right now" button. This tags their vote with physical presence verification. Weighted 3× as designed, but the explicit declaration creates accountability. If someone lies about being there, that is a karma-penalised offence.

**NGO and authority response must be visible on the public post.** When an NGO takes a post under review, citizens following it should see "NGO XYZ has taken this under review." When authority acknowledges, citizens see "Roads Department has acknowledged this." This visibility is what makes the accountability chain work. Without it, the workflow is invisible to the people who care most.

**A simple "share to WhatsApp" button on every post card.** Not behind a share menu. Right on the card. One tap. Pre-formatted message with the post title, area, severity, and a link. This is the primary organic growth mechanism in India.

**Offline mode for posting.** If a user has no connectivity, they should be able to compose a post, take a photo, and drop a pin. The post sits in a local draft queue and submits automatically when connectivity returns. This is critical for disaster scenarios where the user is reporting flooding but the network is congested.

**New user grace period.** A new account's first 5 posts are not penalised for inaccurate location or wrong category. This removes the fear of making mistakes for genuine new users. Karma penalties activate after account is 7 days old.

**The NGO and authority "close without action" option needs a public reason.** If NGO or authority closes a post without resolving it, they must select a reason from a list (outside jurisdiction, duplicate of another report, cannot be verified, resolved by another department, etc.) and this reason is visible publicly on the post. Invisible closures create distrust.

**Resolved posts should show before and after.** Original poster's photo alongside authority's resolution proof photo. Side by side if both exist. This visual comparison is the most satisfying content on the platform — it shows the system working. It also makes the content shareable and viral in a positive way.

---

# PART 10 — WHAT TO BUILD AND IN WHAT ORDER

---

## Phase 1 — The Social Core (Months 1-3)

```
Build only what creates the posting and validation loop.
Nothing else.

  ✓ Phone OTP registration and login
  ✓ Post composer (title, category, severity, GPS, photo, video)
  ✓ Two privacy toggles (show name / post anonymously)
  ✓ Urgency toggle
  ✓ Feed (simple sort by recency + severity for now)
  ✓ Map view with pins
  ✓ Upvote and downvote
  ✓ Follow post
  ✓ WhatsApp share button
  ✓ Basic karma tracking (no decay, no tiers yet)
  ✓ Public area page (no login needed)
  ✓ Area search
  ✓ Duplicate location check before post
  ✓ Push notifications for follows and votes

DO NOT BUILD YET:
  NGO workflow
  Authority portal
  Contradiction resolution flow
  Karma tiers and penalties
  Analytics
  Anything complex
```

---

## Phase 2 — Validation and Contradiction (Months 4-5)

```
  ✓ Contradiction detection (same location, opposing content)
  ✓ Alternative report icon on feed card
  ✓ Contradiction notification to nearby users
  ✓ "I am here now" verification button
  ✓ Karma tiers and weighted voting
  ✓ Karma penalties and rewards
  ✓ Resolution tally and karma adjustment
  ✓ Urgency toggle cooldown and penalty system
```

---

## Phase 3 — NGO and Authority Workflow (Months 6-8)

```
  ✓ NGO account type and registration
  ✓ NGO feed for their operating area
  ✓ Under Review → Dispatched → Escalate → Resolve workflow
  ✓ Contact permission request system
  ✓ Authority account type and jurisdiction setup
  ✓ Authority queue (severity sorted)
  ✓ Status updates visible on post
  ✓ Resolution proof upload (mandatory)
  ✓ SLA tracking
  ✓ Citizen resolution confirmation window
  ✓ Reassignment between departments
  ✓ Anti-corruption firewall (corruption bypasses local authority)
  ✓ Critical category simultaneous routing
    (Child, Women, Medical, Fire → multiple recipients at once)
```

---

## Phase 4 — Intelligence and Scale (Months 9-12)

```
  ✓ Government analytics dashboard
  ✓ Hotspot heuristic (incident density + time patterns)
  ✓ Contractor recurrence detection
  ✓ Anonymous posting (cryptographic, not just policy)
  ✓ Evidence locker for sensitive reports
  ✓ Offline draft queue
  ✓ Multi-language UI
  ✓ Multi-tenant architecture (second government client)
  ✓ Sentence-BERT duplicate detection
  ✓ Corruption entity registry
  ✓ Before and after photo comparison on resolved posts
```

---

## The Tech Stack — Kept Simple

```
MOBILE APP:     React Native (iOS + Android, one codebase)
WEB APP:        React.js (same components as mobile where possible)
BACKEND:        Node.js + Express (simple, well-known)
DATABASE:       MongoDB (flexible schema, good for geospatial)
REAL-TIME:      Socket.IO (live feed updates, notifications)
MEDIA:          Cloudinary (free tier for Phase 1)
NOTIFICATIONS:  Firebase Cloud Messaging (free, generous tier)
MAPS:           Leaflet.js + OpenStreetMap (free, no API cost)
HOSTING:        Render (backend) + Vercel (web) + MongoDB Atlas (free tiers)
ML:             Phase 1-3: None. Phase 4: Sentence-BERT only.
TOTAL COST:     Phase 1: Near zero. Phase 2-3: <$200/month.
```

---

## Where This Plan Can Fall Short

**The karma system can be gamed by friend groups.** A group of friends can create accounts, post fake incidents, and upvote each other to gain credibility. The proximity weighting helps but does not fully solve this. The penalty system creates accountability but only kicks in at resolution, which could be weeks away. Mitigation: device fingerprinting to detect account farms, velocity limits on karma gain in first 30 days.

**NGO quality is uneven.** Some NGOs will be genuine and responsive. Others will mark things Under Review to claim credit and never follow through. The abandoned review penalty (-8 karma after 72 hours) helps but is not sufficient. NGO accounts need a probation period and minimum activity requirements to maintain active status.

**The contact permission system creates a false sense of safety.** If an authority contacts a citizen and that citizen is harmed, the contact log helps investigators but does not prevent the harm. Make this limitation explicit in the terms of service and user-facing copy. The system assists investigation, it does not guarantee safety.

**Resolution verification by citizen is rarely used on all platforms.** In practice, citizens rarely come back to confirm resolution. The 72-hour auto-close solves the operational problem but means many resolutions are unverified. Consider a simpler one-tap confirmation notification sent exactly once, 24 hours after resolution is marked.

**Local body adoption is not guaranteed.** The platform works without government involvement for Phase 1-3. But for full accountability loop closure, local authorities must actually respond. Without them, unresolved issues pile up and citizen frustration grows. The public area page and resolution time counters create political pressure, but some authorities will simply ignore the platform. Plan for this and be honest with users that the platform increases visibility but cannot force action.