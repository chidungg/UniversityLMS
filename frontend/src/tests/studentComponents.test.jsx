import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { BrowserRouter, MemoryRouter, Route, Routes } from "react-router-dom";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorBanner } from "../components/ui/ErrorBanner";
import { Modal } from "../components/ui/Modal";
import { Breadcrumb } from "../components/ui/Breadcrumb";
import { DashboardPage } from "../pages/student/DashboardPage";
import { CourseDetailsPage } from "../pages/student/CourseDetailsPage";
import { CourseActivitiesPage } from "../pages/student/CourseActivitiesPage";
import { CourseMaterialsPage } from "../pages/student/CourseMaterialsPage";
import { AssignmentDetailsPage } from "../pages/student/AssignmentDetailsPage";
import { MyCoursesPage } from "../pages/student/MyCoursesPage";
import { MyAssignmentsPage } from "../pages/student/MyAssignmentsPage";
import { GlobalSearchPage } from "../pages/student/GlobalSearchPage";
import { ProtectedRoute } from "../features/auth/SessionControls";
import { api } from "../services/api";

// Mock api
vi.mock("../services/api", () => ({
  api: {
    getCourses: vi.fn(),
    getCourseDetails: vi.fn(),
    getMaterials: vi.fn(),
    getAssignments: vi.fn(),
    getQuizzes: vi.fn(),
    getAssignmentDetails: vi.fn(),
    submitAssignment: vi.fn(),
    search: vi.fn(),
  },
}));

// Mock useAuth
vi.mock("../app/AuthContext", () => {
  const refresh = vi.fn().mockResolvedValue();
  return {
    useAuth: () => ({
      user: { _id: "test-user-id", fullName: "Alice Johnson", email: "student01@lms-demo.test", role: "Student" },
      isAuthenticated: true,
      isStudent: true,
      refresh,
      logout: vi.fn(),
    }),
  };
});

describe("UI Primitives & Feedback Components", () => {
  it("renders Badge with appropriate status labels and styles", () => {
    const { rerender } = render(<Badge variant="SUBMITTED" />);
    expect(screen.getByText("Submitted")).toBeDefined();

    rerender(<Badge variant="GRADED" />);
    expect(screen.getByText("Graded")).toBeDefined();

    rerender(<Badge variant="OVERDUE" />);
    expect(screen.getByText("Past Due")).toBeDefined();

    rerender(<Badge variant="LectureNote" />);
    expect(screen.getByText("Lecture Note")).toBeDefined();
  });

  it("renders Button and handles click events and loading state", () => {
    const handleClick = vi.fn();
    const { rerender } = render(<Button onClick={handleClick}>Submit Now</Button>);
    const button = screen.getByText("Submit Now");
    fireEvent.click(button);
    expect(handleClick).toHaveBeenCalledTimes(1);

    rerender(<Button loading>Submit Now</Button>);
    expect(screen.getByRole("button").disabled).toBe(true);
  });

  it("renders EmptyState with action button", () => {
    const handleAction = vi.fn();
    render(
      <EmptyState
        title="No items found"
        description="Try searching for another keyword"
        actionLabel="Reset Filter"
        onAction={handleAction}
      />
    );
    expect(screen.getByText("No items found")).toBeDefined();
    expect(screen.getByText("Try searching for another keyword")).toBeDefined();

    const actionBtn = screen.getByText("Reset Filter");
    fireEvent.click(actionBtn);
    expect(handleAction).toHaveBeenCalledTimes(1);
  });

  it("renders ErrorBanner with retry trigger", () => {
    const handleRetry = vi.fn();
    render(<ErrorBanner message="Network connection failed" onRetry={handleRetry} />);
    expect(screen.getByText("Network connection failed")).toBeDefined();

    const retryBtn = screen.getByText("Retry");
    fireEvent.click(retryBtn);
    expect(handleRetry).toHaveBeenCalledTimes(1);
  });

  it("renders Breadcrumb navigation trail", () => {
    render(
      <BrowserRouter>
        <Breadcrumb
          items={[
            { label: "Dashboard", to: "/student/dashboard" },
            { label: "My Courses", to: "/student/courses" },
            { label: "PRG101" },
          ]}
        />
      </BrowserRouter>
    );
    expect(screen.getByText("Dashboard")).toBeDefined();
    expect(screen.getByText("My Courses")).toBeDefined();
    expect(screen.getByText("PRG101")).toBeDefined();
  });

  it("opens Modal and invokes onClose on close button", () => {
    const handleClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={handleClose} title="Preview Document">
        <p>Document preview body content</p>
      </Modal>
    );
    expect(screen.getByText("Preview Document")).toBeDefined();
    expect(screen.getByText("Document preview body content")).toBeDefined();

    const closeBtn = screen.getByLabelText("Close modal");
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});

describe("Student Pages Integration", () => {
  it("groups tagged course materials in numeric week order and opens filtered matches", async () => {
    const course = { courseCode: "PRG101", courseName: "Programming Techniques" };
    const items = [
      ["m1", "Week 10 — Functions", "Video"],
      ["m2", "Week 02: Variables", "LectureNote"],
      ["m3", "week 2 - Practice", "Attachment"],
      ["m4", "Review material for Week 3", "Attachment"],
    ];
    api.getMaterials.mockResolvedValue({
      course,
      data: items.map(([_id, title, type]) => ({ _id, title, type, uploadedAt: "2026-10-10" })),
    });

    const { container } = render(
      <MemoryRouter initialEntries={["/student/courses/c1/materials"]}>
        <Routes>
          <Route path="/student/courses/:courseId/materials" element={<CourseMaterialsPage />} />
        </Routes>
      </MemoryRouter>
    );

    const byWeek = await screen.findByRole("button", { name: "By Week" });
    expect(byWeek.getAttribute("aria-pressed")).toBe("true");
    const groups = [...container.querySelectorAll("details")];
    expect(groups).toEqual([
      screen.getByText("Uncategorized").closest("details"),
      screen.getByText("Week 02").closest("details"),
      screen.getByText("Week 10").closest("details"),
    ]);
    expect(screen.getByText("2 materials").closest("details")).toBe(groups[1]);
    expect(groups.map((group) => group.open)).toEqual([true, false, false]);

    fireEvent.change(screen.getByPlaceholderText("Search within course materials..."), { target: { value: "Functions" } });
    expect(container.querySelectorAll("details")).toHaveLength(1);
    expect(screen.getByText("Week 10").closest("details").open).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Reset Filters" }));
    fireEvent.click(screen.getByRole("button", { name: "Attachments" }));
    expect([...container.querySelectorAll("details")].map((group) => group.open)).toEqual([true, true]);
    expect(screen.queryByText("Week 10")).toBeNull();
    expect(screen.getByRole("button", { name: "Review material for Week 3" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "All Materials" }));
    expect(container.querySelector("details")).toBeNull();
    expect(screen.getByRole("button", { name: "week 2 - Practice" })).toBeDefined();
  });

  it("defaults to the flat course material list when titles do not specify a week", async () => {
    api.getMaterials.mockResolvedValue({
      course: { courseCode: "PRG101", courseName: "Programming Techniques" },
      data: [{ _id: "m1", title: "Week 0 — Overview", type: "LectureNote", uploadedAt: "2026-10-10" }],
    });

    render(
      <MemoryRouter initialEntries={["/student/courses/c1/materials"]}>
        <Routes>
          <Route path="/student/courses/:courseId/materials" element={<CourseMaterialsPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect((await screen.findByRole("button", { name: "All Materials" })).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("Uncategorized")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "By Week" }));
    expect(screen.getByText("Uncategorized").closest("details").open).toBe(true);
    expect(screen.getByRole("button", { name: "Week 0 — Overview" })).toBeDefined();
  });

  it("keeps materials, assignments and quizzes in their assigned weeks and filters within the current course", async () => {
    const course = { _id: "c1", courseCode: "PRG101", courseName: "Lập trình ứng dụng" };
    api.getCourseDetails.mockResolvedValue({ data: course });
    api.getMaterials.mockResolvedValue({ data: [
      { _id: "m1", title: "Course syllabus", type: "Attachment" },
      { _id: "m2", title: "Week 02 — Biến và kiểu dữ liệu", type: "LectureNote" },
    ] });
    api.getAssignments.mockResolvedValue({ data: [
      { _id: "a2", title: "Week 02: Variables lab", status: "GRADED", maxScore: 10, submission: { grade: 0 } },
      { _id: "a10", title: "Week 10 — Final lab", status: "PENDING" },
    ] });
    api.getQuizzes.mockResolvedValue({ data: [
      { _id: "q2", title: "week 2 - Variables quiz", status: "AVAILABLE" },
    ] });

    const { container } = render(
      <MemoryRouter initialEntries={["/student/courses/c1"]}>
        <Routes>
          <Route path="/student/courses/:courseId" element={<CourseDetailsPage />}>
            <Route index element={<CourseActivitiesPage key="content" view="content" />} />
            <Route path="assignments" element={<CourseActivitiesPage key="assignments" view="assignments" />} />
            <Route path="quizzes" element={<CourseActivitiesPage key="quizzes" view="quizzes" />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    const week = (await screen.findByText("Week 02", { selector: "summary span" })).closest("details");
    expect(screen.getByRole("heading", { name: course.courseName })).toBeDefined();
    expect([...container.querySelectorAll("summary > span:first-of-type")].map((label) => label.textContent))
      .toEqual(["General", "Week 02", "Week 10"]);
    expect(within(week).getByText("Biến và kiểu dữ liệu")).toBeDefined();
    expect(within(week).getByText("Variables lab")).toBeDefined();
    expect(within(week).getByText("Variables quiz")).toBeDefined();
    expect(within(week).getByText("0 / 10 pts")).toBeDefined();
    expect(api.getMaterials).toHaveBeenCalledWith("c1");
    expect(api.getAssignments).toHaveBeenCalledWith({ courseId: "c1" });
    expect(api.getQuizzes).toHaveBeenCalledWith({ courseId: "c1" });

    const outline = screen.getByRole("navigation", { name: "Course outline" });
    fireEvent.click(within(outline).getByRole("link", { name: "Week 10" }));
    const lastWeek = screen.getByText("Week 10", { selector: "summary span" }).closest("details");
    expect(lastWeek.open).toBe(true);
    expect(document.activeElement).toBe(lastWeek.querySelector("summary"));
    lastWeek.open = false;
    fireEvent.click(within(outline).getByRole("link", { name: "Jump to Final lab" }));
    expect(lastWeek.open).toBe(true);
    expect(document.activeElement).toBe(within(lastWeek).getByRole("link", { name: "Final lab" }));

    fireEvent.click(screen.getByRole("link", { name: "Assignments" }));
    const assignments = screen.getByRole("region", { name: "assignments" });
    expect(within(assignments).getByRole("link", { name: "Variables lab" })).toBeDefined();
    expect(within(assignments).queryByText("Variables quiz")).toBeNull();
    expect(within(outline).getByRole("link", { name: "Variables quiz" })).toBeDefined();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search assignments" }), { target: { value: "Final" } });
    expect(within(assignments).queryByText("Week 02")).toBeNull();
    expect(within(assignments).getByText("Week 10").closest("details").open).toBe(true);
    expect(within(assignments).getByRole("link", { name: "Final lab" }).getAttribute("href")).toBe("/student/assignments/a10");

    fireEvent.click(screen.getByRole("link", { name: "Quizzes" }));
    const quizzes = screen.getByRole("region", { name: "quizzes" });
    expect(within(quizzes).getByRole("link", { name: "Variables quiz" })).toBeDefined();
    expect(within(quizzes).getByText("Week 02")).toBeDefined();
    expect(within(quizzes).queryByText("Final lab")).toBeNull();
    expect(screen.getByRole("navigation", { name: "Course outline" })).toBe(outline);
  });

  it("shows the outline for a course with only the General group", async () => {
    api.getCourseDetails.mockResolvedValue({ data: { courseName: "Computer Networks", courseCode: "NET201" } });
    api.getMaterials.mockResolvedValue({ data: [
      { _id: "m1", title: "Lab Material: Network Services", type: "Attachment" },
    ] });
    api.getAssignments.mockResolvedValue({ data: [] });
    api.getQuizzes.mockResolvedValue({ data: [] });

    render(
      <MemoryRouter initialEntries={["/student/courses/c1"]}>
        <Routes>
          <Route path="/student/courses/:courseId" element={<CourseDetailsPage />}>
            <Route index element={<CourseActivitiesPage view="content" />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    const outline = await screen.findByRole("navigation", { name: "Course outline" });
    expect(await within(outline).findByRole("link", { name: "General", exact: true })).toBeDefined();
    fireEvent.click(within(outline).getByRole("button", { name: "Collapse General" }));
    expect(within(outline).queryByRole("link", { name: "Jump to Lab Material: Network Services" })).toBeNull();
    fireEvent.click(within(outline).getByRole("button", { name: "Expand General" }));
    expect(within(outline).getByRole("link", { name: "Jump to Lab Material: Network Services" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Hide course outline" }));
    expect(screen.queryByRole("navigation", { name: "Course outline" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show course outline" }));
    expect(screen.getByRole("navigation", { name: "Course outline" })).toBeDefined();
  });

  it("shows the course outline on a direct assignment link and jumps back to a material in its week", async () => {
    const course = { _id: "c1", courseCode: "NET201", courseName: "Computer Networks" };
    const assignment = { _id: "a1", title: "Network lab", courseId: course, status: "PENDING", dueDate: "2031-10-10", maxScore: 10 };
    api.getAssignmentDetails.mockResolvedValue({ status: "success", data: assignment });
    api.getCourseDetails.mockResolvedValue({ data: course });
    api.getMaterials.mockResolvedValue({ data: [{ _id: "m1", title: "Week 04 — Subnetting notes" }] });
    api.getAssignments.mockResolvedValue({ data: [assignment] });
    api.getQuizzes.mockResolvedValue({ data: [] });

    render(
      <MemoryRouter initialEntries={["/student/assignments/a1"]}>
        <Routes>
          <Route path="/student/assignments/:assignmentId" element={<AssignmentDetailsPage />} />
          <Route path="/student/courses/:courseId" element={<CourseDetailsPage />}>
            <Route index element={<CourseActivitiesPage view="content" />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await screen.findByRole("heading", { name: "Network lab" });
    const outline = screen.getByRole("navigation", { name: "Course outline" });
    expect((await within(outline).findByText("Network lab")).getAttribute("aria-current")).toBe("location");
    fireEvent.click(await within(outline).findByRole("link", { name: "Jump to Subnetting notes" }));
    const content = await screen.findByRole("region", { name: "course content" });
    const material = await within(content).findByText("Subnetting notes");
    await waitFor(() => expect(document.activeElement).toBe(material));
    expect(material.closest("details").open).toBe(true);
  });

  it("keeps course search focused while typing, and clears search and status together", async () => {
    const course = { _id: "c1", courseCode: "DEMO-DB201", courseName: "Database Systems", isActive: true };
    api.getCourses.mockImplementation(async ({ q, status }) => ({
      status: "success",
      data: status !== "inactive" && course.courseName.toLowerCase().includes(q.toLowerCase()) ? [course] : [],
    }));

    render(
      <MemoryRouter initialEntries={["/student/courses"]}>
        <Routes>
          <Route element={<ProtectedRoute roles={["Student"]} revalidateOnSamePath={false} />}>
            <Route path="/student/courses" element={<MyCoursesPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(course.courseName)).toBeDefined();
    const search = screen.getByRole("searchbox", { name: "Search courses" });
    search.focus();
    const query = "Computer Networks";
    for (let index = 1; index <= query.length; index += 1) {
      fireEvent.change(search, { target: { value: query.slice(0, index) } });
      expect(document.activeElement).toBe(search);
    }
    expect(search.value).toBe(query);
    const status = screen.getByRole("combobox", { name: "Course status" });
    fireEvent.change(status, { target: { value: "inactive" } });

    const empty = await screen.findByText("No matching courses");
    expect(empty.closest(".student-course-empty")?.childElementCount).toBe(0);
    expect(api.getCourses).toHaveBeenLastCalledWith({ q: query, status: "inactive" });
    const clear = screen.getByRole("button", { name: "Clear filters" });
    expect(clear.closest(".student-course-toolbar")).toBeDefined();
    fireEvent.click(clear);
    expect(search.value).toBe("");
    expect(status.value).toBe("all");
    expect(document.activeElement).toBe(search);
    expect(await screen.findByText(course.courseName)).toBeDefined();
  });

  it("shows assignment deadlines and quiz windows on the timeline and monthly calendar", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 29, 12));

    try {
      const networks = { _id: "c1", courseCode: "NET201", courseName: "Computer Networks" };
      const testing = { _id: "c2", courseCode: "SWT301", courseName: "Software Testing" };
      api.getAssignments.mockResolvedValue({ data: [
        { _id: "a1", title: "Network lab", courseId: networks, dueDate: new Date(2026, 11, 2, 14).toISOString(), status: "PENDING" },
        { _id: "a2", title: "Protocol review", courseId: networks, dueDate: new Date(2026, 10, 25, 14).toISOString(), status: "OVERDUE" },
        { _id: "a3", title: "Completed lab", courseId: networks, dueDate: new Date(2026, 10, 27, 14).toISOString(), status: "GRADED" },
      ] });
      api.getQuizzes.mockResolvedValue({ data: [
        {
          _id: "q1",
          title: "Testing checkpoint",
          courseId: testing,
          startTime: new Date(2026, 10, 28, 9).toISOString(),
          endTime: new Date(2026, 11, 2, 18).toISOString(),
          status: "AVAILABLE",
        },
        {
          _id: "q2",
          title: "Missed checkpoint",
          courseId: networks,
          startTime: new Date(2026, 10, 22, 9).toISOString(),
          endTime: new Date(2026, 10, 24, 18).toISOString(),
          status: "EXPIRED",
        },
      ] });

      render(<MemoryRouter><DashboardPage /></MemoryRouter>);
      const timeline = within(await screen.findByRole("region", { name: "Timeline" }));
      const period = timeline.getByRole("combobox", { name: "Activity period" });
      expect(period.selectedOptions[0].textContent).toBe("Next 7 days");
      expect(timeline.getByRole("link", { name: "Network lab" }).getAttribute("href")).toBe("/student/assignments/a1");
      expect(timeline.getByText("Quiz closes")).toBeDefined();
      expect(timeline.queryByText("Protocol review")).toBeNull();

      fireEvent.change(period, { target: { value: "overdue" } });
      expect(timeline.getByText("Past Due")).toBeDefined();
      expect(timeline.getByRole("link", { name: "Missed checkpoint" })).toBeDefined();
      expect(timeline.getByText("Quiz closes")).toBeDefined();
      expect(timeline.queryByText("Quiz opens")).toBeNull();
      expect(timeline.queryByText("Completed lab")).toBeNull();
      expect(timeline.queryByText("Network lab")).toBeNull();

      fireEvent.change(period, { target: { value: "all" } });
      expect(timeline.getByRole("link", { name: "Completed lab" })).toBeDefined();
      fireEvent.click(timeline.getByRole("button", { name: "Show more" }));
      expect(timeline.getByRole("link", { name: "Network lab" })).toBeDefined();

      fireEvent.click(screen.getByRole("button", { name: "Next month" }));
      const calendar = within(screen.getByRole("table", { name: "Calendar for December 2026" }));
      expect(calendar.getByRole("button", { name: "Network lab, Assignment due" }).getAttribute("aria-haspopup")).toBe("dialog");
      fireEvent.click(calendar.getByRole("button", { name: /2 December 2026, 2 activities/ }));
      expect(screen.getByRole("heading", { name: /2 December 2026/ })).toBeDefined();
      expect(screen.getAllByRole("button", { name: "Network lab, Assignment due", exact: true })).toHaveLength(2);

      fireEvent.change(timeline.getByRole("combobox", { name: "Filter dashboard by course" }), { target: { value: "c2" } });
      expect(screen.queryByRole("button", { name: "Network lab, Assignment due", exact: true })).toBeNull();
      expect(calendar.getByRole("button", { name: /2 December 2026, 1 activity/ })).toBeDefined();
      fireEvent.click(screen.getByRole("button", { name: "Today" }));
      expect(screen.getByRole("table", { name: "Calendar for November 2026" })).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses the selected Timeline date range, including deadlines at its cutoff", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 29, 12));

    try {
      const deadlines = [
        ["Weekly cutoff", new Date(2026, 11, 6, 12)],
        ["After one week", new Date(2026, 11, 6, 12, 1)],
        ["Thirty-day cutoff", new Date(2026, 11, 29, 12)],
        ["After thirty days", new Date(2026, 11, 29, 12, 1)],
        ["Three-month cutoff", new Date(2027, 1, 28, 12)],
        ["After three months", new Date(2027, 2, 1, 12)],
        ["Six-month cutoff", new Date(2027, 4, 29, 12)],
        ["After six months", new Date(2027, 4, 29, 12, 1)],
      ];
      api.getAssignments.mockResolvedValue({ data: deadlines.map(([title, date], index) => ({
        _id: `a${index}`, title, dueDate: date.toISOString(), status: "PENDING",
      })) });
      api.getQuizzes.mockResolvedValue({ data: [] });

      render(<MemoryRouter><DashboardPage /></MemoryRouter>);
      const timeline = within(await screen.findByRole("region", { name: "Timeline" }));
      const period = timeline.getByRole("combobox", { name: "Activity period" });
      const visibleTitles = () => timeline.getAllByRole("link").map((link) => link.textContent);

      expect(visibleTitles()).toEqual(["Weekly cutoff"]);
      for (const [range, count] of [["30-days", 3], ["3-months", 5], ["6-months", 7]]) {
        fireEvent.change(period, { target: { value: range } });
        if (count > 5) fireEvent.click(timeline.getByRole("button", { name: "Show more" }));
        expect(visibleTitles()).toEqual(deadlines.slice(0, count).map(([title]) => title));
      }
      fireEvent.change(period, { target: { value: "all" } });
      expect(visibleTitles()).toHaveLength(5);
    } finally {
      vi.useRealTimers();
    }
  });

  it("MyAssignmentsPage renders assignments and computed statuses", async () => {
    api.getCourses.mockResolvedValue({
      status: "success",
      data: [
        { _id: "c1", courseCode: "DEMO-DB201", courseName: "Database Systems" },
      ],
    });

    api.getAssignments.mockResolvedValue({
      status: "success",
      data: [
        {
          _id: "assign1",
          title: "Week 02 — SQL Query Lab",
          courseId: { courseCode: "DEMO-DB201", courseName: "Database Systems" },
          dueDate: new Date(Date.now() + 100000).toISOString(),
          maxScore: 10,
          status: "PENDING",
        },
      ],
    });

    render(
      <BrowserRouter>
        <MyAssignmentsPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/SQL Query Lab/i)).toBeDefined();
      expect(screen.getAllByText(/Not Submitted/i).length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByRole("button", { name: "By Week" }));
    expect(screen.getByText("Week 02").closest("details").textContent).toContain("1 assignment");
    fireEvent.click(screen.getByRole("button", { name: "Ungrouped" }));
    expect(screen.queryByText("Week 02")).toBeNull();
  });

  it("searches coursework with text-only empty states and clears the search", async () => {
    const course = { _id: "c1", courseCode: "DEMO-PRG101", courseName: "Programming Techniques" };
    api.search.mockImplementation(async ({ q }) => ({
      status: "success",
      data: {
        courses: [course],
        materials: q === "Lab" ? [{ _id: "m1", title: "Lab notes", courseId: course }] : [],
        assignments: q === "Lab" ? [{ _id: "a1", title: "Lab report", courseId: course }] : [],
      },
    }));

    render(
      <MemoryRouter initialEntries={["/student/search"]}>
        <GlobalSearchPage />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { name: "Search coursework" })).toBeDefined();
    const hint = screen.getByText(/Enter a keyword to find materials and assignments/);
    expect(hint.childElementCount).toBe(0);

    const input = screen.getByRole("searchbox", { name: "Search materials and assignments" });
    const submit = screen.getByRole("button", { name: "Search", exact: true });
    fireEvent.change(input, { target: { value: "Programming" } });
    fireEvent.click(submit);
    const empty = await screen.findByText("No matching results.");
    expect(empty.childElementCount).toBe(0);
    expect(screen.queryByText(course.courseName)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
    expect(screen.queryByText("No matching results.")).toBeNull();

    fireEvent.change(input, { target: { value: "Lab" } });
    fireEvent.click(submit);
    expect(await screen.findByRole("link", { name: "Lab notes" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Lab report" }).getAttribute("href")).toBe("/student/assignments/a1");
    const filters = screen.getByRole("group", { name: "Result type" });
    fireEvent.click(within(filters).getByRole("button", { name: "Assignments (1)" }));
    expect(screen.queryByRole("link", { name: "Lab notes" })).toBeNull();
    expect(screen.getByRole("link", { name: "Lab report" })).toBeDefined();
  });
});
