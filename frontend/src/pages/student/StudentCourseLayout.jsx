import { useContext, useEffect, useId, useState } from "react";
import { Link, Outlet, useMatch } from "react-router-dom";
import { ChevronRight, PanelLeft } from "lucide-react";
import { Breadcrumb } from "../../components/ui/Breadcrumb";
import { getMaterialTitle, groupMaterialsByWeek } from "../../utils/materialWeeks";
import { CourseActivitiesContext, CourseOutlinePreferencesContext, courseActivityId, courseActivitySources, courseWeekId, jumpToCourseContent } from "./courseActivities";
import { studentCoursePath } from "./studentCoursePath";

export function StudentCourseOutlinePreferences() {
  const [outlinePreferences, setOutlinePreferences] = useState({});
  return (
    <CourseOutlinePreferencesContext.Provider value={{ outlinePreferences, setOutlinePreferences }}>
      <Outlet />
    </CourseOutlinePreferencesContext.Provider>
  );
}

function CourseOutline({ courseId, results, retryActivities, currentActivity }) {
  const [collapsedGroups, setCollapsedGroups] = useState(() => new Set());
  const navId = useId();
  const onCourseContent = Boolean(useMatch("/student/courses/:courseId"));
  const coursePath = studentCoursePath(courseId);
  const activities = Object.keys(courseActivitySources).flatMap((type) => results[type]?.items ?? []);
  const groups = groupMaterialsByWeek(activities, "General");
  const loaded = Object.keys(courseActivitySources).every((type) => results[type]);
  const failed = Object.values(results).some(({ error }) => error);

  function toggleGroup(week) {
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (next.has(week)) next.delete(week);
      else next.add(week);
      return next;
    });
  }

  function jumpIfVisible(event, id) {
    if (!onCourseContent || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (jumpToCourseContent(id)) event.preventDefault();
  }

  return (
    <nav className="student-course-outline-nav" aria-label="Course outline">
      <ul>
        {groups.map(({ week, label, items }) => {
          const expanded = !collapsedGroups.has(week);
          const id = courseWeekId(week);
          return (
            <li key={id}>
              <div className="student-course-outline-group">
                <button
                  type="button"
                  className="student-course-outline-disclosure"
                  aria-label={`${expanded ? "Collapse" : "Expand"} ${label}`}
                  aria-expanded={expanded}
                  aria-controls={`${navId}-${id}`}
                  onClick={() => toggleGroup(week)}
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
                <Link to={`${coursePath}#${id}`} onClick={(event) => jumpIfVisible(event, id)}>{label}</Link>
              </div>
              <ul id={`${navId}-${id}`} className="student-course-outline-items" hidden={!expanded}>
                {items.map((item) => {
                  const id = courseActivityId(item);
                  const title = getMaterialTitle(item.title);
                  const jump = onCourseContent || item.activityType === "materials";
                  return (
                    <li key={id}>
                      {id === currentActivity ? (
                        <span className="student-course-outline-current" aria-current="location">{title}</span>
                      ) : jump ? (
                        <Link
                          to={`${coursePath}#${id}`}
                          aria-label={`Jump to ${title}`}
                          onClick={(event) => jumpIfVisible(event, id)}
                        >
                          {title}
                        </Link>
                      ) : (
                        <Link to={`/student/${item.activityType}/${item._id}`} state={{ courseId }}>{title}</Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
      {!loaded && <p className="student-course-outline-empty">Loading activities…</p>}
      {loaded && !failed && !groups.length && <p className="student-course-outline-empty">No activities to show</p>}
      {failed && (
        <p className="student-course-outline-empty">
          Some activities could not be loaded. <button type="button" onClick={retryActivities}>Retry</button>
        </p>
      )}
    </nav>
  );
}

export function StudentCourseLayout({ courseId, breadcrumbs, currentActivity, startCollapsed = false, children }) {
  const [localOpen, setLocalOpen] = useState(() => !startCollapsed && (typeof window === "undefined" || window.innerWidth > 860));
  const preferences = useContext(CourseOutlinePreferencesContext);
  const rememberOutline = preferences && !startCollapsed;
  const outlineOpen = (rememberOutline ? preferences.outlinePreferences[courseId] : undefined) ?? localOpen;
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState(null);
  const outlineId = useId();
  const results = result?.courseId === courseId && result?.retry === retry ? result.sources : {};

  useEffect(() => {
    if (!courseId) return;
    let current = true;

    function save(type, response) {
      if (!current) return;
      setResult((previous) => ({
        courseId,
        retry,
        sources: {
          ...(previous?.courseId === courseId && previous.retry === retry ? previous.sources : {}),
          [type]: response,
        },
      }));
    }

    for (const [type, load] of Object.entries(courseActivitySources)) {
      Promise.resolve().then(() => load(courseId))
        .then(({ course, data }) => save(type, { course, items: data.map((item) => ({ ...item, activityType: type })) }))
        .catch((error) => save(type, { error }));
    }
    return () => { current = false; };
  }, [courseId, retry]);

  const retryActivities = () => setRetry((current) => current + 1);

  function toggleOutline() {
    if (rememberOutline) {
      preferences.setOutlinePreferences((current) => ({ ...current, [courseId]: !outlineOpen }));
    } else {
      setLocalOpen((open) => !open);
    }
  }

  return (
    <div className={`student-course-layout${courseId && outlineOpen ? " has-outline" : ""}`}>
      {(courseId || breadcrumbs) && (
        <div className="student-course-location">
          {courseId && (
            <button
              type="button"
              className="student-course-outline-toggle"
              aria-controls={outlineId}
              aria-expanded={outlineOpen}
              aria-label={outlineOpen ? "Hide course outline" : "Show course outline"}
              title={outlineOpen ? "Hide course outline" : undefined}
              onClick={toggleOutline}
            >
              <PanelLeft size={18} aria-hidden="true" />
              {!outlineOpen && <span>Course outline</span>}
            </button>
          )}
          <Breadcrumb items={breadcrumbs} />
        </div>
      )}
      {courseId && (
        <aside id={outlineId} className="student-course-outline" hidden={!outlineOpen} aria-label="Course outline panel">
          <div className="student-course-outline-heading">Course outline</div>
          <div className="student-course-outline-scroll">
            <CourseOutline key={courseId} courseId={courseId} results={results} retryActivities={retryActivities} currentActivity={currentActivity} />
          </div>
        </aside>
      )}
      <div className="student-course-page">
        <CourseActivitiesContext.Provider value={{ results, retryActivities }}>
          {children}
        </CourseActivitiesContext.Provider>
      </div>
    </div>
  );
}
