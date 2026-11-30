import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PASSWORD = "CommBrowser2026!";

async function signIn(page, email) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function signOut(page) {
  await page.getByLabel(/Account options for/).click();
  await page.getByRole("button", { name: /Log out|Đăng xuất/i }).click();
  await expect(page).toHaveURL(/\/login/);
}

test("live E2E: bidirectional Instructor <-> Student Announcements and Messaging with authorization, persistence, and responsive checks", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const runTag = Date.now();
  const annTitle = `E2E Midterm Exam Notice ${runTag}`;
  const annContent = `Please arrive 15 minutes early in Room A101 (${runTag}).`;
  const studentMsg = `Hello Dr. Turing, is a calculator permitted? (${runTag})`;
  const instructorReply = `Yes, a basic scientific calculator is allowed. (${runTag})`;

  // 1. Instructor A logs in and publishes an announcement for Course A (COMM-101)
  await signIn(page, "inst.a@comm-e2e.test");
  await expect(page).toHaveURL(/\/instructor\//);
  await expect(page.getByRole("button", { name: "Notifications", exact: true })).toHaveCount(0);

  await page.getByRole("link", { name: "Distributed Systems", exact: true }).click();
  await page.getByRole("navigation", { name: "Course sections" })
    .getByRole("link", { name: "Announcements", exact: true })
    .click();
  await expect(page).toHaveURL(/\/instructor\/courses\/[^/]+\/announcements$/);

  await page.getByRole("link", { name: "Create Announcement" }).click();
  await expect(page).toHaveURL(/\/instructor\/courses\/[^/]+\/announcements\/new$/);

  // Validate empty submission error feedback
  await page.getByRole("button", { name: /Publish Announcement/i }).click();
  await expect(page.getByText("Announcement title is required.")).toBeVisible();
  await expect(page.getByText("Announcement content cannot be empty.")).toBeVisible();

  await expect(page.getByRole("heading", { name: "Distributed Systems" })).toBeVisible();
  await page.getByLabel("Announcement Title").fill(annTitle);
  await page.getByLabel("Announcement Content").fill(annContent);
  await page.getByRole("button", { name: /Publish Announcement/i }).click();

  await expect(page.getByText(/published successfully/i)).toBeVisible();
  await page.getByRole("link", { name: "View Published Announcement" }).click();
  await expect(page).toHaveURL(/\/instructor\/courses\/[^/]+\/announcements\/[a-f0-9]+$/);
  await expect(page.getByRole("heading", { name: annTitle })).toBeVisible();

  const announcementUrl = page.url();
  const announcementId = announcementUrl.split("/").pop();

  await page.evaluate(() => document.fonts.ready);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // 2. Open the student notifications from My Courses and verify the cross-course feed.
  await signOut(page);
  await signIn(page, "student.a@comm-e2e.test");
  await expect(page).toHaveURL(/\/student\/courses$/);
  const bell = page.getByRole("button", { name: "Notifications", exact: true });
  const notificationDialog = page.getByRole("dialog", { name: "Notifications" });
  const notices = notificationDialog.getByRole("list", { name: "Course announcements" }).getByRole("listitem");
  const latestNotice = notices.filter({ has: page.getByRole("link", { name: annTitle, exact: true }) });
  await bell.click();
  await expect(notificationDialog.getByRole("button", { name: "Close notifications" })).toBeFocused();
  await expect(page).toHaveURL(/\/student\/courses$/);
  await expect(notices).toHaveCount(2);
  await expect(notices.first().getByRole("link")).toHaveAccessibleName(annTitle);
  await expect(notices.first()).toContainText("COMM-101 — Distributed Systems");
  await expect(notices.nth(1).getByRole("link")).toHaveAccessibleName("Compiler Design reading list");
  await expect(notices.nth(1)).toContainText("COMM-202 — Compiler Design");
  await expect(latestNotice.getByText("Unread", { exact: true })).toBeVisible();
  await expect(notificationDialog.getByText("Archived course notice")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(notificationDialog).toHaveCount(0);
  await expect(bell).toBeFocused();

  await page.setViewportSize({ width: 375, height: 812 });
  await bell.click();
  await expect(latestNotice.getByText(annContent)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await latestNotice.click();
  await expect(page).toHaveURL(`/student/announcements/${announcementId}`);
  await expect(notificationDialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: annTitle })).toBeVisible();
  await expect(page.getByText(annContent)).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });

  await bell.click();
  await expect(latestNotice).toBeVisible();
  await expect(latestNotice.getByText("Unread", { exact: true })).toHaveCount(0);
  await notificationDialog.getByRole("button", { name: "Close notifications" }).click();
  await page.getByRole("link", { name: "Back to Announcements" }).click();
  await expect(page).toHaveURL(/\/student\/courses\/[^/]+\/announcements$/);
  await expect(page.getByText("Unread (0)")).toBeVisible();

  // 3. Enrolled student sends a new message to Instructor A (Student -> Instructor)
  await page.getByRole("link", { name: "Messages", exact: true }).click();
  await expect(page).toHaveURL(/\/student\/messages/);

  await page.getByRole("button", { name: "New Message" }).first().click();
  await page.getByLabel("Select Instructor:").selectOption({ label: "Dr. Alan Turing (COMM-101 — Distributed Systems)" });
  await page.getByLabel("Message Content").fill(studentMsg);
  await page.getByRole("button", { name: "Send Message" }).click();

  await expect(page.getByRole("region", { name: "Message conversation" }).getByText(studentMsg)).toBeVisible();
  const sentBubble = page.getByRole("region", { name: "Message conversation" }).getByText(studentMsg).locator("xpath=ancestor::*[@data-sender][1]");
  await expect(sentBubble).toHaveAttribute("data-sender", "self");

  // 4. Non-enrolled student logs in and verifies announcement is inaccessible
  await signOut(page);
  await signIn(page, "student.b@comm-e2e.test");
  await expect(page).toHaveURL(/\/student\//);

  await page.goto("/student/announcements");
  await expect(page.getByText(annTitle)).toHaveCount(0);

  await page.goto(`/student/announcements/${announcementId}`);
  await expect(page.getByRole("alert")).toContainText(/permission/i);

  // 5. Instructor A logs back in, checks unread badge, opens conversation, and replies (Instructor -> Student)
  await signOut(page);
  await signIn(page, "inst.a@comm-e2e.test");
  await expect(page).toHaveURL(/\/instructor\//);
  await page.getByRole("banner")
    .getByRole("link", { name: "Messages", exact: true })
    .click();
  await expect(page).toHaveURL(/\/instructor\/messages/);

  const inbox = page.getByRole("complementary", { name: "Conversations inbox" });
  await expect(inbox.getByText("Alice Enrolled")).toBeVisible();
  await expect(inbox.getByText("COMM-101", { exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toHaveCount(0);
  const identity = inbox.getByRole("button", { name: /Alice Enrolled/ }).locator(".lms-chat-recipient-line");
  await expect(identity).toHaveCSS("flex-wrap", "nowrap");
  await expect(identity).toHaveCSS("overflow", "hidden");

  await page.getByRole("button", { name: "New Message", exact: true }).first().click();
  const compose = page.getByRole("dialog", { name: "Compose New Message" });
  const studentSearch = compose.getByRole("searchbox", { name: "Search students" });
  await studentSearch.fill("no matching student");
  await expect(compose.getByText("No students match your search.")).toBeVisible();
  await studentSearch.fill("COMM-101");
  await expect(compose.getByLabel("Select Student:")).toContainText("Alice Enrolled");
  await compose.getByRole("button", { name: "Cancel" }).click();
  await expect(inbox.getByLabel(/unread messages/i)).toBeVisible();
  await inbox.getByText("Alice Enrolled").click();
  await expect(inbox.getByLabel(/unread messages/i)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Message conversation" }).getByText(studentMsg)).toBeVisible();

  const replyBox = page.getByLabel("Message Alice Enrolled");
  await replyBox.fill(instructorReply);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("region", { name: "Message conversation" }).getByText(instructorReply)).toBeVisible();

  // Check mobile viewport (375px) on Instructor Messages + back button
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByText("COMM-101 — Distributed Systems", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to messages inbox" })).toBeVisible();
  await page.getByRole("button", { name: "Back to messages inbox" }).click();
  await expect(page).toHaveURL(/\/instructor\/messages$/);
  await expect(inbox).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });

  // 6. Enrolled student logs back in, sees unread reply badge, opens thread, and verifies reply + mobile back button
  await signOut(page);
  await signIn(page, "student.a@comm-e2e.test");
  await expect(page).toHaveURL(/\/student\//);
  await page.goto("/student/messages");
  const studentInbox = page.getByRole("complementary", { name: "Conversations inbox" });
  await expect(studentInbox.getByLabel(/unread messages/i)).toBeVisible();
  await studentInbox.getByText("Dr. Alan Turing").click();
  await expect(studentInbox.getByLabel(/unread messages/i)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Message conversation" }).getByText(instructorReply)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Back to messages inbox" }).click();
  await expect(page).toHaveURL(/\/student\/messages$/);
  await expect(studentInbox).toBeVisible();
});
