import { createContext } from "react";
import { api } from "../../services/api";

export const CourseActivitiesContext = createContext(null);
export const CourseOutlinePreferencesContext = createContext(null);

export const courseActivitySources = {
  materials: (courseId) => api.getMaterials(courseId),
  assignments: (courseId) => api.getAssignments({ courseId }),
  quizzes: (courseId) => api.getQuizzes({ courseId }),
};

export function courseWeekId(week) {
  return `course-week-${week ?? "general"}`;
}

export function courseActivityId({ activityType, _id }) {
  return `course-activity-${activityType}-${_id}`;
}

export function jumpToCourseContent(id) {
  const target = document.getElementById(id);
  const group = target?.closest("details");
  if (!group) return false;

  group.open = true;
  const control = target.querySelector(target === group ? "summary" : ".student-activity-title");
  control?.focus({ preventScroll: true });
  target.scrollIntoView?.({ block: "nearest" });
  return true;
}
