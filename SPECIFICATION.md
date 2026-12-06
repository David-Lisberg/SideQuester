# Daily Quester — Project Specification

## 1. Product Overview

Daily Quester is a web application that helps friends decide what to do together by turning group activities into shared quests. Members of a friend group can suggest activities, choose quests randomly or schedule them for specific days, complete quests, earn points, and compete on a group leaderboard.

## 2. Problem Statement

Friend groups often want to spend time together but run out of ideas or lack structure. Existing activity planning is usually informal, repetitive, and difficult to turn into a shared goal. Daily Quester gives groups a simple, playful way to discover activities, hold one another accountable, and make hanging out more engaging.

## 3. Goals and Objectives

- Help friends find fun group activities quickly.
- Encourage participation through shared goals and friendly competition.
- Give groups a structured place to suggest and organize activities.
- Make activity selection easy through random quest selection.
- Reward completed activities with points and visible progress.

### Non-goals for the initial version

- Public discovery of strangers or open social networking.
- Payments, subscriptions, or in-app purchases.
- Complex real-time chat or video functionality.
- Advanced recommendation algorithms.

## 4. Target Users

### User type: Activity seeker

This user wants more ideas for things to do while hanging out with friends. They enjoy fun group challenges and friendly competition.

**Needs:**

- A steady supply of activity ideas.
- Quick ways to choose an activity.
- A motivating way to compete with friends.

### User type: Accountability seeker

This user wants more structure around goals shared by the friend group. They benefit from clear assignments, schedules, and visible progress.

**Needs:**

- A shared list of group goals.
- Quests assigned to dates or people.
- A record of completed quests and points earned.

## 5. Product Scope

The minimum viable product (MVP) will support:

1. Account creation and sign-in.
2. Creation and management of friend groups.
3. Joining a group through an invitation or group code.
4. Suggesting quests for a group.
5. Viewing the group's quest list.
6. Randomly selecting an available quest.
7. Scheduling a quest for a specific day.
8. Assigning a quest to one or more group members.
9. Marking a quest as completed.
10. Awarding points for completed quests.
11. Displaying a group leaderboard.

## 6. Functional Requirements

### 6.1 Authentication and profiles

- A user can create an account with a display name, email, and password.
- A user can sign in and sign out.
- A user can view their display name and total points.
- A user can update their display name.

### 6.2 Friend groups

- A signed-in user can create a friend group with a name.
- The group creator becomes the group owner.
- A user can join a group using a unique invitation code or link.
- A user can view the members of groups they belong to.
- A user can leave a group.
- The group owner can rename or delete the group.

### 6.3 Quest creation and management

- A group member can suggest a quest with a title and description.
- A quest may include an optional category, estimated duration, difficulty, and due date.
- A quest starts in an available or proposed state.
- Group members can view all active quests for their group.
- The group owner or designated group permissions can edit or remove quests.
- A quest can be scheduled for a specific date.
- A quest can be assigned to the whole group or selected members.

### 6.4 Random quest selection

- A member can request a random quest from the group's available quests.
- The system selects only quests that are active and not already completed.
- The selected quest is displayed clearly with its details.
- The group can accept the selected quest or draw again.
- Once accepted, the quest is marked as active for the group and can optionally receive a date or assignees.

### 6.5 Quest completion and scoring

- An assigned user or group member can mark an active quest as completed.
- The system records who completed the quest and when it was completed.
- Completing a quest awards points according to the quest's difficulty or configured point value.
- A quest cannot award points more than once to the same user.
- The group can view completed quests and their completion history.

### 6.6 Leaderboard

- Each group has a leaderboard showing member rankings.
- Rankings are based on points earned within that group.
- The leaderboard displays each member's display name, points, and rank.
- Ties are allowed and should be displayed consistently.
- Users can see their own position even when they are not in first place.

## 7. Core User Flows

### New user flow

1. User creates an account.
2. User creates a friend group or joins one with an invitation code.
3. User opens the group dashboard.
4. User suggests a quest or views existing quests.

### Group quest flow

1. A member suggests a quest.
2. The group reviews available quests.
3. The group either schedules a quest or selects one randomly.
4. The group completes the activity.
5. Members mark the quest complete.
6. The system awards points and updates the leaderboard.

### Random selection flow

1. User selects “Choose Random Quest.”
2. The system filters out completed and inactive quests.
3. The system selects one eligible quest.
4. The selected quest is shown to the group.
5. The group accepts it, schedules it, assigns it, or draws again.

## 8. Suggested Screens

- Landing page: explains Daily Quester and provides sign-in and sign-up actions.
- Sign-up/sign-in pages.
- Group list: shows groups the user belongs to and allows group creation.
- Group dashboard: summarizes today's quest, available quests, member activity, and leaderboard preview.
- Quest list: displays proposed, active, scheduled, and completed quests.
- Create/edit quest form.
- Random quest screen: presents the selected quest and available actions.
- Leaderboard screen.
- Profile/settings screen.

## 9. Data Model

### User

- `id`
- `displayName`
- `email`
- `passwordHash`
- `createdAt`

### Group

- `id`
- `name`
- `ownerId`
- `inviteCode`
- `createdAt`

### GroupMembership

- `id`
- `groupId`
- `userId`
- `role` — owner or member
- `joinedAt`

### Quest

- `id`
- `groupId`
- `createdBy`
- `title`
- `description`
- `category`
- `difficulty`
- `pointValue`
- `status` — proposed, active, scheduled, completed, or archived
- `scheduledDate`
- `createdAt`
- `completedAt`

### QuestAssignment

- `id`
- `questId`
- `userId`
- `assignedAt`
- `completedAt`

### PointTransaction

- `id`
- `groupId`
- `questId`
- `userId`
- `points`
- `createdAt`

## 10. Business Rules

- Only authenticated users can create groups, join groups, or manage quests.
- A user can earn points only for quests in a group they belong to.
- A completed quest cannot be completed again by the same user.
- A random selection cannot choose archived or completed quests.
- Group points are scoped to each group; points from one group do not affect another group's leaderboard.
- Deleting a group removes or archives its quests and membership records according to the application's data-retention policy.
- Quest authors should be able to see who created a quest.

## 11. Non-functional Requirements

- The application should be responsive on desktop and mobile browsers.
- Primary group dashboard actions should be understandable without instructions.
- Common pages should load within two seconds under normal development deployment conditions.
- Passwords must never be stored in plain text.
- Users must only be able to access groups and quests they are authorized to view.
- Forms should provide clear validation and error messages.
- The interface should meet basic accessibility expectations, including keyboard navigation, readable contrast, labels for form controls, and meaningful button text.

## 12. MVP Acceptance Criteria

The MVP is complete when:

- A user can register, sign in, and sign out.
- Two or more users can join the same friend group.
- A group member can create a quest visible to the group.
- A group can choose an eligible quest randomly.
- A quest can be scheduled and assigned.
- A user can mark an assigned or group quest complete.
- Completion awards points exactly once per user per quest.
- The leaderboard updates after points are awarded.
- Unauthorized users cannot view or modify another group's quests.
- The main experience works on both desktop and mobile-sized screens.

## 13. Future Enhancements

- Quest templates and curated activity suggestions.
- Streaks, badges, achievements, and seasonal competitions.
- Notifications and reminders for upcoming quests.
- Quest voting before random selection.
- Recurring quests.
- Photo or proof-of-completion attachments.
- Private groups with stronger invitation controls.
- Filtering by cost, location, duration, weather, or accessibility needs.

## 14. Success Metrics

- Percentage of new users who join or create a group.
- Percentage of groups that create at least one quest.
- Number of quests completed per active group each week.
- Percentage of active groups using random selection.
- Average number of members participating in completed quests.
- Seven-day return rate for users who complete their first quest.

## 15. Open Product Decisions

- Should all group members be allowed to edit or delete quests, or only the creator and group owner?
- Should points be awarded per individual completion, per group completion, or both?
- Should the group accept a random quest before it becomes active?
- What default point values should be used for different difficulty levels?
- Should users be able to reject or skip a quest, and should skipped quests have a cooldown?
- What happens to a quest when its scheduled date passes without completion?
