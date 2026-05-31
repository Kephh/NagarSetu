# NagarSetu Functional Documentation

## Overview

NagarSetu is a civic intelligence and incident management platform for reporting, validating, routing, and resolving local public issues. It is built around three primary participant groups:

- Citizens, who report incidents, vote on credibility, follow updates, and resolve issues they posted.
- NGOs, who review incidents, dispatch volunteers, add field reports, escalate issues, and manage their operational groups.
- Authorities, who accept escalations, reassign work, track SLAs, and close incidents.

The product also supports admin-level access for operational control and login, plus a public area search and map view for browsing community activity.

## Product Goals

The system is designed to:

- Collect location-based civic incident reports with photo or video evidence.
- Let the community validate reports through weighted voting and on-site presence checks.
- Detect contradictions and duplicate reports so the most credible version rises to the top.
- Route issues to the correct department or organization.
- Track progress through a workflow with SLA deadlines and status history.
- Reward accurate, active participation using a karma system.

## User Roles

### Citizen

Citizens can:

- Sign up or sign in with phone number and OTP.
- Create incident reports.
- Vote to confirm or dispute incidents.
- Use the "I am here now" flow to strengthen a vote when physically near the incident.
- Follow incidents and add comments.
- Resolve their own incident reports when they have proof.
- View incident details, map views, area pages, and public feeds.

### NGO

NGO users can:

- Access the operational dashboard.
- Take incidents under review.
- Dispatch volunteers.
- Add field reports.
- Escalate incidents to authorities.
- Request contact with a poster.
- Create or join groups and switch into a group context.

### Authority

Authority users can:

- Accept escalations.
- Reassign incidents once.
- Add field reports.
- Close cases and manage department-level workflow.
- Review dashboard analytics and queues.

### Admin

Admins can:

- Log in with phone number and password.
- Perform all NGO and authority actions.
- Use elevated workflow actions.
- Create or manage groups.

## Main Functional Areas

### 1. Authentication

Authentication is phone-number based for regular users.

Implemented auth flows:

- OTP send and verify.
- Admin login with password.
- Token refresh using rotating refresh tokens.
- Logout.
- Profile update.

Important rules:

- Phone numbers must be valid Indian numbers in the `+91XXXXXXXXXX` format.
- OTP requests are rate-limited in production.
- OTP verification uses a 6-digit code and enforces attempt limits.
- Refresh tokens are stored per user and rotated.

### 2. Incident Reporting

Incidents are the core entity of the product. A report includes:

- Title and description.
- Category and severity.
- Location coordinates and area name.
- Poster identity.
- Optional photo or video.
- Visibility and moderation flags.
- Voting, contradiction, workflow, resolution, and archival metadata.

Users can browse incidents through:

- A feed.
- A map view.
- Individual incident detail pages.
- Area pages.

### 3. Voting and Presence Verification

Community members can vote on incidents as either confirm or dispute.

Voting behavior includes:

- Weighted vote power based on karma tier.
- Proximity-based weight boosts.
- Optional GPS-based "I am here now" verification.
- Presence count tracking on the incident.
- Milestone karma rewards for the poster when confirms hit key thresholds.

### 4. Contradiction Handling

The platform supports directly contradictory reports for the same real-world event.

When contradiction data exists:

- The detail page shows the alternate report.
- Users can vote on which version they believe.
- Voting can be done normally or with location verification.
- The system recalculates credibility and primary status.
- Contradiction training signals are queued for the adaptive scorer.

### 5. Duplicate Detection

The UI also surfaces potential duplicates.

Duplicate behavior includes:

- Showing a duplicate warning on cards and detail pages.
- Linking to the original report.
- Using location and text similarity heuristics from the backend.

### 6. Workflow Management

Workflow is designed for NGO and authority operations.

Status progression includes:

- reported
- under_review
- dispatched
- escalated
- in_progress
- resolved
- verified
- closed

Workflow capabilities:

- Take a reported incident under review.
- Dispatch a volunteer.
- Add field reports without changing status.
- Escalate to the appropriate department.
- Accept an escalation.
- Reassign once.
- Resolve an incident with proof.
- Verify a resolution.
- Close a case without further action.

### 7. SLA Tracking

Each workflowed incident tracks acknowledgement and resolution deadlines.

The SLA system:

- Uses severity-dependent deadlines.
- Flags breaches.
- Supports dashboard reporting.
- Drives operational prioritization.

### 8. Contact Requests

Operational users can request contact with the poster of an incident.

Flow:

- NGO, authority, or admin submits a contact request for an incident.
- The poster can approve or decline it.
- Pending requests are visible to the poster.
- Real-time notifications are sent through Socket.IO.

### 9. Groups and Context Switching

Groups are used to model NGOs or authorities as operational organizations.

Group capabilities:

- Create a group.
- Join a group.
- Promote or demote group members.
- Switch the active context between citizen and group mode.

When a user switches into an active group context, the backend can apply organization-level role and department behavior dynamically.

### 10. Karma and Reputation

Karma is the reputation engine used across the product.

Karma affects:

- Vote weight.
- User tier.
- Rewards and penalties for incident outcomes.

Tier progression:

- new_user
- active
- trusted
- ward_champion
- civic_guardian

Karma can change from:

- posting an incident.
- reviewing and dispatching work.
- voting correctly on resolved incidents.
- resolving incidents.
- contradiction outcomes.
- misuse of urgency features.

### 11. Area and Dashboard Views

The system includes area-level and operational analytics.

Area pages show:

- Active incidents.
- Recent resolutions.
- Category breakdown.
- Average resolution time.
- Longest unresolved incident.

The dashboard shows:

- Active incidents.
- Under-review count.
- SLA breaches.
- Resolved today.
- Category distribution.
- Resolution trend over the last 7 days.
- Hotspot areas.
- Operational queue actions.

## Public Routes and UI Surfaces

Frontend routes currently exposed by the app:

- `/` feed
- `/map` map view
- `/login` citizen login
- `/post` create incident
- `/incident/:id` incident detail
- `/profile` user profile
- `/worklist` operational worklist
- `/groups` group management
- `/request-access` access request form
- `/admin/login` admin login
- `/dashboard` analytics dashboard
- `/area/:name` public area page
- `/about` product information page

## Backend Modules

### Authentication and Identity

- OTP send and verification.
- Admin password login.
- Refresh token rotation.
- Logout and profile updates.
- Fetch current user profile.

### Incidents

- Create incidents.
- Query feed and map data.
- Fetch incident details.
- Follow and unfollow incidents.
- Comment on incidents.
- Flag incidents.

### Votes

- Confirm or dispute incidents.
- Apply weighted voting.
- Apply presence verification.
- Update credibility and feed scores.

### Contradictions

- Fetch alternate incident for a contradiction.
- Vote on the more accurate version.
- Queue contradiction-training signals.

### Resolution

- Resolve incidents with proof.
- Verify completed resolutions.

### Karma

- View karma history.
- View leaderboard.
- View karma tiers.

### Workflow

- Review, dispatch, escalate, accept, reassign, field-report, resolve, close, and mark-not-urgent actions.
- Timeline retrieval.
- Queue retrieval.

### Contact

- Request contact.
- Approve or decline contact.
- Fetch pending contact requests.

### Groups

- List a user’s groups.
- Create a group.
- Join a group.
- Update member roles.
- Switch active group context.

### Areas

- Search incidents by query.
- Load a public area summary.

### Dashboard

- Get operational summary statistics.

## Real-Time Behavior

The backend uses Socket.IO for live updates.

Supported real-time events include:

- Incident status updates.
- Field reports.
- Vote updates.
- Presence verification updates.
- Contact requests and responses.

Clients can join incident- or area-scoped rooms for targeted updates.

## Important Business Rules

### Severity and Routing

- Certain categories enforce a minimum severity floor.
- Corruption incidents are forced to the anti-corruption department.
- Emergency categories use tighter SLA windows.

### Sensitive Media

- Media for sensitive incidents is gated.
- Anonymous or restricted evidence is protected by backend authorization checks.

### Permissions

- Citizens cannot use operational workflow actions.
- Non-owners cannot resolve someone else’s incident unless their role allows it.
- Only posters can respond to their own contact requests.
- Group membership is required before switching context.

### Abuse Controls

- Auth and API endpoints are rate-limited.
- OTP requests are throttled.
- Voting locks prevent rapid re-voting after a time window.
- Urgency abuse can trigger cooldowns and restrictions.

## Data Model Summary

### User

Key fields include:

- phone
- name
- role
- karma and karma history
- location
- organization profile
- OTP state
- refresh tokens
- verification and ban state
- active group context

### Incident

Key fields include:

- title, description, category, severity
- status and effective severity
- location, area, pincode, ward
- poster and anonymity flags
- media attachments
- votes and presence counts
- contradiction metadata
- resolution metadata
- workflow assignment and SLA data
- moderation flags and archival state

### Supporting Collections

- Vote
- Comment
- ContactRequest
- Group
- StatusUpdate
- AccessRequest
- ContradictionTrainingSignal

## Runtime and Setup

### Backend

Backend scripts from `backend/package.json`:

- `npm start` runs the API server.
- `npm run dev` runs the API with Node watch mode.
- `npm run setup-db` initializes the database.

### Frontend

Frontend scripts from `frontend/package.json`:

- `npm run dev` starts the Vite app.
- `npm run build` compiles TypeScript and builds the production bundle.
- `npm run preview` serves the built frontend locally.

## Operational Notes

- The app expects MongoDB, JWT secrets, and CORS configuration in environment variables.
- The frontend talks to the backend through the API wrapper in `frontend/src/api.js`.
- The current implementation favors civic operations and moderated public participation over fully open posting.

## Validation Notes

This documentation is based on the implemented backend routes, data models, and frontend pages currently present in the repository. It reflects the product as implemented, not a hypothetical roadmap.

this is whats built, i think this is not serious enough. introduce level of approver, category wise filteration of posts, users get category filteration and ngo and upper levels get incidents related to their own category, so basically we want to introduce a department wise approach system. Intially actors above the citizen status should see post in their own area, and oof thier own department. pollice on the other hand should be have access to all incidents within an area. also there should be distinction, a police should not recieve posts like garbage dump and similar. it should have its reponsible share of posts. similarly for other authorities also, as for ngo and similar communities it should be less stricter than it is for levels higher than their. ultimately i want this to become a tenant app so that it can be used by multiple governing bodies, it should include a soundly working authoritarian system. majorly focusing on indian system and that can also work on foreign country systems as well. plan a working structure that works flawlessly  so that people post annd related action is getting taken, respected ngo grp and respected authorities get involved, not just 3 layers but also customizable so that it can be used interchangibly. invent an authorization and boundary system, so that acting bodies can have certain jurisdiction. you can use postgresql also if needed. use the above functional doc and create a well laid out plan that works very effectively and efficiently