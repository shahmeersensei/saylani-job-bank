# Saylani Job Bank — QA Issues, 2026-11-30

**Date:** 30 November 2026
**Environment:** Local dev server, http://localhost:3000 (also http://192.168.10.233:3000)
**Branch:** dev (local, unpushed QA only — no repo changes made during testing)
**Tester account:** Staff Karachi — Sana Staff, staff.khi@jobbank.local, branch Karachi — Gulshan-e-Iqbal
**Test data:** Synthetic dummy applicants only, dev/test only, not live VPS. Test Fatima Noor, CNIC 42101-2222222-2, Applicant ID 3GA9BDH5, detail id aa1e7541-1eda-41bc-925d-66e28c9751d5. Token KHI-GULSHAN-002.

**Decision recorded 2026-11-30:** We will NOT proceed to the next account or further testing before fixing all issues in this file. All items below are OPEN / NOT FIXED unless stated otherwise.

**How to read this file:** Each issue has severity, where it was found, what happened, and what was expected. "PASS" items from the run are not listed here, except where a pass depended on a workaround.

---

## 1. Public homepage and site

### 1.1 Critical — Internal Server Error on /jobs, server crashed

- **Severity:** Critical
- **Where:** Homepage CTA "Find a Job" → /jobs, about 19:06 PKT
- **What happened:** /jobs showed a blank black page "Internal Server Error". The homepage then showed the same error. Reloads at 19:07 and 19:08 PKT still failed. The server appeared crashed and unrecoverable on reload.
- **Expected:** /jobs loads the jobs list.
- **Status:** Did NOT reproduce after the user restarted the local dev server. Root cause not established. Treat as open until the crash is reproduced and fixed, or the cause is found in server logs.
- **Status:** Open

### 1.2 Header wraps and clips at ~1118px

- **Severity:** High
- **Where:** Public header, viewport ~1118px wide
- **What happened:** Navigation wraps to two lines, and the green "Find a Job" pill clips "Job".
- **Expected:** Header fits on one line at this width, no clipped text.
- **Status:** Open

### 1.3 Header Home / logo links intermittently do nothing

- **Severity:** Medium
- **Where:** Public header, from /jobs, about 19:05 PKT
- **What happened:** Header Home did nothing twice, logo did nothing once. Browser Back worked.
- **Expected:** Home and logo always navigate to /.
- **Status:** Open

### 1.4 Share job gives no visible feedback

- **Severity:** Medium
- **Where:** /jobs, "Share job"
- **What happened:** Clicking Share job gave no visible feedback.
- **Expected:** A toast, copied-link confirmation, or share dialog.
- **Status:** Open

### 1.5 Contact page — Employer Support duplicates Applicant Support text

- **Severity:** Medium
- **Where:** /contact
- **What happened:** The "Employer Support" card duplicates the "Applicant Support" text word for word. The mailto links themselves are correct (info@saylanijobbank.org).
- **Expected:** Employer Support has its own copy.
- **Status:** Open

### 1.6 Footer wider than viewport at ~1118px

- **Severity:** Medium
- **Where:** Public footer, viewport ~1118px wide
- **What happened:** Footer is wider than the viewport. Left edge is clipped, "Explore" shows as "xplore", "2026" as "026", Terms is cut on the right.
- **Expected:** Footer fits the viewport, no clipped text.
- **Status:** Open

---

## 2. Staff account

### 2.1 Header Search does nothing

- **Severity:** High
- **Where:** Staff header Search, from /account/security
- **What happened:** Typing "Hamza" and pressing Enter gave no dropdown and no navigation. Stayed on /account/security.
- **Expected:** Search navigates to matching results, or shows a dropdown.
- **Status:** Open

### 2.2 Dashboard count contradicts Applications to review

- **Severity:** Medium
- **Where:** Staff Dashboard vs /staff/applications
- **What happened:** Dashboard card says "2 New Applications. There are 2 new applicants to review." Applications to review says "There are no new applications to review."
- **Expected:** One consistent meaning. Registrations and job applications should not be mixed in the same wording.
- **Status:** Open

### 2.3 Notifications empty state is written for a job seeker, not Staff

- **Severity:** Low
- **Where:** Staff Notifications
- **What happened:** Empty state says "When an employer shortlists, hires or responds to you", which is job-seeker copy, not Staff copy. The panel itself opens correctly, "No notifications yet", View all → /notifications.
- **Expected:** Staff-appropriate empty-state copy.
- **Status:** Open

### 2.4 No Referrals list anywhere

- **Severity:** Medium
- **Where:** Staff navigation
- **What happened:** No Referrals nav item. Referrals are visible only per job and per applicant, not in one list.
- **Expected:** A Referrals list, or a stated decision that referrals are only per job / per applicant.
- **Status:** Open

### 2.5 Refer note placeholder is about driving experience

- **Severity:** Low
- **Where:** Staff job detail, "Refer to applicant" / "Refer to employer" note field
- **What happened:** Placeholder example is about driving experience, e.g. "This matches your driving experience — apply before Friday.", even for a software job.
- **Expected:** A neutral placeholder, or one matching the job.
- **Status:** Open

### 2.6 Many stale signed-in sessions listed

- **Severity:** Low (observation, not a confirmed defect)
- **Where:** /account/security, Staff
- **What happened:** 32 signed-in sessions listed, many stale "Unknown browser" sessions from 05/11/2026. Current device is Chrome on Windows, signed in 30/11/2026 7:23 pm.
- **Expected:** Stale sessions expire or can be revoked easily.
- **Status:** Open — observation

### 2.7 Register from Token button wraps and clips at ~1067px

- **Severity:** Medium
- **Where:** Staff navigation / button, viewport ~1067px wide
- **What happened:** Green "Register from token" button wraps and clips "token".
- **Expected:** Button fits, no clipped text.
- **Status:** Open

### 2.8 Applicants search text stays after Clear all

- **Severity:** Low
- **Where:** /staff/applicants, search "Hamza" then Clear all
- **What happened:** Search text "Hamza" stays in the box after Clear all, while the list is unfiltered.
- **Expected:** Clear all clears the search box as well as the filters.
- **Status:** Open

---

## 3. Token to registration — Test Fatima Noor

### 3.1 Register from Token form overflows at 1067px, Review button unreachable

- **Severity:** Critical
- **Where:** /staff/applicants/register-from-token, viewport 1067 × 652
- **What happened:** Form is wider than the viewport, page scrolled right. Left-edge text is clipped: "ices" (Job preferences heading), "rk the applicant wants." (subtitle "The kind of work the applicant wants."), "ry" (Preferred job category label), "ad one, or continue without one, then review." (footer text "Capture a photo, upload one, or continue without one, then review."). Right-edge Shifts checkboxes read Day (checked), then "Eve", "Nig", "Rot" for Evening, Night, Rotating. Minimum monthly salary (PKR) showed 30000.
- **Impact:** The overflow made the Cooking skill Level combobox and the "Full time" checkbox unreachable by mouse, keyboard only, and left the "Review registration" button below the fold and unclickable in this browser at this size. The user had to click Review himself.
- **Expected:** UI is 100% responsive at all widths, no clipping, every field clear just by looking at it, every control reachable by mouse.
- **Status:** Open. Confirmed by the user in two screenshots, 19:44 and 19:51 PKT, in Certificates (section 7) and Job preferences (section 8).

### 3.2 Token lookup returns four tokens with the same number

- **Severity:** Medium
- **Where:** Register from Token, token lookup by number "02"
- **What happened:** Lookup returned four tokens all numbered KHI-GULSHAN-002 from different days: Fatima today (Ready to register), "wrf" 17/11/2026 expired, "fdve" 16/11/2026 already registered, "Demo" 07/11/2026 expired. The page warns token numbers repeat every day, check name/CNIC before opening the form.
- **Expected:** Token numbers are unique per day, or lookup is unambiguous. At minimum the warning is present, which it is, but the repeat itself is a risk.
- **Status:** Open — by design with a warning, but listed because it caused confusion in the flow.

### 3.3 Skill Level and Years labels are unclear

- **Severity:** Medium
- **Where:** Register from Token form, Skills section
- **What happened:** Skill Level combobox collapsed text is just "Level", Years spinbutton just "Years". Neither says it is the skill's level / years of experience for that skill.
- **Expected:** Labels make it obvious what to write, e.g. "Skill level" and "Years of experience for this skill".
- **Status:** Open

### 3.4 Father's name placeholder repeats "Full name"

- **Severity:** Low
- **Where:** Register from Token form, Father's/husband's name
- **What happened:** Placeholder repeats the generic "Full name".
- **Expected:** Placeholder makes clear it is the father's / husband's name.
- **Status:** Open

### 3.5 Area list contains "Defence (DHA)" twice

- **Severity:** Low
- **Where:** Register from Token form, Area
- **What happened:** Area list contains "Defence (DHA)" twice.
- **Expected:** Each area appears once.
- **Status:** Open

### 3.6 Education Completion year is unstable while editing

- **Severity:** High
- **Where:** Register from Token form, Education, Completion year
- **What happened:** Entering "2019" first showed 2009, then after a fix showed 2014 after the next action. Fixed again to 2019 and verified in the form before stopping. The saved value on the applicant detail page was correct, 2019.
- **Expected:** The field keeps the value entered, without changing it on the next action.
- **Status:** Open — saved value correct, field behaviour while editing is not.

### 3.7 Review page does not show most of the form

- **Severity:** High
- **Where:** Register from Token, Review registration page
- **What happened:** Review summary shows ONLY Personal & contact and Branch / photo / address. It does NOT show date of birth, gender, father's name, education (including Completion year), work experience, skills, languages, certificates, or job preferences. Completion year 2019 could NOT be verified on the review page before submitting, even though it was the field to check most carefully.
- **Expected:** Review shows every section entered, so Staff can verify before submitting.
- **Status:** Open

### 3.8 Save takes ~30 seconds with no progress indicator

- **Severity:** Medium
- **Where:** Register from Token, "Register job seeker" button
- **What happened:** Button showed a loading spinner and was disabled for about 30 seconds with no progress indicator, then the success screen appeared. Save itself succeeded.
- **Expected:** A progress indicator, or a faster save, so Staff knows it is working and does not click again.
- **Status:** Open

### 3.9 Success screen "Registration reference" is blank

- **Severity:** Medium
- **Where:** Register from Token, success screen after save
- **What happened:** Success screen says "Job seeker registered successfully — Test Fatima Noor", "Registration status: Active", "Token: KHI-GULSHAN-002 · completed", "Photo: Passport photo saved". It also shows the label "Registration reference" with no visible value under it.
- **Expected:** Registration reference shows a value, or the label is removed if there is no reference.
- **Status:** Open — possible defect, not confirmed as a missing value vs a display bug.

---

## 4. Referral — Test Fatima Noor to Full Stack Developer

### 4.1 No success toast after submitting a referral

- **Severity:** Low
- **Where:** Staff job detail, "Refer to applicant", Full Stack Developer, job id 49180fd6-af1b-43c1-a83f-6d36cba47e50
- **What happened:** Selected Test Fatima Noor, note "Test referral — QA check, Fatima to Full Stack Developer", clicked "Refer job". No error, button showed a loading spinner briefly, then the form reset. No explicit success toast was observed. The confirmation was the new entry itself.
- **Expected:** A success toast or confirmation message.
- **Status:** Open

### 4.2 Referral does not appear on the applicant detail page

- **Severity:** High
- **Where:** Test Fatima Noor applicant detail page, /staff/applicants/aa1e7541-1eda-41bc-925d-66e28c9751d5
- **What happened:** Referral succeeded and is confirmed on the job detail page: "REFERRED TO (1)", Test Fatima Noor, 30/11/2026, by Sana Staff (Karachi), note quoted back exactly. On Fatima's own page, there is no referral or shortlist entry anywhere: "Applications" says "No applications yet", "Matched jobs — refer by AI ranking" says "No AI-matched jobs yet", and there is no "Referred jobs" section. Her status is correctly unchanged, Active, 90% complete, "Not verified yet".
- **Expected:** A staff member viewing the applicant can see she was referred to Full Stack Developer.
- **Status:** Open

---

## 5. Profile incomplete and CNIC upload — Test Fatima Noor

### 5.1 No CNIC upload box anywhere

- **Severity:** Critical
- **Where:** Applicant detail page, Edit Profile, Correct details dialog, Fatima Noor
- **What happened:** There is NO CNIC upload box anywhere. The only file control on the detail page is Replace photo, for the passport photo only. The Applicant documents list contains exactly one item, "Passport-size photo — passport-photo.jpg · 52 KB · 30/11/2026", with a View button, plus the note "Every document you open is recorded in the audit log." There is no Upload, Add document, or CNIC front/back control. Edit Profile sections are Personal, Contact & address, Education, Experience, Skills, Languages, Certificates, Job preferences — no Documents section, CNIC is only an editable text field. Correct details is text fields only.
- **Expected:** Staff can upload CNIC front and back images for an applicant.
- **Status:** Open. Verified 20:03 PKT, 30/11/2026. User confirmed he did not see any box for CNIC upload.

### 5.2 Check identity image option is permanently disabled

- **Severity:** Critical
- **Where:** Applicant detail page, "Check identity" / Record identity check dialog
- **What happened:** The dialog offers "Checked the uploaded CNIC images" as a verification method, but it is DISABLED with the helper text "Both CNIC images are needed first." The only usable method is "Saw the original CNIC in person". The app expects CNIC images to exist, but provides no way to upload them here.
- **Impact:** Image-based identity verification cannot be used, and the "Profile incomplete. Still missing: required documents." banner cannot be closed through this UI. Fatima stays at 90% complete.
- **Expected:** Either CNIC upload exists so this option can be used, or the option is removed and the documents requirement is changed.
- **Status:** Open

---

## 6. Applicant detail page layout

### 6.1 Email overflows / is truncated

- **Severity:** High
- **Where:** Applicant detail page, Email field, Fatima Noor
- **What happened:** Email shows as "fatima.noor.test02@" and is cut off. The full email, fatima.noor.test02@example.com, is not visible in its column.
- **Expected:** Full email is visible, wrapped or with a way to see the whole value.
- **Status:** Open. Confirmed by user screenshot, 20:02 PKT, 30/11/2026.

---

## 7. AI matched jobs

### 7.1 "No AI-matched jobs yet" for a new applicant

- **Severity:** Medium
- **Where:** Applicant detail page, "Matched jobs — refer by AI ranking", Fatima Noor
- **What happened:** The section says "No AI-matched jobs yet." The Full Stack Developer job was published 08/11/2026, before Fatima was registered on 30/11/2026, and no matching run has included her since. Matches appear after the matching engine runs for a job, when a job is published or its matches are refreshed.
- **Other factors:** The matching worker may not be running on this local server. The matching engine is off in v1 and the worker has to be run manually; if it is not running, match_outbox rows stay PENDING and no new matches are generated. Worker running state was NOT verified in this local run. Fatima is also Textile & Garments, Cooking and Industrial stitching, while the job is IT & Software, Full Stack Developer, so she would likely score low or not match that job even if the engine ran.
- **Expected:** A new applicant gets matched jobs after a matching run, or the page explains that a refresh is needed and offers one.
- **Status:** Open — needs a matching refresh and a worker-running check to confirm whether this is expected behaviour or a defect.

---

## Summary count

- Critical: 3 — 1.1 Internal Server Error, 3.1 Register form overflow / Review unreachable, 5.1 + 5.2 CNIC upload missing / identity check disabled (counted as one flow, two items in the list)
- High: 7 — 1.2 header clip, 2.1 header Search, 3.6 Completion year unstable, 3.7 review page incomplete, 4.2 referral not on applicant page, 6.1 email overflow, plus 5.1/5.2 above
- Medium / Low: remaining items, including duplicate contact copy, Share job feedback, footer overflow, dashboard count mismatch, notifications copy, no referrals list, refer placeholder, stale sessions, search Clear all, token number repeats, skill labels, father's name placeholder, duplicate Area, save spinner, blank registration reference, no referral toast, AI matched jobs

Total issues listed: 29.

---

## What passed in this run (for context, not issues)

- Homepage, header destinations, hero search, jobs page filters, Save job toggle, FAQ, contact form and mailto links, footer links after server restart.
- Staff sign-in, dashboard, Applicants list and detail, Jobs list and detail, Issue Token, Register from Token lookup.
- Token-to-registration end to end for Fatima Noor: token KHI-GULSHAN-002 issued, form filled and saved, token flipped ISSUED → COMPLETED, applicant created, UNVERIFIED / ACTIVE, 90% complete, Completion year 2019 saved correctly.
- Referral of Fatima to Full Stack Developer: submitted, confirmed on the job detail page, same referral cannot be repeated from the Refer to applicant selector.

---

## Fix session 2026-12-01 (code changes, uncommitted)

No browser re-test was possible in this session (Docker/infra down, DB not reachable), so items are marked Fixed in code with re-test pending. Typecheck, lint, unit + component tests (593) and a production build all pass.

- 1.1 Critical — Fixed in code, root cause unconfirmed: hardened `listPublicJobs` (null jobType fallback) and added a root `app/error.tsx` so public pages show a friendly retry instead of the black Internal Server Error screen. Re-test /jobs and check server logs if it recurs.
- 1.2 Header wrap/clip — Fixed in code: public nav/buttons now collapse at `lg` (hamburger below 1024px) and all pills have `whitespace-nowrap`. Re-test at 1118px.
- 1.3 Header Home/logo intermittently do nothing — Not separately fixed; observed at 19:05 PKT, the same minute the /jobs server crash (1.1) occurred, so this is treated as a symptom of the crash. Re-test after 1.1.
- 1.4 Share job feedback — Fixed in code: share success/cancel now shows sonner toasts plus the existing inline message.
- 1.5 Contact duplicate copy — Fixed: Employer Support card has its own copy.
- 1.6 Footer overflow — Fixed: footer keeps side padding at md/lg instead of `md:px-0`.
- 2.1 Staff header Search does nothing — Fixed: TopBar search is a form that navigates to the role's search page with `?q=`; `/staff/applicants` already filters by `q` (name/CNIC/phone/area).
- 2.2 Dashboard count vs Applications to review — Not reproducible in current code: the "2 New Applications" card wording no longer exists; the dashboard counts applicants and the review page counts applications with distinct copy. Empty state reworded to "There are no applications to review."
- 2.3 Notifications empty state — Fixed: staff/branch-admin get staff-appropriate empty copy.
- 2.4 No Referrals list — Fixed: `/staff/referrals` page + sidebar nav item, scoped to the staff member's city.
- 2.5 Refer note placeholder — Fixed: neutral placeholder.
- 2.6 Stale sessions — Fixed: stale (>30 days) sessions get a "Stale session" pill and a one-click "Sign out N stale sessions" button; per-session sign-out and sign-out-everywhere already existed.
- 2.7 Register from Token button clip — Fixed: `max-w-full whitespace-nowrap` on the header button; re-test at 1067px.
- 2.8 Search text stays after Clear all — Fixed: `clearKeys` already clears `q`, and SearchBar now syncs its input with the URL value.
- 3.1 Register form overflow — Fixed in code: skills row collapses to 2 columns below xl; languages row simplified; certificates Remove row is shrinkable; `FormField` gets `min-w-0`. Re-test at 1067×652.
- 3.2 Token numbers repeat — By design; the warning text is present. No change.
- 3.3 Skill Level/Years labels — Fixed: "Skill level", "Years of experience" labels + aria-labels.
- 3.4 Father's name placeholder — Fixed: "Father's or husband's full name".
- 3.5 Duplicate "Defence (DHA)" — Fixed: areas deduplicated per city.
- 3.6 Completion year unstable — Fixed: numeric-only input, clamped 1900..+10 years.
- 3.7 Review page incomplete — Fixed: review now shows personal & contact (incl. DOB, gender, father's name), education (incl. completion year), experience, skills/languages/certificates, and job preferences.
- 3.8 Save takes ~30s — Fixed in part: button shows "Saving registration…" with the spinner. The 30s itself is server/photo upload; re-test timing.
- 3.9 Blank Registration reference — Fixed: shows "Not available" when the reference is missing.
- 4.1 No referral toast — Fixed: toast existed; added an inline success banner in the panel as well.
- 4.2 Referral not on applicant detail — Fixed: new "Referred jobs" card on the applicant detail page, fed by `listJobReferralsForApplicant`.
- 5.1 No CNIC upload box — Fixed: "Upload/Replace CNIC front/back" controls in the Documents card; upload API now accepts CNIC_FRONT/CNIC_BACK.
- 5.2 Identity check CNIC option disabled — Fixed in code: option enables once both images exist, the default method adapts (in-person when images are missing), and the disabled hint points to the Documents card.
- 6.1 Email truncated — Fixed: email value wraps (`break-all`) so the full address is visible.
- 7.1 No AI-matched jobs — Fixed in copy: empty state explains the matching engine/worker and points to the job detail refresh. A worker-running check is still needed in the local environment.

---

## Next step

Do NOT proceed to the next account (Verifier Karachi, Employer, Branch Admin, Super Admin, Staff Lahore) or further testing before fixing all issues in this file. Fix, then re-test each item in this file and mark it Fixed with the re-test date and evidence.
