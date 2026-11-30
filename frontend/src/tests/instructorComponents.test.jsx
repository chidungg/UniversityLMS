import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Outlet, Routes, Route } from "react-router-dom";
import { useState } from "react";
import { InstructorDashboardPage } from "../pages/instructor/InstructorDashboardPage";
import { InstructorCourseDetailsPage, InstructorCourseIndex, InstructorCourseOverview } from "../pages/instructor/InstructorCourseDetailsPage";
import { InstructorStudentsPage } from "../pages/instructor/InstructorStudentsPage";
import { InstructorSectionRedirect } from "../pages/instructor/InstructorLegacyRoutes";
import { InstructorMaterialsPage } from "../pages/instructor/InstructorMaterialsPage";
import { InstructorAssignmentsPage } from "../pages/instructor/InstructorAssignmentsPage";
import { InstructorAssignmentDetailsPage } from "../pages/instructor/InstructorAssignmentDetailsPage";
import { InstructorQuizzesPage } from "../pages/instructor/InstructorQuizzesPage";
import { InstructorQuizBuilderPage } from "../pages/instructor/InstructorQuizBuilderPage";
import { InstructorQuizResultsPage } from "../pages/instructor/InstructorQuizResultsPage";
import { useInstructorCourseActivities } from "../pages/instructor/useInstructorCourseActivities";
import { api } from "../services/api";

vi.mock("../services/api", () => ({
  api: {
    getInstructorDashboard: vi.fn(),
    getInstructorCourses: vi.fn(),
    getInstructorCourseDetails: vi.fn(),
    getInstructorCourseStudents: vi.fn(),
    getInstructorRecipients: vi.fn(),
    getInstructorMaterials: vi.fn(),
    createMaterial: vi.fn(),
    updateMaterial: vi.fn(),
    deleteMaterial: vi.fn(),
    downloadInstructorMaterialBlob: vi.fn(),
    getInstructorAssignments: vi.fn(),
    getInstructorAssignmentDetails: vi.fn(),
    getInstructorAssignmentSubmission: vi.fn(),
    downloadInstructorSubmissionBlob: vi.fn(),
    createAssignment: vi.fn(),
    updateAssignment: vi.fn(),
    deleteAssignment: vi.fn(),
    gradeSubmission: vi.fn(),
    getInstructorQuizzes: vi.fn(),
    getInstructorQuizDetails: vi.fn(),
    createQuiz: vi.fn(),
    updateQuiz: vi.fn(),
    deleteQuiz: vi.fn(),
    getInstructorQuizResults: vi.fn(),
  },
}));

const sampleCourse = {
  _id: "c1",
  courseCode: "DEMO-PRG101",
  courseName: "Programming Techniques",
  description: "Algorithms and procedural programming.",
  isActive: true,
  instructor: "Dr. David Miller",
  enrolledCount: 2,
  materialCount: 1,
  assignmentCount: 1,
  quizCount: 1,
  pendingGradingCount: 1,
};

function CourseFixture() {
  return <Outlet context={{ course: sampleCourse, refreshCourse: () => {} }} />;
}

function CourseContentFixture() {
  const [revision, setRevision] = useState(0);
  const courseActivities = useInstructorCourseActivities(sampleCourse._id, revision);
  return <Outlet context={{ course: sampleCourse, courseActivities, refreshCourse: () => setRevision((value) => value + 1) }} />;
}

describe("Instructor Workspace Modules (I01 - I05)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getInstructorDashboard.mockResolvedValue({ status: "success", data: {} });
    api.getInstructorRecipients.mockResolvedValue({ data: [] });
    api.getInstructorMaterials.mockResolvedValue({ data: [] });
    api.getInstructorAssignments.mockResolvedValue({ data: [] });
    api.getInstructorQuizzes.mockResolvedValue({ data: [] });
    api.getInstructorCourses.mockResolvedValue({
      status: "success",
      data: [sampleCourse],
    });
  });

  it("I01: InstructorDashboardPage displays aggregate counts and leaves assessment details inside the course", async () => {
    api.getInstructorDashboard.mockResolvedValue({
      status: "success",
      data: {
        instructor: { fullName: "Dr. David Miller" },
        pendingSubmissions: [
          {
            _id: "sub_1",
            assignmentId: "a1",
            assignmentTitle: "Array Algorithms",
            submittedAt: "2026-11-06T18:30:00Z",
            student: { _id: "s1", fullName: "Alice Johnson" },
            course: { _id: "c1", courseCode: "DEMO-PRG101" },
            isLate: false,
          },
        ],
        upcomingSchedule: [{ id: "q1", kind: "QUIZ", title: "Variables Quiz", date: "2026-11-28T23:59:00Z", course: sampleCourse }],
        stats: {
          assignedCourses: 1,
          uniqueStudents: 2,
          pendingGrading: 1,
          activeQuizzes: 1,
        },
      },
    });

    render(
      <MemoryRouter>
        <InstructorDashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Dr. David Miller/i)).toBeDefined();
      expect(screen.getByText("Programming Techniques")).toBeDefined();
    });
    expect(screen.getByText("Active Courses").closest(".lms-metric-cell").textContent).toBe("Active Courses1");
    expect(screen.getByText("Enrolled Students").closest(".lms-metric-cell").textContent).toBe("Enrolled Students2");
    expect(screen.getByText("Awaiting Grading", { exact: true }).closest(".lms-metric-cell").textContent).toBe("Awaiting Grading1");
    expect(screen.getByText("Open Quizzes").closest(".lms-metric-cell").textContent).toBe("Open Quizzes1");
    expect(screen.getByRole("heading", { name: "Assigned Courses", level: 2 })).toBeDefined();
    expect(screen.getByRole("region", { name: "Assigned course catalog" })).toBeDefined();
    expect(screen.queryByText("Array Algorithms")).toBeNull();
    expect(screen.queryByText("Alice Johnson")).toBeNull();
    expect(screen.queryByText("Variables Quiz")).toBeNull();
  });

  it("I01 opens the selected course in Materials and keeps Overview available", async () => {
    api.getInstructorCourses.mockResolvedValueOnce({
      data: [sampleCourse, { ...sampleCourse, _id: "c2", courseCode: "DEMO-OLD099", courseName: "Archived Course", isActive: false }],
    });
    api.getInstructorCourseDetails.mockResolvedValue({
      status: "success",
      data: { course: sampleCourse, managementOptions: ["materials", "assignments", "quizzes"] },
    });
    render(
      <MemoryRouter initialEntries={["/instructor/dashboard"]}>
        <Routes>
          <Route path="/instructor/dashboard" element={<InstructorDashboardPage />} />
          <Route path="/instructor/courses/:courseId" element={<InstructorCourseDetailsPage />}>
            <Route index element={<InstructorCourseIndex />} />
            <Route path="overview" element={<InstructorCourseOverview />} />
            <Route path="materials" element={<InstructorMaterialsPage />} />
            <Route path="students" element={<InstructorStudentsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    const catalog = within(screen.getByRole("region", { name: "Assigned course catalog" }));
    const card = await catalog.findByRole("link", { name: sampleCourse.courseName, exact: true });
    expect(card.getAttribute("href")).toBe("/instructor/courses/c1");
    const cardContent = within(card);
    expect(cardContent.getByText(sampleCourse.courseCode)).toBeDefined();
    expect(cardContent.getByText("Active")).toBeDefined();
    expect(cardContent.getByText("2 Students")).toBeDefined();
    expect(cardContent.getByText("1 Materials")).toBeDefined();
    expect(cardContent.getByText("1 Assignments")).toBeDefined();
    expect(cardContent.getByText("1 Quizzes")).toBeDefined();
    expect(within(catalog.getByRole("link", { name: "Archived Course" })).getByText("Inactive")).toBeDefined();
    expect(catalog.queryByRole("link", { name: "Open Workspace" })).toBeNull();

    fireEvent.click(card.querySelector("img"));
    expect(await screen.findByRole("region", { name: "Materials" })).toBeDefined();
    const materials = screen.getByRole("link", { name: "Materials" });
    expect(materials.getAttribute("href")).toBe("/instructor/courses/c1/materials");
    expect(materials.getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("heading", { name: "Course Overview" })).toBeNull();
    expect(screen.getByRole("link", { name: "Assignments" }).getAttribute("href"))
      .toBe("/instructor/courses/c1/assignments");
    expect(screen.getByRole("link", { name: "Quizzes" }).getAttribute("href"))
      .toBe("/instructor/courses/c1/quizzes");
    const cover = within(screen.getByRole("heading", { name: sampleCourse.courseName }).closest("header"));
    expect(cover.getByText(sampleCourse.courseCode).closest(".lms-course-code")).toBeNull();
    expect(cover.getByText("Active")).toBeDefined();
    expect(cover.queryByText(sampleCourse.instructor)).toBeNull();
    expect(screen.queryByRole("button", { name: /Edit Course/i })).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Overview" }));
    expect(screen.getByRole("heading", { name: "Course Overview" })).toBeDefined();
  });

  it("I01 shows the unavailable-course response and a return link", async () => {
    api.getInstructorCourseDetails.mockRejectedValueOnce(
      Object.assign(new Error("This course is no longer available to you."), { status: 404 })
    );
    render(
      <MemoryRouter initialEntries={["/instructor/courses/c1"]}>
        <Routes>
          <Route path="/instructor/courses/:courseId" element={<InstructorCourseDetailsPage />}>
            <Route index element={<InstructorCourseIndex />} />
            <Route path="students" element={<InstructorStudentsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect((await screen.findByRole("alert")).textContent).toContain("no longer available");
    expect(screen.getByRole("link", { name: "Back to Assigned Courses" }).getAttribute("href")).toBe("/instructor/dashboard");
    expect(screen.queryByRole("link", { name: /Learning Materials/i })).toBeNull();
  });

  it("groups all course activity types by week and focuses them from the outline", async () => {
    api.getInstructorCourseDetails.mockResolvedValue({ data: { course: sampleCourse } });
    api.getInstructorMaterials.mockResolvedValue({ data: [{
      _id: "m1", title: "Week 03 — Lab guide", type: "Attachment", fileName: "lab.pdf",
    }] });
    api.getInstructorAssignments.mockResolvedValue({ data: [{ _id: "a1", title: "Week 03 — Lab assignment" }] });
    api.getInstructorQuizzes.mockResolvedValue({ data: [{ _id: "q1", title: "Week 03 — Lab quiz" }] });

    render(
      <MemoryRouter initialEntries={["/instructor/courses/c1"]}>
        <Routes>
          <Route path="/instructor/courses/:courseId" element={<InstructorCourseDetailsPage />}>
            <Route index element={<InstructorCourseIndex />} />
            <Route path="materials" element={<InstructorMaterialsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    const outline = within(await screen.findByRole("navigation", { name: "Course outline" }));
    const material = await outline.findByRole("link", { name: "Lab guide" });
    expect(material.getAttribute("href")).toBe("/instructor/courses/c1/materials#course-activity-materials-m1");
    fireEvent.click(outline.getByRole("button", { name: "Collapse Week 03" }));
    expect(outline.queryByRole("link", { name: "Lab guide" })).toBeNull();
    fireEvent.click(outline.getByRole("button", { name: "Expand Week 03" }));
    fireEvent.click(outline.getByRole("link", { name: "Lab guide" }));

    const content = within(await screen.findByRole("region", { name: "Materials" }));
    const title = await content.findByRole("button", { name: "Lab guide" });
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(title.closest("li").querySelector(".lms-material-icon.lucide-file-type")).not.toBeNull();
    expect(outline.getByRole("link", { name: "Lab guide" }).getAttribute("aria-current")).toBe("location");

    const week = within(title.closest("details"));
    expect(week.getByText("Week 03")).toBeDefined();
    expect(week.getByText("3 activities")).toBeDefined();
    expect(week.getByRole("link", { name: "Lab assignment" }).closest("li").querySelector(".lucide-file-up")).not.toBeNull();
    const quiz = week.getByRole("link", { name: "Lab quiz" });
    expect(quiz.closest("li").querySelector(".lucide-list-todo")).not.toBeNull();
    expect(content.queryByRole("button", { name: "By Week" })).toBeNull();
    fireEvent.click(outline.getByRole("link", { name: "Lab quiz" }));
    await waitFor(() => expect(document.activeElement).toBe(quiz));
  });

  it("I02 loads the selected course roster when opening Enrolled Students and filters by email", async () => {
    api.getInstructorCourseDetails.mockResolvedValue({
      status: "success",
      data: { course: sampleCourse },
    });
    api.getInstructorRecipients.mockResolvedValueOnce({ data: [{ _id: "s1" }] });
    api.getInstructorCourseStudents.mockResolvedValueOnce({
      status: "success",
      data: [{ _id: "s1", fullName: "Alice Johnson", email: "student01@lms-demo.test", enrolledAt: "2026-09-12T08:00:00Z" }],
    });

    render(
      <MemoryRouter initialEntries={["/instructor/courses/c1"]}>
        <Routes>
          <Route path="/instructor/courses/:courseId" element={<InstructorCourseDetailsPage />}>
            <Route index element={<InstructorCourseIndex />} />
            <Route path="materials" element={<InstructorMaterialsPage />} />
            <Route path="students" element={<InstructorStudentsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Programming Techniques")).toBeDefined();
    });
    expect(api.getInstructorCourseStudents).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("link", { name: "Students", exact: true }));

    expect(await screen.findByText("Alice Johnson")).toBeDefined();
    expect(screen.getByText("student01@lms-demo.test")).toBeDefined();
    expect(api.getInstructorCourseStudents).toHaveBeenCalledWith("c1", { signal: expect.any(AbortSignal) });
    expect((await screen.findByRole("link", { name: "Message Alice Johnson" })).getAttribute("href")).toBe("/instructor/messages/s1");

    const search = screen.getByRole("searchbox", { name: "Search enrolled students" });
    fireEvent.change(search, { target: { value: "different" } });
    expect(screen.getByText("No matching students")).toBeDefined();
    fireEvent.change(search, { target: { value: "STUDENT01" } });
    expect(screen.getByText("Alice Johnson")).toBeDefined();
    expect(api.getInstructorCourseStudents).toHaveBeenCalledTimes(1);
  });

  it("I02 shows a roster error separately from an empty roster and can retry", async () => {
    api.getInstructorCourseDetails.mockResolvedValue({ status: "success", data: { course: sampleCourse } });
    api.getInstructorCourseStudents.mockRejectedValueOnce(new Error("Roster request failed"));
    api.getInstructorCourseStudents.mockResolvedValueOnce({ status: "success", data: [] });

    render(
      <MemoryRouter initialEntries={["/instructor/classes/c1?tab=students"]}>
        <Routes>
          <Route path="/instructor/classes/:courseId" element={<InstructorSectionRedirect />} />
          <Route path="/instructor/courses/:courseId" element={<InstructorCourseDetailsPage />}>
            <Route index element={<InstructorCourseIndex />} />
            <Route path="students" element={<InstructorStudentsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect((await screen.findByRole("alert")).textContent).toContain("Roster request failed");
    expect(screen.queryByText("No students enrolled yet")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No students enrolled yet")).toBeDefined();
    expect(api.getInstructorCourseDetails).toHaveBeenCalledTimes(1);
    expect(api.getInstructorCourseStudents).toHaveBeenCalledTimes(2);
  });

  it("I03: InstructorMaterialsPage renders materials and submits Upload Material form", async () => {
    api.getInstructorMaterials.mockResolvedValue({
      status: "success",
      data: [
        {
          _id: "m1",
          courseId: { _id: "c1", courseCode: "DEMO-PRG101", courseName: "Programming Techniques" },
          title: "Lecture 01 — Variables",
          description: "Intro slides",
          type: "LectureNote",
          uploadedAt: "2026-10-11T09:00:00Z",
        },
      ],
    });
    api.createMaterial.mockResolvedValue({
      status: "success",
      message: "Learning material uploaded successfully.",
      data: { _id: "m2", title: "Lab 01" },
    });

    render(
      <MemoryRouter initialEntries={["/instructor/courses/c1/materials"]}>
        <Routes>
          <Route element={<CourseContentFixture />}>
            <Route path="/instructor/courses/:courseId/materials" element={<InstructorMaterialsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Lecture 01 — Variables")).toBeDefined();
    });

    expect(screen.getByText("General").closest("details").open).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Upload Material" }));

    await waitFor(() => {
      expect(screen.getByText("Upload Learning Material")).toBeDefined();
    });

    const titleInput = screen.getByLabelText(/Material Title/i);
    const weekInput = screen.getByRole("spinbutton", { name: "Teaching week" });
    expect(weekInput.value).toBe("");
    fireEvent.change(weekInput, { target: { value: "3" } });
    fireEvent.change(titleInput, { target: { value: "Lab 01 Worksheet" } });
    const file = new File(["Worksheet contents"], "worksheet.txt", { type: "text/plain" });
    fireEvent.change(screen.getByLabelText("Attach File"), { target: { files: [file] } });
    fireEvent.submit(document.getElementById("material-form"));

    await waitFor(() => {
      expect(api.createMaterial).toHaveBeenCalledWith(
        expect.objectContaining({ courseId: "c1", title: "Week 03 — Lab 01 Worksheet", file })
      );
      expect(api.getInstructorMaterials).toHaveBeenCalledTimes(2);
    });
  });

  it("groups materials within a course while preserving instructor search and editing", async () => {
    const items = [
      { _id: "m1", title: "Week 03 — Loops", type: "Attachment" },
      { _id: "m2", title: "Course Reference", type: "LectureNote" },
    ].map((item) => ({ ...item, courseId: sampleCourse, uploadedAt: "2026-10-10" }));
    api.getInstructorMaterials.mockResolvedValue({ data: items });

    render(
      <MemoryRouter initialEntries={["/instructor/courses/c1/materials"]}>
        <Routes>
          <Route element={<CourseContentFixture />}>
            <Route path="/instructor/courses/:courseId/materials" element={<InstructorMaterialsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole("button", { name: "Loops" })).toBeDefined();
    expect(screen.getByText("General").closest("details").open).toBe(true);
    expect(screen.getByText("Week 03").closest("details").open).toBe(true);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search course content" }), { target: { value: "Reference" } });
    expect(await screen.findByRole("button", { name: "Course Reference" })).toBeDefined();
    expect(screen.queryByText("Week 03")).toBeNull();
    expect(screen.getByText("General").closest("details").open).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Edit Course Reference" }));
    expect(screen.getByLabelText(/Material Title/i).value).toBe("Course Reference");
    api.updateMaterial.mockImplementationOnce(async (id, payload) => {
      items.find((item) => item._id === id).title = payload.title;
      return { message: "Material updated." };
    });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Teaching week" }), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(await screen.findByText("Week 04")).toBeDefined();
    expect(screen.getByRole("button", { name: "Course Reference" })).toBeDefined();
    expect(api.updateMaterial).toHaveBeenCalledWith("m2", expect.objectContaining({ courseId: "c1", title: "Week 04 — Course Reference" }));
  });

  it("I04: InstructorAssignmentsPage and InstructorAssignmentDetailsPage support grading submissions", async () => {
    api.getInstructorAssignments.mockResolvedValue({
      status: "success",
      data: [
        {
          _id: "a1",
          courseId: { _id: "c1", courseCode: "DEMO-PRG101", courseName: "Programming Techniques" },
          title: "Week 02 — String Algorithms",
          dueDate: "2026-11-30T23:59:00Z",
          maxScore: 10,
          enrolledCount: 2,
          submissionCount: 1,
          gradedCount: 0,
          ungradedCount: 1,
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={["/instructor/courses/c1/assignments"]}>
        <Routes>
          <Route element={<CourseFixture />}>
            <Route path="/instructor/courses/:courseId/assignments" element={<InstructorAssignmentsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("String Algorithms")).toBeDefined();
      expect(screen.getByText("1 ungraded")).toBeDefined();
    });
    const assignment = screen.getByRole("link", { name: "String Algorithms" });
    expect(assignment.getAttribute("href")).toBe("/instructor/courses/c1/assignments/a1");
    expect(assignment.closest("li").querySelector(".lucide-file-up")).not.toBeNull();
    expect(assignment.closest("details").textContent).toContain("Week 02");
    expect(screen.queryByRole("button", { name: "By Week" })).toBeNull();
    api.createAssignment.mockResolvedValueOnce({ message: "Created assignment." });
    fireEvent.click(screen.getByRole("button", { name: "Create Assignment" }));
    const title = screen.getByLabelText("Assignment Title *");
    fireEvent.change(title, { target: { value: "Recursion" } });
    fireEvent.change(screen.getByLabelText("Teaching week"), { target: { value: "2" } });
    fireEvent.submit(title.closest("form"));
    await waitFor(() => expect(api.createAssignment).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Week 02 — Recursion", courseId: "c1" })
    ));
  });

  it("I04: InstructorAssignmentDetailsPage validates grade and saves instructor evaluation", async () => {
    api.getInstructorAssignmentDetails.mockResolvedValue({
      status: "success",
      data: {
        assignment: {
          _id: "a1",
          courseId: { _id: "c1", courseCode: "DEMO-PRG101", courseName: "Programming Techniques" },
          title: "String Algorithms",
          description: "Implement string routines.",
          dueDate: "2026-11-30T23:59:00Z",
          maxScore: 10,
        },
        rosterSubmissions: [
          {
            student: { _id: "s1", fullName: "Alice Johnson", email: "student01@lms-demo.test", studentCode: "22110001" },
            status: "SUBMITTED",
            isLate: false,
            submission: {
              _id: "sub_1",
              content: "O(n) implementation attached.",
              fileName: "strings.zip",
              hasFile: true,
              fileSize: 2048,
              grade: null,
              feedback: null,
              submittedAt: "2026-11-10T10:00:00Z",
              revision: 0,
            },
          },
          { student: { _id: "s2", fullName: "Bob Lee", email: "student02@lms-demo.test" }, status: "NOT_SUBMITTED", submission: null },
        ],
      },
    });
    api.gradeSubmission.mockResolvedValue({ status: "success", data: { grade: 0 } });
    api.getInstructorAssignmentSubmission.mockResolvedValue({
      status: "success",
      data: { _id: "sub_1", content: "Reviewed source", hasFile: true, fileName: "strings.zip", grade: null, revision: 0 },
    });

    render(
      <MemoryRouter initialEntries={["/instructor/courses/c1/assignments/a1"]}>
        <Routes>
          <Route element={<CourseFixture />}>
            <Route path="/instructor/courses/:courseId/assignments/:assignmentId" element={<InstructorAssignmentDetailsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Alice Johnson")).toBeDefined();
    });
    expect(screen.getByText("Bob Lee")).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Record Grade$/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^Grade$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Grade Submission — Alice Johnson/i)).toBeDefined();
    });

    const scoreInput = await screen.findByLabelText(/Score \(0 – 10\)/i);
    expect(api.getInstructorAssignmentSubmission).toHaveBeenCalledWith("a1", "sub_1", { signal: expect.any(AbortSignal) });
    fireEvent.change(scoreInput, { target: { value: "11" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Grade/i }));
    expect(await screen.findByText("Grade must be between 0 and 10.")).toBeDefined();
    expect(api.gradeSubmission).not.toHaveBeenCalled();

    fireEvent.change(scoreInput, { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Grade/i }));

    await waitFor(() => {
      expect(api.gradeSubmission).toHaveBeenCalledWith(
        "a1",
        "sub_1",
        expect.objectContaining({ grade: 0, revision: 0 })
      );
    });
  });

  it("I05: InstructorQuizzesPage, QuizBuilderPage, and QuizResultsPage render and support quiz workflows", async () => {
    api.getInstructorQuizzes.mockResolvedValue({
      status: "success",
      data: [
        {
          _id: "q1",
          courseId: { _id: "c1", courseCode: "DEMO-PRG101", courseName: "Programming Techniques" },
          title: "Week 04 — Quiz 1 — Variables",
          description: "Variables assessment",
          startTime: "2026-10-18T08:00:00Z",
          endTime: "2026-11-28T23:59:00Z",
          timeLimit: 30,
          maxScore: 10,
          computedStatus: "AVAILABLE",
          questionCount: 5,
          attemptCount: 4,
          avgScore: 8.5,
        },
      ],
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={["/instructor/courses/c1/quizzes"]}>
        <Routes>
          <Route element={<CourseFixture />}>
            <Route path="/instructor/courses/:courseId/quizzes" element={<InstructorQuizzesPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Quiz 1 — Variables")).toBeDefined();
      expect(screen.getByText("30 mins limit")).toBeDefined();
    });
    const quiz = screen.getByRole("link", { name: "Quiz 1 — Variables" });
    expect(quiz.getAttribute("href")).toBe("/instructor/courses/c1/quizzes/q1/edit");
    expect(quiz.closest("li").querySelector(".lucide-list-todo")).not.toBeNull();
    expect(quiz.closest("details").textContent).toContain("Week 04");
    const quizRow = within(quiz.closest("li"));
    expect(quizRow.getByText(/^Opened /).getAttribute("datetime")).toBe("2026-10-18T08:00:00Z");
    expect(quizRow.getByText(/^Closes /).getAttribute("datetime")).toBe("2026-11-28T23:59:00Z");
    expect(screen.getByRole("link", { name: "Results" }).getAttribute("href")).toBe("/instructor/courses/c1/quizzes/q1/results");
    expect(screen.queryByRole("button", { name: "By Week" })).toBeNull();
    unmount();

    // Test Quiz Builder
    render(
      <MemoryRouter initialEntries={["/instructor/courses/c1/quizzes/new"]}>
        <Routes>
          <Route element={<CourseFixture />}>
            <Route path="/instructor/courses/:courseId/quizzes/new" element={<InstructorQuizBuilderPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Create New Quiz")).toBeDefined();
      expect(screen.getByText("Question 1")).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: "Add Question" }));
    expect(screen.getByText("Question 2")).toBeDefined();
  });

  it("I05 edits metadata while questions and timing are locked by a Student attempt", async () => {
    api.getInstructorQuizDetails.mockResolvedValueOnce({
      status: "success",
      data: {
        _id: "q1", courseId: sampleCourse, title: "Existing Quiz", description: "Original instructions",
        startTime: "2026-11-06T18:30:00Z", endTime: "2026-11-07T18:30:00Z", timeLimit: 30, hasAttempts: true,
        questions: [{ id: "stable-id", prompt: "Existing question", points: 3, correctOptionId: "B", options: [{ id: "A", text: "First" }, { id: "B", text: "Second" }] }],
      },
    });
    api.updateQuiz.mockResolvedValueOnce({ status: "success", message: "Quiz updated successfully." });
    render(
      <MemoryRouter initialEntries={["/instructor/courses/c1/quizzes/q1/edit"]}>
        <Routes>
          <Route element={<CourseFixture />}>
            <Route path="/instructor/courses/:courseId/quizzes/:quizId/edit" element={<InstructorQuizBuilderPage />} />
            <Route path="/instructor/courses/:courseId/quizzes" element={<div>Saved quiz list</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    const title = await screen.findByLabelText("Quiz Title *");
    expect(screen.getByLabelText("Time Limit (Minutes) *").disabled).toBe(true);
    expect(screen.getByLabelText("Question Prompt *").closest("fieldset").disabled).toBe(true);
    fireEvent.change(title, { target: { value: "Updated Quiz" } });
    fireEvent.change(screen.getByLabelText("Teaching week"), { target: { value: "3" } });
    fireEvent.submit(title.closest("form"));
    expect(await screen.findByText("Saved quiz list")).toBeDefined();
    expect(api.updateQuiz).toHaveBeenCalledWith("q1", { title: "Week 03 — Updated Quiz", description: "Original instructions" });
  });

  it("I05: InstructorQuizResultsPage renders student attempt metrics and inspects answers", async () => {
    api.getInstructorQuizResults.mockResolvedValue({
      status: "success",
      data: {
        quiz: {
          _id: "q1",
          title: "Quiz 1 — Variables",
          courseId: { _id: "c1", courseCode: "DEMO-PRG101", courseName: "Programming Techniques" },
          computedStatus: "AVAILABLE",
          timeLimit: 30,
          maxScore: 10,
          startTime: "2026-10-18T08:00:00Z",
          endTime: "2026-11-28T23:59:00Z",
          questions: [{ id: "Q1" }],
        },
        summary: {
          totalEnrolled: 2,
          totalAttempts: 1,
          avgScore: 8,
          highestScore: 8,
          passRate: 100,
          passedCount: 1,
        },
        rosterAttempts: [
          {
            student: { _id: "s1", fullName: "Alice Johnson", email: "student01@lms-demo.test", studentCode: "22110001" },
            status: "COMPLETED",
            attempt: {
              _id: "att1",
              score: 8,
              maxScore: 10,
              percentage: 80,
              passed: true,
              submittedAt: "2026-10-22T08:18:24Z",
              durationTaken: "18m 24s",
              detailedReview: [
                {
                  questionId: "Q1",
                  prompt: "What is strict equality in JS?",
                  points: 2,
                  earnedPoints: 2,
                  isCorrect: true,
                  selectedOptionId: "B",
                  selectedOptionText: "===",
                  correctOptionId: "B",
                  correctOptionText: "===",
                  explanation: "=== compares value and type.",
                },
              ],
            },
          },
        ],
      },
    });

    render(
      <MemoryRouter initialEntries={["/instructor/courses/c1/quizzes/q1/results"]}>
        <Routes>
          <Route element={<CourseFixture />}>
            <Route path="/instructor/courses/:courseId/quizzes/:quizId/results" element={<InstructorQuizResultsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Quiz 1 — Variables — Results")).toBeDefined();
      expect(screen.getByText("8 / 10 (80%)")).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /Inspect Answers/i }));
    await waitFor(() => {
      expect(screen.getByText(/Attempt Details — Alice Johnson/i)).toBeDefined();
      expect(screen.getByText(/What is strict equality in JS\?/i)).toBeDefined();
    });
  });
});
